import React, { useState } from 'react';
import {
  Sprout,
  Calendar,
  Layers,
  Droplets,
  FlaskConical,
  AlertCircle,
  RefreshCw,
  FileSpreadsheet,
  CheckCircle2,
} from 'lucide-react';
import { FertilizerRecommendationRequest } from '../../types/fertilizer';

interface Props {
  initialValues?: Partial<FertilizerRecommendationRequest>;
  onSubmit: (values: FertilizerRecommendationRequest) => void;
  isLoading?: boolean;
}

export const FertilizerInputForm: React.FC<Props> = ({
  initialValues,
  onSubmit,
  isLoading = false,
}) => {
  const [crop, setCrop] = useState<string>(initialValues?.crop || 'Tomato');
  const [variety, setVariety] = useState<string>(initialValues?.variety || 'Arka Rakshak (Hybrid)');
  const [cropStatus, setCropStatus] = useState<'PLANTED' | 'NOT_PLANTED' | 'HARVESTED'>(
    initialValues?.cropStatus || 'PLANTED'
  );
  const [sowingDate, setSowingDate] = useState<string>(
    initialValues?.sowingDate || '2026-06-25'
  );
  const [cropStage, setCropStage] = useState<string>(
    initialValues?.cropStage || 'Flowering & Fruit Setting'
  );
  const [areaAcres, setAreaAcres] = useState<number>(initialValues?.areaAcres || 4.2);
  const [soilType, setSoilType] = useState<string>(initialValues?.soilType || 'Red Loam');
  const [irrigationMethod, setIrrigationMethod] = useState<string>(
    initialValues?.irrigationMethod || 'Drip Irrigation'
  );
  const [isFertigation, setIsFertigation] = useState<boolean>(
    initialValues?.isFertigation || false
  );

  // Previous Fertilizer Details
  const [hasPrevFert, setHasPrevFert] = useState<boolean>(false);
  const [prevFertName, setPrevFertName] = useState<string>('NPK 19:19:19');
  const [prevFertDate, setPrevFertDate] = useState<string>('10 days ago');
  const [prevFertQty, setPrevFertQty] = useState<number>(25);

  // Soil Test Values
  const [hasSoilTest, setHasSoilTest] = useState<boolean>(false);
  const [soilN, setSoilN] = useState<string>('');
  const [soilP, setSoilP] = useState<string>('');
  const [soilK, setSoilK] = useState<string>('');
  const [soilPh, setSoilPh] = useState<string>('6.8');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const req: FertilizerRecommendationRequest = {
      crop,
      variety,
      cropStatus,
      sowingDate,
      cropStage,
      areaAcres: Number(areaAcres) || 4.2,
      soilType,
      irrigationMethod,
      isFertigation,
      previousFertilizer: hasPrevFert
        ? {
            appliedRecently: true,
            fertilizerName: prevFertName,
            appliedDate: prevFertDate,
            approxQuantityKg: prevFertQty ? Number(prevFertQty) : undefined,
          }
        : { appliedRecently: false },
      soilTest: hasSoilTest
        ? {
            nitrogenKgHa: soilN ? parseFloat(soilN) : undefined,
            phosphorusKgHa: soilP ? parseFloat(soilP) : undefined,
            potassiumKgHa: soilK ? parseFloat(soilK) : undefined,
            soilPh: soilPh ? parseFloat(soilPh) : undefined,
          }
        : undefined,
    };
    onSubmit(req);
  };

  return (
    <form
      id="fertilizer-input-form"
      onSubmit={handleSubmit}
      className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-100 gap-2">
        <div>
          <h2 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
            <Sprout className="w-5 h-5 text-emerald-600" />
            Field & Crop Agronomic Profile
          </h2>
          <p className="text-xs text-slate-500">
            Enter crop stage, soil conditions, and application method for rule-based nutrient balancing.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-slate-600">Crop Status:</label>
          <select
            id="crop-status-select"
            value={cropStatus}
            onChange={(e) => setCropStatus(e.target.value as any)}
            className={`text-xs font-semibold px-3 py-1.5 rounded-lg border focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
              cropStatus === 'PLANTED'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                : cropStatus === 'NOT_PLANTED'
                ? 'bg-amber-50 text-amber-800 border-amber-300'
                : 'bg-slate-100 text-slate-700 border-slate-300'
            }`}
          >
            <option value="PLANTED">🌱 PLANTED (Active Crop)</option>
            <option value="NOT_PLANTED">⏳ NOT PLANTED (Preparation)</option>
            <option value="HARVESTED">🌾 HARVESTED (Completed)</option>
          </select>
        </div>
      </div>

      {cropStatus !== 'PLANTED' ? (
        <div
          id="crop-status-inactive-notice"
          className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-sm flex items-start gap-3"
        >
          <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-medium">
              {cropStatus === 'NOT_PLANTED'
                ? 'No active crop. Add crop details before fertilizer planning.'
                : 'Crop harvested. Fertilizer planning paused.'}
            </p>
            <p className="text-xs text-amber-700 mt-1">
              Select <strong>PLANTED</strong> when sowing is active to calculate nutrient doses and application splits.
            </p>
          </div>
        </div>
      ) : null}

      {/* Main Parameters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Crop Selection */}
        <div>
          <label htmlFor="crop-select" className="block text-xs font-medium text-slate-700 mb-1">
            Crop Type *
          </label>
          <select
            id="crop-select"
            value={crop}
            onChange={(e) => setCrop(e.target.value)}
            disabled={cropStatus !== 'PLANTED'}
            className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-60"
          >
            <option value="Tomato">Tomato (Solanum lycopersicum)</option>
            <option value="Sugarcane">Sugarcane (Saccharum officinarum)</option>
            <option value="Maize">Maize / Corn (Zea mays)</option>
            <option value="Rice">Rice / Paddy (Oryza sativa)</option>
            <option value="Cotton">Cotton (Gossypium hirsutum)</option>
            <option value="Chilli">Chilli / Pepper (Capsicum annuum)</option>
            <option value="Groundnut">Groundnut / Peanut (Arachis hypogaea)</option>
          </select>
        </div>

        {/* Variety */}
        <div>
          <label htmlFor="variety-input" className="block text-xs font-medium text-slate-700 mb-1">
            Variety / Hybrid Name
          </label>
          <input
            id="variety-input"
            type="text"
            value={variety}
            onChange={(e) => setVariety(e.target.value)}
            placeholder="e.g. Arka Rakshak, Co 86032"
            disabled={cropStatus !== 'PLANTED'}
            className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-60"
          />
        </div>

        {/* Farm Area */}
        <div>
          <label htmlFor="farm-area-input" className="block text-xs font-medium text-slate-700 mb-1">
            Farm Area (Acres) *
          </label>
          <input
            id="farm-area-input"
            type="number"
            step="0.1"
            min="0.1"
            value={areaAcres}
            onChange={(e) => setAreaAcres(parseFloat(e.target.value) || 0)}
            className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        {/* Crop Stage */}
        <div>
          <label htmlFor="crop-stage-select" className="block text-xs font-medium text-slate-700 mb-1">
            Current Crop Stage *
          </label>
          <select
            id="crop-stage-select"
            value={cropStage}
            onChange={(e) => setCropStage(e.target.value)}
            disabled={cropStatus !== 'PLANTED'}
            className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-60"
          >
            <option value="Basal / Land Prep">Basal / Planting / Transplanting</option>
            <option value="Vegetative Growth">Vegetative Growth / Tillering</option>
            <option value="Flowering & Fruit Setting">Flowering & Fruit Setting / Peak Bloom</option>
            <option value="Fruit Maturation / Harvest">Fruit Maturation / Harvest / Ripening</option>
          </select>
        </div>

        {/* Sowing Date */}
        <div>
          <label htmlFor="sowing-date-input" className="block text-xs font-medium text-slate-700 mb-1">
            Sowing / Transplanting Date
          </label>
          <div className="relative">
            <input
              id="sowing-date-input"
              type="date"
              value={sowingDate}
              onChange={(e) => setSowingDate(e.target.value)}
              disabled={cropStatus !== 'PLANTED'}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-60"
            />
          </div>
        </div>

        {/* Soil Type */}
        <div>
          <label htmlFor="soil-type-select" className="block text-xs font-medium text-slate-700 mb-1">
            Soil Texture Type *
          </label>
          <select
            id="soil-type-select"
            value={soilType}
            onChange={(e) => setSoilType(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="Red Loam">Red Loam (Medium retention, ideal CEC)</option>
            <option value="Clay Loam">Clay Loam (High CEC, moisture retentive)</option>
            <option value="Sandy Loam">Sandy Loam (High leaching risk, split doses)</option>
            <option value="Black Soil">Black Cotton Soil (Heavy clay, high potassium)</option>
          </select>
        </div>
      </div>

      {/* Irrigation & Fertigation Switch */}
      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-sky-100 flex items-center justify-center text-sky-600">
              <Droplets className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-800">Application Method</p>
              <p className="text-xs text-slate-500">
                Choose between Granular Soil Side-Dressing or Precision Drip Fertigation
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                id="soil-application-radio"
                type="radio"
                name="appMethod"
                checked={!isFertigation}
                onChange={() => setIsFertigation(false)}
                className="w-4 h-4 text-emerald-600 focus:ring-emerald-500"
              />
              <span className="text-xs font-medium text-slate-700">Soil Application (Granular)</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                id="fertigation-radio"
                type="radio"
                name="appMethod"
                checked={isFertigation}
                onChange={() => setIsFertigation(true)}
                className="w-4 h-4 text-emerald-600 focus:ring-emerald-500"
              />
              <span className="text-xs font-medium text-slate-700">Drip Fertigation (Water-Soluble)</span>
            </label>
          </div>
        </div>

        {isFertigation && (
          <div
            id="fertigation-info-box"
            className="text-xs text-sky-800 bg-sky-50 p-3 rounded-lg border border-sky-200 flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0" />
            <span>
              <strong>Drip Fertigation Mode active:</strong> Uses 100% water-soluble grades (19:19:19, Potassium Nitrate, Soluble Urea) with split weekly injection timings.
            </span>
          </div>
        )}
      </div>

      {/* Advanced Soil Test & History Accordions */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Soil Test Input Section */}
        <div className="p-4 rounded-xl border border-slate-200 space-y-3">
          <div className="flex items-center justify-between">
            <label htmlFor="soil-test-toggle" className="flex items-center gap-2 cursor-pointer text-sm font-semibold text-slate-800">
              <FlaskConical className="w-4 h-4 text-emerald-600" />
              Soil Test Calibration
            </label>
            <input
              id="soil-test-toggle"
              type="checkbox"
              checked={hasSoilTest}
              onChange={(e) => setHasSoilTest(e.target.checked)}
              className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500"
            />
          </div>
          <p className="text-xs text-slate-500">
            {hasSoilTest
              ? 'Calibrate N-P-K recommendation based on laboratory soil test readings.'
              : 'Soil test unchecked: baseline regional agronomic benchmark will be applied.'}
          </p>

          {hasSoilTest && (
            <div id="soil-test-inputs" className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                  Available N (kg/ha)
                </label>
                <input
                  type="number"
                  placeholder="e.g. 240 (Low < 280)"
                  value={soilN}
                  onChange={(e) => setSoilN(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded focus:bg-white focus:ring-1 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                  Available P₂O₅ (kg/ha)
                </label>
                <input
                  type="number"
                  placeholder="e.g. 16 (Med 11-22)"
                  value={soilP}
                  onChange={(e) => setSoilP(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded focus:bg-white focus:ring-1 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                  Available K₂O (kg/ha)
                </label>
                <input
                  type="number"
                  placeholder="e.g. 190 (Med 120-280)"
                  value={soilK}
                  onChange={(e) => setSoilK(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded focus:bg-white focus:ring-1 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                  Soil pH (0-14)
                </label>
                <input
                  type="number"
                  step="0.1"
                  placeholder="e.g. 6.8"
                  value={soilPh}
                  onChange={(e) => setSoilPh(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded focus:bg-white focus:ring-1 focus:ring-emerald-500"
                />
              </div>
            </div>
          )}
        </div>

        {/* Previous Application Section */}
        <div className="p-4 rounded-xl border border-slate-200 space-y-3">
          <div className="flex items-center justify-between">
            <label htmlFor="prev-fert-toggle" className="flex items-center gap-2 cursor-pointer text-sm font-semibold text-slate-800">
              <Calendar className="w-4 h-4 text-emerald-600" />
              Recent Application History
            </label>
            <input
              id="prev-fert-toggle"
              type="checkbox"
              checked={hasPrevFert}
              onChange={(e) => setHasPrevFert(e.target.checked)}
              className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500"
            />
          </div>
          <p className="text-xs text-slate-500">
            {hasPrevFert
              ? 'Include recent chemical dose to safeguard against nutrient burn and salt build-up.'
              : 'No chemical fertilizers applied within the last 14 days.'}
          </p>

          {hasPrevFert && (
            <div id="prev-fert-inputs" className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                  Fertilizer Applied
                </label>
                <input
                  type="text"
                  placeholder="e.g. Urea or 19:19:19"
                  value={prevFertName}
                  onChange={(e) => setPrevFertName(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded focus:bg-white focus:ring-1 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                  Applied Timing
                </label>
                <input
                  type="text"
                  placeholder="e.g. 7 days ago"
                  value={prevFertDate}
                  onChange={(e) => setPrevFertDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded focus:bg-white focus:ring-1 focus:ring-emerald-500"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Action Footer */}
      <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3">
        <p className="text-xs text-slate-400 flex items-center gap-1.5">
          <FileSpreadsheet className="w-4 h-4 text-slate-400" />
          Deterministic ICAR / TNAU Agronomic Recommendation Model
        </p>

        <button
          id="calculate-fertilizer-btn"
          type="submit"
          disabled={isLoading}
          className="w-full sm:w-auto px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-sm rounded-lg transition-colors flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
        >
          {isLoading ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin" />
              Calculating Recommendation...
            </>
          ) : (
            <>
              <Sprout className="w-4 h-4" />
              Generate Fertilizer Plan
            </>
          )}
        </button>
      </div>
    </form>
  );
};
