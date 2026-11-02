import React from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  CloudRain,
  Sun,
  CloudDrizzle,
  CloudSun,
  Cloud,
  CloudLightning,
  CloudFog,
  Snowflake,
  Wind,
  RefreshCw,
  MapPin,
  Droplet,
  Info,
  AlertTriangle,
} from 'lucide-react';
import { DailyForecastDay } from '../../types/weather';
import { DailyWeatherForecast } from '../../types/farm';

interface WeatherForecastProps {
  forecast: (DailyForecastDay | DailyWeatherForecast)[];
  dataSource?: string;
  locationName?: string;
  updatedAt?: string;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  noFarm?: boolean;
  onGoToMyFarm?: () => void;
}

export const WeatherForecast: React.FC<WeatherForecastProps> = ({
  forecast,
  dataSource = 'Weather data: Open-Meteo',
  locationName = 'Karur, Tamil Nadu',
  updatedAt,
  loading = false,
  error = null,
  onRetry,
  noFarm = false,
  onGoToMyFarm,
}) => {
  const chartData = (forecast || []).map((item) => {
    const fullItem = item as Partial<DailyForecastDay & DailyWeatherForecast>;
    return {
      name: fullItem.dayName || '',
      date: fullItem.date || '',
      temp: fullItem.tempMax ?? 30,
      tempMin: fullItem.tempMin ?? 22,
      rain: fullItem.rainProb ?? 0,
      precipMm: fullItem.precipitationSum ?? 0,
      windSpeed: fullItem.windSpeedMax ?? 14,
      et0: fullItem.et0Evapotranspiration,
      condition: fullItem.condition || 'Partly Cloudy',
    };
  });

  // Calculate dynamic chart min/max for optimal Y-axis bounds
  const temps = chartData.map((d) => d.temp);
  const minTemps = chartData.map((d) => d.tempMin);
  const lowestTemp = minTemps.length ? Math.min(...minTemps) : 18;
  const highestTemp = temps.length ? Math.max(...temps) : 36;
  const yDomainMin = Math.max(0, Math.floor(lowestTemp - 3));
  const yDomainMax = Math.ceil(highestTemp + 3);

  // Identify high rain days for agricultural alert
  const rainAlertDay = chartData.find((d, idx) => idx > 0 && d.rain >= 50);
  const avgWind = chartData.length
    ? Math.round(chartData.reduce((acc, d) => acc + d.windSpeed, 0) / chartData.length)
    : 14;

  const getWeatherIcon = (iconName: string) => {
    switch (iconName) {
      case 'sun':
        return <Sun className="w-5 h-5 text-amber-500" />;
      case 'rain':
        return <CloudRain className="w-5 h-5 text-blue-500" />;
      case 'cloud-drizzle':
        return <CloudDrizzle className="w-5 h-5 text-cyan-500" />;
      case 'cloud':
        return <Cloud className="w-5 h-5 text-slate-500" />;
      case 'cloud-lightning':
        return <CloudLightning className="w-5 h-5 text-purple-500" />;
      case 'cloud-fog':
        return <CloudFog className="w-5 h-5 text-slate-400" />;
      case 'snowflake':
        return <Snowflake className="w-5 h-5 text-sky-400" />;
      default:
        return <CloudSun className="w-5 h-5 text-amber-500" />;
    }
  };

  return (
    <section
      id="weather-forecast-section"
      className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-xs flex flex-col justify-between"
    >
      <div>
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <CloudSun className="w-5 h-5 text-amber-500 shrink-0" />
              <h3 className="text-lg font-bold text-slate-900 tracking-tight">
                7-Day Weather Forecast
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
              <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
              <span>Agricultural precipitation & temperature projection for</span>
              <span className="font-semibold text-slate-700">{locationName}</span>
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            {updatedAt && (
              <span className="text-[11px] text-slate-400 hidden md:inline">
                Updated: {updatedAt}
              </span>
            )}
            <span className="text-[11px] font-semibold text-slate-700 bg-slate-100 border border-slate-200/70 px-2.5 py-1 rounded-lg">
              {dataSource}
            </span>
          </div>
        </div>

        {/* 1. NO FARM STATE */}
        {noFarm ? (
          <div className="py-12 text-center flex flex-col items-center justify-center">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center mb-3">
              <MapPin className="w-6 h-6 text-amber-700" />
            </div>
            <h4 className="text-base font-bold text-slate-900">Add your farm to see local weather.</h4>
            <p className="text-xs text-slate-500 max-w-sm mt-1 mb-4">
              Draw your farm boundary on the map to automatically stream hyper-local Open-Meteo forecasts.
            </p>
            <button
              onClick={onGoToMyFarm}
              className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-xl transition shadow-xs"
            >
              Go to My Farm
            </button>
          </div>
        ) : loading ? (
          /* 2. LOADING STATE */
          <div className="py-10 space-y-4">
            <div className="h-44 w-full bg-slate-50 rounded-xl animate-pulse flex items-center justify-center">
              <div className="flex flex-col items-center gap-2">
                <div className="w-6 h-6 border-2 border-emerald-700 border-t-transparent rounded-full animate-spin"></div>
                <span className="text-xs font-medium text-slate-500">
                  Loading 7-day weather forecast from Open-Meteo...
                </span>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
              {[...Array(7)].map((_, i) => (
                <div key={i} className="h-28 bg-slate-50 border border-slate-100 rounded-xl animate-pulse" />
              ))}
            </div>
          </div>
        ) : error ? (
          /* 3. ERROR STATE */
          <div className="py-10 text-center flex flex-col items-center justify-center">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mb-3">
              <AlertTriangle className="w-6 h-6 text-rose-600" />
            </div>
            <h4 className="text-sm font-bold text-slate-900">Weather data is temporarily unavailable.</h4>
            <p className="text-xs text-slate-500 max-w-sm mt-1 mb-4">
              We could not reach the Open-Meteo meteorological server. Please verify your network connection.
            </p>
            {onRetry && (
              <button
                onClick={onRetry}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold rounded-xl transition border border-emerald-200"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry Open-Meteo
              </button>
            )}
          </div>
        ) : (
          /* 4. REAL WEATHER FORECAST DISPLAY */
          <>
            {/* Temperature Trend Mini Chart */}
            <div className="mt-4 h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="tempGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: '#64748b', fontSize: 11 }}
                  />
                  <YAxis
                    domain={[yDomainMin, yDomainMax]}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: '#94a3b8', fontSize: 10 }}
                    unit="°C"
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const data = payload[0].payload;
                        return (
                          <div className="bg-slate-900 text-white text-xs p-3 rounded-xl shadow-xl border border-slate-800 space-y-1">
                            <p className="font-bold text-slate-200 border-b border-slate-800 pb-1">
                              {data.name} ({data.date})
                            </p>
                            <p className="text-emerald-400 font-semibold flex items-center justify-between gap-3">
                              <span>Max / Min Temp:</span>
                              <span>{data.temp}°C / {data.tempMin}°C</span>
                            </p>
                            <p className="text-blue-300 flex items-center justify-between gap-3">
                              <span>Rain Probability:</span>
                              <span>{data.rain}%</span>
                            </p>
                            {data.precipMm > 0 && (
                              <p className="text-cyan-300 flex items-center justify-between gap-3">
                                <span>Precipitation:</span>
                                <span>{data.precipMm} mm</span>
                              </p>
                            )}
                            {data.et0 !== undefined && (
                              <p className="text-amber-300 flex items-center justify-between gap-3">
                                <span>Reference ET₀:</span>
                                <span>{data.et0} mm/day</span>
                              </p>
                            )}
                            <p className="text-slate-400 text-[10px] pt-1">{data.condition}</p>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="temp"
                    stroke="#059669"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#tempGradient)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            {/* 7-Day Card Grid Breakdown */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 mt-4">
              {forecast.map((day, idx) => {
                const fullDay = day as Partial<DailyForecastDay & DailyWeatherForecast>;
                const isToday = idx === 0;
                const rainProb = fullDay.rainProb ?? 0;
                const isRainy = rainProb >= 50;
                const tempMax = fullDay.tempMax ?? 30;
                const tempMin = fullDay.tempMin ?? 22;
                const precipSum = (fullDay as DailyForecastDay).precipitationSum;

                return (
                  <div
                    key={`${fullDay.dayName}-${idx}`}
                    id={`forecast-day-${idx}`}
                    className={`p-3 rounded-xl border text-center transition flex flex-col items-center justify-between ${
                      isToday
                        ? 'bg-emerald-50/80 border-emerald-300 shadow-2xs'
                        : isRainy
                        ? 'bg-blue-50/60 border-blue-200'
                        : 'bg-slate-50/60 border-slate-200/70 hover:bg-white'
                    }`}
                  >
                    <div>
                      <span
                        className={`text-[11px] font-bold block truncate ${
                          isToday ? 'text-emerald-950' : 'text-slate-800'
                        }`}
                      >
                        {fullDay.dayName}
                      </span>
                      <span className="text-[10px] text-slate-500 block">{fullDay.date}</span>
                    </div>

                    <div className="my-2">{getWeatherIcon(fullDay.icon || 'cloud-sun')}</div>

                    <div>
                      <div className="text-sm font-extrabold text-slate-900 flex items-center justify-center gap-1">
                        <span>{tempMax}°</span>
                        <span className="text-xs font-normal text-slate-600">/{tempMin}°</span>
                      </div>
                      <div
                        className={`flex items-center justify-center gap-1 mt-1 text-[11px] font-semibold ${
                          isRainy ? 'text-blue-700 font-bold' : 'text-slate-600'
                        }`}
                        title={precipSum ? `${precipSum} mm total rain` : undefined}
                      >
                        <CloudRain className={`w-3 h-3 ${isRainy ? 'text-blue-600' : 'text-slate-400'}`} />
                        <span>{rainProb}%</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Advisory hint & Metrics Bar */}
      {!noFarm && !loading && !error && (
        <div className="mt-4 pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-500">
          <span className="flex items-center gap-1.5">
            <Wind className="w-3.5 h-3.5 text-slate-400" />
            <span>Average Wind Speed: <strong>{avgWind} km/h</strong></span>
            <span className="text-slate-300">•</span>
            <span className="inline-flex items-center gap-1 text-slate-600">
              <Droplet className="w-3 h-3 text-cyan-600" />
              <span>Metric units (°C, mm, km/h)</span>
            </span>
          </span>

          {rainAlertDay ? (
            <span className="text-emerald-800 font-semibold flex items-center gap-1">
              <Info className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span>{rainAlertDay.name}: {rainAlertDay.rain}% Rain expected ({rainAlertDay.precipMm} mm)</span>
            </span>
          ) : (
            <span className="text-slate-600 font-medium inline-flex items-center gap-1.5">
              <Sun className="w-4 h-4 text-amber-500 shrink-0" />
              <span>Favorable dry weather window for field operations</span>
            </span>
          )}
        </div>
      )}
    </section>
  );
};
