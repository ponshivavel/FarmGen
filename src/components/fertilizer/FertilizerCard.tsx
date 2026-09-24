import React from 'react';
import {
  Sprout,
  ArrowRight,
  Droplets,
  Layers,
  FlaskConical,
  AlertTriangle,
  CheckCircle2,
  Package,
} from 'lucide-react';
import { FertilizerRecommendationResponse } from '../../types/fertilizer';

interface Props {
  data: FertilizerRecommendationResponse | null;
  isLoading?: boolean;
  onNavigateToFertilizer: () => void;
}

export const FertilizerCard: React.FC<Props> = ({
  data,
  isLoading = false,
  onNavigateToFertilizer,
}) => {
  if (isLoading) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm animate-pulse space-y-4">
        <div className="h-5 bg-slate-200 rounded w-1/3"></div>
        <div className="h-8 bg-slate-100 rounded w-2/3"></div>
        <div className="h-16 bg-slate-50 rounded"></div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
              Day 7 Fertilizer Module
            </span>
          </div>
          <h3 className="text-base font-semibold text-slate-800">Fertilizer Recommendation</h3>
          <p className="text-xs text-slate-500 mt-1">
            Calculate stage-specific N-P-K nutrient doses and commercial bag requirements.
          </p>
        </div>
        <button
          onClick={onNavigateToFertilizer}
          className="mt-4 w-full py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-medium rounded-lg transition-colors flex items-center justify-center gap-1.5"
        >
          Open Fertilizer Planner
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  const isInactive = data.status === 'NOT_PLANTED' || data.status === 'HARVESTED';
  const currentStage = data.currentStageRecommendation;
  const primaryFertilizers = currentStage?.fertilizers || [];

  return (
    <div
      id="dashboard-fertilizer-card"
      className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between hover:border-emerald-200 transition-colors"
    >
      <div>
        {/* Header Badge */}
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 flex items-center justify-center text-emerald-700">
              <Sprout className="w-4 h-4" />
            </div>
            <div>
              <span className="text-xs font-semibold text-slate-900 block leading-tight">
                Fertilizer Planning
              </span>
              <span className="text-[11px] text-slate-500">
                {data.crop ? `${data.crop} • ${data.areaAcres} ac` : 'Farm Nutrient Balance'}
              </span>
            </div>
          </div>

          <span
            className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
              isInactive
                ? 'bg-amber-100 text-amber-800'
                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
            }`}
          >
            {data.actionBadge}
          </span>
        </div>

        {/* Content Body */}
        {isInactive ? (
          <div className="p-3.5 bg-amber-50/70 border border-amber-200/60 rounded-lg text-xs text-amber-900 my-2">
            <p className="font-medium">{data.headline}</p>
            <p className="text-[11px] text-amber-700 mt-1">{data.recommendationSummary}</p>
          </div>
        ) : (
          <div className="space-y-3 my-2">
            {/* Primary dose summary */}
            <div className="bg-slate-50 rounded-lg p-3 border border-slate-100">
              <p className="text-xs font-medium text-slate-600 mb-1.5 flex items-center justify-between">
                <span>Active Dose: {data.cropStage || 'Current Stage'}</span>
                <span className="text-[10px] text-slate-400">
                  {data.isFertigation ? '💧 Drip Fertigation' : '🌱 Soil Application'}
                </span>
              </p>

              {primaryFertilizers.length > 0 ? (
                <div className="space-y-1.5">
                  {primaryFertilizers.map((fert, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between text-xs font-semibold text-slate-800"
                    >
                      <span className="flex items-center gap-1.5">
                        <Package className="w-3.5 h-3.5 text-emerald-600" />
                        {fert.fertilizerName}
                      </span>
                      <span className="text-emerald-700 font-mono">
                        {fert.quantityPerAcreKg} kg/ac ({fert.totalQuantityKg} kg total)
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">Stage maintenance / no heavy top-dressing required.</p>
              )}
            </div>

            {/* Nutrients Target & Soil Status */}
            <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
              <span className="flex items-center gap-1">
                <FlaskConical className="w-3.5 h-3.5 text-slate-400" />
                {data.isSoilTestAdjusted ? 'Soil-Test Calibrated' : 'Regional Baseline'}
              </span>
              <span className="font-mono text-slate-600 font-medium">
                Confidence: <strong className="text-slate-800">{data.confidence}</strong>
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Footer CTA */}
      <button
        id="view-fertilizer-plan-btn"
        onClick={onNavigateToFertilizer}
        className="mt-3 w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded-lg transition-colors flex items-center justify-center gap-1.5 shadow-sm"
      >
        <span>View Full Nutrient Schedule & Calculations</span>
        <ArrowRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
