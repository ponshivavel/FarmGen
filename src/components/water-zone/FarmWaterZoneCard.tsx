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
    Boolean(data?.data_source && (data.data_source.toLowerCase().includes('simulation') || data.data_source.toLowerCase().includes('demo')));
  const isUnavailable =
    sourceStatus === SourceStatus.UNAVAILABLE ||
    sourceStatus === 'UNAVAILABLE' ||
    Boolean(data?.satellite_source_status && data.satellite_source_status === 'UNAVAILABLE');

  // If not loading, and there's no data or zones collection is empty/null, hide/collapse the section completely (Rule 4)
  const hasUsableZones = Boolean(data?.features && data.features.length > 0);

  if (!isLoading && !hasUsableZones) {
    // When zone collection is empty, null, malformed, or unavailable, collapse section without deceptive 0-count cards
    if (error) {
      return (
        <section
          id="farm-water-zone-analysis-section"
          className={`bg-slate-50/70 rounded-2xl border border-slate-200/80 p-4 text-xs text-slate-500 flex items-center justify-between gap-3 ${className}`}
        >
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-slate-400" />
            <span>Satellite insights are temporarily unavailable.</span>
          </div>
          <button
            type="button"
            onClick={loadWaterZones}
            className="px-2.5 py-1 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 rounded-lg border border-slate-200 transition"
          >
            Retry
          </button>
        </section>
      );
    }
    return null; // Collapse cleanly
  }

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

            {/* Source Status Badge (Truthful & Subtle, Rule 3) */}
            {data && (
              <>
                {isDemo ? (
                  <span
                    id="water-zone-demo-badge"
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200"
                    title="Simulated satellite data"
                  >
                    Simulated satellite data
                  </span>
                ) : isUnavailable ? (
                  <span
                    id="water-zone-unavailable-badge"
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-500 border border-slate-200"
                  >
                    Satellite insights temporarily unavailable
                  </span>
                ) : (
                  <span
                    id="water-zone-live-badge"
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                    Satellite data available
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
