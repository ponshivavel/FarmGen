import React from 'react';
import {
  X,
  Droplet,
  TrendingUp,
  TrendingDown,
  Info,
  ShieldCheck,
  Calendar,
  Layers,
  MapPin,
  Search,
} from 'lucide-react';
import {
  WaterZoneFeature,
  IrrigationPriority,
  WaterStatus,
} from '../../types/waterZone';

interface WaterZoneDetailsProps {
  zone: WaterZoneFeature | null;
  cropStatus: string;
  onClearSelection: () => void;
}

export const WaterZoneDetails: React.FC<WaterZoneDetailsProps> = ({
  zone,
  cropStatus,
  onClearSelection,
}) => {
  if (!zone) {
    return (
      <div
        id="water-zone-details-empty"
        className="h-full min-h-[260px] rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/50 p-6 flex flex-col items-center justify-center text-center text-slate-500 space-y-2"
      >
        <div className="w-10 h-10 rounded-full bg-emerald-100/80 text-emerald-800 flex items-center justify-center">
          <Search className="w-5 h-5 text-emerald-800" />
        </div>
        <div className="text-sm font-semibold text-slate-800">Select a Zone on the Map</div>
        <p className="text-xs text-slate-500 max-w-xs leading-relaxed">
          Click any grid polygon on the farm map to inspect its spatial water status, Sentinel-2 indices, and irrigation recommendation.
        </p>
      </div>
    );
  }

  const p = zone.properties;
  const isNotPlanted = cropStatus === 'NOT_PLANTED';
  const isHarvested = cropStatus === 'HARVESTED';

  const getPriorityBadge = (priority: IrrigationPriority) => {
    switch (priority) {
      case IrrigationPriority.HIGH:
        return {
          label: 'HIGH',
          bg: 'bg-rose-500 text-white shadow-xs',
          border: 'border-rose-600',
        };
      case IrrigationPriority.MEDIUM:
        return {
          label: 'MEDIUM',
          bg: 'bg-orange-500 text-white shadow-xs',
          border: 'border-orange-600',
        };
      case IrrigationPriority.MONITOR:
        return {
          label: 'MONITOR',
          bg: 'bg-amber-400 text-slate-900 shadow-xs',
          border: 'border-amber-500',
        };
      case IrrigationPriority.LOW:
        return {
          label: 'LOW',
          bg: 'bg-emerald-600 text-white shadow-xs',
          border: 'border-emerald-700',
        };
      case IrrigationPriority.UNKNOWN:
      default:
        return {
          label: isNotPlanted ? 'Not available (Fallow)' : isHarvested ? 'Paused (Harvested)' : 'UNKNOWN',
          bg: 'bg-slate-200 text-slate-700',
          border: 'border-slate-300',
        };
    }
  };

  const getWaterStatusBadge = (status: WaterStatus) => {
    switch (status) {
      case WaterStatus.ADEQUATE:
        return {
          text: 'ADEQUATE',
          color: 'text-emerald-700 bg-emerald-50 border-emerald-200',
        };
      case WaterStatus.MODERATE:
        return {
          text: 'MODERATE',
          color: 'text-amber-800 bg-amber-50 border-amber-200',
        };
      case WaterStatus.LOW:
        return {
          text: 'LOW',
          color: 'text-rose-700 bg-rose-50 border-rose-200',
        };
      case WaterStatus.UNKNOWN:
      default:
        return {
          text: 'UNKNOWN',
          color: 'text-slate-600 bg-slate-100 border-slate-200',
        };
    }
  };

  const priorityBadge = getPriorityBadge(p.irrigation_priority);
  const statusBadge = getWaterStatusBadge(p.water_status);

  return (
    <div
      id={`water-zone-details-${p.zone_id}`}
      className="h-full bg-white rounded-xl border border-slate-200/90 p-5 shadow-xs flex flex-col justify-between space-y-4"
    >
      <div>
        {/* Top Header: Zone ID & Close Button */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 font-extrabold flex items-center justify-center text-xs tracking-wider border border-emerald-200">
              {p.zone_id}
            </span>
            <div>
              <h4 className="text-base font-bold text-slate-900 leading-tight">
                Zone {p.zone_id}
              </h4>
              <span className="text-[11px] text-slate-500">
                {p.area_acres ? `${p.area_acres} acres` : ''}
                {p.area_sqm ? ` • ${Math.round(p.area_sqm)} m²` : ''}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClearSelection}
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
            title="Deselect zone"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Priority & Water Status Pills */}
        <div className="grid grid-cols-2 gap-2.5 mt-3.5">
          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/70">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
              Irrigation Priority
            </span>
            <div className="mt-1">
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-extrabold tracking-wide ${priorityBadge.bg}`}
              >
                {priorityBadge.label}
              </span>
            </div>
          </div>

          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/70">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
              Water Status
            </span>
            <div className="mt-1">
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold border ${statusBadge.color}`}
              >
                {statusBadge.text}
              </span>
            </div>
          </div>
        </div>

        {/* Water Status Indicator Text */}
        {p.water_status_indicator && (
          <div className="mt-2.5 px-3 py-1.5 rounded-md bg-slate-100/80 border border-slate-200 text-slate-700 text-xs font-medium flex items-center gap-1.5">
            <Droplet className="w-3.5 h-3.5 text-cyan-600 shrink-0" />
            <span>{p.water_status_indicator}</span>
          </div>
        )}

        {/* Actionable Agronomic Recommendation */}
        <div className="mt-3.5 p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/80">
          <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider block">
            Agronomic Recommendation
          </span>
          <p className="text-xs font-semibold text-emerald-950 mt-1 leading-relaxed">
            {p.recommendation}
          </p>
        </div>

        {/* Satellite Indices (NDVI & NDWI) */}
        <div className="grid grid-cols-2 gap-2.5 mt-3.5">
          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/70">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-slate-500 uppercase">NDVI</span>
              <span className="text-[10px] text-slate-400">Canopy Vigor</span>
            </div>
            <div className="text-base font-extrabold text-slate-900 mt-0.5">
              {p.ndvi !== null && p.ndvi !== undefined ? p.ndvi.toFixed(3) : 'N/A'}
            </div>
          </div>

          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/70">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-slate-500 uppercase">NDWI</span>
              <span className="text-[10px] text-cyan-700">Water Index</span>
            </div>
            <div className="text-base font-extrabold text-cyan-950 mt-0.5">
              {p.ndwi !== null && p.ndwi !== undefined ? (p.ndwi > 0 ? `+${p.ndwi.toFixed(3)}` : p.ndwi.toFixed(3)) : 'N/A'}
            </div>
          </div>
        </div>

        {/* Temporal Satellite Trend Section (Crucial Step 10 & 14) */}
        <div className="mt-3.5 pt-3 border-t border-slate-100">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 mb-2">
            <span>Temporal Comparison (5-Day Trend)</span>
            <span className="text-[10px] text-slate-400 font-normal">Prior cycle</span>
          </div>

          {p.previous_data_available ? (
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2 rounded-lg bg-slate-50 border border-slate-200/60">
                <span className="text-[10px] text-slate-500 block font-medium">NDVI Change</span>
                <div className="flex items-center gap-1 font-bold mt-0.5">
                  {p.ndvi_change !== null && p.ndvi_change !== undefined ? (
                    <>
                      {p.ndvi_change > 0 ? (
                        <TrendingUp className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      ) : p.ndvi_change < 0 ? (
                        <TrendingDown className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      ) : null}
                      <span
                        className={
                          p.ndvi_change > 0
                            ? 'text-emerald-700'
                            : p.ndvi_change < 0
                            ? 'text-rose-600'
                            : 'text-slate-700'
                        }
                      >
                        {p.ndvi_change > 0 ? `+${p.ndvi_change.toFixed(3)}` : p.ndvi_change.toFixed(3)}
                      </span>
                    </>
                  ) : (
                    <span className="text-slate-500">—</span>
                  )}
                </div>
                <span className="text-[10px] text-slate-400 block mt-0.5">
                  Prev: {p.ndvi_previous !== null ? p.ndvi_previous.toFixed(3) : '—'}
                </span>
              </div>

              <div className="p-2 rounded-lg bg-slate-50 border border-slate-200/60">
                <span className="text-[10px] text-slate-500 block font-medium">NDWI Change</span>
                <div className="flex items-center gap-1 font-bold mt-0.5">
                  {p.ndwi_change !== null && p.ndwi_change !== undefined ? (
                    <>
                      {p.ndwi_change > 0 ? (
                        <TrendingUp className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      ) : p.ndwi_change < 0 ? (
                        <TrendingDown className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      ) : null}
                      <span
                        className={
                          p.ndwi_change > 0
                            ? 'text-emerald-700'
                            : p.ndwi_change < 0
                            ? 'text-rose-600'
                            : 'text-slate-700'
                        }
                      >
                        {p.ndwi_change > 0 ? `+${p.ndwi_change.toFixed(3)}` : p.ndwi_change.toFixed(3)}
                      </span>
                    </>
                  ) : (
                    <span className="text-slate-500">—</span>
                  )}
                </div>
                <span className="text-[10px] text-slate-400 block mt-0.5">
                  Prev: {p.ndwi_previous !== null ? p.ndwi_previous.toFixed(3) : '—'}
                </span>
              </div>
            </div>
          ) : (
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/60 text-[11px] text-slate-500 text-center">
              Previous satellite comparison unavailable.
            </div>
          )}
        </div>
      </div>

      {/* Scientific Safety & Model Disclaimer Footer */}
      <div className="pt-2.5 border-t border-slate-100 text-[10px] text-slate-500 space-y-1">
        <div className="flex items-start gap-1">
          <ShieldCheck className="w-3 h-3 text-emerald-700 mt-0.5 shrink-0" />
          <p className="leading-tight text-slate-500">
            {p.soil_moisture_claim ||
              'Sentinel-2 NDWI indicates vegetation/canopy water status and does not directly measure volumetric soil moisture.'}
          </p>
        </div>
        <div className="text-slate-400 text-[9px] truncate">
          Source: {p.data_source} • {p.analysis_date || 'Current Cycle'}
        </div>
      </div>
    </div>
  );
};
