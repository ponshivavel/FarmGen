import React, { useState, useEffect } from 'react';
import {
  Sprout,
  Droplets,
  Calendar,
  Layers,
  FlaskConical,
  AlertTriangle,
  Info,
  CheckCircle2,
  Package,
  ArrowRight,
  ShieldAlert,
  HelpCircle,
  FileSpreadsheet,
  ChevronDown,
  ChevronUp,
  RefreshCw,
} from 'lucide-react';
import { FertilizerRecommendationRequest, FertilizerRecommendationResponse } from '../../types/fertilizer';
import { fetchFertilizerRecommendation } from '../../services/fertilizerService';
import { FertilizerInputForm } from '../fertilizer/FertilizerInputForm';
import { FarmRecord } from '../../types/farm';

interface Props {
  currentFarm: FarmRecord;
}

export const FertilizerRecommendationPage: React.FC<Props> = ({ currentFarm }) => {
  const [request, setRequest] = useState<FertilizerRecommendationRequest>({
    crop: currentFarm.crop || 'Tomato',
    variety: currentFarm.cropVariety || 'Arka Rakshak',
    cropStatus: 'PLANTED',
    sowingDate: currentFarm.sowingDate || '2026-06-25',
    cropStage: 'Flowering & Fruit Setting',
    areaAcres: currentFarm.areaAcres || 4.2,
    soilType: currentFarm.soilType || 'Red Loam',
    irrigationMethod: currentFarm.irrigationMethod || 'Drip Irrigation',
    isFertigation: false,
    demo: false,
  });

  const [recommendation, setRecommendation] = useState<FertilizerRecommendationResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [showFormulaDetails, setShowFormulaDetails] = useState<boolean>(false);
  const [showFormModal, setShowFormModal] = useState<boolean>(false);

  const loadRecommendation = async (req: FertilizerRecommendationRequest) => {
    setIsLoading(true);
    try {
      const res = await fetchFertilizerRecommendation(req);
      setRecommendation(res);
    } catch (err) {
      console.error('Failed to load fertilizer recommendation:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadRecommendation(request);
  }, []);

  const handleFormSubmit = (newReq: FertilizerRecommendationRequest) => {
    setRequest(newReq);
    loadRecommendation(newReq);
    setShowFormModal(false);
  };

  const isInactive = recommendation?.status === 'NOT_PLANTED' || recommendation?.status === 'HARVESTED';
  const currentStage = recommendation?.currentStageRecommendation;

  return (
    <div id="fertilizer-recommendation-page" className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
              Agronomic Decision Support
            </span>
            <span className="text-xs text-slate-400 font-mono">ICAR / TNAU Benchmark</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 flex items-center gap-2">
            <Sprout className="w-8 h-8 text-emerald-600" />
            Fertilizer Recommendation Engine
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-3xl">
            Stage-specific N-P-K nutrient balancing, commercial fertilizer bag calculations, and precision fertigation schedules for sustainable crop yields.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            id="open-profile-edit-btn"
            onClick={() => setShowFormModal(!showFormModal)}
            className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-lg transition-colors flex items-center gap-2 shadow-sm"
          >
            <FlaskConical className="w-4 h-4 text-emerald-600" />
            <span>{showFormModal ? 'Hide Input Form' : 'Edit Crop & Soil Inputs'}</span>
          </button>

          <button
            id="refresh-fertilizer-btn"
            onClick={() => loadRecommendation(request)}
            disabled={isLoading}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium rounded-lg transition-colors flex items-center gap-2 shadow-sm disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Recalculate</span>
          </button>
        </div>
      </div>

      {/* Input Form (Toggleable / Top Section) */}
      {showFormModal && (
        <div className="transition-all duration-300">
          <FertilizerInputForm
            initialValues={request}
            onSubmit={handleFormSubmit}
            isLoading={isLoading}
          />
        </div>
      )}

      {/* Inactive Crop Notice if NOT_PLANTED or HARVESTED */}
      {isInactive && (
        <div
          id="inactive-crop-alert"
          className="p-5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 space-y-2"
        >
          <div className="flex items-center gap-2 font-semibold text-base text-amber-900">
            <AlertTriangle className="w-5 h-5 text-amber-600" />
            {recommendation?.headline}
          </div>
          <p className="text-sm text-amber-800">{recommendation?.recommendationSummary}</p>
          <div className="pt-2">
            <button
              onClick={() => setShowFormModal(true)}
              className="px-4 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium rounded-lg transition-colors"
            >
              Update Crop Status to PLANTED
            </button>
          </div>
        </div>
      )}

      {/* Main Agronomic Dashboard */}
      {!isInactive && recommendation && (
        <div className="space-y-6">
          {/* Top Quick Status Overview Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-medium text-slate-500 block">Crop & Variety</span>
              <span className="text-sm font-bold text-slate-800 block mt-0.5 truncate">
                {recommendation.crop}
              </span>
              <span className="text-[11px] text-emerald-700 truncate block">
                {recommendation.variety || 'Hybrid'}
              </span>
            </div>

            <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-medium text-slate-500 block">Growth Stage</span>
              <span className="text-sm font-bold text-slate-800 block mt-0.5 truncate">
                {recommendation.cropStage}
              </span>
              <span className="text-[11px] text-slate-500">
                {recommendation.cropAgeDays ? `~${recommendation.cropAgeDays} days` : 'Active'}
              </span>
            </div>

            <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-medium text-slate-500 block">Field Area</span>
              <span className="text-sm font-bold text-slate-800 block mt-0.5">
                {recommendation.areaAcres} Acres
              </span>
              <span className="text-[11px] text-slate-500">
                {(recommendation.areaAcres * 0.404686).toFixed(2)} ha
              </span>
            </div>

            <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-medium text-slate-500 block">Soil Texture</span>
              <span className="text-sm font-bold text-slate-800 block mt-0.5 truncate">
                {recommendation.soilType}
              </span>
              <span className="text-[11px] text-slate-500 truncate block">
                {recommendation.soilType.includes('Sandy') ? 'Leaching Alert' : 'Normal CEC'}
              </span>
            </div>

            <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-medium text-slate-500 block">Application Method</span>
              <span className="text-sm font-bold text-slate-800 block mt-0.5 truncate">
                {recommendation.isFertigation ? '💧 Drip Fertigation' : '🌱 Soil Placement'}
              </span>
              <span className="text-[11px] text-slate-500">
                {recommendation.isFertigation ? 'Water-Soluble' : 'Granular'}
              </span>
            </div>

            <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-medium text-slate-500 block">Confidence & Test</span>
              <span
                className={`text-xs font-bold px-2 py-0.5 rounded-full inline-block mt-0.5 ${
                  recommendation.confidence === 'HIGH'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {recommendation.confidence}
              </span>
              <span className="text-[10px] text-slate-400 block mt-0.5">
                {recommendation.isSoilTestAdjusted ? 'Lab Calibrated' : 'Baseline Profile'}
              </span>
            </div>
          </div>

          {/* Warnings Bar if Any */}
          {recommendation.warnings.length > 0 && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-900 uppercase tracking-wide">
                <ShieldAlert className="w-4 h-4 text-amber-600" />
                Agronomic Safety Guidance
              </div>
              <ul className="text-xs text-amber-800 space-y-1 list-disc list-inside">
                {recommendation.warnings.map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Current Stage Recommended Dose Card */}
          {currentStage && (
            <div
              id="active-stage-recommendation-card"
              className="bg-white rounded-2xl border-2 border-emerald-500/30 p-6 shadow-sm space-y-5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                <div>
                  <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                    Immediate Action • {currentStage.stage}
                  </span>
                  <h2 className="text-xl font-bold text-slate-900 mt-2">{recommendation.headline}</h2>
                  <p className="text-xs text-slate-500 mt-0.5">{currentStage.timingDescription}</p>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <span className="text-xs text-slate-400 block">Application Frequency</span>
                    <span className="text-sm font-semibold text-slate-800">
                      {currentStage.splitsCount} split{currentStage.splitsCount > 1 ? 's' : ''}{' '}
                      {recommendation.isFertigation ? '(weekly intervals)' : ''}
                    </span>
                  </div>
                </div>
              </div>

              {/* Target Nutrients Bar */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/80 flex flex-wrap items-center justify-around gap-4 text-center">
                <div>
                  <span className="text-xs font-medium text-slate-500">Target Nitrogen (N)</span>
                  <p className="text-lg font-extrabold text-blue-700 font-mono">
                    {currentStage.targetNutrients.N} <span className="text-xs font-normal">kg/acre</span>
                  </p>
                </div>
                <div className="h-8 w-px bg-slate-200 hidden sm:block"></div>
                <div>
                  <span className="text-xs font-medium text-slate-500">Target Phosphorus (P₂O₅)</span>
                  <p className="text-lg font-extrabold text-amber-700 font-mono">
                    {currentStage.targetNutrients.P2O5} <span className="text-xs font-normal">kg/acre</span>
                  </p>
                </div>
                <div className="h-8 w-px bg-slate-200 hidden sm:block"></div>
                <div>
                  <span className="text-xs font-medium text-slate-500">Target Potassium (K₂O)</span>
                  <p className="text-lg font-extrabold text-purple-700 font-mono">
                    {currentStage.targetNutrients.K2O} <span className="text-xs font-normal">kg/acre</span>
                  </p>
                </div>
              </div>

              {/* Commercial Fertilizers Grid */}
              <div>
                <h3 className="text-sm font-bold text-slate-800 mb-3 flex items-center gap-2">
                  <Package className="w-4 h-4 text-emerald-600" />
                  Commercial Fertilizer Doses for Farm ({recommendation.areaAcres} Acres)
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {currentStage.fertilizers.map((fert, idx) => (
                    <div
                      key={idx}
                      className="bg-emerald-50/40 rounded-xl border border-emerald-200/80 p-4 flex flex-col justify-between space-y-3"
                    >
                      <div>
                        <div className="flex items-start justify-between">
                          <h4 className="text-sm font-bold text-slate-900">{fert.fertilizerName}</h4>
                          <span className="text-[10px] font-semibold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">
                            {fert.nutrientGrade}
                          </span>
                        </div>

                        <div className="mt-3 space-y-1">
                          <div className="flex items-baseline justify-between">
                            <span className="text-xs text-slate-500">Dose per Acre:</span>
                            <span className="text-sm font-mono font-bold text-emerald-800">
                              {fert.quantityPerAcreKg} kg/ac
                            </span>
                          </div>
                          <div className="flex items-baseline justify-between">
                            <span className="text-xs text-slate-500">Total Farm Quantity:</span>
                            <span className="text-base font-mono font-extrabold text-slate-900">
                              {fert.totalQuantityKg} kg
                            </span>
                          </div>
                          {fert.commercialBags && (
                            <div className="flex items-baseline justify-between pt-1 border-t border-emerald-100">
                              <span className="text-xs font-medium text-slate-600">Standard Bags:</span>
                              <span className="text-xs font-semibold text-emerald-700 bg-white px-2 py-0.5 rounded border border-emerald-200">
                                {fert.commercialBags}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="text-[11px] text-slate-500 bg-white p-2 rounded border border-emerald-100">
                        <span className="font-mono text-emerald-900 block font-medium">
                          Formula: {fert.calculationFormula}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Practical Field Guidance */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wide flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Stage Application Best Practices
                </h4>
                <ul className="text-xs text-slate-600 space-y-1 list-disc list-inside">
                  {currentStage.applicationTips.map((tip, idx) => (
                    <li key={idx}>{tip}</li>
                  ))}
                  {recommendation.isFertigation ? (
                    <li>
                      Inject fertilizers during the middle 50% of the drip cycle, then flush lines for 15 minutes with fresh water.
                    </li>
                  ) : (
                    <li>
                      Ensure adequate soil moisture before application; incorporate granular fertilizers into the top 5-7 cm of soil.
                    </li>
                  )}
                </ul>
              </div>
            </div>
          )}

          {/* Full Seasonal Crop Schedule Matrix */}
          {recommendation.fullCropSchedule.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Calendar className="w-5 h-5 text-emerald-600" />
                    Full Season Crop Fertilizer Schedule
                  </h3>
                  <p className="text-xs text-slate-500">
                    Complete growth cycle nutrient splits based on regional university recommendations.
                  </p>
                </div>

                <div className="flex items-center gap-4 text-xs font-mono text-slate-600">
                  <span>
                    Total N: <strong>{recommendation.totalSeasonNutrientsKgAcre.N}</strong> kg/ac
                  </span>
                  <span>
                    P₂O₅: <strong>{recommendation.totalSeasonNutrientsKgAcre.P2O5}</strong> kg/ac
                  </span>
                  <span>
                    K₂O: <strong>{recommendation.totalSeasonNutrientsKgAcre.K2O}</strong> kg/ac
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 text-xs font-semibold uppercase bg-slate-50">
                      <th className="py-3 px-4">Growth Stage</th>
                      <th className="py-3 px-4">Timing (DAS / DAT)</th>
                      <th className="py-3 px-4">Target Nutrients (N:P:K)</th>
                      <th className="py-3 px-4">Recommended Fertilizers & Doses</th>
                      <th className="py-3 px-4">Application Method</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {recommendation.fullCropSchedule.map((stageItem, sIdx) => {
                      const isActive = stageItem.stage === recommendation.cropStage;
                      return (
                        <tr
                          key={sIdx}
                          className={`${
                            isActive ? 'bg-emerald-50/60 font-medium' : 'hover:bg-slate-50/50'
                          } transition-colors`}
                        >
                          <td className="py-3.5 px-4 font-semibold text-slate-800">
                            <div className="flex items-center gap-2">
                              {isActive && (
                                <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
                              )}
                              {stageItem.stage}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-slate-600">{stageItem.timingDescription}</td>
                          <td className="py-3.5 px-4 font-mono text-slate-700">
                            N: {stageItem.targetNutrients.N} | P: {stageItem.targetNutrients.P2O5} | K:{' '}
                            {stageItem.targetNutrients.K2O} kg/ac
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="space-y-1">
                              {stageItem.fertilizers.map((f, fIdx) => (
                                <div key={fIdx} className="text-slate-800">
                                  <strong>{f.fertilizerName}</strong>:{' '}
                                  <span className="font-mono text-emerald-800">
                                    {f.quantityPerAcreKg} kg/ac ({f.totalQuantityKg} kg total)
                                  </span>
                                </div>
                              ))}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-slate-500">{stageItem.applicationMethod}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Transparent Mathematics & Provenance Accordion */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
            <button
              onClick={() => setShowFormulaDetails(!showFormulaDetails)}
              className="w-full p-4 text-left flex items-center justify-between bg-slate-50/60 hover:bg-slate-100/60 transition-colors"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span>Transparent Nutrient Balance Calculations & Provenance</span>
              </div>
              {showFormulaDetails ? (
                <ChevronUp className="w-4 h-4 text-slate-500" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-500" />
              )}
            </button>

            {showFormulaDetails && (
              <div className="p-5 border-t border-slate-200 text-xs text-slate-600 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <h5 className="font-bold text-slate-800">1. Agronomic Nutrient Formula</h5>
                    <p>
                      Nutrient doses are computed per acre from regional agricultural university standards (ICAR/TNAU) and apportioned across stage-specific physiological absorption curves.
                    </p>
                    <ul className="list-disc list-inside space-y-1 font-mono text-[11px] text-slate-700">
                      <li>DAP Quantity = Target P₂O₅ ÷ 0.46 (46% P₂O₅)</li>
                      <li>N supplied by DAP = DAP Quantity × 0.18 (18% N)</li>
                      <li>Net N required = Max(0, Target N − N from DAP)</li>
                      <li>Urea Quantity = Net N required ÷ 0.46 (46% N)</li>
                      <li>MOP Quantity = Target K₂O ÷ 0.60 (60% K₂O)</li>
                    </ul>
                  </div>

                  <div className="space-y-2">
                    <h5 className="font-bold text-slate-800">2. Soil Test Calibration Factors</h5>
                    <p>{recommendation.soilTestSummary}</p>
                    <ul className="list-disc list-inside space-y-1 text-slate-700">
                      <li>Low Soil Fertility Index: +25% nutrient dose to replenish soil reserve.</li>
                      <li>Medium Soil Fertility Index: 100% standard baseline dose.</li>
                      <li>High Soil Fertility Index: -25% dose reduction to prevent luxury consumption.</li>
                    </ul>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span>Data Origin: {Object.entries(recommendation.dataSources).map(([k, v]) => `${k}: ${v}`).join(' | ')}</span>
                  <span>Calculated at: {new Date(recommendation.calculatedAt).toLocaleString()}</span>
                </div>
              </div>
            )}
          </div>

          {/* Mandatory Agronomic Disclaimer */}
          <div
            id="fertilizer-disclaimer"
            className="p-4 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-600 flex items-start gap-3"
          >
            <Info className="w-5 h-5 text-slate-500 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-slate-800">Decision Support Disclaimer</p>
              <p className="mt-0.5">{recommendation.disclaimer}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
