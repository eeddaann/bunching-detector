import React, { useMemo, useState } from 'react';
import { SiriRide, SiriVehicleLocation, SiriRideStop, GtfsStopInfo, BunchingIncident } from '../types/stride';
import { TrendingUp, Info, Filter, HelpCircle, ChevronDown, ChevronUp, Clock, Eye, AlertTriangle } from 'lucide-react';

interface TimelineChartProps {
  rides: SiriRide[];
  locations: SiriVehicleLocation[];
  stops: SiriRideStop[];
  gtfsRouteStops: GtfsStopInfo[];
  incidents: BunchingIncident[];
  isLoading: boolean;
}

const RIDE_COLORS = [
  '#2563eb', '#7c3aed', '#db2777', '#ea580c', '#ca8a04',
  '#16a34a', '#0d9488', '#4f46e5', '#e11d48', '#9333ea',
  '#059669', '#3b82f6', '#d97706', '#dc2626', '#0f766e'
];

export const TimelineChart: React.FC<TimelineChartProps> = ({
  rides,
  locations,
  stops,
  gtfsRouteStops,
  incidents,
  isLoading
}) => {
  const [filterBunchedOnly, setFilterBunchedOnly] = useState(false);
  const [showGuide, setShowGuide] = useState(true);
  const [hoveredRideId, setHoveredRideId] = useState<number | null>(null);
  const [hoveredIncidentId, setHoveredIncidentId] = useState<string | null>(null);
  const [pinnedIncidentId, setPinnedIncidentId] = useState<string | null>(null);

  // 1. Set of ride IDs involved in bunching
  const bunchedRideIds = useMemo(() => {
    const ids = new Set<number>();
    incidents.forEach((inc) => {
      ids.add(inc.leadingRideId);
      ids.add(inc.trailingRideId);
    });
    return ids;
  }, [incidents]);

  // 2. Max distance along the route for Y scaling
  const maxDistance = useMemo(() => {
    const vals = locations.map((l) => l.distance_from_journey_start);
    return vals.length > 0 ? Math.max(...vals, 1000) : 10000;
  }, [locations]);

  // 3. Time Window boundaries
  const timeBounds = useMemo(() => {
    let minTime = Infinity;
    let maxTime = -Infinity;

    locations.forEach((l) => {
      if (l.recorded_at_time) {
        const t = new Date(l.recorded_at_time).getTime();
        if (t < minTime) minTime = t;
        if (t > maxTime) maxTime = t;
      }
    });

    if (minTime === Infinity) {
      minTime = new Date().setHours(6, 0, 0, 0);
      maxTime = new Date().setHours(12, 0, 0, 0);
    } else {
      minTime -= 10 * 60 * 1000;
      maxTime += 10 * 60 * 1000;
    }

    return { minTime, maxTime, span: maxTime - minTime };
  }, [locations]);

  // 4. Build Trajectories based on raw GPS locations
  const trajectories = useMemo(() => {
    const locsByRide: Record<number, SiriVehicleLocation[]> = {};
    locations.forEach((loc) => {
      if (typeof loc.lat === 'number' && typeof loc.lon === 'number' && loc.lat !== 0 && loc.lon !== 0) {
        if (!locsByRide[loc.siri_ride__id]) {
          locsByRide[loc.siri_ride__id] = [];
        }
        locsByRide[loc.siri_ride__id].push(loc);
      }
    });

    const trajs: any[] = [];
    const targetRides = filterBunchedOnly
      ? rides.filter((r) => bunchedRideIds.has(r.id))
      : rides;

    targetRides.forEach((ride, idx) => {
      const rideLocs = (locsByRide[ride.id] || []).sort(
        (a, b) => new Date(a.recorded_at_time).getTime() - new Date(b.recorded_at_time).getTime()
      );

      const points = rideLocs.map((l) => ({
        time: new Date(l.recorded_at_time).getTime(),
        distance: l.distance_from_journey_start
      }));

      if (points.length < 2) return;

      trajs.push({
        ride,
        points,
        color: RIDE_COLORS[idx % RIDE_COLORS.length],
        isBunched: bunchedRideIds.has(ride.id)
      });
    });

    return trajs;
  }, [rides, locations, filterBunchedOnly, bunchedRideIds]);

  // Dimensions
  const paddingLeft = 70;
  const paddingRight = 45;
  const paddingTop = 40;
  const paddingBottom = 60;
  const width = 1000;
  const height = 500;

  const chartWidth = width - paddingLeft - paddingRight;
  const chartHeightValue = height - paddingTop - paddingBottom;

  const getX = (time: number) => {
    const ratio = (time - timeBounds.minTime) / Math.max(1, timeBounds.span);
    return paddingLeft + ratio * chartWidth;
  };

  const getY = (distMeters: number) => {
    const ratio = distMeters / Math.max(1, maxDistance);
    return paddingTop + ratio * chartHeightValue;
  };

  // Active incident memo for tooltips (defined before any early returns to avoid hook mismatch)
  const activeIncident = useMemo(() => {
    const targetId = pinnedIncidentId || hoveredIncidentId;
    if (!targetId) return null;
    return incidents.find((inc) => inc.id === targetId) || null;
  }, [pinnedIncidentId, hoveredIncidentId, incidents]);

  const activeTooltipData = useMemo(() => {
    if (!activeIncident) return null;
    const x = getX(new Date(activeIncident.startTime).getTime());
    const y = getY(activeIncident.locationStart.distanceMeters);
    return {
      x,
      y,
      isPinned: activeIncident.id === pinnedIncidentId,
      content: [
        `🚨 הקבצה קריטית בתחנה: ${activeIncident.stopNameHebrew || 'תחנה לא ידועה'}`,
        `מיקום: קילומטר ${(activeIncident.locationStart.distanceMeters / 1000).toFixed(1)}`,
        `אוטובוס מוביל: #${activeIncident.leadingVehicleRef}`,
        `אוטובוס נגרר: #${activeIncident.trailingVehicleRef}`,
        `מרווח בפועל: ${Math.round((activeIncident.actualHeadwaySec / 60) * 10) / 10} דקות`,
        `מרווח מתוכנן: ${Math.round((activeIncident.scheduledHeadwaySec / 60) * 10) / 10} דקות`,
        `שעת האירוע: ${new Date(activeIncident.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
      ]
    };
  }, [activeIncident, pinnedIncidentId]);

  if (isLoading) {
    return (
      <div className="card" style={{ height: '540px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (rides.length === 0 || locations.length === 0) {
    return (
      <div className="card" style={{ height: '540px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textRendering: 'optimizeLegibility', gap: '12px' }}>
        <Info className="w-9 h-9 text-slate-400" />
        <h3 style={{ fontSize: '14px', fontWeight: 'bold' }}>No Telemetry Data Loaded</h3>
        <p style={{ fontSize: '11px', color: 'var(--text-500)' }}>
          Select a different date or route above to load real-time coordinates.
        </p>
      </div>
    );
  }

  // Time gridticks
  const hourlyTicks = [];
  const startHour = new Date(timeBounds.minTime);
  startHour.setMinutes(0, 0, 0);
  while (startHour.getTime() < timeBounds.maxTime) {
    if (startHour.getTime() > timeBounds.minTime) {
      hourlyTicks.push({
        time: startHour.getTime(),
        label: startHour.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      });
    }
    startHour.setHours(startHour.getHours() + 1);
  }

  // Distance gridticks (every 2km)
  const distanceTicks = [];
  const kmInterval = 2000; // 2km
  for (let d = 0; d <= maxDistance; d += kmInterval) {
    distanceTicks.push(d);
  }

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Header */}
      <div className="card-header" style={{ margin: '0', paddingBottom: '12px' }}>
        <div className="card-title">
          <TrendingUp className="w-5 h-5 text-primary-color" />
          <span>Time-Space Trajectory Diagram (Timeline)</span>
          <span style={{ fontSize: '10px', backgroundColor: 'var(--bg-slate-100)', padding: '2px 8px', borderRadius: '10px', fontWeight: 'bold', border: '1px solid var(--bg-slate-200)' }}>
            {trajectories.length} Trajectories | {incidents.length} Bunch Events
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button
            onClick={() => setFilterBunchedOnly(!filterBunchedOnly)}
            className="btn"
            style={{
              backgroundColor: filterBunchedOnly ? 'var(--warning-light)' : '#ffffff',
              color: filterBunchedOnly ? 'var(--warning)' : 'var(--text-600)',
              borderColor: filterBunchedOnly ? 'var(--warning)' : 'var(--bg-slate-200)',
              padding: '6px 12px'
            }}
          >
            <Filter className="w-3.5 h-3.5" />
            {filterBunchedOnly ? 'Bunched Only' : 'All Rides'}
          </button>

          <button
            onClick={() => setShowGuide(!showGuide)}
            className="btn btn-secondary"
            style={{ padding: '6px 12px' }}
          >
            <HelpCircle className="w-4 h-4 text-primary-color" />
            <span>Guide</span>
            {showGuide ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Guide Box */}
      {showGuide && (
        <div style={{ backgroundColor: 'var(--bg-slate-50)', border: '1px solid var(--bg-slate-200)', borderRadius: '12px', padding: '16px', fontSize: '12px', color: 'var(--text-600)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ fontWeight: '800', color: 'var(--text-800)', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Info className="w-4 h-4 text-primary-color" /> Time-Space Diagram Guide
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
            <div style={{ backgroundColor: '#ffffff', padding: '12px', borderRadius: '8px', border: '1px solid var(--bg-slate-200)', boxShadow: 'var(--shadow-sm)' }}>
              <strong style={{ color: 'var(--success)', display: 'block', marginBottom: '4px' }}>1. Trajectory Slopes</strong>
              Buses moving through space over time. Steeper lines represent faster travel speeds.
            </div>
            <div style={{ backgroundColor: '#ffffff', padding: '12px', borderRadius: '8px', border: '1px solid var(--bg-slate-200)', boxShadow: 'var(--shadow-sm)' }}>
              <strong style={{ color: 'var(--danger)', display: 'block', marginBottom: '4px' }}>2. Intersecting Lines 🚨</strong>
              Bus bunching locations. Headway between trailing and leading busses converged (marked by red circles).
            </div>
            <div style={{ backgroundColor: '#ffffff', padding: '12px', borderRadius: '8px', border: '1px solid var(--bg-slate-200)', boxShadow: 'var(--shadow-sm)' }}>
              <strong style={{ color: 'var(--primary)', display: 'block', marginBottom: '4px' }}>3. Y-Axis Distance (km)</strong>
              Vertical scale indicates distance from route departure terminal. Hover over markers to see stop details.
            </div>
          </div>
        </div>
      )}

      {/* SVG Canvas Container */}
      <div style={{ overflow: 'auto', border: '1px solid var(--bg-slate-200)', borderRadius: '12px', backgroundColor: '#f8fafc', position: 'relative' }}>
        <svg
          width={width}
          height={height}
          className="select-none font-sans"
          style={{ minWidth: '850px', background: '#ffffff' }}
        >
          {/* Hour Vertical Gridlines */}
          {hourlyTicks.map((tick, idx) => {
            const x = getX(tick.time);
            return (
              <g key={`grid-x-${idx}`}>
                <line
                  x1={x}
                  y1={paddingTop}
                  x2={x}
                  y2={height - paddingBottom}
                  stroke="#e2e8f0"
                  strokeWidth="1"
                  strokeDasharray="4 4"
                />
                <text
                  x={x}
                  y={height - paddingBottom + 18}
                  fill="var(--text-700)"
                  fontSize="10"
                  fontWeight="bold"
                  textAnchor="middle"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {tick.label}
                </text>
              </g>
            );
          })}

          {/* Distance Horizontal Gridlines */}
          {distanceTicks.map((dist, idx) => {
            const y = getY(dist);
            return (
              <g key={`grid-y-${idx}`}>
                <line
                  x1={paddingLeft}
                  y1={y}
                  x2={width - paddingRight}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeWidth="0.8"
                />
                <text
                  x={paddingLeft - 12}
                  y={y + 4}
                  fill="var(--text-750)"
                  fontSize="11"
                  fontWeight="600"
                  textAnchor="end"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {(dist / 1000).toFixed(0)} km
                </text>
              </g>
            );
          })}

          {/* Trajectory Polylines (Actual locations) */}
          {trajectories.map((traj) => {
            const isHovered = hoveredRideId === traj.ride.id;
            const pointsStr = traj.points
              .map((p: any) => `${getX(p.time)},${getY(p.distance)}`)
              .join(' ');

            return (
              <g
                key={`traj-${traj.ride.id}`}
                onMouseEnter={() => setHoveredRideId(traj.ride.id)}
                onMouseLeave={() => setHoveredRideId(null)}
              >
                <polyline
                  points={pointsStr}
                  fill="none"
                  stroke={traj.color}
                  strokeWidth={isHovered ? 4.5 : traj.isBunched ? 2.5 : 1.5}
                  strokeOpacity={isHovered ? 1 : traj.isBunched ? 0.8 : 0.4}
                  style={{ transition: 'all 0.15s ease', cursor: 'pointer' }}
                />
              </g>
            );
          })}

          {/* Glowing Red Bunching Highlights */}
          {incidents.map((inc, idx) => {
            const x = getX(new Date(inc.startTime).getTime());
            const y = getY(inc.locationStart.distanceMeters);

            return (
              <g key={`inc-glow-${idx}`}>
                <circle
                  cx={x}
                  cy={y}
                  r="9"
                  fill="none"
                  stroke="#ef4444"
                  strokeWidth="2"
                  className="animate-ping"
                  opacity="0.5"
                />
                <circle
                  cx={x}
                  cy={y}
                  r="5.5"
                  fill="#ef4444"
                  stroke="#ffffff"
                  strokeWidth="1.5"
                  style={{ cursor: 'pointer', filter: 'drop-shadow(0px 2px 4px rgba(0,0,0,0.15))' }}
                  onMouseEnter={() => setHoveredIncidentId(inc.id)}
                  onMouseLeave={() => setHoveredIncidentId(null)}
                  onClick={() => setPinnedIncidentId(pinnedIncidentId === inc.id ? null : inc.id)}
                />
              </g>
            );
          })}
        </svg>

        {/* Absolute Bubble Tooltip */}
        {activeTooltipData && (
          <div
            style={{
              position: 'absolute',
              left: `${activeTooltipData.x + 15}px`,
              top: `${activeTooltipData.y - 65}px`,
              backgroundColor: '#ffffff',
              border: '1.5px solid ' + (activeTooltipData.isPinned ? 'var(--primary)' : 'var(--bg-slate-200)'),
              borderRadius: '12px',
              padding: '12px',
              boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.15), 0 8px 10px -6px rgba(0, 0, 0, 0.15)',
              zIndex: 100,
              fontSize: '11px',
              color: 'var(--text-800)',
              width: '210px',
              pointerEvents: activeTooltipData.isPinned ? 'auto' : 'none'
            }}
          >
            {activeTooltipData.isPinned && (
              <button 
                onClick={() => setPinnedIncidentId(null)}
                style={{ position: 'absolute', right: '8px', top: '6px', border: 'none', background: 'none', cursor: 'pointer', color: 'var(--text-400)', fontSize: '11px', fontWeight: 'bold' }}
              >
                ✕
              </button>
            )}
            <div dir="rtl" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {activeTooltipData.content.map((line, lIdx) => (
                <div
                  key={lIdx}
                  style={lIdx === 0 ? { fontWeight: 'bold', color: 'var(--primary)', borderBottom: '1px solid var(--bg-slate-100)', paddingBottom: '4px', marginBottom: '4px' } : {}}
                >
                  {line}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Legend Footer */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '20px', fontSize: '11px', color: 'var(--text-500)', borderTop: '1px solid var(--bg-slate-100)', paddingTop: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <div style={{ width: '12px', height: '3px', backgroundColor: 'var(--primary)' }}></div>
          <span>Regular Telemetry Path</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <div style={{ width: '12px', height: '3px', backgroundColor: '#ef4444' }}></div>
          <span>Bunched Telemetry Path</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#ef4444', border: '1.5px solid #ffffff' }}></div>
          <span>Bunching Incident Location (Click to pin/unpin bubble)</span>
        </div>
      </div>
    </div>
  );
};
