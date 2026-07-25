import { SiriRoute, GtfsRoute, SiriRide, SiriVehicleLocation, SiriRideStop, GtfsStopInfo } from '../types/stride';

const BASE_URL = 'https://open-bus-stride-api.hasadna.org.il';

export async function fetchSiriRoute(routeId: number): Promise<SiriRoute | null> {
  try {
    const res = await fetch(`${BASE_URL}/siri_routes/get?id=${routeId}`);
    if (!res.ok) return null;
    return await res.json();
  } catch (err) {
    console.error('Failed to fetch siri route:', err);
    return null;
  }
}

export async function searchSiriRoutes(lineRef?: number, operatorRef?: number): Promise<SiriRoute[]> {
  try {
    let url = `${BASE_URL}/siri_routes/list?limit=50`;
    if (lineRef) url += `&line_refs=${lineRef}`;
    if (operatorRef) url += `&operator_refs=${operatorRef}`;
    const res = await fetch(url);
    if (!res.ok) return [];
    return await res.json();
  } catch (err) {
    console.error('Failed to search siri routes:', err);
    return [];
  }
}

export async function fetchGtfsRoute(lineRef: number, operatorRef: number, dateStr: string): Promise<GtfsRoute | null> {
  try {
    const res = await fetch(
      `${BASE_URL}/gtfs_routes/list?line_refs=${lineRef}&operator_refs=${operatorRef}&date_from=${dateStr}&date_to=${dateStr}&limit=5`
    );
    if (!res.ok) return null;
    const routes: GtfsRoute[] = await res.json();
    return routes.length > 0 ? routes[0] : null;
  } catch (err) {
    console.error('Failed to fetch GTFS route:', err);
    return null;
  }
}

export async function fetchGtfsStopsForRoute(lineRef: number, operatorRef: number, dateStr: string): Promise<GtfsStopInfo[]> {
  try {
    // 1. Find GTFS Route ID
    const gRoute = await fetchGtfsRoute(lineRef, operatorRef, dateStr);
    if (!gRoute) return [];

    // 2. Get sample GTFS Ride ID
    const resRide = await fetch(`${BASE_URL}/gtfs_rides/list?gtfs_route_id=${gRoute.id}&limit=1`);
    if (!resRide.ok) return [];
    const gRides = await resRide.json();
    if (!gRides || gRides.length === 0) return [];

    // 3. Get GTFS Ride Stops (all stops on route in sequence)
    const resStops = await fetch(`${BASE_URL}/gtfs_ride_stops/list?gtfs_ride_ids=${gRides[0].id}&limit=200`);
    if (!resStops.ok) return [];
    const rawStops: any[] = await resStops.json();

    const stops: GtfsStopInfo[] = rawStops.map((s) => ({
      stopSequence: s.stop_sequence,
      code: s.gtfs_stop__code,
      name: s.gtfs_stop__name || `תחנה ${s.gtfs_stop__code}`,
      city: s.gtfs_stop__city || '',
      lat: s.gtfs_stop__lat,
      lon: s.gtfs_stop__lon
    })).filter(s => s.code && s.lat && s.lon).sort((a, b) => a.stopSequence - b.stopSequence);

    return stops;
  } catch (err) {
    console.error('Failed to fetch GTFS stops for route:', err);
    return [];
  }
}

export async function fetchStopDetailsBatch(codes: number[]): Promise<GtfsStopInfo[]> {
  if (codes.length === 0) return [];
  const uniqueCodes = Array.from(new Set(codes));
  const results: GtfsStopInfo[] = [];

  // Fetch in parallel chunks of 15 to stay within browser limit and be ultra-fast
  const chunkSize = 15;
  for (let i = 0; i < uniqueCodes.length; i += chunkSize) {
    const chunk = uniqueCodes.slice(i, i + chunkSize);
    const promises = chunk.map(async (code) => {
      try {
        const res = await fetch(`${BASE_URL}/gtfs_stops/list?code=${code}&limit=1`);
        if (res.ok) {
          const data = await res.json();
          if (data && data.length > 0) {
            const s = data[0];
            return {
              stopSequence: 0, // Sequence is assigned later relative to the ride
              code: s.code,
              name: s.name || `תחנה ${s.code}`,
              city: s.city || '',
              lat: s.lat,
              lon: s.lon
            };
          }
        }
      } catch (err) {
        console.error(`Failed to fetch stop info for code ${code}:`, err);
      }
      return null;
    });

    const chunkResults = await Promise.all(promises);
    chunkResults.forEach((r) => {
      if (r && r.lat && r.lon) {
        results.push(r);
      }
    });
  }

  return results;
}

export async function fetchSiriRides(
  siriRouteId: number,
  startTimeFrom: string,
  startTimeTo: string
): Promise<SiriRide[]> {
  try {
    const res = await fetch(
      `${BASE_URL}/siri_rides/list?siri_route_ids=${siriRouteId}&scheduled_start_time_from=${encodeURIComponent(
        startTimeFrom
      )}&scheduled_start_time_to=${encodeURIComponent(
        startTimeTo
      )}&limit=500&order_by=scheduled_start_time%20asc`
    );
    if (!res.ok) return [];
    return await res.json();
  } catch (err) {
    console.error('Failed to fetch SIRI rides:', err);
    return [];
  }
}

export async function fetchVehicleLocationsForRides(rideIds: number[]): Promise<SiriVehicleLocation[]> {
  if (rideIds.length === 0) return [];
  
  const chunkSize = 15;
  const allLocations: SiriVehicleLocation[] = [];

  for (let i = 0; i < rideIds.length; i += chunkSize) {
    const chunk = rideIds.slice(i, i + chunkSize);
    try {
      const res = await fetch(
        `${BASE_URL}/siri_vehicle_locations/list?siri_rides__ids=${chunk.join(',')}&limit=10000&order_by=recorded_at_time%20asc`
      );
      if (res.ok) {
        const locs: SiriVehicleLocation[] = await res.json();
        allLocations.push(...locs);
      }
    } catch (err) {
      console.error('Failed to fetch vehicle locations chunk:', err);
    }
  }

  return allLocations;
}

export async function fetchRideStopsForRides(rideIds: number[]): Promise<SiriRideStop[]> {
  if (rideIds.length === 0) return [];
  
  const chunkSize = 15;
  const allStops: SiriRideStop[] = [];

  for (let i = 0; i < rideIds.length; i += chunkSize) {
    const chunk = rideIds.slice(i, i + chunkSize);
    try {
      const res = await fetch(
        `${BASE_URL}/siri_ride_stops/list?siri_ride_ids=${chunk.join(',')}&limit=10000`
      );
      if (res.ok) {
        const stops: SiriRideStop[] = await res.json();
        allStops.push(...stops);
      }
    } catch (err) {
      console.error('Failed to fetch ride stops chunk:', err);
    }
  }

  return allStops;
}
