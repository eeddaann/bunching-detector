export interface SiriRoute {
  id: number;
  line_ref: number;
  operator_ref: number;
}

export interface GtfsRoute {
  id: number;
  date: string;
  line_ref: number;
  operator_ref: number;
  route_short_name: string;
  route_long_name: string;
  route_mkt: string;
  route_direction: string;
  route_alternative: string;
  agency_name: string;
  route_type: string;
}

export interface GtfsStopInfo {
  stopSequence: number;
  code: number;
  name: string; // Hebrew stop name
  city: string;
  lat: number;
  lon: number;
}

export interface SiriRide {
  id: number;
  siri_route_id: number;
  journey_ref: string;
  scheduled_start_time: string;
  vehicle_ref: string;
  duration_minutes?: number | null;
  siri_route__line_ref: number;
  siri_route__operator_ref: number;
  gtfs_route__route_short_name?: string | null;
  gtfs_route__route_long_name?: string | null;
}

export interface SiriVehicleLocation {
  id: number;
  siri_snapshot_id: number;
  siri_ride_stop_id?: number | null;
  recorded_at_time: string;
  lon: number;
  lat: number;
  bearing: number;
  velocity: number;
  distance_from_journey_start: number;
  distance_from_siri_ride_stop_meters?: number | null;
  siri_route__id: number;
  siri_route__line_ref: number;
  siri_route__operator_ref: number;
  siri_ride__id: number;
  siri_ride__journey_ref: string;
  siri_ride__scheduled_start_time: string;
  siri_ride__vehicle_ref: string;
}

export interface SiriRideStop {
  id: number;
  siri_stop_id: number;
  siri_ride_id: number;
  order: number;
  siri_stop__code: number;
  gtfs_stop__name?: string | null;
  gtfs_stop__lat?: number | null;
  gtfs_stop__lon?: number | null;
  nearest_siri_vehicle_location__recorded_at_time?: string | null;
  nearest_siri_vehicle_location__distance_from_siri_ride_stop_meters?: number | null;
}

export interface BunchingConfig {
  ratioThreshold: number; // e.g. 0.5
  absoluteTimeThresholdSec: number; // e.g. 120 (2 min)
  minDurationSec: number;
  mode: 'ratio' | 'time' | 'both';
}

export interface BunchingIncident {
  id: string;
  leadingRideId: number;
  trailingRideId: number;
  leadingVehicleRef: string;
  trailingVehicleRef: string;
  scheduledStartLeading: string;
  scheduledStartTrailing: string;
  scheduledHeadwaySec: number;
  actualHeadwaySec: number;
  headwayRatio: number;
  startTime: string;
  endTime: string;
  durationSec: number;
  locationStart: { lat: number; lon: number; distanceMeters: number };
  locationEnd: { lat: number; lon: number; distanceMeters: number };
  stopCode?: number;
  stopNameHebrew?: string; // Hebrew station name
  stopSequence?: number;
  severity: 'moderate' | 'severe' | 'critical';
}

export interface TCRPMetrics {
  totalRides: number;
  totalPositions: number;
  meanScheduledHeadwayMin: number;
  meanActualHeadwayMin: number;
  stdDevActualHeadwayMin: number;
  c_vh: number;
  losGrade: 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
  losDescription: string;
  totalIncidentsCount: number;
  bunchedVehicleMinutes: number;
  averageHeadwayGapSec: number;
  gpsSignalDropouts?: number;
  missingGpsPointsPercent?: number;
  gpsCoveragePercent?: number;
  averageSignalGapSec?: number;
}
