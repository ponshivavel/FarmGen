import React, { useState, useEffect, useCallback } from 'react';
import {
  Droplet,
  RefreshCw,
  AlertTriangle,
  Layers,
  Sparkles,
  ShieldAlert,
  Info,
  Sliders,
  ExternalLink,
} from 'lucide-react';
import {
  WaterZoneResponse,
  WaterZoneFeature,
  SourceStatus,
} from '../../types/waterZone';
import { fetchWaterZones } from '../../services/waterZoneService';
import { WaterZoneSummary } from './WaterZoneSummary';
import { WaterZoneMap } from './WaterZoneMap';
import { WaterZoneLegend } from './WaterZoneLegend';
import { WaterZoneDetails } from './WaterZoneDetails';

interface FarmWaterZoneCardProps {
  farmId: string;
  className?: string;
}

export const FarmWaterZoneCard: React.FC<FarmWaterZoneCardProps> = ({
  farmId,
  className = '',
}) => {
  const [data, setData] = useState<WaterZoneResponse | null>(null);
  const [selectedZone, setSelectedZone] = useState<WaterZoneFeature | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [zoneSize, setZoneSize] = useState<number>(10);
  const [useDemo, setUseDemo] = useState<boolean>(false);

  // Fetch water zones dynamically when farmId or zoneSize or useDemo changes
  const loadWaterZones = useCallback(async () => {
    if (!farmId) return;

    setIsLoading(true);
    setError(null);
    setSelectedZone(null); // Step 15: Always clear selected zone on new fetch / farm switch

    try {
      const res = await fetchWaterZones(farmId, {
        zoneSize,
        demo: useDemo,
        previous: true,
      });
      setData(res);

      // Default select the first high-priority zone if available, else first zone
      if (res.features && res.features.length > 0) {
        const highPriorityZone = res.features.find(
          (f) => f.properties.irrigation_priority === 'HIGH'
        );
        setSelectedZone(highPriorityZone || res.features[0]);
      } else {
        setSelectedZone(null);
      }
    } catch (err: any) {
      console.error('Error fetching farm water zones:', err);
      setError(err?.message || 'Unable to load farm water-zone analysis.');
      setData(null);
    } finally {
      setIsLoading(false);
    }
  }, [farmId, zoneSize, useDemo]);

  // Trigger load whenever farmId changes (Step 15 Farm Switching mandate)
  useEffect(() => {
    // Clear old data immediately to prevent visual ghosting of previous farm
    setData(null);
    setSelectedZone(null);
    loadWaterZones();
  }, [farmId, loadWaterZones]);

  const sourceStatus = data?.source_status;
  const isDemo =
    sourceStatus === SourceStatus.DEMO_DATA ||
    sourceStatus === 'DEMO_DATA' ||
    data?.data_source.toLowerCase().includes('simulation') ||
    data?.data_source.toLowerCase().includes('demo');

  const isUnavailable =
    sourceStatus === SourceStatus.UNAVAILABLE ||
    sourceStatus === 'UNAVAILABLE' ||
    (data && data.features.length === 0 && !isLoading && !error);

  return (
    <section
      id="farm-water-zone-analysis-section"
      className={`bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 sm:p-6 space-y-5 ${className}`}
    >
      {/* Header: Title, Description & Action Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="p-2 rounded-xl bg-emerald-100/80 text-emerald-800 border border-emerald-200 shadow-2xs">
              <Droplet className="w-5 h-5 text-emerald-700" />
            </span>
            <h3 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Farm Water-Zone Map & Canopy Hydration
            </h3>

            {/* Source Status Badge */}
            {data && (
              <>
                {isDemo ? (
                  <span
                    id="water-zone-demo-badge"
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-900 border border-amber-300 shadow-2xs"
                    title="Simulated satellite analysis"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-600 animate-pulse" />
                    DEMO DATA • Simulated Satellite Analysis
                  </span>
                ) : isUnavailable ? (
                  <span
                    id="water-zone-unavailable-badge"
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-900 border border-rose-300"
                  >
                    UNAVAILABLE
                  </span>
                ) : (
                  <span
                    id="water-zone-live-badge"
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-900 border border-emerald-300"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                    REAL SATELLITE DATA
                  </span>
                )}
              </>
            )}
          </div>

          <p className="text-sm text-slate-600 mt-1 max-w-3xl">
            Sentinel-2 Normalized Difference Water Index (NDWI) & vegetation vigor
            spatially partitioned into precision irrigation priority zones.
          </p>
        </div>

        {/* Action Controls: Grid Size & Refresh */}
        <div className="flex flex-wrap items-center gap-2 self-start lg:self-center">
          {/* Grid Cell Size Toggle */}
          <div className="flex items-center gap-1 bg-slate-100/90 rounded-xl p-1 border border-slate-200 text-xs">
            <span className="text-[11px] font-semibold text-slate-500 px-1.5">Grid:</span>
            {[10, 20, 30].map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setZoneSize(sz)}
                disabled={isLoading}
                className={`px-2 py-1 rounded-lg font-bold transition ${
                  zoneSize === sz
                    ? 'bg-white text-emerald-800 shadow-xs border border-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {sz}m
              </button>
            ))}
          </div>

          {/* Simulation / Live Toggle for dev & verification */}
          <button
            type="button"
            onClick={() => setUseDemo((prev) => !prev)}
            title="Toggle between Earth Engine live and Agronomic demo simulation"
            className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition flex items-center gap-1.5 ${
              useDemo
                ? 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
                : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-600" />
            <span>{useDemo ? 'Demo Mode' : 'Live Satellite'}</span>
          </button>

          {/* Refresh Button */}
          <button
            type="button"
            onClick={loadWaterZones}
            disabled={isLoading}
            className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 transition disabled:opacity-50"
            title="Refresh Water Zones"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-emerald-600' : ''}`} />
          </button>
        </div>
      </div>

      {/* Summary Statistics Strip */}
      <WaterZoneSummary
        data={data}
        selectedZone={selectedZone}
        isLoading={isLoading}
      />

      {/* Error State */}
      {error && !isLoading && (
        <div className="p-6 rounded-2xl bg-rose-50 border border-rose-200 text-center space-y-3">
          <AlertTriangle className="w-8 h-8 text-rose-600 mx-auto" />
          <h4 className="text-base font-bold text-rose-900">
            Unable to Load Farm Water-Zone Analysis
          </h4>
          <p className="text-xs text-rose-700 max-w-md mx-auto">{error}</p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                setError(null);
                loadWaterZones();
              }}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
            >
              Try Again
            </button>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setUseDemo(true);
              }}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
            >
              Use Simulation Mode
            </button>
          </div>
        </div>
      )}

      {/* Unavailable State (Rule 13: Clean unavailable display without fake fallback zones) */}
      {!error && !isLoading && isUnavailable && (
        <div
          id="water-zone-unavailable-panel"
          className="p-8 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-3"
        >
          <div className="w-12 h-12 rounded-2xl bg-slate-200/80 text-slate-600 flex items-center justify-center mx-auto text-xl">
            🛰️
          </div>
          <h4 className="text-lg font-bold text-slate-900">
            Satellite Analysis Unavailable
          </h4>
          <p className="text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
            Live satellite data could not be retrieved from Google Earth Engine.
            {data?.message ? ` ${data.message}` : ' Please check Earth Engine credentials or network connectivity.'}
          </p>
          <div className="pt-3 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={loadWaterZones}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-semibold transition shadow-xs"
            >
              Check Again
            </button>
            <button
              type="button"
              onClick={() => setUseDemo(true)}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold transition shadow-xs"
            >
              Load Simulated Analysis (Demo)
            </button>
          </div>
        </div>
      )}

      {/* Main Map + Details Layout */}
      {!error && (!isUnavailable || isLoading) && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Map Column (Desktop 8/12, Tablet/Mobile 12/12) */}
            <div className="lg:col-span-8 flex flex-col justify-between">
              <WaterZoneMap
                data={data}
                selectedZone={selectedZone}
                onSelectZone={(zone) => setSelectedZone(zone)}
                isLoading={isLoading}
                heightClass="h-[440px] sm:h-[480px] lg:h-[520px]"
              />
            </div>

            {/* Zone Details Inspection Column (Desktop 4/12) */}
            <div className="lg:col-span-4">
              <WaterZoneDetails
                zone={selectedZone}
                cropStatus={data?.crop_status || 'PLANTED'}
                onClearSelection={() => setSelectedZone(null)}
              />
            </div>
          </div>

          {/* Legend and Scientific Context */}
          <WaterZoneLegend />
        </div>
      )}
    </section>
  );
};
