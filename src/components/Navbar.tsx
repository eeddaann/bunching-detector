import React, { useState } from 'react';
import { Bus, Calendar, Sliders, Search, RefreshCw, Layers, ShieldAlert, Settings, ChevronDown, ChevronUp } from 'lucide-react';
import { BunchingConfig, GtfsRoute } from '../types/stride';
import { MathFormula } from './MathFormula';

interface PresetRoute {
  name: string;
  lineName: string;
  routeId: number;
  lineRef: number;
  operatorRef: number;
  agencyName: string;
  description: string;
  recommendedWindow: 'morning' | 'afternoon' | 'fullday';
}

const PRESET_ROUTES: PresetRoute[] = [
  {
    name: 'Haifa Line 17 (Students Peak)',
    lineName: '17',
    routeId: 629,
    lineRef: 3639,
    operatorRef: 3,
    agencyName: 'Egged (אגד)',
    description: 'Hof HaKarmel Central Station ⇄ Technion Campus',
    recommendedWindow: 'fullday'
  },
  {
    name: 'Tel Aviv Line 5 (High Frequency)',
    lineName: '5',
    routeId: 2108,
    lineRef: 3524,
    operatorRef: 5,
    agencyName: 'Dan (דן)',
    description: 'Tel Aviv Central Station ⇄ Pinkas Corridor',
    recommendedWindow: 'morning'
  },
  {
    name: 'Jerusalem Line 68 (Campus Express)',
    lineName: '68',
    routeId: 3501,
    lineRef: 4205,
    operatorRef: 3,
    agencyName: 'Egged (אגד)',
    description: 'Mount Scopus ⇄ Givat Ram Campus',
    recommendedWindow: 'fullday'
  },
  {
    name: 'Tel Aviv Line 1 (Metro Trunk)',
    lineName: '1',
    routeId: 2162,
    lineRef: 3525,
    operatorRef: 5,
    agencyName: 'Dan (דן)',
    description: 'Bat Yam ⇄ Petah Tikva via Red Line path',
    recommendedWindow: 'afternoon'
  },
  {
    name: 'Haifa Line 19 (Technion Express)',
    lineName: '19',
    routeId: 631,
    lineRef: 3641,
    operatorRef: 3,
    agencyName: 'Egged (אגד)',
    description: 'Bat Galim ⇄ Technion Campus',
    recommendedWindow: 'morning'
  }
];

interface NavbarProps {
  routeId: number;
  lineRef: number;
  operatorRef: number;
  gtfsRoute: GtfsRoute | null;
  dateStr: string;
  timeWindow: 'morning' | 'afternoon' | 'evening' | 'fullday';
  config: BunchingConfig;
  isLoading: boolean;
  onSelectRoute: (routeId: number, lineRef: number, operatorRef: number) => void;
  onDateChange: (date: string) => void;
  onTimeWindowChange: (window: 'morning' | 'afternoon' | 'evening' | 'fullday') => void;
  onConfigChange: (config: BunchingConfig) => void;
  onRefresh: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  routeId,
  lineRef,
  operatorRef,
  gtfsRoute,
  dateStr,
  timeWindow,
  config,
  isLoading,
  onSelectRoute,
  onDateChange,
  onTimeWindowChange,
  onConfigChange,
  onRefresh
}) => {
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [inputRouteId, setInputRouteId] = useState(routeId.toString());
  const [inputLineRef, setInputLineRef] = useState(lineRef.toString());
  const [inputOperatorRef, setInputOperatorRef] = useState(operatorRef.toString());

  const currentPresetIdx = PRESET_ROUTES.findIndex(
    (p) => p.routeId === routeId && p.lineRef === lineRef && p.operatorRef === operatorRef
  );

  const handleRouteSearch = (e: React.FormEvent) => {
    e.preventDefault();
    onSelectRoute(
      parseInt(inputRouteId) || 629,
      parseInt(inputLineRef) || 3639,
      parseInt(inputOperatorRef) || 3
    );
  };

  const handlePresetSelect = (idx: number) => {
    const preset = PRESET_ROUTES[idx];
    if (preset) {
      setInputRouteId(preset.routeId.toString());
      setInputLineRef(preset.lineRef.toString());
      setInputOperatorRef(preset.operatorRef.toString());
      onSelectRoute(preset.routeId, preset.lineRef, preset.operatorRef);
      onTimeWindowChange(preset.recommendedWindow);
    }
  };

  return (
    <header className="brand-navbar">
      <div className="brand-container">
        
        {/* Brand Bar Row */}
        <div className="brand-row">
          <div className="brand-info">
            <div className="brand-icon">
              <Bus className="w-6 h-6" />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h1 className="brand-title">Open Bus Bunching Detector</h1>
                <span style={{ fontSize: '9px', fontWeight: '800', backgroundColor: 'var(--bg-slate-100)', color: 'var(--text-500)', padding: '2px 8px', borderRadius: '10px', border: '1px solid var(--bg-slate-200)' }}>
                  TCRP-100 RELIABILITY
                </span>
              </div>
              <p className="brand-subtitle">Stride API Real-time Telemetry Dashboard</p>
            </div>
          </div>

          {/* Quick presets and modal configs */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <button onClick={() => setShowConfigModal(true)} className="btn btn-secondary">
              <Settings className="w-4 h-4" />
              <span>Bunching Settings</span>
            </button>

            <button
              onClick={onRefresh}
              disabled={isLoading}
              className="btn btn-primary"
              title="Refresh Telemetry Logs"
              style={{ width: '40px', padding: '0', height: '38px' }}
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Spacious Dashboard Control panel card */}
        <div className="controls-panel">
          <div className="controls-grid">
            
            {/* Friendly Selector */}
            <div className="form-group">
              <label className="form-label">Select Bus Line</label>
              <select
                value={currentPresetIdx !== -1 ? currentPresetIdx : ''}
                onChange={(e) => {
                  if (e.target.value !== '') {
                    handlePresetSelect(parseInt(e.target.value));
                  }
                }}
                className="form-select"
              >
                <option value="" disabled>Select a route...</option>
                {PRESET_ROUTES.map((p, idx) => (
                  <option key={idx} value={idx}>
                    {p.agencyName} - Line {p.lineName} ({p.name})
                  </option>
                ))}
                <option value="">Custom SIRI IDs...</option>
              </select>
            </div>

            {/* Date Input */}
            <div className="form-group">
              <label className="form-label">Query Date</label>
              <div className="form-input" style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 12px' }}>
                <Calendar className="w-4 h-4 text-slate-400" />
                <input
                  type="date"
                  value={dateStr}
                  onChange={(e) => onDateChange(e.target.value)}
                  className="form-input"
                  style={{ border: 'none', padding: '0', boxShadow: 'none', background: 'transparent', width: '100%' }}
                />
              </div>
            </div>

            {/* Time Window Select */}
            <div className="form-group">
              <label className="form-label">Time Range</label>
              <div style={{ display: 'flex', backgroundColor: 'var(--bg-slate-200)', padding: '3px', borderRadius: '10px', gap: '4px' }}>
                {(['morning', 'afternoon', 'evening', 'fullday'] as const).map((win) => (
                  <button
                    key={win}
                    onClick={() => onTimeWindowChange(win)}
                    style={{
                      flex: 1,
                      border: 'none',
                      borderRadius: '6px',
                      padding: '5px 8px',
                      fontSize: '11px',
                      fontWeight: '700',
                      cursor: 'pointer',
                      transition: 'all 0.2s',
                      backgroundColor: timeWindow === win ? '#ffffff' : 'transparent',
                      color: timeWindow === win ? 'var(--text-900)' : 'var(--text-500)',
                      boxShadow: timeWindow === win ? 'var(--shadow-sm)' : 'none'
                    }}
                  >
                    {win === 'fullday' ? 'Full' : win}
                  </button>
                ))}
              </div>
            </div>

            {/* Advanced Trigger */}
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setShowAdvanced(!showAdvanced)}
                style={{ background: 'transparent', border: 'none', color: 'var(--primary)', fontWeight: '700', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}
              >
                <span>{showAdvanced ? 'Hide Advanced IDs' : 'Custom Route IDs'}</span>
                {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
            </div>

          </div>

          {/* Advanced Search Form Drawer */}
          {showAdvanced && (
            <form onSubmit={handleRouteSearch} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '16px', paddingTop: '16px', borderTop: '1px solid var(--bg-slate-200)' }}>
              <div className="form-group">
                <label className="form-label" style={{ fontSize: '10px' }}>siri_route_id</label>
                <input
                  type="number"
                  value={inputRouteId}
                  onChange={(e) => setInputRouteId(e.target.value)}
                  className="form-input"
                  placeholder="629"
                />
              </div>

              <div className="form-group">
                <label className="form-label" style={{ fontSize: '10px' }}>line_ref</label>
                <input
                  type="number"
                  value={inputLineRef}
                  onChange={(e) => setInputLineRef(e.target.value)}
                  className="form-input"
                  placeholder="3639"
                />
              </div>

              <div className="form-group">
                <label className="form-label" style={{ fontSize: '10px' }}>operator_ref</label>
                <input
                  type="number"
                  value={inputOperatorRef}
                  onChange={(e) => setInputOperatorRef(e.target.value)}
                  className="form-input"
                  placeholder="3"
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'end' }}>
                <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
                  <Search className="w-4 h-4" />
                  <span>Query Route</span>
                </button>
              </div>
            </form>
          )}

          {/* Active Route banner */}
          {gtfsRoute && (
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px', fontSize: '12px', color: 'var(--text-500)', borderTop: '1px solid var(--bg-slate-100)', paddingTop: '12px' }}>
              <span style={{ backgroundColor: 'var(--primary-light)', color: 'var(--primary)', padding: '2px 8px', borderRadius: '4px', fontWeight: '700', fontFamily: 'var(--font-mono)' }}>
                Line {gtfsRoute.route_short_name}
              </span>
              <span style={{ fontWeight: '700', color: 'var(--text-800)' }}>{gtfsRoute.route_long_name}</span>
              <span>• Agency: {gtfsRoute.agency_name}</span>
            </div>
          )}
        </div>

      </div>

      {/* Config Parameter Settings Modal */}
      {showConfigModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="card-header" style={{ margin: '0', paddingBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ShieldAlert className="w-5 h-5 text-primary" />
                <h3 style={{ fontSize: '16px', fontWeight: '800', color: 'var(--text-900)' }}>Bunching Configuration</h3>
              </div>
              <button
                onClick={() => setShowConfigModal(false)}
                style={{ background: 'transparent', border: 'none', fontSize: '20px', cursor: 'pointer', color: 'var(--text-400)' }}
              >
                &times;
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div className="form-group">
                <label className="form-label">Bunching Mode</label>
                <select
                  value={config.mode}
                  onChange={(e) => onConfigChange({ ...config, mode: e.target.value as any })}
                  className="form-select"
                >
                  <option value="ratio">Scheduled Ratio (TCRP standard)</option>
                  <option value="time">Absolute Headway (seconds)</option>
                  <option value="both">Both Criteria (Logical OR)</option>
                </select>
              </div>

              {config.mode !== 'time' && (
                <div className="form-group">
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}>
                    <label className="form-label">Scheduled Ratio Threshold</label>
                    <span style={{ fontFamily: 'var(--font-mono)', fontWeight: '700', color: 'var(--primary)' }}>{(config.ratioThreshold * 100).toFixed(0)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0.1"
                    max="0.8"
                    step="0.05"
                    value={config.ratioThreshold}
                    onChange={(e) => onConfigChange({ ...config, ratioThreshold: parseFloat(e.target.value) })}
                    style={{ cursor: 'pointer', accentColor: 'var(--primary)' }}
                  />
                  <p style={{ fontSize: '10px', color: 'var(--text-500)' }}>
                    Trigger bunching when actual headway is below this percentage of scheduled headway. TCRP recommends 50%.
                  </p>
                </div>
              )}

              {config.mode !== 'ratio' && (
                <div className="form-group">
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}>
                    <label className="form-label">Absolute Time Threshold</label>
                    <span style={{ fontFamily: 'var(--font-mono)', fontWeight: '700', color: 'var(--primary)' }}>{config.absoluteTimeThresholdSec} sec</span>
                  </div>
                  <input
                    type="range"
                    min="30"
                    max="600"
                    step="10"
                    value={config.absoluteTimeThresholdSec}
                    onChange={(e) => onConfigChange({ ...config, absoluteTimeThresholdSec: parseInt(e.target.value) })}
                    style={{ cursor: 'pointer', accentColor: 'var(--primary)' }}
                  />
                  <p style={{ fontSize: '10px', color: 'var(--text-500)' }}>
                    Trigger bunching when headway drops below this absolute value (e.g. 120s = 2 minutes).
                  </p>
                </div>
              )}

              <div className="form-group">
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}>
                  <label className="form-label">Min Duration Threshold</label>
                  <span style={{ fontFamily: 'var(--font-mono)', fontWeight: '700', color: 'var(--primary)' }}>{config.minDurationSec} sec</span>
                </div>
                <input
                  type="range"
                  min="10"
                  max="300"
                  step="5"
                  value={config.minDurationSec}
                  onChange={(e) => onConfigChange({ ...config, minDurationSec: parseInt(e.target.value) })}
                  style={{ cursor: 'pointer', accentColor: 'var(--primary)' }}
                />
                <p style={{ fontSize: '10px', color: 'var(--text-500)' }}>
                  Minimum continuous duration the bunching condition must persist to register as an incident.
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid var(--bg-slate-100)', paddingTop: '16px' }}>
              <button onClick={() => setShowConfigModal(false)} className="btn btn-primary">
                Apply Parameters
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
