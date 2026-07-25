import React, { useMemo, useState } from 'react';
import { MapContainer, TileLayer, Polyline, CircleMarker, Popup, Tooltip, Marker, useMap } from 'react-leaflet';
import { SiriRide, SiriVehicleLocation, SiriRideStop, GtfsStopInfo, BunchingIncident } from '../types/stride';
import { AlertTriangle, Layers, List, CheckCircle2 } from 'lucide-react';
import L from 'leaflet';

interface MapViewProps {
  rides: SiriRide[];
  locations: SiriVehicleLocation[];
  stops: SiriRideStop[];
  gtfsRouteStops: GtfsStopInfo[];
  incidents: BunchingIncident[];
  isLoading: boolean;
}

const RIDE_COLORS = [
  '#2563eb', '#7c3aed', '#db2777', '#ea580c', '#ca8a04',
  '#16a34a', '#0d9488', '#4f46e5', '#e11d48', '#9333ea'
];

function AutoRecenter({ bounds, targetCenter }: { bounds: L.LatLngBoundsExpression | null, targetCenter: [number, number] | null }) {
  const map = useMap();
  React.useEffect(() => {
    if (targetCenter) {
      map.setView(targetCenter, 15, { animate: true });
    } else if (bounds) {
      try {
        map.fitBounds(bounds, { padding: [40, 40] });
      } catch (err) {
        console.error('Error fitting bounds:', err);
      }
    }
  }, [bounds, targetCenter, map]);
  return null;
}

export const MapView: React.FC<MapViewProps> = ({
  rides,
  locations,
  stops,
  gtfsRouteStops,
  incidents,
  isLoading
}) => {
  const [showSidebar, setShowSidebar] = useState(true);
  const [selectedStopCenter, setSelectedStopCenter] = useState<[number, number] | null>(null);
  const [selectedStopCode, setSelectedStopCode] = useState<number | null>(null);

  // 1. Resolve stops from either GTFS stops or fallback to SIRI stop locations
  const resolvedStops = useMemo(() => {
    const validGtfs = gtfsRouteStops.filter(
      (gs) => typeof gs.lat === 'number' && typeof gs.lon === 'number' && gs.lat !== 0 && gs.lon !== 0
    );

    if (validGtfs.length > 0) {
      return validGtfs;
    }

    const stopMap = new Map<number, GtfsStopInfo>();
    stops.forEach((s) => {
      if (
        s.siri_stop__code &&
        typeof s.gtfs_stop__lat === 'number' &&
        typeof s.gtfs_stop__lon === 'number' &&
        s.gtfs_stop__lat !== 0 &&
        s.gtfs_stop__lon !== 0
      ) {
        stopMap.set(s.siri_stop__code, {
          stopSequence: s.order,
          code: s.siri_stop__code,
          name: s.gtfs_stop__name || `תחנה ${s.siri_stop__code}`,
          city: '',
          lat: s.gtfs_stop__lat,
          lon: s.gtfs_stop__lon
        });
      }
    });

    return Array.from(stopMap.values()).sort((a, b) => a.stopSequence - b.stopSequence);
  }, [gtfsRouteStops, stops]);

  // 2. Group incidents by station stop code
  const stationIncidentCounts = useMemo(() => {
    const counts: Record<number, { count: number; incidents: BunchingIncident[]; nameHebrew: string; worstSeverity: string }> = {};

    incidents.forEach((inc) => {
      const code = inc.stopCode || 0;
      if (code) {
        if (!counts[code]) {
          counts[code] = {
            count: 0,
            incidents: [],
            nameHebrew: inc.stopNameHebrew || `תחנה ${code}`,
            worstSeverity: 'moderate'
          };
        }
        counts[code].count++;
        counts[code].incidents.push(inc);
        if (inc.severity === 'critical') {
          counts[code].worstSeverity = 'critical';
        } else if (inc.severity === 'severe' && counts[code].worstSeverity !== 'critical') {
          counts[code].worstSeverity = 'severe';
        }
      }
    });

    return counts;
  }, [incidents]);

  // 3. Trajectories and Map fitBounds calculation
  const { trajectories, mapBounds } = useMemo(() => {
    const bounds = L.latLngBounds([]);

    resolvedStops.forEach((gs) => {
      bounds.extend([gs.lat, gs.lon]);
    });

    const locsByRide: Record<number, SiriVehicleLocation[]> = {};
    locations.forEach((loc) => {
      if (typeof loc.lat === 'number' && typeof loc.lon === 'number' && loc.lat !== 0 && loc.lon !== 0) {
        bounds.extend([loc.lat, loc.lon]);
        if (!locsByRide[loc.siri_ride__id]) {
          locsByRide[loc.siri_ride__id] = [];
        }
        locsByRide[loc.siri_ride__id].push(loc);
      }
    });

    const trajectories = rides.map((ride, idx) => {
      const rideLocs = (locsByRide[ride.id] || []).sort(
        (a, b) => new Date(a.recorded_at_time).getTime() - new Date(b.recorded_at_time).getTime()
      );

      const positions: [number, number][] = rideLocs.map((l) => [l.lat, l.lon]);
      
      const segments: [number, number][][] = [];
      let currentSegment: [number, number][] = [];

      for (let i = 0; i < positions.length; i++) {
        const pt = positions[i];
        if (currentSegment.length === 0) {
          currentSegment.push(pt);
        } else {
          const prev = currentSegment[currentSegment.length - 1];
          const dLat = pt[0] - prev[0];
          const dLon = pt[1] - prev[1];
          const distApprox = Math.sqrt(dLat * dLat + dLon * dLon) * 111;

          if (distApprox > 1.2) {
            segments.push(currentSegment);
            currentSegment = [pt];
          } else {
            currentSegment.push(pt);
          }
        }
      }
      if (currentSegment.length > 0) {
        segments.push(currentSegment);
      }

      return {
        ride,
        segments,
        color: RIDE_COLORS[idx % RIDE_COLORS.length]
      };
    });

    return {
      trajectories,
      mapBounds: bounds.isValid() ? bounds : null
    };
  }, [rides, locations, resolvedStops]);

  const createHotspotIcon = (count: number, severity: string) => {
    const pulseClass = severity === 'critical' ? 'hotspot-pulse' : 'hotspot-pulse-severe';
    const styleBg = severity === 'critical' ? '#ef4444' : '#d97706';

    return L.divIcon({
      html: `
        <div style="position: relative; display: flex; align-items: center; justify-content: center; width: 44px; height: 44px;">
          <div class="${pulseClass}" style="position: absolute; width: 36px; height: 36px;"></div>
          <div style="position: relative; border-radius: 50%; width: 30px; height: 30px; background-color: ${styleBg}; border: 2px solid #ffffff; display: flex; align-items: center; justify-content: center; color: #ffffff; font-size: 11px; font-weight: 800; box-shadow: var(--shadow-lg); gap: 2px;">
            <svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" style="color: #ffffff; shrink-0: 0;"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
            <span>${count}</span>
          </div>
        </div>
      `,
      className: '',
      iconSize: [44, 44],
      iconAnchor: [22, 22]
    });
  };

  if (isLoading) {
    return (
      <div className="card" style={{ height: '540px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="w-10 h-10 border-4 border-indigo-650 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const defaultCenter: [number, number] = [32.794, 34.9895];

  const handleStopClick = (gs: GtfsStopInfo) => {
    setSelectedStopCenter([gs.lat, gs.lon]);
    setSelectedStopCode(gs.code);
  };

  return (
    <div className="card map-view-layout">
      {/* Top Header */}
      <div className="card-header">
        <div className="card-title">
          <Layers className="w-5 h-5 text-primary-color" />
          <span>Route Map & Live Bunching Hotspots</span>
          <span style={{ fontSize: '10px', backgroundColor: 'var(--bg-slate-100)', padding: '2px 8px', borderRadius: '10px', fontWeight: 'bold', border: '1px solid var(--bg-slate-200)' }}>
            {resolvedStops.length} Stations | {incidents.length} Incidents
          </span>
        </div>

        <button onClick={() => setShowSidebar(!showSidebar)} className="btn btn-secondary">
          <List className="w-4 h-4" />
          <span>{showSidebar ? 'Hide Station List' : 'Show Station List'}</span>
        </button>
      </div>

      {/* Main Map + Sidebar Container */}
      <div className="map-pane-container">
        
        {/* Left Map */}
        <div style={{ flex: '1', borderRadius: '12px', border: '1px solid var(--bg-slate-200)', overflow: 'hidden', position: 'relative', height: '520px', zIndex: '0' }}>
          <MapContainer
            center={defaultCenter}
            zoom={13}
            style={{ height: '100%', width: '100%', background: '#ffffff' }}
          >
            <TileLayer
              attribution='&copy; <a href="https://carto.com/">CARTO</a>'
              url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
            />

            <AutoRecenter bounds={mapBounds} targetCenter={selectedStopCenter} />

            {trajectories.map((traj) =>
              traj.segments.map((seg, sIdx) => (
                seg.length > 1 && (
                  <Polyline
                    key={`${traj.ride.id}-seg-${sIdx}`}
                    positions={seg}
                    pathOptions={{
                      color: traj.color,
                      weight: 3.5,
                      opacity: 0.65
                    }}
                  >
                    <Tooltip sticky>
                      <div style={{ fontFamily: 'var(--font-sans)', fontSize: '12px', color: 'var(--text-800)' }}>
                        <strong>Bus #{traj.ride.vehicle_ref || traj.ride.id}</strong>
                        <br />
                        Start: {traj.ride.scheduled_start_time.substring(11, 16)}
                      </div>
                    </Tooltip>
                  </Polyline>
                )
              ))
            )}

            {resolvedStops.map((gs) => {
              const stationData = stationIncidentCounts[gs.code];
              const hasBunching = Boolean(stationData && stationData.count > 0);

              if (!hasBunching) {
                return (
                  <CircleMarker
                    key={`stop-normal-${gs.code}-${gs.stopSequence}`}
                    center={[gs.lat, gs.lon]}
                    radius={5.5}
                    pathOptions={{
                      fillColor: '#3b82f6',
                      fillOpacity: 0.8,
                      color: '#2563eb',
                      weight: 1.5
                    }}
                  >
                    <Popup>
                      <div style={{ padding: '4px', maxWidth: '240px', fontFamily: 'var(--font-sans)', fontSize: '12px', textAlign: 'right', direction: 'rtl' }}>
                        <div style={{ fontWeight: '800', color: 'var(--text-900)', fontSize: '13px', marginBottom: '4px' }}>
                          {gs.name} <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-400)', fontSize: '10px' }}>[{gs.code}]</span>
                        </div>
                        <div style={{ color: 'var(--text-500)', fontSize: '11px' }}>
                          Sequence #{gs.stopSequence} | Status: <span style={{ color: 'var(--success)', fontWeight: 'bold' }}>Regular</span>
                        </div>
                      </div>
                    </Popup>
                  </CircleMarker>
                );
              }

              return (
                <Marker
                  key={`stop-hotspot-${gs.code}-${gs.stopSequence}`}
                  position={[gs.lat, gs.lon]}
                  icon={createHotspotIcon(stationData.count, stationData.worstSeverity)}
                >
                  <Popup>
                    <div style={{ padding: '4px', maxWidth: '240px', fontFamily: 'var(--font-sans)', fontSize: '12px', textAlign: 'right', direction: 'rtl' }}>
                      <div style={{ fontWeight: '800', color: 'var(--danger)', fontSize: '13px', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <AlertTriangle className="w-4 h-4" />
                        <span>{gs.name}</span>
                        <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-400)', fontSize: '10px' }}>[{gs.code}]</span>
                      </div>
                      <div style={{ color: 'var(--text-700)', fontSize: '11px', marginBottom: '8px' }}>
                        Sequence: <strong>#{gs.stopSequence}</strong> | Total: <strong>{stationData.count} Bunch Events</strong>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '160px', overflowY: 'auto' }}>
                        {stationData.incidents.map((inc, i) => (
                          <div key={i} style={{ backgroundColor: 'var(--bg-slate-50)', padding: '8px', border: '1px solid var(--bg-slate-200)', borderRadius: '8px', fontSize: '11px', color: 'var(--text-700)' }}>
                            <div>Lead: <strong>#{inc.leadingVehicleRef}</strong></div>
                            <div>Trail: <strong>#{inc.trailingVehicleRef}</strong></div>
                            <div style={{ color: 'var(--danger)', fontWeight: '700', marginTop: '2px' }}>
                              Actual Gap: {Math.round((inc.actualHeadwaySec / 60) * 10) / 10}m (Sched: {Math.round((inc.scheduledHeadwaySec / 60) * 10) / 10}m)
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </Popup>
                </Marker>
              );
            })}
          </MapContainer>
        </div>

        {/* Right Sidebar List */}
        {showSidebar && (
          <div className="map-sidebar" style={{ height: '520px' }}>
            <div className="sidebar-header">
              <span>Route Stops (תחנות הקו)</span>
              <span style={{ color: 'var(--text-400)', fontWeight: 'normal' }}>Click to zoom</span>
            </div>

            <div className="sidebar-list">
              {resolvedStops.map((gs) => {
                const stationData = stationIncidentCounts[gs.code];
                const hasBunching = Boolean(stationData && stationData.count > 0);
                const isSelected = selectedStopCode === gs.code;

                return (
                  <button
                    key={`side-stop-${gs.code}`}
                    onClick={() => handleStopClick(gs)}
                    className={`sidebar-btn ${isSelected ? 'sidebar-btn-active' : ''}`}
                    style={{
                      borderLeft: hasBunching ? '4px solid var(--danger)' : '1px solid var(--bg-slate-200)',
                      backgroundColor: isSelected ? 'var(--primary-light)' : hasBunching ? 'var(--danger-light)' : 'var(--bg-slate-50)'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ width: '22px', height: '22px', borderRadius: '50%', backgroundColor: 'var(--bg-slate-100)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '9px', fontWeight: 'bold' }}>
                        {gs.stopSequence}
                      </span>
                      <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '140px' }}>{gs.name}</span>
                    </div>

                    {hasBunching ? (
                      <span style={{ fontSize: '9px', fontWeight: '800', backgroundColor: 'var(--danger)', color: '#ffffff', padding: '1px 6px', borderRadius: '4px' }}>
                        {stationData.count}
                      </span>
                    ) : (
                      <CheckCircle2 className="w-4.5 h-4.5 text-success" style={{ opacity: '0.6' }} />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
