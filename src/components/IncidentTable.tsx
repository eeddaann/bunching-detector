import React, { useState } from 'react';
import { BunchingIncident } from '../types/stride';
import { MathFormula } from './MathFormula';
import { AlertCircle, Download, Search, ShieldAlert, CheckCircle, MapPin, AlertTriangle } from 'lucide-react';

interface IncidentTableProps {
  incidents: BunchingIncident[];
  onSelectIncident?: (incident: BunchingIncident) => void;
  layout?: 'table' | 'feed';
}

export const IncidentTable: React.FC<IncidentTableProps> = ({ incidents, onSelectIncident, layout = 'table' }) => {
  const [searchFilter, setSearchFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState<'all' | 'moderate' | 'severe' | 'critical'>('all');

  const filteredIncidents = incidents.filter((inc) => {
    const matchSearch =
      inc.leadingVehicleRef.toLowerCase().includes(searchFilter.toLowerCase()) ||
      inc.trailingVehicleRef.toLowerCase().includes(searchFilter.toLowerCase()) ||
      (inc.stopNameHebrew && inc.stopNameHebrew.toLowerCase().includes(searchFilter.toLowerCase())) ||
      (inc.stopCode && inc.stopCode.toString().includes(searchFilter));

    const matchSeverity = severityFilter === 'all' || inc.severity === severityFilter;
    return matchSearch && matchSeverity;
  });

  const exportCSV = () => {
    if (incidents.length === 0) return;

    const headers = [
      'Incident ID',
      'Start Time',
      'Leading Bus Ref',
      'Trailing Bus Ref',
      'Scheduled Start (Leading)',
      'Scheduled Start (Trailing)',
      'Scheduled Headway (sec)',
      'Actual Headway (sec)',
      'Headway Ratio',
      'Duration (sec)',
      'Stop Code',
      'Hebrew Station Name',
      'Severity'
    ];

    const rows = incidents.map((inc) => [
      inc.id,
      inc.startTime,
      inc.leadingVehicleRef,
      inc.trailingVehicleRef,
      inc.scheduledStartLeading,
      inc.scheduledStartTrailing,
      inc.scheduledHeadwaySec,
      inc.actualHeadwaySec,
      inc.headwayRatio.toFixed(3),
      inc.durationSec,
      inc.stopCode || '',
      `"${inc.stopNameHebrew || ''}"`,
      inc.severity
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `bunching_report_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getBadgeClass = (severity: string) => {
    switch (severity) {
      case 'critical':
        return 'bg-red-50 text-red-700 border-red-250';
      case 'severe':
        return 'bg-orange-50 text-orange-700 border-orange-255';
      case 'moderate':
      default:
        return 'bg-yellow-50 text-yellow-800 border-yellow-250';
    }
  };

  // 1. Sidebar Feed Layout
  if (layout === 'feed') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col h-[540px]">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3 shrink-0">
          <div className="flex items-center gap-1.5">
            <ShieldAlert className="w-4.5 h-4.5 text-indigo-650" />
            <h3 className="text-xs font-bold text-slate-800">Incident Feed</h3>
          </div>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-mono font-bold">
            {filteredIncidents.length} Events
          </span>
        </div>

        {/* Search Filter inside feed */}
        <div className="relative mb-3 shrink-0">
          <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search Hebrew stops..."
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            className="w-full bg-slate-50 text-xs text-slate-700 pl-8 pr-3 py-1.5 rounded-xl border border-slate-250 focus:outline-none focus:border-indigo-500 font-semibold"
            dir="auto"
          />
        </div>

        {/* Scrollable feed list */}
        <div className="flex-1 overflow-y-auto pr-1 space-y-2.5">
          {filteredIncidents.length === 0 ? (
            <div className="py-12 text-center text-slate-400 text-xs flex flex-col items-center justify-center gap-1.5 h-full">
              <CheckCircle className="w-7 h-7 text-emerald-500/60" />
              <p className="font-bold text-slate-700">No active incidents</p>
              <p className="text-[10px] text-slate-500">Service is regular.</p>
            </div>
          ) : (
            filteredIncidents.map((inc) => (
              <div
                key={inc.id}
                onClick={() => onSelectIncident && onSelectIncident(inc)}
                className="bg-slate-50 hover:bg-slate-100/70 border border-slate-200 rounded-xl p-3 transition cursor-pointer text-xs space-y-2 relative overflow-hidden"
              >
                {/* Top Badge & Time */}
                <div className="flex justify-between items-center">
                  <span className={`px-2 py-0.5 rounded-md text-[9px] uppercase font-extrabold border ${getBadgeClass(inc.severity)}`}>
                    {inc.severity}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">
                    {new Date(inc.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>

                {/* Busses detail */}
                <div>
                  <div className="font-bold text-slate-800 flex items-center gap-1.5">
                    <span className="text-blue-600">Bus #{inc.leadingVehicleRef}</span>
                    <span className="text-slate-400">⇄</span>
                    <span className="text-purple-650">Bus #{inc.trailingVehicleRef}</span>
                  </div>
                  <div className="text-[10px] text-rose-600 font-bold font-mono mt-0.5">
                    Headway: {Math.round((inc.actualHeadwaySec / 60) * 10) / 10} min (ratio {(inc.headwayRatio * 100).toFixed(0)}%)
                  </div>
                </div>

                {/* Hebrew station Name */}
                {inc.stopNameHebrew && (
                  <div className="flex items-center gap-1 text-[11px] text-slate-600 font-sans border-t border-slate-200/50 pt-1.5 dir-rtl text-right" dir="rtl">
                    <MapPin className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    <span className="truncate">{inc.stopNameHebrew}</span>
                    <span className="text-[9px] font-mono text-slate-400 shrink-0">[{inc.stopCode}]</span>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // 2. Default Wide Table Layout
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Header & Filters */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '16px', borderBottom: '1px solid var(--bg-slate-100)', paddingBottom: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '38px', height: '38px', borderRadius: '10px', backgroundColor: 'var(--danger-light)' }}>
            <ShieldAlert className="w-5 h-5 text-danger-color" />
          </div>
          <div>
            <h2 style={{ fontSize: '15px', fontWeight: '800', color: 'var(--text-900)' }}>Detected Bunching Incidents Log</h2>
            <span style={{ fontSize: '10px', color: 'var(--text-400)', fontWeight: '600' }}>
              Real-time schedule headway deviations database
            </span>
          </div>
          <span style={{ fontSize: '11px', padding: '3px 10px', borderRadius: '12px', backgroundColor: 'var(--bg-slate-100)', color: 'var(--text-600)', border: '1px solid var(--bg-slate-200)', fontWeight: 'bold', fontFamily: 'var(--font-mono)' }}>
            {filteredIncidents.length} of {incidents.length} Events
          </span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px' }}>
          {/* Stop Search */}
          <div className="relative" style={{ position: 'relative' }}>
            <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
            <input
              type="text"
              placeholder="חפש תחנה בעברית..."
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              className="form-input"
              style={{
                backgroundColor: 'var(--bg-slate-50)',
                fontSize: '12px',
                color: 'var(--text-800)',
                paddingLeft: '36px',
                paddingRight: '12px',
                paddingTop: '10px',
                paddingBottom: '10px',
                borderRadius: '12px',
                border: '1px solid var(--bg-slate-200)',
                width: '240px',
                fontWeight: '700',
                transition: 'all 0.2s'
              }}
              dir="auto"
            />
          </div>

          {/* Severity Dropdown */}
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as any)}
            className="form-select"
            style={{
              backgroundColor: 'var(--bg-slate-50)',
              fontSize: '12px',
              color: 'var(--text-750)',
              padding: '10px 32px 10px 16px',
              borderRadius: '12px',
              border: '1px solid var(--bg-slate-200)',
              fontWeight: '700',
              cursor: 'pointer',
              minWidth: '150px'
            }}
          >
            <option value="all">All Severities</option>
            <option value="critical">Critical Only</option>
            <option value="severe">Severe Only</option>
            <option value="moderate">Moderate Only</option>
          </select>

          {/* Export Button */}
          <button
            onClick={exportCSV}
            disabled={incidents.length === 0}
            className="btn btn-primary"
            style={{
              fontSize: '12px',
              fontWeight: '800',
              padding: '10px 20px',
              borderRadius: '12px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              opacity: incidents.length === 0 ? 0.5 : 1,
              cursor: incidents.length === 0 ? 'not-allowed' : 'pointer',
              boxShadow: 'var(--shadow-sm)'
            }}
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Table */}
      {filteredIncidents.length === 0 ? (
        <div style={{ padding: '60px 0', textAlign: 'center', color: 'var(--text-400)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px' }}>
          <CheckCircle className="w-10 h-10 text-success-color" style={{ opacity: 0.6 }} />
          <h3 style={{ fontSize: '14px', fontWeight: 'bold', color: 'var(--text-800)' }}>No matching incidents found</h3>
          <p style={{ fontSize: '11px', color: 'var(--text-500)' }}>
            All headways are regular for this selected time query.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto border border-slate-200 rounded-xl" style={{ overflowX: 'auto', border: '1px solid var(--bg-slate-200)', borderRadius: '12px' }}>
          <table className="w-full text-left text-xs" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
            <thead className="bg-slate-50 text-slate-500 font-bold uppercase text-[10px] tracking-wider border-b border-slate-200" style={{ backgroundColor: 'var(--bg-slate-50)', borderBottom: '1px solid var(--bg-slate-250)' }}>
              <tr>
                <th style={{ padding: '14px 16px', color: 'var(--text-600)', fontWeight: 'bold', textTransform: 'uppercase', fontSize: '10px', letterSpacing: '0.05em' }}>Time</th>
                <th style={{ padding: '14px 16px', color: 'var(--text-600)', fontWeight: 'bold', textTransform: 'uppercase', fontSize: '10px', letterSpacing: '0.05em' }}>Leading Bus</th>
                <th style={{ padding: '14px 16px', color: 'var(--text-600)', fontWeight: 'bold', textTransform: 'uppercase', fontSize: '10px', letterSpacing: '0.05em' }}>Trailing Bus</th>
                <th style={{ padding: '14px 16px', color: 'var(--text-600)', fontWeight: 'bold', textTransform: 'uppercase', fontSize: '10px', letterSpacing: '0.05em' }}>Sched Headway</th>
                <th style={{ padding: '14px 16px', color: 'var(--text-600)', fontWeight: 'bold', textTransform: 'uppercase', fontSize: '10px', letterSpacing: '0.05em' }}>Actual Headway</th>
                <th style={{ padding: '14px 16px', color: 'var(--text-600)', fontWeight: 'bold', textTransform: 'uppercase', fontSize: '10px', letterSpacing: '0.05em' }}>Ratio (Rh)</th>
                <th style={{ padding: '14px 16px', color: 'var(--text-600)', fontWeight: 'bold', textTransform: 'uppercase', fontSize: '10px', letterSpacing: '0.05em' }}>Duration</th>
                <th style={{ padding: '14px 16px', color: 'var(--text-600)', fontWeight: 'bold', textTransform: 'uppercase', fontSize: '10px', letterSpacing: '0.05em', textAlign: 'right' }}>Hebrew Station Name</th>
                <th style={{ padding: '14px 16px', color: 'var(--text-600)', fontWeight: 'bold', textTransform: 'uppercase', fontSize: '10px', letterSpacing: '0.05em', textAlign: 'right' }}>Severity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono" style={{ fontFamily: 'var(--font-mono)' }}>
              {filteredIncidents.map((inc) => (
                <tr
                  key={inc.id}
                  onClick={() => onSelectIncident && onSelectIncident(inc)}
                  className="hover:bg-slate-50/70 transition cursor-pointer"
                  style={{ borderBottom: '1px solid var(--bg-slate-100)', transition: 'background-color 0.2s' }}
                >
                  <td style={{ padding: '14px 16px', color: 'var(--text-600)', whiteSpace: 'nowrap' }}>
                    {new Date(inc.startTime).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit'
                    })}
                  </td>
                  <td style={{ padding: '14px 16px', color: 'var(--primary)', fontWeight: 'bold' }}>
                    #{inc.leadingVehicleRef}
                  </td>
                  <td style={{ padding: '14px 16px', color: 'var(--danger)', fontWeight: 'bold' }}>
                    #{inc.trailingVehicleRef}
                  </td>
                  <td style={{ padding: '14px 16px', color: 'var(--text-500)' }}>
                    {Math.round((inc.scheduledHeadwaySec / 60) * 10) / 10} min
                  </td>
                  <td style={{ padding: '14px 16px', color: 'var(--danger-color)', fontWeight: '800' }}>
                    {Math.round((inc.actualHeadwaySec / 60) * 10) / 10} min
                  </td>
                  <td style={{ padding: '14px 16px', color: 'var(--warning)', fontWeight: 'bold' }}>
                    {(inc.headwayRatio * 100).toFixed(0)}%
                  </td>
                  <td style={{ padding: '14px 16px', color: 'var(--text-600)' }}>
                    {Math.round(inc.durationSec / 60)} min
                  </td>
                  <td style={{ padding: '14px 16px', textAlign: 'right', fontFamily: 'var(--font-sans)', direction: 'rtl', fontWeight: 'bold', color: 'var(--text-800)', maxWidth: '280px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} dir="rtl">
                    {inc.stopNameHebrew ? (
                      <span className="inline-flex items-center gap-1.5" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <MapPin className="w-3.5 h-3.5 text-primary-color" style={{ flexShrink: 0 }} />
                        <span>{inc.stopNameHebrew}</span>
                        {inc.stopCode && (
                          <span style={{ fontSize: '10px', color: 'var(--text-400)', fontFamily: 'var(--font-mono)', backgroundColor: 'var(--bg-slate-100)', padding: '2px 6px', borderRadius: '4px', border: '1px solid var(--bg-slate-200)' }}>
                            [{inc.stopCode}]
                          </span>
                        )}
                      </span>
                    ) : (
                      <span style={{ color: 'var(--text-500)', fontFamily: 'var(--font-mono)', direction: 'ltr' }}>
                        Km {(inc.locationStart.distanceMeters / 1000).toFixed(1)}
                      </span>
                    )}
                  </td>
                  <td style={{ padding: '14px 16px', textAlign: 'right' }}>
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-md text-[10px] uppercase font-bold border ${getBadgeClass(
                        inc.severity
                      )}`}
                      style={{ padding: '2px 8px', borderRadius: '6px', fontSize: '9px', fontWeight: '800', letterSpacing: '0.05em' }}
                    >
                      {inc.severity}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
