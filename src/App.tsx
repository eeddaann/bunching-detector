import React, { useState, useEffect, useCallback } from 'react';
import { Navbar } from './components/Navbar';
import { LOSDashboard } from './components/LOSDashboard';
import { TimelineChart } from './components/TimelineChart';
import { MapView } from './components/MapView';
import { IncidentTable } from './components/IncidentTable';
import { MathFormula } from './components/MathFormula';
import {
  fetchSiriRoute,
  fetchGtfsRoute,
  fetchGtfsStopsForRoute,
  fetchStopDetailsBatch,
  fetchSiriRides,
  fetchVehicleLocationsForRides,
  fetchRideStopsForRides
} from './services/strideApi';
import { calculateBunchingAndMetrics } from './utils/bunchingDetector';
import {
  SiriRoute,
  GtfsRoute,
  GtfsStopInfo,
  SiriRide,
  SiriVehicleLocation,
  SiriRideStop,
  BunchingConfig,
  BunchingIncident,
  TCRPMetrics
} from './types/stride';
import { AlertCircle, BookOpen, ExternalLink, BarChart2 } from 'lucide-react';

export function App() {
  const [routeId, setRouteId] = useState<number>(629);
  const [lineRef, setLineRef] = useState<number>(3639);
  const [operatorRef, setOperatorRef] = useState<number>(3);
  const [gtfsRoute, setGtfsRoute] = useState<GtfsRoute | null>(null);
  const [gtfsRouteStops, setGtfsRouteStops] = useState<GtfsStopInfo[]>([]);

  const [dateStr, setDateStr] = useState<string>(() => {
    const today = new Date();
    return today.toISOString().split('T')[0];
  });

  const [timeWindow, setTimeWindow] = useState<'morning' | 'afternoon' | 'evening' | 'fullday'>('morning');

  const [config, setConfig] = useState<BunchingConfig>({
    ratioThreshold: 0.5,
    absoluteTimeThresholdSec: 120,
    minDurationSec: 30,
    mode: 'ratio'
  });

  // Data State
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [rides, setRides] = useState<SiriRide[]>([]);
  const [locations, setLocations] = useState<SiriVehicleLocation[]>([]);
  const [stops, setStops] = useState<SiriRideStop[]>([]);

  // Computed metrics
  const [analysis, setAnalysis] = useState<{
    incidents: BunchingIncident[];
    metrics: TCRPMetrics;
  }>({
    incidents: [],
    metrics: {
      totalRides: 0,
      totalPositions: 0,
      meanScheduledHeadwayMin: 0,
      meanActualHeadwayMin: 0,
      stdDevActualHeadwayMin: 0,
      c_vh: 0,
      losGrade: 'A',
      losDescription: 'No Data Loaded',
      totalIncidentsCount: 0,
      bunchedVehicleMinutes: 0,
      averageHeadwayGapSec: 0
    }
  });

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);

    try {
      const [gRoute, gStops] = await Promise.all([
        fetchGtfsRoute(lineRef, operatorRef, dateStr),
        fetchGtfsStopsForRoute(lineRef, operatorRef, dateStr)
      ]);
      setGtfsRoute(gRoute);

      let startHour = 6;
      let endHour = 12;
      if (timeWindow === 'afternoon') {
        startHour = 12;
        endHour = 18;
      } else if (timeWindow === 'evening') {
        startHour = 18;
        endHour = 24;
      } else if (timeWindow === 'fullday') {
        startHour = 0;
        endHour = 24;
      }

      const startISO = `${dateStr}T${startHour.toString().padStart(2, '0')}:00:00Z`;
      const endISO = `${dateStr}T${endHour === 24 ? '23:59:59' : endHour.toString().padStart(2, '0') + ':00:00'}Z`;

      const fetchedRides = await fetchSiriRides(routeId, startISO, endISO);
      setRides(fetchedRides);

      if (fetchedRides.length === 0) {
        setLocations([]);
        setStops([]);
        setGtfsRouteStops(gStops);
        setIsLoading(false);
        return;
      }

      const rideIds = fetchedRides.map((r) => r.id);

      const [fetchedLocs, fetchedStops] = await Promise.all([
        fetchVehicleLocationsForRides(rideIds),
        fetchRideStopsForRides(rideIds)
      ]);

      setLocations(fetchedLocs);
      setStops(fetchedStops);

      const uniqueCodes = Array.from(new Set(fetchedStops.map(s => s.siri_stop__code).filter(Boolean)));
      const existingCodes = new Set(gStops.map(s => s.code));
      const missingCodes = uniqueCodes.filter(c => !existingCodes.has(c));

      if (missingCodes.length > 0) {
        const batchStops = await fetchStopDetailsBatch(missingCodes);
        const orderMap = new Map<number, number>();
        
        fetchedStops.forEach(fs => {
          if (fs.siri_stop__code && !orderMap.has(fs.siri_stop__code)) {
            orderMap.set(fs.siri_stop__code, fs.order);
          }
        });

        const resolvedBatch = batchStops.map(bs => ({
          ...bs,
          stopSequence: orderMap.get(bs.code) || 99
        }));

        const finalStops = [...gStops, ...resolvedBatch].sort((a, b) => a.stopSequence - b.stopSequence);
        setGtfsRouteStops(finalStops);
      } else {
        setGtfsRouteStops(gStops);
      }
    } catch (err: any) {
      console.error('Data loading error:', err);
      setErrorMsg(err.message || 'Failed to communicate with Open Bus Stride API');
    } finally {
      setIsLoading(false);
    }
  }, [routeId, lineRef, operatorRef, dateStr, timeWindow]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (rides.length > 0) {
      const result = calculateBunchingAndMetrics(rides, locations, stops, gtfsRouteStops, config);
      setAnalysis(result);
    } else {
      setAnalysis({
        incidents: [],
        metrics: {
          totalRides: 0,
          totalPositions: 0,
          meanScheduledHeadwayMin: 0,
          meanActualHeadwayMin: 0,
          stdDevActualHeadwayMin: 0,
          c_vh: 0,
          losGrade: 'A',
          losDescription: 'No Data',
          totalIncidentsCount: 0,
          bunchedVehicleMinutes: 0,
          averageHeadwayGapSec: 0
        }
      });
    }
  }, [rides, locations, stops, gtfsRouteStops, config]);

  const handleSelectRoute = (newRouteId: number, newLineRef: number, newOperatorRef: number) => {
    setRouteId(newRouteId);
    setLineRef(newLineRef);
    setOperatorRef(newOperatorRef);
  };

  return (
    <div className="min-h-screen">
      {/* Navigation Header */}
      <Navbar
        routeId={routeId}
        lineRef={lineRef}
        operatorRef={operatorRef}
        gtfsRoute={gtfsRoute}
        dateStr={dateStr}
        timeWindow={timeWindow}
        config={config}
        isLoading={isLoading}
        onSelectRoute={handleSelectRoute}
        onDateChange={setDateStr}
        onTimeWindowChange={setTimeWindow}
        onConfigChange={setConfig}
        onRefresh={loadData}
      />

      {/* Main Container with generous operations whitespace padding */}
      <main className="main-content" style={{ display: 'flex', flexDirection: 'column', gap: '32px', paddingBottom: '60px' }}>
        
        {/* Error Alert */}
        {errorMsg && (
          <div className="alert-error">
            <AlertCircle className="w-5 h-5" />
            <p>{errorMsg}</p>
          </div>
        )}

        {/* TCRP Level of Service Summary Cards */}
        <LOSDashboard metrics={analysis.metrics} />

        {/* Unified Operations widgets */}
        <MapView
          rides={rides}
          locations={locations}
          stops={stops}
          gtfsRouteStops={gtfsRouteStops}
          incidents={analysis.incidents}
          isLoading={isLoading}
        />
        
        <TimelineChart
          rides={rides}
          locations={locations}
          stops={stops}
          gtfsRouteStops={gtfsRouteStops}
          incidents={analysis.incidents}
          isLoading={isLoading}
        />

        <IncidentTable
          incidents={analysis.incidents}
          layout="table"
        />
      </main>
    </div>
  );
}
