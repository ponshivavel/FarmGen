import React, { useState, useEffect, useCallback } from 'react';
import {
  ArrowLeft,
  Droplets,
  Clock,
  Zap,
  TrendingDown,
  CloudRain,
  Sparkles,
  Info,
  Calendar,
  Layers,
  Settings2,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Radio,
  Sliders,
  ShieldCheck,
} from 'lucide-react';
import { SmartIrrigationPlan } from '../../types/irrigation';
import { FarmProfile, NavRoute } from '../../types/farm';
import { FarmWeatherData } from '../../types/weather';
import { SatelliteAnalysisResult } from '../../types/satellite';
import { getFarmProfile } from '../../services/farmService';
import { getWeather } from '../../services/weatherService';
import { getLatestSatelliteAnalysis } from '../../services/satelliteService';
import { getSmartIrrigationPlan } from '../../services/irrigationService';
import { getFarmCenter } from '../../utils/geoUtils';
import { DemoBadge } from '../common/DemoBadge';
import { LoadingState } from '../common/LoadingState';
import { ErrorState } from '../common/ErrorState';
import { FarmWaterZoneCard } from '../water-zone/FarmWaterZoneCard';

interface IrrigationPageProps {
  onNavigate: (route: NavRoute) => void;
}

export const IrrigationPage: React.FC<IrrigationPageProps> = ({ onNavigate }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [farm, setFarm] = useState<FarmProfile | null>(null);
  const [weatherData, setWeatherData] = useState<FarmWeatherData | null>(null);
  const [satelliteData, setSatelliteData] = useState<SatelliteAnalysisResult | null>(null);
  const [plan, setPlan] = useState<SmartIrrigationPlan | null>(null);
  const [recalculating, setRecalculating] = useState(false);

  // User adjustable controls
  const [selectedCropStage, setSelectedCropStage] = useState('Flowering & Fruit Setting');
  const [selectedIrrigationMethod, setSelectedIrrigationMethod] = useState('Drip Irrigation');
  const [selectedSoilType, setSelectedSoilType] = useState('Red Loam');
  const [pumpFlowRate, setPumpFlowRate] = useState<string>('18000');
  const [minRainSkipMm, setMinRainSkipMm] = useState<number>(5.0);
  const [minRainProbSkip, setMinRainProbSkip] = useState<number>(60);
  const [includePumpFlow, setIncludePumpFlow] = useState<boolean>(true);

  const loadData = useCallback(async (forceRefresh = false) => {
    try {
      setLoading(true);
      setError(null);

      const farmProfile = await getFarmProfile();
      setFarm(farmProfile);

      if (farmProfile.soilType) setSelectedSoilType(farmProfile.soilType);
      if (farmProfile.irrigationType) setSelectedIrrigationMethod(farmProfile.irrigationType);

      const coords = getFarmCenter(farmProfile);

      // Load weather and satellite concurrently
      const [weather, satellite] = await Promise.all([
        getWeather(coords.latitude, coords.longitude, { forceRefresh }),
        getLatestSatelliteAnalysis(farmProfile, { forceRefresh }),
      ]);

      setWeatherData(weather);
      setSatelliteData(satellite);

      // Request smart irrigation plan from Python backend
      const irrigationPlan = await getSmartIrrigationPlan(
        farmProfile,
        weather,
        satellite,
        forceRefresh
      );

      setPlan(irrigationPlan);
    } catch (err: any) {
      console.error('Failed to load irrigation data:', err);
      setError(err?.message || 'Unable to generate smart irrigation plan.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRecalculate = async () => {
    if (!farm) return;
    try {
      setRecalculating(true);
      const parsedPumpFlow = includePumpFlow && pumpFlowRate ? parseFloat(pumpFlowRate) : null;

      const res = await fetch('/api/irrigation/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          farmId: farm.id,
          farmName: farm.name,
          crop: farm.crop,
          cropVariety: farm.cropVariety || 'Arka Rakshak',
          cropStage: selectedCropStage,
          sowingDate: farm.sowingDate,
          areaAcres: farm.areaAcres,
          soilType: selectedSoilType,
          irrigationMethod: selectedIrrigationMethod,
          pumpFlowRateLph: parsedPumpFlow,
          minRainSkipMm,
          minRainProbSkip,
          satelliteNdwi: satelliteData?.ndwi?.mean ?? 0.12,
          satelliteNdvi: satelliteData?.ndvi?.mean ?? 0.68,
          forecast: weatherData?.forecast?.map((f) => ({
            date: f.date,
            dayName: f.dayName,
            isoDate: f.isoDate,
            tempMax: f.tempMax,
            tempMin: f.tempMin,
            precipitationSum: f.precipitationSum,
            rainProb: f.rainProb,
            et0Evapotranspiration: f.et0Evapotranspiration,
            condition: f.condition,
          })),
          demo: false,
        }),
      });

      if (!res.ok) throw new Error('Recalculation failed');
      const updatedPlan: SmartIrrigationPlan = await res.json();
      setPlan(updatedPlan);
    } catch (err: any) {
      console.warn('Backend recalculate failed:', err);
    } finally {
      setRecalculating(false);
    }
  };

  if (loading) {
    return (
      <div className="py-12 max-w-7xl mx-auto px-4 sm:px-6">
        <LoadingState
          message="Calculating crop evapotranspiration (ETc), SCS effective rainfall, and pump runtime..."
          minHeight="min-h-[350px]"
        />
      </div>
    );
  }

  if (error || !plan) {
    return (
      <div className="py-12 max-w-xl mx-auto px-4 sm:px-6">
        <ErrorState
          message={error || 'Failed to load smart irrigation plan.'}
          onRetry={() => loadData(true)}
        />
      </div>
    );
  }

  // Gracefully handle NOT_PLANTED or HARVESTED crop status
  if (plan.available === false || !plan.todayRecommendation) {
    return (
      <div id="irrigation-management-page" className="max-w-4xl mx-auto space-y-6 py-8">
        <div className="flex items-center justify-between">
          <button
            id="back-to-dashboard-btn"
            onClick={() => onNavigate('/dashboard')}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200/80 shadow-xs transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Dashboard</span>
          </button>
        </div>

        <div id="irrigation-inactive-card" className="bg-white rounded-3xl border border-slate-200 p-8 sm:p-12 text-center space-y-4 shadow-xs">
          <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto ring-8 ring-amber-50/50">
            <Droplets className="w-8 h-8" />
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
            {plan.status === 'HARVESTED' ? 'Crop Harvested' : 'No Active Crop Planted'}
          </h2>
          <p className="text-slate-500 text-sm max-w-md mx-auto leading-relaxed">
            {plan.message || 'Crop water balance modeling requires an active crop. Go to Settings or My Farm to configure your crop, sowing date, and irrigation parameters.'}
          </p>
          <div className="pt-3">
            <button
              id="goto-settings-from-irrigation-btn"
              onClick={() => onNavigate('/settings')}
              className="px-6 py-2.5 rounded-xl bg-emerald-600 text-white font-semibold text-sm hover:bg-emerald-700 transition shadow-sm inline-flex items-center gap-2"
            >
              <span>Configure Crop in Settings</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const today = plan.todayRecommendation;
  const isSkip = today.action === 'SKIP_TODAY';
  const isDemoSatellite = plan.dataSources?.satelliteStatus === 'DEMO_DATA' || plan.isDemo;

  return (
    <div id="irrigation-management-page" className="max-w-7xl mx-auto space-y-6 pb-12">
      {/* Top Breadcrumb & Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          id="back-to-dashboard-btn"
          onClick={() => onNavigate('/dashboard')}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200/80 shadow-xs transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Dashboard</span>
        </button>

        <div className="flex items-center gap-2">
          {/* Subtle & truthful satellite status label (Rule 3) */}
          {plan.dataSources?.satelliteStatus === 'UNAVAILABLE' ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-500 border border-slate-200">
              <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
              Satellite insights temporarily unavailable
            </span>
          ) : isDemoSatellite ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
              <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
              Simulated satellite data
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
              Satellite data available
            </span>
          )}
          <button
            id="refresh-irrigation-btn"
            onClick={() => loadData(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200/80 shadow-xs transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Plan</span>
          </button>
        </div>
      </div>

      {/* Page Title Header */}
      <div className="space-y-1">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shadow-xs">
            <Droplets className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Smart Irrigation Decision Engine
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Field-scale FAO-56 crop water balance modeling, SCS effective rainfall estimates, Sentinel-2 canopy hydration, and pump runtime calculation.
            </p>
          </div>
        </div>
      </div>

      {/* Interactive Agronomic Parameters Tuning Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <span className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
            <Sliders className="w-4 h-4 text-blue-600" />
            Agronomic &amp; Hydraulic Parameters Configuration
          </span>
          <span className="text-xs text-slate-400">
            {farm?.name || 'Green Valley Farm'} • {plan.areaAcres} Acres ({farm?.crop || 'Tomato'})
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Crop Growth Stage
            </label>
            <select
              value={selectedCropStage}
              onChange={(e) => setSelectedCropStage(e.target.value)}
              className="w-full text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              <option value="Initial">Initial / Seedling (Kc 0.60)</option>
              <option value="Vegetative">Vegetative Growth (Kc 0.85)</option>
              <option value="Flowering & Fruit Setting">Flowering & Fruit Setting (Kc 1.15)</option>
              <option value="Maturity">Maturity / Harvest (Kc 0.80)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Soil Type (AWC)
            </label>
            <select
              value={selectedSoilType}
              onChange={(e) => setSelectedSoilType(e.target.value)}
              className="w-full text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              <option value="Red Loam">Red Loam (AWC: 130 mm/m)</option>
              <option value="Clay Loam">Clay Loam (AWC: 160 mm/m)</option>
              <option value="Sandy Loam">Sandy Loam (AWC: 100 mm/m)</option>
              <option value="Black Soil">Black Soil (AWC: 180 mm/m)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Irrigation Method (Ea)
            </label>
            <select
              value={selectedIrrigationMethod}
              onChange={(e) => setSelectedIrrigationMethod(e.target.value)}
              className="w-full text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              <option value="Drip Irrigation">Drip Irrigation (90% eff.)</option>
              <option value="Sprinkler">Micro-Sprinkler (75% eff.)</option>
              <option value="Furrow / Basin">Furrow / Flood (55% eff.)</option>
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-600">
                Pump Flow Rate (LPH)
              </label>
              <label className="flex items-center gap-1 text-[10px] text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includePumpFlow}
                  onChange={(e) => setIncludePumpFlow(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-0 w-3 h-3"
                />
                <span>Active</span>
              </label>
            </div>
            <input
              type="number"
              value={pumpFlowRate}
              disabled={!includePumpFlow}
              onChange={(e) => setPumpFlowRate(e.target.value)}
              placeholder="e.g. 18000"
              className="w-full text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:outline-none disabled:opacity-50"
            />
          </div>

          <div className="flex items-end">
            <button
              onClick={handleRecalculate}
              disabled={recalculating}
              className="w-full py-2 px-4 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 transition-colors flex items-center justify-center gap-2 shadow-xs disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${recalculating ? 'animate-spin' : ''}`} />
              <span>{recalculating ? 'Calculating...' : 'Recalculate Model'}</span>
            </button>
          </div>
        </div>

        {/* Rain-Skip Threshold Configuration */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <CloudRain className="w-4 h-4 text-blue-500" />
            <span className="font-semibold text-slate-700">Rain-Skip Thresholds:</span>
            <span>Skip if Forecast Rain &ge;</span>
            <input
              type="number"
              step="0.5"
              value={minRainSkipMm}
              onChange={(e) => setMinRainSkipMm(parseFloat(e.target.value) || 0)}
              className="w-14 px-2 py-1 text-center bg-slate-100 rounded-md font-bold text-slate-900 border border-slate-200 text-xs"
            />
            <span>mm with Prob &ge;</span>
            <input
              type="number"
              value={minRainProbSkip}
              onChange={(e) => setMinRainProbSkip(parseInt(e.target.value) || 0)}
              className="w-14 px-2 py-1 text-center bg-slate-100 rounded-md font-bold text-slate-900 border border-slate-200 text-xs"
            />
            <span>%</span>
          </div>

          <div className="text-[11px] text-slate-400">
            Confidence: <strong className="text-slate-700">{plan.confidence}</strong>
          </div>
        </div>
      </div>

      {/* Main Today's Recommendation Banner (Primary Action Prominent at Top, Rule 6) */}
      <div
        className={`p-6 rounded-2xl border ${
          isSkip
            ? 'bg-amber-50/70 border-amber-200 text-amber-950'
            : 'bg-gradient-to-br from-blue-50/80 via-sky-50/50 to-emerald-50/60 border-blue-200 text-slate-900'
        } shadow-xs space-y-4`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-3xl">
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                  isSkip
                    ? 'bg-amber-200 text-amber-900'
                    : 'bg-blue-600 text-white shadow-xs'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                {today.actionBadge}
              </span>
              <span className="text-xs text-slate-500 font-semibold">
                {plan.crop} ({plan.cropStage}) • Karur District
              </span>
            </div>

            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              {today.headline}
            </h2>

            <p className="text-sm text-slate-600 leading-relaxed">
              {today.advisory}
            </p>
          </div>

          {/* Key Metrics Display */}
          <div className="grid grid-cols-2 gap-3 shrink-0 bg-white/80 backdrop-blur-xs p-4 rounded-xl border border-blue-100 shadow-xs">
            <div className="space-y-0.5">
              <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Run Duration
              </div>
              <div className="text-base font-bold text-blue-700">
                {today.dripRunTimeFormatted || (plan.pumpFlowProvided ? 'Calculated on pump start' : 'Configure pump in settings')}
              </div>
              <div className="text-[11px] text-slate-500">
                {today.optimalTimeWindow ? `Window: ${today.optimalTimeWindow}` : 'Morning / Evening recommended'}
              </div>
            </div>

            <div className="space-y-0.5">
              <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Total Volume
              </div>
              <div className="text-base font-bold text-emerald-700">
                {today.waterVolumeLiters.toLocaleString()} L
              </div>
              <div className="text-[11px] text-slate-500">
                Water Depth: {today.waterVolumeMm} mm
              </div>
            </div>
          </div>
        </div>

        {/* Actionable Fertigation Protocol Note (Rule 8: Preserved concise and actionable) */}
        {today.fertigationTip && (
          <div className="pt-3 border-t border-blue-200/60 flex items-start gap-2 text-xs text-blue-900 font-medium">
            <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <span>
              <strong>Fertigation Protocol:</strong> {today.fertigationTip}
            </span>
          </div>
        )}
      </div>

      {/* 3 Streamlined Agronomic Context Cards (Removed redundant Gross NIR/Ea breakout, Rule 5) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* 1. Weather-derived: Evapotranspiration */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md">
              Weather-derived
            </span>
            <span className="text-[10px] text-slate-400">Open-Meteo</span>
          </div>
          <div>
            <div className="text-xs text-slate-500 font-medium">Ref. Evapotranspiration (ET₀)</div>
            <div className="text-xl font-bold text-slate-900 mt-0.5">
              {plan.referenceEt0Mm} <span className="text-xs font-normal text-slate-500">mm/day</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Rain Forecast: <strong>{today.weatherFactor.split('|')[1] || '0 mm'}</strong>
            </div>
          </div>
        </div>

        {/* 2. Satellite-derived: Canopy Hydration */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
              Satellite-derived
            </span>
            <span className="text-[10px] text-slate-400">Sentinel-2</span>
          </div>
          <div>
            <div className="text-xs text-slate-500 font-medium">Canopy Hydration (NDWI)</div>
            <div className="text-xl font-bold text-emerald-700 mt-0.5 truncate">
              {plan.canopyWaterStatus?.statusLabel || plan.waterStressLabel}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              NDWI: <strong>{plan.canopyWaterStatus?.ndwiValue ?? '0.12'}</strong> (Canopy index, not soil %)
              {isDemoSatellite && (
                <span className="block text-[10px] text-slate-400 mt-0.5">Simulated satellite data</span>
              )}
            </div>
          </div>
        </div>

        {/* 3. Field & Crop Need: Crop ETc */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md">
              Crop Water Need
            </span>
            <span className="text-[10px] text-slate-400">FAO-56 Model</span>
          </div>
          <div>
            <div className="text-xs text-slate-500 font-medium">Crop Transpiration (ETc)</div>
            <div className="text-xl font-bold text-blue-600 mt-0.5">
              {plan.cropEvapotranspirationEtcMm} <span className="text-xs font-normal text-slate-500">mm/day</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Area: <strong>{plan.areaAcres} Acres</strong> • Pump:{' '}
              <strong>{plan.pumpFlowProvided ? `${plan.pumpFlowRateLph?.toLocaleString()} L/h` : 'Not configured'}</strong>
            </div>
          </div>
        </div>
      </div>

      {/* 7-Day Precision Irrigation Schedule Table with Plain-Language Column Headings (Rule 7) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-blue-600" />
            <h3 className="text-base font-bold text-slate-900">
              7-Day Precision Irrigation Schedule
            </h3>
          </div>
          <span className="text-xs text-slate-400 font-medium">
            Dynamic Weather Adaption (SCS Effective Rainfall)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                <th className="py-3.5 px-4">Date / Day</th>
                <th className="py-3.5 px-4">Weather &amp; Rain</th>
                <th className="py-3.5 px-4">Evapotranspiration</th>
                <th className="py-3.5 px-4">Crop Water Need</th>
                <th className="py-3.5 px-4">Effective Rain</th>
                <th className="py-3.5 px-4">Irrigation Depth</th>
                <th className="py-3.5 px-4">Water Volume</th>
                <th className="py-3.5 px-4">Pump Run Time</th>
                <th className="py-3.5 px-4">Recommendation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {plan.weeklySchedule.map((day, idx) => {
                const isToday = idx === 0;
                const isRainSkip = day.action === 'SKIP_RAIN';

                return (
                  <tr
                    key={day.isoDate || idx}
                    className={`transition-colors ${
                      isToday
                        ? 'bg-blue-50/50 font-medium'
                        : isRainSkip
                        ? 'bg-amber-50/30'
                        : 'hover:bg-slate-50/60'
                    }`}
                  >
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900 flex items-center gap-1.5">
                        {day.dayName}
                        {isToday && (
                          <span className="px-1.5 py-0.5 rounded-sm bg-blue-600 text-white text-[10px]">
                            Today
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400">{day.date}</div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="text-slate-800">
                        {day.tempMax}&deg;C / {day.tempMin}&deg;C
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {day.rainMm > 0 ? (
                          <span className="text-amber-600 font-semibold inline-flex items-center gap-1">
                            <CloudRain className="w-3 h-3 shrink-0" />
                            <span>{day.rainMm}mm ({day.rainProbability}%)</span>
                          </span>
                        ) : (
                          <span>0 mm rain</span>
                        )}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 font-mono">{day.referenceEt0Mm} mm</td>
                    <td className="py-3.5 px-4 font-mono text-blue-600">{day.cropEtcMm} mm</td>
                    <td className="py-3.5 px-4 font-mono text-slate-500">{day.effectiveRainMm} mm</td>

                    <td className="py-3.5 px-4 font-mono">
                      {isRainSkip ? (
                        <span className="text-slate-400">0.0 mm</span>
                      ) : (
                        <span className="font-bold text-slate-900">{day.grossIrrigationMm} mm</span>
                      )}
                    </td>

                    <td className="py-3.5 px-4 font-mono">
                      {isRainSkip ? (
                        <span className="text-slate-400">0 L</span>
                      ) : (
                        <span className="font-bold text-emerald-700">
                          {day.waterVolumeLiters.toLocaleString()} L
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 px-4">
                      {isRainSkip ? (
                        <span className="text-amber-700 font-semibold">Held (Rain)</span>
                      ) : (
                        <div>
                          <div className="font-bold text-blue-700">{day.dripRunTimeFormatted}</div>
                          <div className="text-[10px] text-slate-400">{day.timeWindow}</div>
                        </div>
                      )}
                    </td>

                    <td className="py-3.5 px-4">
                      {isRainSkip ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
                          <CloudRain className="w-3 h-3 text-amber-600" />
                          Rain Skip
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-100 text-blue-800">
                          <CheckCircle2 className="w-3 h-3 text-blue-600" />
                          Irrigate
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Conservation & Resource Impact Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
            <TrendingDown className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Water Conserved
            </div>
            <div className="text-xl font-bold text-blue-700 mt-0.5">
              {plan.savingsMetrics.litersSavedVsFlood.toLocaleString()} Liters
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              <strong>{plan.savingsMetrics.percentWaterSaved}% savings</strong> vs conventional flood
            </div>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600 shrink-0">
            <Zap className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Pump Energy Saved
            </div>
            <div className="text-xl font-bold text-amber-700 mt-0.5">
              {plan.savingsMetrics.powerSavedKwh} kWh
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              Estimated electricity reduction
            </div>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Operational Cost Savings
            </div>
            <div className="text-xl font-bold text-emerald-700 mt-0.5">
              ₹{plan.savingsMetrics.costSavingsInr.toLocaleString()}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              Consolidated weekly resource gain
            </div>
          </div>
        </div>
      </div>

      {/* Spatial Water-Zone & Canopy Hydration Map */}
      {farm?.id && (
        <FarmWaterZoneCard farmId={farm.id} />
      )}
    </div>
  );
};
