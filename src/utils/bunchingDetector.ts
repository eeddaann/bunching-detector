import {
  SiriRide,
  SiriVehicleLocation,
  SiriRideStop,
  GtfsStopInfo,
  BunchingConfig,
  BunchingIncident,
  TCRPMetrics
} from '../types/stride';

export function calculateBunchingAndMetrics(
  rides: SiriRide[],
  locations: SiriVehicleLocation[],
  stops: SiriRideStop[],
  gtfsRouteStops: GtfsStopInfo[],
  config: BunchingConfig
): { incidents: BunchingIncident[]; metrics: TCRPMetrics } {
  // Sort rides chronologically
  const sortedRides = [...rides].sort(
    (a, b) => new Date(a.scheduled_start_time).getTime() - new Date(b.scheduled_start_time).getTime()
  );

  // Group locations by ride ID
  const locsByRide: Record<number, SiriVehicleLocation[]> = {};
  locations.forEach((loc) => {
    if (!locsByRide[loc.siri_ride__id]) {
      locsByRide[loc.siri_ride__id] = [];
    }
    locsByRide[loc.siri_ride__id].push(loc);
  });

  // Sort locations per ride chronologically
  Object.keys(locsByRide).forEach((rideIdStr) => {
    const rideId = Number(rideIdStr);
    locsByRide[rideId].sort(
      (a, b) => new Date(a.recorded_at_time).getTime() - new Date(b.recorded_at_time).getTime()
    );
  });

  const incidents: BunchingIncident[] = [];
  const actualHeadwaysSec: number[] = [];
  const scheduledHeadwaysSec: number[] = [];

  // Analyze consecutive rides
  for (let i = 1; i < sortedRides.length; i++) {
    const leadingRide = sortedRides[i - 1];
    const trailingRide = sortedRides[i];

    const leadingLocs = locsByRide[leadingRide.id] || [];
    const trailingLocs = locsByRide[trailingRide.id] || [];

    if (leadingLocs.length === 0 || trailingLocs.length === 0) continue;

    const schedLeadingTime = new Date(leadingRide.scheduled_start_time).getTime();
    const schedTrailingTime = new Date(trailingRide.scheduled_start_time).getTime();
    const scheduledHeadwaySec = Math.max(0, (schedTrailingTime - schedLeadingTime) / 1000);

    if (scheduledHeadwaySec <= 0) continue;
    scheduledHeadwaysSec.push(scheduledHeadwaySec);

    let inBunching = false;
    let bunchingStartLoc: SiriVehicleLocation | null = null;
    let bunchingEndLoc: SiriVehicleLocation | null = null;
    let minHeadwaySecInIncident = Infinity;

    for (const trailPoint of trailingLocs) {
      const trailTime = new Date(trailPoint.recorded_at_time).getTime();
      const trailDist = trailPoint.distance_from_journey_start;

      const leadPointAtDist = findClosestPointByDistance(leadingLocs, trailDist);
      if (!leadPointAtDist) continue;

      const leadTime = new Date(leadPointAtDist.recorded_at_time).getTime();
      const actualHeadwaySec = (trailTime - leadTime) / 1000;

      if (actualHeadwaySec > -600 && actualHeadwaySec < 10800) {
        actualHeadwaysSec.push(actualHeadwaySec);

        const ratio = actualHeadwaySec / scheduledHeadwaySec;

        let isBunched = false;
        if (config.mode === 'ratio') {
          isBunched = ratio <= config.ratioThreshold;
        } else if (config.mode === 'time') {
          isBunched = actualHeadwaySec <= config.absoluteTimeThresholdSec;
        } else {
          isBunched = ratio <= config.ratioThreshold || actualHeadwaySec <= config.absoluteTimeThresholdSec;
        }

        if (isBunched) {
          if (!inBunching) {
            inBunching = true;
            bunchingStartLoc = trailPoint;
            bunchingEndLoc = trailPoint;
            minHeadwaySecInIncident = actualHeadwaySec;
          } else {
            bunchingEndLoc = trailPoint;
            if (actualHeadwaySec < minHeadwaySecInIncident) {
              minHeadwaySecInIncident = actualHeadwaySec;
            }
          }
        } else {
          if (inBunching && bunchingStartLoc && bunchingEndLoc) {
            const incident = createIncidentObj(
              leadingRide,
              trailingRide,
              scheduledHeadwaySec,
              minHeadwaySecInIncident,
              bunchingStartLoc,
              bunchingEndLoc,
              stops,
              gtfsRouteStops
            );
            if (incident.durationSec >= config.minDurationSec) {
              incidents.push(incident);
            }
            inBunching = false;
            bunchingStartLoc = null;
            bunchingEndLoc = null;
          }
        }
      }
    }

    if (inBunching && bunchingStartLoc && bunchingEndLoc) {
      const incident = createIncidentObj(
        leadingRide,
        trailingRide,
        scheduledHeadwaySec,
        minHeadwaySecInIncident,
        bunchingStartLoc,
        bunchingEndLoc,
        stops,
        gtfsRouteStops
      );
      if (incident.durationSec >= config.minDurationSec) {
        incidents.push(incident);
      }
    }
  }

  // 1. First Pass: Infer average time gap between consecutive signals across all rides
  let totalGapsSum = 0;
  let totalGapsCount = 0;

  Object.keys(locsByRide).forEach((rideIdStr) => {
    const rideLocs = locsByRide[Number(rideIdStr)];
    for (let k = 1; k < rideLocs.length; k++) {
      const tPrev = new Date(rideLocs[k - 1].recorded_at_time).getTime();
      const tCurr = new Date(rideLocs[k].recorded_at_time).getTime();
      const gapSec = (tCurr - tPrev) / 1000;
      if (gapSec > 0 && gapSec < 1800) { // Exclude massive overnight or inactive gaps
        totalGapsSum += gapSec;
        totalGapsCount++;
      }
    }
  });

  const averageSignalGapSec = totalGapsCount > 0
    ? Number((totalGapsSum / totalGapsCount).toFixed(1))
    : 15.0; // Fallback to 15s standard ping rate

  // Define dynamic dropout threshold (e.g. 5 times the average gap, minimum of 120 seconds)
  const dropoutThresholdSec = Math.max(120, averageSignalGapSec * 5);

  // 2. Second Pass: Calculate missing GPS coordinates and signal dropouts
  let totalExpectedPositions = 0;
  let totalMissingPositions = 0;
  let gpsSignalDropouts = 0;

  Object.keys(locsByRide).forEach((rideIdStr) => {
    const rideId = Number(rideIdStr);
    const rideLocs = locsByRide[rideId];
    if (rideLocs.length > 1) {
      const firstTime = new Date(rideLocs[0].recorded_at_time).getTime();
      const lastTime = new Date(rideLocs[rideLocs.length - 1].recorded_at_time).getTime();
      const durationMs = lastTime - firstTime;
      
      // Expected updates based on the inferred average signal gap
      const expectedCount = Math.floor(durationMs / (averageSignalGapSec * 1000)) + 1;
      totalExpectedPositions += expectedCount;

      const actualCount = rideLocs.length;
      if (expectedCount > actualCount) {
        totalMissingPositions += (expectedCount - actualCount);
      }

      // Count dropouts using the dynamic dropout threshold
      for (let k = 1; k < rideLocs.length; k++) {
        const tPrev = new Date(rideLocs[k - 1].recorded_at_time).getTime();
        const tCurr = new Date(rideLocs[k].recorded_at_time).getTime();
        const gapSec = (tCurr - tPrev) / 1000;
        if (gapSec > dropoutThresholdSec) {
          gpsSignalDropouts++;
        }
      }
    }
  });

  const missingGpsPointsPercent = totalExpectedPositions > 0
    ? Number(((totalMissingPositions / totalExpectedPositions) * 100).toFixed(1))
    : 0;

  const gpsCoveragePercent = totalExpectedPositions > 0
    ? Number((((totalExpectedPositions - totalMissingPositions) / totalExpectedPositions) * 100).toFixed(1))
    : 100;

  const metrics = computeTCRPMetrics(
    sortedRides.length,
    locations.length,
    scheduledHeadwaysSec,
    actualHeadwaysSec,
    incidents,
    gpsSignalDropouts,
    missingGpsPointsPercent,
    gpsCoveragePercent,
    averageSignalGapSec
  );

  return { incidents, metrics };
}

function findClosestPointByDistance(
  locs: SiriVehicleLocation[],
  targetDist: number
): SiriVehicleLocation | null {
  if (locs.length === 0) return null;
  let minDiff = Infinity;
  let closest: SiriVehicleLocation | null = null;

  for (const loc of locs) {
    const diff = Math.abs(loc.distance_from_journey_start - targetDist);
    if (diff < minDiff && diff < 1500) {
      minDiff = diff;
      closest = loc;
    }
  }
  return closest;
}

function createIncidentObj(
  leadingRide: SiriRide,
  trailingRide: SiriRide,
  scheduledHeadwaySec: number,
  actualHeadwaySec: number,
  startLoc: SiriVehicleLocation,
  endLoc: SiriVehicleLocation,
  stops: SiriRideStop[],
  gtfsRouteStops: GtfsStopInfo[]
): BunchingIncident {
  const startTime = startLoc.recorded_at_time;
  const endTime = endLoc.recorded_at_time;
  const durationSec = Math.max(
    30,
    (new Date(endTime).getTime() - new Date(startTime).getTime()) / 1000
  );

  const ratio = Math.max(0, actualHeadwaySec / scheduledHeadwaySec);
  let severity: 'moderate' | 'severe' | 'critical' = 'moderate';
  if (ratio <= 0.2 || actualHeadwaySec <= 45) {
    severity = 'critical';
  } else if (ratio <= 0.35 || actualHeadwaySec <= 90) {
    severity = 'severe';
  }

  // 1. Resolve stop code & Hebrew stop name
  let nearestStopCode: number | undefined;
  let nearestStopNameHebrew: string | undefined;
  let nearestStopSequence: number | undefined;

  // Check SiriRideStop match first
  if (startLoc.siri_ride_stop_id && stops.length > 0) {
    const matchStop = stops.find((s) => s.id === startLoc.siri_ride_stop_id);
    if (matchStop) {
      nearestStopCode = matchStop.siri_stop__code;
      if (matchStop.gtfs_stop__name) {
        nearestStopNameHebrew = matchStop.gtfs_stop__name;
      }
    }
  }

  // Check GTFS stops by GPS proximity or stop code
  if (gtfsRouteStops.length > 0) {
    if (nearestStopCode) {
      const matchGStop = gtfsRouteStops.find((gs) => gs.code === nearestStopCode);
      if (matchGStop) {
        nearestStopNameHebrew = matchGStop.name;
        nearestStopSequence = matchGStop.stopSequence;
      }
    }

    // Fallback GPS distance match
    if (!nearestStopNameHebrew) {
      let minDist = Infinity;
      for (const gs of gtfsRouteStops) {
        const dLat = (gs.lat - startLoc.lat) * 111000;
        const dLon = (gs.lon - startLoc.lon) * 111000 * Math.cos((startLoc.lat * Math.PI) / 180);
        const distMeters = Math.sqrt(dLat * dLat + dLon * dLon);
        if (distMeters < minDist && distMeters < 800) {
          minDist = distMeters;
          nearestStopCode = gs.code;
          nearestStopNameHebrew = gs.name;
          nearestStopSequence = gs.stopSequence;
        }
      }
    }
  }

  return {
    id: `inc-${leadingRide.id}-${trailingRide.id}-${new Date(startTime).getTime()}`,
    leadingRideId: leadingRide.id,
    trailingRideId: trailingRide.id,
    leadingVehicleRef: leadingRide.vehicle_ref || 'N/A',
    trailingVehicleRef: trailingRide.vehicle_ref || 'N/A',
    scheduledStartLeading: leadingRide.scheduled_start_time,
    scheduledStartTrailing: trailingRide.scheduled_start_time,
    scheduledHeadwaySec,
    actualHeadwaySec,
    headwayRatio: ratio,
    startTime,
    endTime,
    durationSec,
    locationStart: {
      lat: startLoc.lat,
      lon: startLoc.lon,
      distanceMeters: startLoc.distance_from_journey_start
    },
    locationEnd: {
      lat: endLoc.lat,
      lon: endLoc.lon,
      distanceMeters: endLoc.distance_from_journey_start
    },
    stopCode: nearestStopCode,
    stopNameHebrew: nearestStopNameHebrew || (nearestStopCode ? `תחנה ${nearestStopCode}` : undefined),
    stopSequence: nearestStopSequence,
    severity
  };
}

function computeTCRPMetrics(
  totalRides: number,
  totalPositions: number,
  scheduledHeadwaysSec: number[],
  actualHeadwaysSec: number[],
  incidents: BunchingIncident[],
  gpsSignalDropouts: number,
  missingGpsPointsPercent: number,
  gpsCoveragePercent: number,
  averageSignalGapSec: number
): TCRPMetrics {
  if (actualHeadwaysSec.length === 0 || scheduledHeadwaysSec.length === 0) {
    return {
      totalRides,
      totalPositions,
      meanScheduledHeadwayMin: 0,
      meanActualHeadwayMin: 0,
      stdDevActualHeadwayMin: 0,
      c_vh: 0,
      losGrade: 'A',
      losDescription: 'Insufficient Data',
      totalIncidentsCount: 0,
      bunchedVehicleMinutes: 0,
      averageHeadwayGapSec: 0,
      gpsSignalDropouts,
      missingGpsPointsPercent,
      gpsCoveragePercent,
      averageSignalGapSec
    };
  }

  const meanSchedSec =
    scheduledHeadwaysSec.reduce((a, b) => a + b, 0) / scheduledHeadwaysSec.length;
  const meanActualSec =
    actualHeadwaysSec.reduce((a, b) => a + b, 0) / actualHeadwaysSec.length;

  const variance =
    actualHeadwaysSec.reduce((sum, val) => sum + Math.pow(val - meanActualSec, 2), 0) /
    actualHeadwaysSec.length;
  const stdDevSec = Math.sqrt(variance);

  const c_vh = meanActualSec > 0 ? Number((stdDevSec / meanActualSec).toFixed(3)) : 0;

  let losGrade: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' = 'A';
  let losDescription = 'Very Regular Service (Ideal)';

  if (c_vh <= 0.21) {
    losGrade = 'A';
    losDescription = 'Very Regular Service (Ideal)';
  } else if (c_vh <= 0.39) {
    losGrade = 'B';
    losDescription = 'Regular Service (Slight Variations)';
  } else if (c_vh <= 0.52) {
    losGrade = 'C';
    losDescription = 'Noticeable Headway Irregularity';
  } else if (c_vh <= 0.73) {
    losGrade = 'D';
    losDescription = 'Substantial Headway Irregularity';
  } else if (c_vh <= 1.0) {
    losGrade = 'E';
    losDescription = 'Severe Headway Variation & Frequent Bunching';
  } else {
    losGrade = 'F';
    losDescription = 'Extremely Chaotic Service & Systemic Bunching';
  }

  const totalBunchedSec = incidents.reduce((sum, inc) => sum + inc.durationSec, 0);

  return {
    totalRides,
    totalPositions,
    meanScheduledHeadwayMin: Number((meanSchedSec / 60).toFixed(1)),
    meanActualHeadwayMin: Number((meanActualSec / 60).toFixed(1)),
    stdDevActualHeadwayMin: Number((stdDevSec / 60).toFixed(1)),
    c_vh,
    losGrade,
    losDescription,
    totalIncidentsCount: incidents.length,
    bunchedVehicleMinutes: Number((totalBunchedSec / 60).toFixed(1)),
    averageHeadwayGapSec: Math.round(meanActualSec),
    gpsSignalDropouts,
    missingGpsPointsPercent,
    gpsCoveragePercent,
    averageSignalGapSec
  };
}
