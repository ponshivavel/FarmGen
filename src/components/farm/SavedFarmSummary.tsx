import React from 'react';
import {
  Pencil,
  Trash2,
  MapPin,
  Sprout,
  Droplets,
  Calendar,
  Layers,
  Sparkles,
  Satellite,
  RotateCcw,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import { FarmRecord } from '../../types/farm';

interface SavedFarmSummaryProps {
  farm: FarmRecord;
  onEditDetails: () => void;
  onEditBoundary: () => void;
  onDeleteFarm: () => void;
  onResetDemo: () => void;
}

export const SavedFarmSummary: React.FC<SavedFarmSummaryProps> = ({
  farm,
  onEditDetails,
  onEditBoundary,
  onDeleteFarm,
  onResetDemo,
}) => {
  // Calculate crop duration if sowing date is provided
  const calculateDaysSinceSowing = (dateStr: string) => {
    try {
      const sowing = new Date(dateStr);
      // Fixed reference time for demo or current date
      const now = new Date('2026-08-20T10:00:00');
      const diffTime = Math.abs(now.getTime() - sowing.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      return diffDays;
    } catch {
      return null;
    }
  };

  const daysSinceSowing = farm.sowingDate ? calculateDaysSinceSowing(farm.sowingDate) : null;
  const vertexCount = farm.boundaryPolygon?.length || farm.boundary?.coordinates?.[0]?.length || 0;

  return (
    <div id="saved-farm-summary-card" className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6 flex flex-col justify-between h-full space-y-5">
      <div className="space-y-5">
        {/* Top Header & Badges */}
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                Active Saved Farm
              </span>
              {farm.isDemo && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                  Demo Record
                </span>
              )}
            </div>
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">
              {farm.name}
            </h2>
            <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-1 font-medium">
              <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>{farm.location || farm.locationName}</span>
            </p>
          </div>
        </div>

        {/* Highlighted Area Metric Block */}
        <div className="p-4 bg-emerald-50/80 border border-emerald-200/80 rounded-2xl flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider">
              Total Farm Area
            </div>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-2xl font-black text-emerald-950">
                {farm.areaAcres}
              </span>
              <span className="text-sm font-bold text-emerald-800">acres</span>
              <span className="text-xs font-semibold text-emerald-700 ml-1">
                ({farm.areaHectares} hectares)
              </span>
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold shadow-sm">
            <Sprout className="w-5 h-5 text-white" />
          </div>
        </div>

        {/* Structured Farm Details Grid */}
        <div className="grid grid-cols-2 gap-3.5">
          {/* Primary Crop */}
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1 flex items-center gap-1">
              <Sprout className="w-3 h-3 text-emerald-600" />
              Primary Crop
            </div>
            <div className="text-sm font-bold text-slate-800">{farm.crop}</div>
            {(farm.cropVariety || farm.variety) && (
              <div className="text-[11px] text-slate-500 font-medium truncate mt-0.5">
                {farm.cropVariety || farm.variety}
              </div>
            )}
          </div>

          {/* Soil Type */}
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1 flex items-center gap-1">
              <Layers className="w-3 h-3 text-amber-600" />
              Soil Type
            </div>
            <div className="text-sm font-bold text-slate-800">{farm.soilType || 'Red Soil'}</div>
            <div className="text-[11px] text-slate-500 font-medium mt-0.5">
              Agricultural Soil
            </div>
          </div>

          {/* Irrigation Method */}
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1 flex items-center gap-1">
              <Droplets className="w-3 h-3 text-blue-600" />
              Irrigation
            </div>
            <div className="text-sm font-bold text-slate-800">{farm.irrigationType || farm.irrigationMethod || 'Drip'}</div>
            <div className="text-[11px] text-slate-500 font-medium mt-0.5">
              Watering Method
            </div>
          </div>

          {/* Sowing Date */}
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1 flex items-center gap-1">
              <Calendar className="w-3 h-3 text-purple-600" />
              Sowing Date
            </div>
            <div className="text-sm font-bold text-slate-800">
              {farm.sowingDate || '15 Jul 2026'}
            </div>
            {daysSinceSowing !== null && (
              <div className="text-[11px] text-emerald-700 font-semibold mt-0.5">
                Day {daysSinceSowing} (Active Growth)
              </div>
            )}
          </div>
        </div>

        {/* Future Satellite & Earth Engine Architecture Card */}
        <div className="p-3.5 bg-slate-900 text-slate-100 rounded-xl border border-slate-800 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Satellite className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-bold text-emerald-300">
                Earth Engine & Sentinel-2 Ready
              </span>
            </div>
            <span className="text-[10px] font-mono bg-slate-800 text-emerald-400 px-2 py-0.5 rounded border border-slate-700">
              GeoJSON Valid
            </span>
          </div>
          <p className="text-[11px] text-slate-300 leading-relaxed">
            Boundary polygon ({vertexCount} coordinates) is formatted in standard GeoJSON for automated satellite-based crop health (NDVI) and water-stress indicators.
          </p>
          <div className="text-[10px] text-slate-400 font-mono flex items-center justify-between pt-1 border-t border-slate-800">
            <span>Centroid: {farm.coordinates?.lat.toFixed(4)}° N, {farm.coordinates?.lng.toFixed(4)}° E</span>
            <span>EPSG:4326</span>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="pt-4 border-t border-slate-100 space-y-2.5">
        <div className="grid grid-cols-2 gap-2.5">
          <button
            id="edit-farm-details-btn"
            type="button"
            onClick={onEditDetails}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl font-bold text-xs transition-colors"
          >
            <Pencil className="w-3.5 h-3.5 text-slate-600" />
            <span>Edit Farm</span>
          </button>

          <button
            id="edit-farm-boundary-btn"
            type="button"
            onClick={onEditBoundary}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-xl font-bold text-xs border border-emerald-200 transition-colors"
          >
            <Pencil className="w-3.5 h-3.5 text-emerald-600" />
            <span>Edit Boundary</span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            id="reset-demo-farm-btn"
            type="button"
            onClick={onResetDemo}
            className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-700 font-medium py-1 px-2 rounded-lg hover:bg-slate-100 transition-colors"
            title="Reset farm data back to Green Valley Farm demo"
          >
            <RotateCcw className="w-3 h-3 text-slate-400" />
            <span>Reset Demo Farm</span>
          </button>

          <button
            id="delete-farm-btn"
            type="button"
            onClick={onDeleteFarm}
            className="inline-flex items-center gap-1 text-[11px] text-rose-600 hover:text-rose-800 font-semibold py-1 px-2 rounded-lg hover:bg-rose-50 transition-colors"
          >
            <Trash2 className="w-3 h-3" />
            <span>Delete Farm</span>
          </button>
        </div>
      </div>
    </div>
  );
};
