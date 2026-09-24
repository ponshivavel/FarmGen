import React from 'react';
import { X, ShieldCheck, Database, Satellite, CloudSun, TrendingUp, Sparkles, ExternalLink } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

interface DataSourcesModalProps {
  isOpen: boolean;
  onClose: () => void;
  dataSources?: Record<string, { sourceStatus: string; sourceLabel: string; isCached?: boolean }>;
  satelliteData?: any;
  weatherData?: any;
  marketData?: any;
  aiStatus?: string;
}

export const DataSourcesModal: React.FC<DataSourcesModalProps> = ({
  isOpen,
  onClose,
  dataSources,
  satelliteData,
  weatherData,
  marketData,
  aiStatus = 'DETERMINISTIC_FALLBACK',
}) => {
  const { t } = useLanguage();

  if (!isOpen) return null;

  const satStatus = satelliteData?.sourceStatus || dataSources?.satellite?.sourceStatus || (satelliteData?.isDemo ? 'DEMO_DATA' : satelliteData?.status === 'success' ? 'REAL_DATA' : 'UNAVAILABLE');
  const weatherStatus = weatherData?.sourceStatus || dataSources?.weather?.sourceStatus || (weatherData ? 'REAL_DATA' : 'UNAVAILABLE');
  const marketStatus = marketData?.sourceStatus || dataSources?.market?.sourceStatus || 'DEMO_DATA';
  const isGemini = aiStatus === 'REAL_GEMINI' || aiStatus === 'LIVE';

  return (
    <div
      id="data-sources-modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        id="data-sources-modal-content"
        className="bg-white rounded-3xl border border-slate-200/90 shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 text-left"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-200/60">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                {t('dataSources')} & Provenance
              </h3>
              <p className="text-xs text-slate-500">
                Transparent verification of real satellite, weather, and AI services
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4 py-5">
          {/* Satellite Item */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70 flex items-start gap-3.5">
            <div className="p-2.5 rounded-xl bg-white border border-slate-200 text-emerald-700 shrink-0">
              <Satellite className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase text-slate-600">
                  Vegetation Satellite
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    satStatus === 'REAL_DATA'
                      ? 'bg-emerald-100 text-emerald-800'
                      : satStatus === 'DEMO_DATA'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  {satStatus === 'REAL_DATA' ? 'REAL SENTINEL-2' : satStatus === 'DEMO_DATA' ? 'DEMO MODE' : 'OFFLINE'}
                </span>
              </div>
              <p className="text-sm font-semibold text-slate-800 mt-1">
                {satStatus === 'REAL_DATA' ? 'Copernicus Sentinel-2 Harmonized (S2_SR_HARMONIZED)' : 'Simulation / Demo Vegetation Grid'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Provides actual 10m-band multi-spectral Red, NIR (B8), and SWIR (B11) reflectance for NDVI and NDWI canopy hydration indices.
              </p>
            </div>
          </div>

          {/* Weather Item */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70 flex items-start gap-3.5">
            <div className="p-2.5 rounded-xl bg-white border border-slate-200 text-sky-700 shrink-0">
              <CloudSun className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase text-slate-600">
                  Agrometeorology Weather
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                  LIVE OPEN-METEO
                </span>
              </div>
              <p className="text-sm font-semibold text-slate-800 mt-1">
                Open-Meteo High-Resolution Numerical Model (ECMWF & GFS)
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Delivers live hourly air temperatures, relative humidity, precipitation probabilities, and reference FAO-56 evapotranspiration (ET₀).
              </p>
            </div>
          </div>

          {/* Mandi Market Item */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70 flex items-start gap-3.5">
            <div className="p-2.5 rounded-xl bg-white border border-slate-200 text-amber-700 shrink-0">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase text-slate-600">
                  APMC Mandi Commodities
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    marketStatus === 'REAL_DATA'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {marketStatus === 'REAL_DATA' ? 'LIVE APMC' : 'STATE BENCHMARK'}
                </span>
              </div>
              <p className="text-sm font-semibold text-slate-800 mt-1">
                Agmarknet Mandi Pricing & Arrivals
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Regional wholesale arrival volumes and modal prices across local district markets (Karur, Dindigul, Trichy).
              </p>
            </div>
          </div>

          {/* AI Advisor Item */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70 flex items-start gap-3.5">
            <div className="p-2.5 rounded-xl bg-white border border-slate-200 text-purple-700 shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase text-slate-600">
                  Decision Support Engine
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    isGemini
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {isGemini ? 'GEMINI 2.5 FLASH' : 'DETERMINISTIC FALLBACK'}
                </span>
              </div>
              <p className="text-sm font-semibold text-slate-800 mt-1">
                {isGemini ? 'Google Gemini LLM Grounded Agricultural Synthesis' : 'ICAR / TNAU & FAO-56 Agronomic Rule Engine'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Strict agronomic guardrails enforce safety so outputs always respect grounded soil, weather, and canopy metrics.
              </p>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 transition"
          >
            Close Details
          </button>
        </div>
      </div>
    </div>
  );
};
