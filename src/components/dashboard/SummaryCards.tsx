import React from 'react';
import {
  TrendingUp,
  CloudRain,
  Droplets,
  ArrowUpRight,
  Clock,
  HelpCircle,
  Wind,
  RefreshCw,
  MapPin,
  Satellite,
  Info,
  Sprout,
  CloudSun,
  AlertTriangle,
} from 'lucide-react';
import { SummaryCardData } from '../../types/farm';
import { CurrentWeather } from '../../types/weather';
import { SatelliteAnalysisResult } from '../../types/satellite';

interface SummaryCardsProps {
  data: SummaryCardData;
  currentWeather?: CurrentWeather | null;
  weatherLoading?: boolean;
  weatherError?: string | null;
  onRetryWeather?: () => void;
  satelliteAnalysis?: SatelliteAnalysisResult | null;
  satelliteLoading?: boolean;
  satelliteError?: string | null;
  onRetrySatellite?: () => void;
  locationName?: string;
  noFarm?: boolean;
  onNavigate?: (route: string) => void;
  marketData?: any;
}

export const SummaryCards: React.FC<SummaryCardsProps> = ({
  data,
  currentWeather,
  weatherLoading = false,
  weatherError = null,
  onRetryWeather,
  satelliteAnalysis,
  satelliteLoading = false,
  satelliteError = null,
  onRetrySatellite,
  locationName,
  noFarm = false,
  onNavigate,
  marketData,
}) => {
  // Use real weather if provided, otherwise fallback to data.weather
  const displayTemp = currentWeather ? currentWeather.temperatureC : data.weather.temperature;
  const displayCondition = currentWeather ? currentWeather.condition : data.weather.condition;
  const displayRainProb = currentWeather ? currentWeather.rainProbability : data.weather.rainProbability;
  const displayHumidity = currentWeather ? currentWeather.humidityPercent : data.weather.humidity;
  const displayWind = currentWeather ? currentWeather.windSpeedKmh : 12;
  const displayLocation = locationName || 'Karur, Tamil Nadu';
  const displayUpdated = currentWeather?.updatedAtFormatted || 'Latest available';

  // Crop Health & Satellite indicator derivation
  const isSatelliteError = Boolean(satelliteError || satelliteAnalysis?.status === 'error');
  const isSatelliteNoData = satelliteAnalysis?.status === 'no_data';

  const satSourceStatus = satelliteAnalysis?.sourceStatus ||
    (satelliteAnalysis?.isDemo
      ? 'DEMO_DATA'
      : satelliteAnalysis?.status === 'success'
      ? 'REAL_DATA'
      : 'UNAVAILABLE');

  const isSatLive = satSourceStatus === 'REAL_DATA' && satelliteAnalysis?.status === 'success' && Boolean(satelliteAnalysis?.ndvi);
  const isSatDemo = satSourceStatus === 'DEMO_DATA' && Boolean(satelliteAnalysis?.ndvi);
  const isSatUnavailable = satSourceStatus === 'UNAVAILABLE' || isSatelliteError || isSatelliteNoData || (!isSatLive && !isSatDemo);

  const ndviValue = (isSatLive || isSatDemo) && satelliteAnalysis?.ndvi ? satelliteAnalysis.ndvi.mean : null;
  const ndviStatus = (isSatLive || isSatDemo) && satelliteAnalysis?.ndvi ? satelliteAnalysis.ndvi.statusBadge : 'Unavailable';
  const ndviInterpretation = (isSatLive || isSatDemo) && satelliteAnalysis?.ndvi ? satelliteAnalysis.ndvi.interpretation : 'Unavailable';
  const satelliteDate = (isSatLive || isSatDemo)
    ? (satelliteAnalysis?.formattedImageDate || satelliteAnalysis?.imageDate || 'Latest')
    : 'N/A';
  const cloudPct = (isSatLive || isSatDemo) ? (satelliteAnalysis?.cloudPercentage ?? 12) : null;

  const satelliteSource = isSatLive
    ? 'Live Sentinel-2 Data'
    : isSatDemo
    ? 'Demo Satellite Data'
    : 'Satellite data unavailable';

  return (
    <section id="dashboard-summary-cards" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {/* CARD 1 — CROP HEALTH (REAL SENTINEL-2 NDVI) */}
      <div
        id="card-crop-health"
        onClick={() => !noFarm && onNavigate && onNavigate('/crop-recommendation')}
        className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs hover:border-emerald-300 hover:shadow-md transition cursor-pointer flex flex-col justify-between"
      >
        {noFarm ? (
          <div className="flex flex-col justify-between h-full py-1">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Crop Health
                </span>
                <Satellite className="w-4 h-4 text-slate-400" />
              </div>
              <p className="text-xs text-slate-600 mt-2 font-medium">
                Add your farm to start satellite analysis.
              </p>
            </div>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onNavigate && onNavigate('/my-farm');
              }}
              className="mt-3 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg transition"
            >
              Go to My Farm
            </button>
          </div>
        ) : satelliteLoading ? (
          <div className="animate-pulse space-y-3 py-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Crop Health
              </span>
              <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center text-sm">
                <Satellite className="w-4 h-4 text-emerald-700 animate-pulse" />
              </div>
            </div>
            <div className="mt-2">
              <div className="text-xs font-semibold text-emerald-800 flex items-center gap-1.5">
                <div className="w-3.5 h-3.5 border-2 border-emerald-700 border-t-transparent rounded-full animate-spin"></div>
                <span>Finding clear Sentinel-2 image...</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Calculating NDVI & NDWI vegetation indicators
              </p>
            </div>
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <div className="h-2.5 bg-slate-200 rounded w-28"></div>
              <div className="h-2.5 bg-slate-200 rounded w-16"></div>
            </div>
          </div>
        ) : isSatUnavailable ? (
          <div className="flex flex-col justify-between h-full">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Crop Health
                </span>
                <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                  Offline
                </span>
              </div>
              <p className="text-xs text-rose-700 font-bold mt-2">
                Satellite data unavailable
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 leading-snug truncate" title={satelliteError || satelliteAnalysis?.error}>
                {satelliteError || satelliteAnalysis?.error || 'No recent Sentinel-2 imagery available'}
              </p>
            </div>
            <div className="mt-3 flex items-center justify-between pt-2 border-t border-slate-100">
              <span className="text-[10px] text-slate-400">Satellite data unavailable</span>
              {onRetrySatellite && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onRetrySatellite();
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 hover:text-emerald-900 bg-emerald-50 px-2 py-1 rounded-md"
                >
                  <RefreshCw className="w-3 h-3" />
                  Retry
                </button>
              )}
            </div>
          </div>
        ) : (
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Crop Health
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                    isSatLive
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                      : 'bg-amber-100 text-amber-800 border-amber-300'
                  }`}
                >
                  {isSatLive ? 'Live Sentinel-2' : 'Demo Satellite'}
                </span>
              </div>
              <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <Sprout className="w-5 h-5 text-emerald-700" />
              </div>
            </div>

            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-slate-900 tracking-tight">
                {ndviValue !== null && ndviValue !== undefined ? ndviValue.toFixed(2) : '—'}
              </span>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                  ndviInterpretation.toLowerCase().includes('healthy')
                    ? 'bg-emerald-100 text-emerald-800'
                    : ndviInterpretation.toLowerCase().includes('moderate')
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-rose-100 text-rose-800'
                }`}
              >
                {ndviInterpretation}
              </span>
            </div>

            <div className="mt-1 flex items-center justify-between text-xs">
              <span className="text-emerald-800 font-semibold flex items-center gap-1">
                <ArrowUpRight className="w-3.5 h-3.5 text-emerald-700" />
                {isSatLive ? 'Live Sentinel-2 Data' : 'Demo Satellite Data'}
              </span>
              {cloudPct !== null && (
                <span className="text-[11px] text-slate-500">
                  Cloud: <strong>{cloudPct}%</strong>
                </span>
              )}
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
              <span className="truncate max-w-[130px]" title={satelliteSource}>
                {satelliteSource}
              </span>
              <span className="font-medium text-slate-700">
                {satelliteDate}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* CARD 2 — WATER STATUS (SATELLITE WATER-STATUS INDICATOR) */}
      <div
        id="card-water-status"
        onClick={() => onNavigate && onNavigate('/irrigation')}
        className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs hover:border-cyan-300 hover:shadow-md transition cursor-pointer flex flex-col justify-between"
      >
        {isSatUnavailable ? (
          <div className="flex flex-col justify-between h-full">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Water Status
                </span>
                <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                  Offline
                </span>
              </div>
              <div className="mt-3">
                <p className="text-2xl font-bold text-slate-400 tracking-tight">—</p>
                <p className="text-xs text-rose-700 font-semibold mt-1">
                  Satellite data unavailable
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Satellite water-status indicator offline
                </p>
              </div>
            </div>
            <div className="mt-3 pt-2 border-t border-slate-100 text-[10px] text-slate-400">
              Satellite water-status indicator
            </div>
          </div>
        ) : (
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Water Status
                </span>
                <span
                  className="text-slate-400 hover:text-slate-600 cursor-help"
                  title="Satellite water-status indicator (NDWI canopy hydration index)"
                >
                  <HelpCircle className="w-3 h-3" />
                </span>
              </div>
              <div className="w-8 h-8 rounded-xl bg-cyan-50 text-cyan-700 flex items-center justify-center">
                <Droplets className="w-5 h-5 text-cyan-700" />
              </div>
            </div>

            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl font-extrabold text-slate-900 tracking-tight">
                {satelliteAnalysis?.ndwi?.mean !== undefined
                  ? `NDWI ${satelliteAnalysis.ndwi.mean > 0 ? '+' : ''}${satelliteAnalysis.ndwi.mean.toFixed(2)}`
                  : 'Adequate'}
              </span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-cyan-100 text-cyan-800">
                {satelliteAnalysis?.ndwi?.interpretation || 'Canopy Hydrated'}
              </span>
            </div>

            <p className="text-xs text-slate-600 font-medium mt-1">
              Satellite water-status indicator
            </p>
          </div>
        )}

        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
          <span className="flex items-center gap-1 text-cyan-800 font-medium">
            <CloudRain className="w-3.5 h-3.5" />
            Satellite water-status indicator
          </span>
          <span className="text-slate-400">
            {isSatLive ? 'Live Sentinel-2' : isSatDemo ? 'Demo Satellite Data' : 'Satellite data unavailable'}
          </span>
        </div>
      </div>

      {/* CARD 3 — TODAY'S WEATHER (LIVE OPEN-METEO INTEGRATION) */}
      <div
        id="card-weather"
        className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col justify-between relative overflow-hidden"
      >
        {noFarm ? (
          <div className="flex flex-col justify-between h-full py-1">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Today's Weather
                </span>
                <MapPin className="w-4 h-4 text-slate-400" />
              </div>
              <p className="text-xs text-slate-600 mt-2 font-medium">
                Add your farm to see local weather.
              </p>
            </div>
            <button
              onClick={() => onNavigate && onNavigate('/my-farm')}
              className="mt-3 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg transition"
            >
              Go to My Farm
            </button>
          </div>
        ) : weatherLoading ? (
          <div className="animate-pulse space-y-3 py-1">
            <div className="flex items-center justify-between">
              <div className="h-3.5 bg-slate-200 rounded w-24"></div>
              <div className="w-8 h-8 rounded-xl bg-slate-200"></div>
            </div>
            <div className="flex items-baseline gap-2 mt-3">
              <div className="h-8 bg-slate-200 rounded w-16"></div>
              <div className="h-4 bg-slate-200 rounded w-24"></div>
            </div>
            <div className="h-3 bg-slate-200 rounded w-36"></div>
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <div className="h-2.5 bg-slate-200 rounded w-20"></div>
              <div className="h-2.5 bg-slate-200 rounded w-16"></div>
            </div>
          </div>
        ) : weatherError ? (
          <div className="flex flex-col justify-between h-full">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Today's Weather
                </span>
                <AlertTriangle className="w-4 h-4 text-amber-500" />
              </div>
              <p className="text-xs text-rose-700 font-medium mt-2">
                Weather data is temporarily unavailable.
              </p>
            </div>
            <div className="mt-3 flex items-center justify-between pt-2 border-t border-slate-100">
              <span className="text-[11px] text-slate-400">Open-Meteo</span>
              {onRetryWeather && (
                <button
                  onClick={onRetryWeather}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:text-emerald-900 bg-emerald-50 px-2 py-1 rounded-md"
                >
                  <RefreshCw className="w-3 h-3" />
                  Retry
                </button>
              )}
            </div>
          </div>
        ) : (
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Today's Weather
              </span>
              <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                <CloudSun className="w-5 h-5 text-amber-600" />
              </div>
            </div>

            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-slate-900 tracking-tight">
                {displayTemp}°C
              </span>
              <span className="text-xs font-semibold text-slate-700 truncate max-w-[130px]">
                {displayCondition}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-y-1 gap-x-2.5 mt-2 text-xs text-slate-600 font-medium">
              <span className="flex items-center gap-1 text-blue-700" title="Precipitation Probability">
                <CloudRain className="w-3.5 h-3.5 shrink-0" />
                Rain: {displayRainProb}%
              </span>
              <span className="text-slate-300">•</span>
              <span className="flex items-center gap-1 text-slate-600" title="Relative Humidity">
                <Droplets className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                Humidity: {displayHumidity}%
              </span>
              <span className="text-slate-300">•</span>
              <span className="flex items-center gap-1 text-slate-600" title="Wind Speed at 10m">
                <Wind className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                {displayWind} km/h
              </span>
            </div>
          </div>
        )}

        {!noFarm && !weatherLoading && !weatherError && (
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span className="truncate flex items-center gap-1 max-w-[140px]" title={displayLocation}>
              <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
              {displayLocation}
            </span>
            <span
              className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-medium text-slate-600 border border-slate-200"
              title={`Source: ${currentWeather?.isCached ? 'Cached Open-Meteo' : 'Live Open-Meteo'} • Updated: ${displayUpdated}`}
            >
              {currentWeather?.isCached ? 'Cached Open-Meteo' : 'Live Open-Meteo'}
            </span>
          </div>
        )}
      </div>

      {/* CARD 4 — MARKET PRICE */}
      <div
        id="card-market-price"
        onClick={() => onNavigate && onNavigate('/market')}
        className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs hover:border-emerald-300 hover:shadow-md transition cursor-pointer flex flex-col justify-between"
      >
        <div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              {marketData?.commodity || 'Tomato'} Price
            </span>
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                (marketData?.sourceStatus === 'REAL_DATA' || (!marketData?.isDemo && marketData?.dataStatus === 'REAL_DATA'))
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              {marketData?.sourceLabel || (marketData?.isDemo ? 'Demo Mandi Data' : marketData?.dataStatus === 'REAL_DATA' ? 'Live APMC Mandi' : 'Demo Mandi Data')}
            </span>
          </div>

          <div className="mt-3 flex items-baseline gap-1.5">
            <span className="text-3xl font-extrabold text-slate-900 tracking-tight">
              ₹{(marketData?.currentPrice && marketData.currentPrice > 0 ? marketData.currentPrice : data.marketPrice.currentPrice).toLocaleString('en-IN')}
            </span>
            <span className="text-xs font-medium text-slate-500">
              {marketData?.unit || data.marketPrice.unit}
            </span>
          </div>

          <p className="text-xs text-emerald-800 font-medium mt-1 flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-700" />
            {data.marketPrice.trendText}
          </p>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
          <span className="truncate">{marketData?.market || data.marketPrice.marketName}</span>
          <span className="flex items-center gap-1 text-slate-400 font-mono">
            <Clock className="w-3 h-3" />
            {marketData?.updatedDate || data.marketPrice.updatedDate}
          </span>
        </div>
      </div>
    </section>
  );
};
