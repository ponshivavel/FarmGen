import React from 'react';
import { ArrowLeft, Clock, Sparkles } from 'lucide-react';
import { NavRoute } from '../../types/farm';

interface PlaceholderPageProps {
  route: NavRoute;
  onBackToDashboard: () => void;
}

export const PlaceholderPage: React.FC<PlaceholderPageProps> = ({
  route,
  onBackToDashboard,
}) => {
  const getPageInfo = (path: NavRoute) => {
    switch (path) {
      case '/my-farm':
        return {
          title: 'My Farm & Cadastral Boundaries',
          emoji: '🗺️',
          description:
            'Interactive multi-parcel manager, soil profile logs, and high-resolution satellite imagery comparison layers.',
          futureModule: 'Google Earth Engine & Farm GeoJSON integration',
        };
      case '/irrigation':
        return {
          title: 'Smart Irrigation Planning',
          emoji: '💧',
          description:
            'Crop-coefficient water requirement calculations, soil moisture sensor telemetry, and automated drip scheduling.',
          futureModule: 'IoT Sensor Webhooks & Open-Meteo Evapotranspiration models',
        };
      case '/crop-recommendation':
        return {
          title: 'Crop & Fertilizer Recommendation',
          emoji: '🌱',
          description:
            'Soil nutrient (N-P-K, pH, EC) analysis and seasonal crop rotation recommendations suited for Karur agro-climatic zone.',
          futureModule: 'ICAR Agronomy models & Regional Soil Testing Lab APIs',
        };
      case '/market':
        return {
          title: 'Market Intelligence & APMC Trends',
          emoji: '📈',
          description:
            'Wholesale Mandi price comparison across Tamil Nadu (Karur, Dindigul, Trichy) and historical arrival volume analytics.',
          futureModule: 'Data.gov.in Agmarknet live price feed connector',
        };
      case '/ai-advisor':
        return {
          title: 'FarmGen AI Agronomist Advisor',
          emoji: '🤖',
          description:
            'Conversational multilingual assistant answering pest identification, disease treatment, and fertigation queries.',
          futureModule: 'Gemini 2.5 Flash / Pro via server-side GoogleGenAI SDK',
        };
      case '/analytics':
        return {
          title: 'Farm Yield & Historical Analytics',
          emoji: '📊',
          description:
            'Multi-season NDVI tracking, cumulative rainfall logs, input expenditure, and harvest yield records.',
          futureModule: 'Supabase database analytical rollups',
        };
      case '/settings':
        return {
          title: 'Settings & Farm Profile',
          emoji: '⚙️',
          description:
            'Configure farm boundaries, units of measurement, language preferences (Tamil / English), and API credentials.',
          futureModule: 'User preferences & API key management',
        };
      default:
        return {
          title: 'Feature Under Construction',
          emoji: '🌱',
          description: 'This module will be connected in future iterations of FarmGen.',
          futureModule: 'FarmGen Core API',
        };
    }
  };

  const info = getPageInfo(route);

  return (
    <div
      id="placeholder-page-container"
      className="max-w-3xl mx-auto py-12 px-4 sm:px-6 text-center space-y-6"
    >
      <div className="w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 text-3xl flex items-center justify-center mx-auto shadow-xs">
        {info.emoji}
      </div>

      <div className="space-y-2">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
          <Clock className="w-3.5 h-3.5 text-amber-600" />
          Coming soon in next release
        </span>
        <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
          {info.title}
        </h2>
        <p className="text-sm sm:text-base text-slate-600 max-w-xl mx-auto font-normal">
          {info.description}
        </p>
      </div>

      {/* Architecture Integration Notice */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 text-left max-w-lg mx-auto shadow-2xs">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
          <Sparkles className="w-4 h-4 text-emerald-600" />
          <span>Planned Architecture Integration</span>
        </div>
        <p className="text-xs font-mono text-emerald-800 bg-emerald-50/70 p-3 rounded-xl border border-emerald-100/80">
          {info.futureModule}
        </p>
      </div>

      <div>
        <button
          id="back-to-dashboard-btn"
          type="button"
          onClick={onBackToDashboard}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-sm bg-emerald-600 hover:bg-emerald-700 text-white transition shadow-sm active:scale-[0.99]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Dashboard</span>
        </button>
      </div>
    </div>
  );
};
