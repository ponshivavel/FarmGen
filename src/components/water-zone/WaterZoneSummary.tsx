import React from 'react';
import { Layers, AlertTriangle, CheckCircle2, AlertCircle, Sparkles, Sprout } from 'lucide-react';
import {
  WaterZoneResponse,
  WaterZoneFeature,
  IrrigationPriority,
  SourceStatus,
} from '../../types/waterZone';

interface WaterZoneSummaryProps {
  data: WaterZoneResponse | null;
  selectedZone: WaterZoneFeature | null;
  isLoading?: boolean;
}

export const WaterZoneSummary: React.FC<WaterZoneSummaryProps> = ({
  data,
  selectedZone,
  isLoading = false,
}) => {
  if (isLoading || !data) {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 animate-pulse">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="h-20 bg-slate-100 rounded-xl" />
        ))}
      </div>
    );
  }

  const {
    crop_status,
    crop_name,
    variety,
    summary,
    features = [],
    source_status,
    data_source,
  } = data;

  const totalZones = summary?.total_zones || features.length;
  const pCounts = summary?.priority_counts || {};

  const highCount = pCounts[IrrigationPriority.HIGH] || 0;
  const medCount = pCounts[IrrigationPriority.MEDIUM] || 0;
  const monCount = pCounts[IrrigationPriority.MONITOR] || 0;
  const lowCount = pCounts[IrrigationPriority.LOW] || 0;
  const unknownCount = pCounts[IrrigationPriority.UNKNOWN] || 0;

  // Find the highest priority zone among features for actionable highlight
  const highZones = features.filter(
    (f) => f.properties.irrigation_priority === IrrigationPriority.HIGH
  );
  const medZones = features.filter(
    (f) => f.properties.irrigation_priority === IrrigationPriority.MEDIUM
  );
  const topZone = highZones[0] || medZones[0] || features[0];

  const isNotPlanted = crop_status === 'NOT_PLANTED';
  const isHarvested = crop_status === 'HARVESTED';
  const isPlanted = crop_status === 'PLANTED';

  const isDemo =
    source_status === SourceStatus.DEMO_DATA ||
    source_status === 'DEMO_DATA' ||
    data_source.toLowerCase().includes('simulation') ||
    data_source.toLowerCase().includes('demo');

  const isUnavailable =
    source_status === SourceStatus.UNAVAILABLE || source_status === 'UNAVAILABLE';

  return (
    <div id="water-zone-summary-section" className="space-y-3">
      {/* Lifecycle / Agronomic Context Banner */}
      {isNotPlanted && (
        <div className="p-3.5 rounded-xl bg-amber-50/90 border border-amber-200/80 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 mt-0.5 shrink-0" />
          <div className="text-xs">
            <span className="font-bold text-amber-900 block text-sm">
              No Active Crop • Field Fallow
            </span>
            <p className="text-amber-800 mt-0.5 leading-relaxed">
              Crop-specific irrigation analysis is unavailable until a crop is planted.
              Zones display baseline surface hydration; active irrigation advice is paused.
            </p>
          </div>
        </div>
      )}

      {isHarvested && (
        <div className="p-3.5 rounded-xl bg-indigo-50/90 border border-indigo-200/80 flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 text-indigo-600 mt-0.5 shrink-0" />
          <div className="text-xs">
            <span className="font-bold text-indigo-900 block text-sm">
              Crop Harvested • Season Completed
            </span>
            <p className="text-indigo-800 mt-0.5 leading-relaxed">
              Active in-season irrigation recommendations are paused. Historical satellite
              and vegetation readings are retained for rotational planning.
            </p>
          </div>
        </div>
      )}

      {/* Priority Metrics Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {/* Total Analyzed Zones */}
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-semibold uppercase tracking-wider">
            <span>Grid Zones</span>
            <Layers className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className="text-xl font-extrabold text-slate-900 mt-1">
            {totalZones}{' '}
            <span className="text-xs font-medium text-slate-500">
              ({data.zone_size_meters}m cells)
            </span>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 truncate">
            {isPlanted ? `${crop_name || 'Crop'}${variety ? ` (${variety})` : ''}` : crop_status}
          </div>
        </div>

        {/* Priority Breakdown Pills */}
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 col-span-1 sm:col-span-2">
          <div className="text-slate-500 text-[11px] font-semibold uppercase tracking-wider mb-1.5 flex items-center justify-between">
            <span>Spatial Priority Breakdown</span>
            {isPlanted && highCount > 0 && (
              <span className="text-[10px] font-bold text-rose-600 animate-pulse flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" />
                Attention Needed
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {isNotPlanted || isHarvested ? (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-semibold bg-slate-200/70 text-slate-700">
                <span className="w-2 h-2 rounded-full bg-slate-400 shrink-0" />
                <span>{totalZones} Inactive / Unknown</span>
              </span>
            ) : (
              <>
                <span
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-semibold ${
                    highCount > 0
                      ? 'bg-rose-100 text-rose-800 border border-rose-200'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                  <span>{highCount} High</span>
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-semibold ${
                    medCount > 0
                      ? 'bg-orange-100 text-orange-800 border border-orange-200'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-orange-500 shrink-0" />
                  <span>{medCount} Medium</span>
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-semibold ${
                    monCount > 0
                      ? 'bg-amber-100 text-amber-800 border border-amber-200'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                  <span>{monCount} Monitor</span>
                </span>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                  <span>{lowCount} Low</span>
                </span>
              </>
            )}
          </div>
        </div>

        {/* Action Priority / Highest Priority Zone */}
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
          <div className="text-slate-500 text-[11px] font-semibold uppercase tracking-wider">
            <span>Highest Priority</span>
          </div>
          {isNotPlanted || isHarvested ? (
            <div className="mt-1">
              <span className="text-xs font-bold text-slate-700">Not Available</span>
              <p className="text-[10px] text-slate-500 mt-0.5">Recommendations paused</p>
            </div>
          ) : topZone ? (
            <div className="mt-1">
              <div className="flex items-center gap-1.5">
                <span className="text-base font-black text-slate-900">
                  Zone {topZone.properties.zone_id}
                </span>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${
                    topZone.properties.irrigation_priority === IrrigationPriority.HIGH
                      ? 'bg-rose-100 text-rose-800'
                      : topZone.properties.irrigation_priority === IrrigationPriority.MEDIUM
                      ? 'bg-orange-100 text-orange-800'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {topZone.properties.irrigation_priority}
                </span>
              </div>
              <p className="text-[10px] text-slate-600 mt-0.5 truncate" title={topZone.properties.recommendation}>
                {topZone.properties.recommendation}
              </p>
            </div>
          ) : (
            <div className="mt-1 text-xs text-slate-500">No zones</div>
          )}
        </div>
      </div>
    </div>
  );
};
