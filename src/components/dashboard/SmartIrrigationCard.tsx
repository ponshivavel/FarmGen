import React from 'react';
import {
  Droplets,
  Clock,
  Zap,
  TrendingDown,
  CloudRain,
  ChevronRight,
  Info,
  Calendar,
  Sparkles,
  RefreshCw,
  ShieldCheck,
  Radio,
} from 'lucide-react';
import { SmartIrrigationPlan } from '../../types/irrigation';
import { DemoBadge } from '../common/DemoBadge';

interface SmartIrrigationCardProps {
  plan: SmartIrrigationPlan | null;
  loading: boolean;
  onNavigate: (route: string) => void;
  onRefresh?: () => void;
  cropStatus?: string;
  disabledReason?: string;
}

export const SmartIrrigationCard: React.FC<SmartIrrigationCardProps> = ({
  plan,
  loading,
  onNavigate,
  onRefresh,
  cropStatus,
  disabledReason,
}) => {
  const isFallowOrHarvested = cropStatus === 'NOT_PLANTED' || cropStatus === 'HARVESTED' || !!disabledReason;

  if (isFallowOrHarvested) {
    return (
      <div
        id="dashboard-smart-irrigation-fallow"
        className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-xs space-y-4"
      >
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-500">
              <Droplets className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900 tracking-tight">Smart Irrigation</h3>
              <p className="text-xs text-slate-500">Water requirement decision engine</p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
            {cropStatus === 'HARVESTED' ? 'Harvest Completed' : 'Field Fallow'}
          </span>
        </div>
        <div className="p-4 rounded-xl bg-amber-50/50 border border-amber-200/60 text-sm text-amber-900">
          <p className="font-semibold">
            {cropStatus === 'HARVESTED'
              ? 'Crop harvest concluded — active in-season irrigation is paused.'
              : 'No active crop currently planted on this field.'}
          </p>
          <p className="text-xs text-amber-700 mt-1">
            {disabledReason ||
              'Irrigation requirements and pumping schedules activate automatically once a crop is sown or registered for this plot.'}
          </p>
        </div>
        <div className="flex justify-end">
          <button
            onClick={() => onNavigate('/my-farm')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition-colors"
          >
            <span>Update Farm Crop Status</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  if (loading && !plan) {
    return (
      <div
        id="dashboard-smart-irrigation-loading"
        className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs animate-pulse space-y-4"
      >
        <div className="flex items-center justify-between">
          <div className="h-6 bg-slate-200 rounded-md w-48" />
          <div className="h-6 bg-slate-200 rounded-full w-24" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="h-28 bg-slate-100 rounded-xl" />
          <div className="h-28 bg-slate-100 rounded-xl" />
          <div className="h-28 bg-slate-100 rounded-xl" />
        </div>
      </div>
    );
  }

  if (!plan) {
    return null;
  }

  const today = plan.todayRecommendation;
  const isSkip = today.action === 'SKIP_TODAY';
  const isDemoSatellite = plan.dataSources?.satelliteStatus === 'DEMO_DATA' || plan.isDemo;

  return (
    <div
      id="dashboard-smart-irrigation-card"
      className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-xs hover:border-slate-300 transition-all space-y-5"
    >
      {/* Header with Title and Badges */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shadow-xs">
            <Droplets className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-lg font-bold text-slate-900 tracking-tight">
                Smart Irrigation Schedule
              </h3>
              {isDemoSatellite ? (
                <DemoBadge text="Demo Satellite Model" />
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                  <Radio className="w-3 h-3 text-emerald-600" />
                  Live Satellite & Weather
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              FAO-56 Evapotranspiration Balance & Sentinel-2 Canopy Water Index
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onRefresh && (
            <button
              id="refresh-irrigation-plan-btn"
              onClick={onRefresh}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
              title="Recalculate irrigation requirement"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-blue-600' : ''}`} />
            </button>
          )}
          <button
            id="view-full-irrigation-btn"
            onClick={() => onNavigate('/irrigation')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-blue-700 bg-blue-50/80 hover:bg-blue-100 border border-blue-200/70 transition-colors"
          >
            <span>Full Engine</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Today's Advisory Banner */}
      <div
        className={`p-4 sm:p-5 rounded-2xl border ${
          isSkip
            ? 'bg-amber-50/60 border-amber-200/80 text-amber-950'
            : 'bg-gradient-to-br from-blue-50/70 via-sky-50/40 to-emerald-50/50 border-blue-200/80 text-slate-900'
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold ${
                  isSkip
                    ? 'bg-amber-200 text-amber-900'
                    : 'bg-blue-600 text-white shadow-xs'
                }`}
              >
                <Sparkles className="w-3 h-3" />
                {today.actionBadge}
              </span>
              <span className="text-xs text-slate-500 font-medium">
                {plan.crop} ({plan.cropStage}) • {plan.areaAcres} Acres
              </span>
            </div>
            <h4 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
              {today.headline}
            </h4>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {today.advisory}
            </p>
          </div>

          {/* Quick Metrics Badge */}
          <div className="flex flex-row md:flex-col items-center md:items-end justify-between gap-2 shrink-0 bg-white/80 backdrop-blur-xs p-3 rounded-xl border border-blue-100/80 shadow-xs">
            <div className="text-left md:text-right">
              <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                Optimal Window
              </div>
              <div className="text-xs font-bold text-blue-900 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-blue-600" />
                <span>{today.optimalTimeWindow}</span>
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                Estimated Volume
              </div>
              <div className="text-xs font-bold text-emerald-700">
                {today.waterVolumeLiters.toLocaleString()} L ({today.waterVolumeMm} mm)
              </div>
            </div>
          </div>
        </div>

        {today.fertigationTip && (
          <div className="mt-3.5 pt-3 border-t border-blue-200/60 flex items-start gap-2 text-xs text-blue-900/90 font-medium">
            <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <span>
              <strong>Fertigation Tip:</strong> {today.fertigationTip}
            </span>
          </div>
        )}
      </div>

      {/* 4 Agronomic Insight Stats with Origin Labels */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">
              Weather-derived
            </span>
          </div>
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mt-0.5">
            Ref. ET₀ vs Crop ETc
          </div>
          <div className="text-base font-bold text-slate-900 mt-1">
            {plan.referenceEt0Mm} <span className="text-xs text-slate-400 font-normal">vs</span>{' '}
            <span className="text-blue-600">{plan.cropEvapotranspirationEtcMm} mm</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Crop Kc: <strong>{plan.cropCoefficientKc}</strong>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider">
              Satellite-derived
            </span>
          </div>
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mt-0.5">
            Canopy Hydration (NDWI)
          </div>
          <div className="text-base font-bold text-emerald-700 mt-1 truncate">
            {plan.canopyWaterStatus?.statusLabel || plan.waterStressLabel}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            NDWI: <strong>{plan.canopyWaterStatus?.ndwiValue ?? 'N/A'}</strong> (No fake soil %)
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-indigo-600 uppercase tracking-wider">
              Estimated Model
            </span>
          </div>
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mt-0.5">
            Smart Water Savings
          </div>
          <div className="text-base font-bold text-blue-700 mt-1 flex items-center gap-1">
            <TrendingDown className="w-4 h-4 text-blue-600" />
            <span>{plan.savingsMetrics.percentWaterSaved}%</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Saved: <strong>{plan.savingsMetrics.litersSavedVsFlood.toLocaleString()} L</strong>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-amber-600 uppercase tracking-wider">
              User-provided
            </span>
          </div>
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mt-0.5">
            Energy & Cost Gain
          </div>
          <div className="text-base font-bold text-amber-700 mt-1 flex items-center gap-1">
            <Zap className="w-4 h-4 text-amber-600" />
            <span>₹{plan.savingsMetrics.costSavingsInr.toLocaleString()}</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Power: <strong>{plan.savingsMetrics.powerSavedKwh} kWh</strong>
          </div>
        </div>
      </div>

      {/* 7-Day Mini Schedule Strip */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-500 font-semibold uppercase tracking-wider">
          <span className="flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            7-Day Dynamic Irrigation Projection
          </span>
          <span className="text-[11px] text-slate-400 lowercase font-normal flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            Auto-skips when rain &ge; 5mm
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {plan.weeklySchedule.map((item, idx) => {
            const isToday = idx === 0;
            const isRainSkip = item.action === 'SKIP_RAIN';

            return (
              <div
                key={item.isoDate || idx}
                className={`p-2.5 rounded-xl border transition-all text-center flex flex-col justify-between space-y-1.5 ${
                  isToday
                    ? 'bg-blue-50/90 border-blue-300 ring-1 ring-blue-300 shadow-xs'
                    : isRainSkip
                    ? 'bg-amber-50/50 border-amber-200/70'
                    : 'bg-slate-50/80 border-slate-200/70 hover:bg-white'
                }`}
              >
                <div>
                  <div className="text-xs font-bold text-slate-800">
                    {item.dayName}
                  </div>
                  <div className="text-[10px] text-slate-400">{item.date}</div>
                </div>

                <div className="my-1">
                  {isRainSkip ? (
                    <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-bold">
                      <CloudRain className="w-3 h-3 text-amber-600" />
                      <span>Rain Skip</span>
                    </div>
                  ) : (
                    <div className="text-xs font-bold text-blue-700">
                      {item.dripRunTimeFormatted}
                    </div>
                  )}
                </div>

                <div className="text-[10px] text-slate-500">
                  {isRainSkip ? (
                    <span className="text-amber-700 font-semibold">
                      +{item.rainMm}mm rain
                    </span>
                  ) : (
                    <span>{item.grossIrrigationMm} mm</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
