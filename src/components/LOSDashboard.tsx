import React from 'react';
import { TCRPMetrics } from '../types/stride';
import { MathFormula } from './MathFormula';
import { Award, AlertTriangle, Clock, Radio, TrendingUp, ShieldCheck } from 'lucide-react';

interface LOSDashboardProps {
  metrics: TCRPMetrics;
}

export const LOSDashboard: React.FC<LOSDashboardProps> = ({ metrics }) => {
  const getGradeClass = (grade: string) => {
    switch (grade) {
      case 'A': return 'grade-a';
      case 'B': return 'grade-b';
      case 'C': return 'grade-c';
      case 'D': return 'grade-d';
      case 'E': return 'grade-e';
      case 'F':
      default:
        return 'grade-f';
    }
  };

  const getAccentColor = (grade: string) => {
    switch (grade) {
      case 'A': case 'B': return 'text-success-color';
      case 'C': case 'D': return 'text-primary-color';
      case 'E': case 'F': default: return 'text-danger-color';
    }
  };

  const getProgressColor = (grade: string) => {
    switch (grade) {
      case 'A': case 'B': return 'var(--success)';
      case 'C': case 'D': return 'var(--warning)';
      case 'E': case 'F': default: return 'var(--danger)';
    }
  };

  const gradeClass = getGradeClass(metrics.losGrade);
  const accentColor = getAccentColor(metrics.losGrade);
  const progressBg = getProgressColor(metrics.losGrade);

  // Compute standard disruption index
  const disruptionIndex = Math.min(100, Math.round((metrics.bunchedVehicleMinutes / Math.max(1, metrics.totalRides * 8)) * 100));

  return (
    <div className="los-grid">
      
      {/* TCRP 100 Level of Service Card */}
      <div className="card los-card" style={{ borderLeftColor: progressBg }}>
        <div className="los-card-title flex items-center justify-between" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <span className="flex items-center gap-1.5" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Award className={`w-4 h-4 ${accentColor}`} /> TCRP 100 LOS
          </span>
          <span style={{ fontSize: '10px', backgroundColor: 'var(--bg-slate-100)', padding: '2px 6px', borderRadius: '4px', fontFamily: 'var(--font-mono)' }}>
            c_vh = {metrics.c_vh}
          </span>
        </div>

        <div className="grade-badge-container" style={{ display: 'flex', alignItems: 'center', gap: '16px', margin: '12px 0' }}>
          <div className={`grade-badge ${gradeClass}`}>
            {metrics.losGrade}
          </div>
          <div>
            <h3 style={{ fontSize: '18px', fontWeight: '800', color: 'var(--text-900)' }}>Grade {metrics.losGrade}</h3>
            <span style={{ fontSize: '10px', color: 'var(--text-500)', fontWeight: '700' }}>
              {metrics.losGrade === 'A' || metrics.losGrade === 'B' ? 'Regular Service' : 'Irregular Service'}
            </span>
          </div>
        </div>

        <p className="los-card-desc" style={{ fontSize: '11px', color: 'var(--text-500)', marginTop: '8px' }}>
          {metrics.losDescription}
        </p>
      </div>

      {/* Incidents & Bunched Minutes Card */}
      <div className="card los-card" style={{ borderLeftColor: 'var(--warning)' }}>
        <div className="los-card-title flex items-center justify-between" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <span className="flex items-center gap-1.5" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <AlertTriangle className="w-4 h-4 text-warning" /> Bunching Impact
          </span>
        </div>

        <div style={{ margin: '12px 0' }}>
          <div className="los-card-value">{metrics.totalIncidentsCount} Events</div>
          <span style={{ fontSize: '11px', color: 'var(--text-500)', fontWeight: '600' }}>
            {metrics.bunchedVehicleMinutes} vehicle-minutes bunched
          </span>
        </div>

        <div style={{ marginTop: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: 'var(--text-500)', fontWeight: '700' }}>
            <span>Route Disruption Index</span>
            <span>{disruptionIndex}%</span>
          </div>
          <div className="progress-bar-bg">
            <div
              className="progress-bar-fill"
              style={{
                width: `${disruptionIndex}%`,
                backgroundColor: disruptionIndex > 50 ? 'var(--danger)' : disruptionIndex > 25 ? 'var(--warning)' : 'var(--success)'
              }}
            />
          </div>
        </div>
      </div>

      {/* Headways Comparison Card */}
      <div className="card los-card" style={{ borderLeftColor: 'var(--primary)' }}>
        <div className="los-card-title" style={{ marginBottom: '12px' }}>
          <span className="flex items-center gap-1.5" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Clock className="w-4 h-4 text-primary" /> Headway Gap
          </span>
        </div>

        <div style={{ margin: '12px 0' }}>
          <div className="los-card-value" style={{ fontSize: '20px' }}>
            {metrics.meanActualHeadwayMin.toFixed(1)}m <span style={{ fontSize: '11px', color: 'var(--text-500)', fontWeight: 'normal' }}>vs {metrics.meanScheduledHeadwayMin.toFixed(1)}m</span>
          </div>
          <span style={{ fontSize: '11px', color: 'var(--text-500)', fontWeight: '600' }}>
            Actual vs Scheduled Mean
          </span>
        </div>

        <p className="los-card-desc" style={{ fontSize: '11px', color: 'var(--text-500)' }}>
          Standard deviation of actual gap is {metrics.stdDevActualHeadwayMin.toFixed(1)} minutes.
        </p>
      </div>

      {/* Sampling Volume Card */}
      <div className="card los-card" style={{ borderLeftColor: 'var(--success)' }}>
        <div className="los-card-title" style={{ marginBottom: '12px' }}>
          <span className="flex items-center gap-1.5" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Radio className="w-4 h-4 text-success" /> Data Density
          </span>
        </div>

        <div style={{ margin: '12px 0' }}>
          <div className="los-card-value" style={{ fontSize: '20px' }}>
            {metrics.totalPositions} Pins
            {metrics.gpsCoveragePercent !== undefined && (
              <span style={{ fontSize: '11px', color: metrics.gpsCoveragePercent > 80 ? 'var(--success)' : 'var(--danger)', fontWeight: 'bold', marginLeft: '6px' }}>
                ({metrics.gpsCoveragePercent}% coverage)
              </span>
            )}
          </div>
          <span style={{ fontSize: '11px', color: 'var(--text-500)', fontWeight: '600' }}>
            Across {metrics.totalRides} active bus journeys
          </span>
        </div>

        <div style={{ fontSize: '11px', color: 'var(--text-600)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <div>
            GPS Coverage: <strong>{metrics.gpsCoveragePercent}%</strong> | Average Gap: <strong>{metrics.averageSignalGapSec || 15}s</strong>
          </div>
          <div style={{ fontSize: '10px', color: 'var(--text-500)', borderTop: '1px solid var(--bg-slate-100)', paddingTop: '6px', marginTop: '4px' }}>
            {metrics.gpsSignalDropouts !== undefined && metrics.gpsSignalDropouts > 0 ? (
              <span>
                Detected <strong>{metrics.gpsSignalDropouts} dropouts</strong> (GPS gaps &gt; {Math.max(120, Math.round((metrics.averageSignalGapSec || 15) * 5))}s).
              </span>
            ) : (
              <span>No major GPS dropouts detected (gaps &gt; {Math.max(120, Math.round((metrics.averageSignalGapSec || 15) * 5))}s).</span>
            )}
          </div>
        </div>
      </div>

    </div>
  );
};
