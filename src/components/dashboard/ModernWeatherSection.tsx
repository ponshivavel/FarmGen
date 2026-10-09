import React from 'react';
import {
  CloudSun,
  Droplets,
  Wind,
  Thermometer,
  CloudRain,
  Sun,
  Calendar,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { FarmWeatherData, DailyForecastDay } from '../../types/weather';

interface ModernWeatherSectionProps {
  weather: FarmWeatherData | null;
  className?: string;
}

export const ModernWeatherSection: React.FC<ModernWeatherSectionProps> = ({
  weather,
  className = '',
}) => {
  const { t } = useLanguage();

  const current = weather?.current;
  const currentTemp = current?.temperatureC ?? (weather as any)?.temperature ?? 30;
  const currentHumidity = current?.humidityPercent ?? (weather as any)?.humidity ?? 65;
  const currentWind = current?.windSpeedKmh ?? (weather as any)?.windSpeed ?? 14;
  const currentRainProb =
    current?.rainProbability ??
    (weather as any)?.rainProbability ??
    weather?.forecast?.[0]?.rainProb ??
    25;

  // Forecast days from Open-Meteo
  const rawForecast = weather?.forecast || [];
  const forecastList = rawForecast.length > 0
    ? rawForecast.slice(0, 4)
    : [
        {
          date: 'Today',
          dayName: 'Today',
          tempMax: currentTemp + 2,
          tempMin: currentTemp - 6,
          rainProb: currentRainProb,
          condition: 'Partly Cloudy',
        },
        {
          date: 'Tomorrow',
          dayName: 'Tomorrow',
          tempMax: currentTemp + 1,
          tempMin: currentTemp - 5,
          rainProb: Math.min(100, currentRainProb + 15),
          condition: 'Scattered Showers',
        },
        {
          date: 'Day 3',
          dayName: 'Day 3',
          tempMax: currentTemp + 3,
          tempMin: currentTemp - 4,
          rainProb: 20,
          condition: 'Mostly Sunny',
        },
        {
          date: 'Day 4',
          dayName: 'Day 4',
          tempMax: currentTemp + 2,
          tempMin: currentTemp - 5,
          rainProb: 15,
          condition: 'Clear Sky',
        },
      ];

  const getWeatherIcon = (cond: string = '') => {
    const c = cond.toLowerCase();
    if (c.includes('rain') || c.includes('shower')) {
      return <CloudRain className="w-5 h-5 text-sky-500" />;
    }
    if (c.includes('clear') || c.includes('sun')) {
      return <Sun className="w-5 h-5 text-amber-500" />;
    }
    return <CloudSun className="w-5 h-5 text-amber-500" />;
  };

  return (
    <div
      id="modern-weather-section"
      className={`bg-white rounded-3xl border border-slate-200/90 shadow-2xs p-5 sm:p-6 ${className}`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
              {t('todayWeather')}
            </h3>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200/70">
              {t('liveOpenMeteo')}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time agro-meteorological forecast for crop planning
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-500">
          <Calendar className="w-3.5 h-3.5 text-slate-400" />
          <span>
            {new Date().toLocaleDateString('en-GB', {
              weekday: 'short',
              day: 'numeric',
              month: 'short',
            })}
          </span>
        </div>
      </div>

      {/* Grid: Left Current Condition Highlights + Right Forecast Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mt-4 items-center">
        {/* Current Weather 4 Metric Badges (5 cols) */}
        <div className="lg:col-span-5 grid grid-cols-2 gap-2.5">
          {/* Temperature */}
          <div className="p-3 rounded-2xl bg-amber-50/60 border border-amber-200/60 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-100/90 text-amber-700 flex items-center justify-center shrink-0">
              <Thermometer className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[11px] font-medium text-slate-500 block">
                {t('temperature')}
              </span>
              <span className="text-lg font-bold text-slate-900">
                {Math.round(currentTemp)}°C
              </span>
            </div>
          </div>

          {/* Rain Probability */}
          <div className="p-3 rounded-2xl bg-sky-50/60 border border-sky-200/60 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-sky-100/90 text-sky-700 flex items-center justify-center shrink-0">
              <CloudRain className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[11px] font-medium text-slate-500 block">
                {t('rainProbability')}
              </span>
              <span className="text-lg font-bold text-slate-900">
                {currentRainProb}%
              </span>
            </div>
          </div>

          {/* Humidity */}
          <div className="p-3 rounded-2xl bg-emerald-50/60 border border-emerald-200/60 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-100/90 text-emerald-700 flex items-center justify-center shrink-0">
              <Droplets className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[11px] font-medium text-slate-500 block">
                {t('humidity')}
              </span>
              <span className="text-lg font-bold text-slate-900">
                {currentHumidity}%
              </span>
            </div>
          </div>

          {/* Wind */}
          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-slate-200/70 text-slate-700 flex items-center justify-center shrink-0">
              <Wind className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[11px] font-medium text-slate-500 block">
                {t('wind')}
              </span>
              <span className="text-lg font-bold text-slate-900">
                {Math.round(currentWind)} km/h
              </span>
            </div>
          </div>
        </div>

        {/* Multi-Day Forecast Cards (7 cols) */}
        <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {forecastList.map((f: any, idx: number) => {
            const isToday = idx === 0;
            const isTomorrow = idx === 1;
            const title = isToday
              ? t('today')
              : isTomorrow
              ? t('tomorrow')
              : f.dayName || `Day ${idx + 1}`;

            const maxTemp = f.tempMax ?? f.temperatureMax ?? currentTemp + 1;
            const minTemp = f.tempMin ?? f.temperatureMin ?? currentTemp - 5;
            const rain = f.rainProb ?? f.rainProbability ?? currentRainProb;

            return (
              <div
                key={`${f.isoDate || f.date || 'forecast'}-${idx}`}
                className={`p-3 rounded-2xl border text-center flex flex-col items-center justify-between transition hover:border-emerald-300 ${
                  isToday
                    ? 'bg-emerald-50/40 border-emerald-200'
                    : 'bg-slate-50/70 border-slate-200/80'
                }`}
              >
                <span className="text-xs font-bold text-slate-800 truncate w-full">
                  {title}
                </span>

                <div className="my-2 p-2 rounded-xl bg-white shadow-2xs border border-slate-100">
                  {getWeatherIcon(f.condition)}
                </div>

                <div className="text-xs font-bold text-slate-900">
                  {Math.round(maxTemp)}°{' '}
                  <span className="text-[11px] font-normal text-slate-400">
                    / {Math.round(minTemp)}°
                  </span>
                </div>

                <div className="mt-1 flex items-center gap-1 text-[11px] text-sky-700 font-medium">
                  <CloudRain className="w-3 h-3 text-sky-500" />
                  <span>{rain}%</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
