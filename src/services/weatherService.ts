/**
 * Weather Service for FarmGen
 * Integrates real meteorological data from Open-Meteo API.
 *
 * Official API: https://open-meteo.com/en/docs
 *
 * Agricultural Metrics:
 * - Current temperature, humidity, precipitation, wind speed, weather code
 * - 7-Day Forecast: Min/Max temp, precipitation sum, rain probability, max wind speed
 * - Reference Evapotranspiration (ET₀ FAO-56) for upcoming irrigation scheduling
 */

import {
  OpenMeteoApiResponse,
  FarmWeatherData,
  CurrentWeather,
  DailyForecastDay,
  WeatherLocationInfo,
} from '../types/weather';
import { DailyWeatherForecast } from '../types/farm';
import { weatherCodeToCondition, formatForecastDayName, formatForecastDate } from '../utils/weatherConditions';
import { WEATHER_PROVIDER } from '../config/constants';

interface WeatherCacheEntry {
  data: FarmWeatherData;
  cachedAt: number; // Unix timestamp ms
}

// In-memory cache for weather calls (15-minute TTL)
const weatherCache = new Map<string, WeatherCacheEntry>();
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes

/**
 * Generates cache key from lat/lng rounded to 3 decimal places (~100m precision)
 */
function getCacheKey(lat: number, lng: number): string {
  return `${lat.toFixed(3)}_${lng.toFixed(3)}`;
}

/**
 * Transforms raw Open-Meteo API response to clean FarmWeatherData model
 */
export function transformOpenMeteoResponse(
  raw: OpenMeteoApiResponse,
  locationName = 'Farm Location'
): FarmWeatherData {
  const currentRaw = raw.current;
  const dailyRaw = raw.daily;

  // Format timestamp for display
  const now = new Date();
  const formattedTime = now.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  const formattedDate = now.toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const updatedAtFormatted = `${formattedDate}, ${formattedTime}`;

  // Process current weather
  const currentWeatherCode = currentRaw?.weather_code ?? 0;
  const currentCondition = weatherCodeToCondition(currentWeatherCode);

  const current: CurrentWeather = {
    temperatureC: currentRaw?.temperature_2m !== undefined ? Math.round(currentRaw.temperature_2m) : 28,
    apparentTemperatureC: currentRaw?.apparent_temperature !== undefined ? Math.round(currentRaw.apparent_temperature) : undefined,
    humidityPercent: currentRaw?.relative_humidity_2m !== undefined ? Math.round(currentRaw.relative_humidity_2m) : 65,
    precipitationMm: currentRaw?.precipitation ?? 0,
    rainMm: currentRaw?.rain ?? 0,
    rainProbability: dailyRaw?.precipitation_probability_max?.[0] ?? 0,
    windSpeedKmh: currentRaw?.wind_speed_10m !== undefined ? Math.round(currentRaw.wind_speed_10m) : 12,
    weatherCode: currentWeatherCode,
    condition: currentCondition.condition,
    description: currentCondition.description,
    icon: currentCondition.icon,
    emoji: currentCondition.emoji,
    time: currentRaw?.time || new Date().toISOString(),
    updatedAtFormatted,
  };

  // Process 7-day daily forecast
  const dailyForecasts: DailyForecastDay[] = [];
  const daysCount = dailyRaw?.time?.length || 0;
  const maxDays = Math.min(daysCount, 7);

  for (let i = 0; i < maxDays; i++) {
    const isoDate = dailyRaw!.time[i];
    const code = dailyRaw!.weather_code?.[i] ?? 0;
    const cond = weatherCodeToCondition(code);
    const tempMax = dailyRaw!.temperature_2m_max?.[i] !== undefined ? Math.round(dailyRaw!.temperature_2m_max[i]) : 30;
    const tempMin = dailyRaw!.temperature_2m_min?.[i] !== undefined ? Math.round(dailyRaw!.temperature_2m_min[i]) : 22;
    const rainProb = dailyRaw!.precipitation_probability_max?.[i] ?? 0;
    const precipitationSum = dailyRaw!.precipitation_sum?.[i] ?? 0;
    const rainSum = dailyRaw!.rain_sum?.[i] ?? 0;
    const windSpeedMax = dailyRaw!.wind_speed_10m_max?.[i] !== undefined ? Math.round(dailyRaw!.wind_speed_10m_max[i]) : 14;
    const et0 = dailyRaw!.et0_fao_evapotranspiration?.[i] !== undefined
      ? Number(dailyRaw!.et0_fao_evapotranspiration[i].toFixed(1))
      : undefined;

    dailyForecasts.push({
      dayName: formatForecastDayName(isoDate, i),
      date: formatForecastDate(isoDate),
      isoDate,
      tempMax,
      tempMin,
      rainProb,
      precipitationSum: Number(precipitationSum.toFixed(1)),
      rainSum: Number(rainSum.toFixed(1)),
      windSpeedMax,
      et0Evapotranspiration: et0,
      weatherCode: code,
      condition: cond.condition,
      description: cond.description,
      icon: cond.icon,
      emoji: cond.emoji,
    });
  }

  const locationInfo: WeatherLocationInfo = {
    latitude: raw.latitude,
    longitude: raw.longitude,
    locationName,
    elevation: raw.elevation,
    timezone: raw.timezone,
  };

  return {
    current,
    forecast: dailyForecasts,
    location: locationInfo,
    et0Today: dailyForecasts[0]?.et0Evapotranspiration,
    dataSource: 'Weather data: Open-Meteo',
    isLive: true,
    fetchedAt: new Date().toISOString(),
    rawElevation: raw.elevation,
  };
}

/**
 * Generates fallback demo weather data if Open-Meteo is unreachable or demo mode is enforced.
 */
export function getDemoWeatherData(lat: number, lng: number, locationName = 'Karur, Tamil Nadu'): FarmWeatherData {
  const today = new Date();
  const nowStr = today.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' }) +
    ', ' +
    today.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });

  const demoDays: DailyForecastDay[] = [
    {
      dayName: 'Today',
      date: formatForecastDate(today.toISOString().split('T')[0]),
      isoDate: today.toISOString().split('T')[0],
      tempMax: 29,
      tempMin: 22,
      rainProb: 40,
      precipitationSum: 0.8,
      rainSum: 0.8,
      windSpeedMax: 14,
      et0Evapotranspiration: 4.5,
      weatherCode: 2,
      condition: 'Partly Cloudy',
      description: 'Partly cloudy with sunny intervals',
      icon: 'cloud-sun',
      emoji: '⛅',
    },
    {
      dayName: 'Tomorrow',
      date: '21 Aug',
      isoDate: '2026-08-21',
      tempMax: 27,
      tempMin: 21,
      rainProb: 70,
      precipitationSum: 6.4,
      rainSum: 6.4,
      windSpeedMax: 18,
      et0Evapotranspiration: 3.8,
      weatherCode: 61,
      condition: 'Slight Rain',
      description: 'Light scattered rain showers',
      icon: 'rain',
      emoji: '🌧️',
    },
    {
      dayName: 'Fri',
      date: '22 Aug',
      isoDate: '2026-08-22',
      tempMax: 30,
      tempMin: 23,
      rainProb: 20,
      precipitationSum: 0.0,
      rainSum: 0.0,
      windSpeedMax: 12,
      et0Evapotranspiration: 4.8,
      weatherCode: 1,
      condition: 'Mainly Clear',
      description: 'Mainly clear sky with slight cloud cover',
      icon: 'cloud-sun',
      emoji: '🌤️',
    },
    {
      dayName: 'Sat',
      date: '23 Aug',
      isoDate: '2026-08-23',
      tempMax: 31,
      tempMin: 24,
      rainProb: 10,
      precipitationSum: 0.0,
      rainSum: 0.0,
      windSpeedMax: 11,
      et0Evapotranspiration: 5.1,
      weatherCode: 0,
      condition: 'Clear Sky',
      description: 'Mainly sunny and clear sky',
      icon: 'sun',
      emoji: '☀️',
    },
    {
      dayName: 'Sun',
      date: '24 Aug',
      isoDate: '2026-08-24',
      tempMax: 29,
      tempMin: 23,
      rainProb: 45,
      precipitationSum: 1.2,
      rainSum: 1.2,
      windSpeedMax: 15,
      et0Evapotranspiration: 4.2,
      weatherCode: 51,
      condition: 'Light Drizzle',
      description: 'Light intermittent drizzle',
      icon: 'cloud-drizzle',
      emoji: '🌦️',
    },
    {
      dayName: 'Mon',
      date: '25 Aug',
      isoDate: '2026-08-25',
      tempMax: 28,
      tempMin: 22,
      rainProb: 60,
      precipitationSum: 4.0,
      rainSum: 4.0,
      windSpeedMax: 16,
      et0Evapotranspiration: 3.9,
      weatherCode: 80,
      condition: 'Light Rain Showers',
      description: 'Scattered slight rain showers',
      icon: 'rain',
      emoji: '🌦️',
    },
    {
      dayName: 'Tue',
      date: '26 Aug',
      isoDate: '2026-08-26',
      tempMax: 30,
      tempMin: 23,
      rainProb: 30,
      precipitationSum: 0.4,
      rainSum: 0.4,
      windSpeedMax: 13,
      et0Evapotranspiration: 4.6,
      weatherCode: 2,
      condition: 'Partly Cloudy',
      description: 'Partly cloudy with sunny intervals',
      icon: 'cloud-sun',
      emoji: '⛅',
    },
  ];

  return {
    current: {
      temperatureC: 29,
      apparentTemperatureC: 31,
      humidityPercent: 68,
      precipitationMm: 0.0,
      rainMm: 0.0,
      rainProbability: 40,
      windSpeedKmh: 14,
      weatherCode: 2,
      condition: 'Partly Cloudy',
      description: 'Partly cloudy with sunny intervals',
      icon: 'cloud-sun',
      emoji: '⛅',
      time: new Date().toISOString(),
      updatedAtFormatted: nowStr,
    },
    forecast: demoDays,
    location: {
      latitude: lat,
      longitude: lng,
      locationName,
      timezone: 'Asia/Kolkata',
    },
    et0Today: 4.5,
    dataSource: 'Weather data: Open-Meteo (Demo)',
    isLive: false,
    fetchedAt: new Date().toISOString(),
  };
}

/**
 * Fetches real weather from Open-Meteo for given coordinates.
 *
 * @param latitude Target latitude (e.g. 10.957)
 * @param longitude Target longitude (e.g. 78.082)
 * @param options Configuration options including locationName and cache bypass
 */
export async function getWeather(
  latitude: number,
  longitude: number,
  options?: {
    locationName?: string;
    forceRefresh?: boolean;
  }
): Promise<FarmWeatherData> {
  const { locationName = 'Farm Location', forceRefresh = false } = options || {};

  // Check in-memory cache
  const cacheKey = getCacheKey(latitude, longitude);
  if (!forceRefresh) {
    const cached = weatherCache.get(cacheKey);
    if (cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) {
      return {
        ...cached.data,
        location: {
          ...cached.data.location,
          locationName,
        },
      };
    }
  }

  // If forced demo provider
  if (WEATHER_PROVIDER === 'demo') {
    const demo = getDemoWeatherData(latitude, longitude, locationName);
    weatherCache.set(cacheKey, { data: demo, cachedAt: Date.now() });
    return demo;
  }

  // 1. Try server-side proxy endpoint first (avoids browser iframe CORS/CSP and client network latency)
  try {
    const proxyController = new AbortController();
    const proxyTimeout = setTimeout(() => proxyController.abort(), 6000);
    const proxyRes = await fetch(`/api/weather?latitude=${latitude}&longitude=${longitude}`, {
      signal: proxyController.signal,
      headers: { Accept: 'application/json' },
    });
    clearTimeout(proxyTimeout);

    if (proxyRes.ok) {
      const rawData: OpenMeteoApiResponse = await proxyRes.json();
      if (rawData && (rawData.current || rawData.daily)) {
        const weatherData = transformOpenMeteoResponse(rawData, locationName);
        weatherCache.set(cacheKey, { data: weatherData, cachedAt: Date.now() });
        return weatherData;
      }
    }
  } catch (_proxyErr) {
    // Backend proxy unavailable or timed out; proceed to direct fetch
  }

  // 2. Build direct Open-Meteo URL as secondary strategy
  const params = new URLSearchParams({
    latitude: latitude.toString(),
    longitude: longitude.toString(),
    current: 'temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,rain,weather_code,wind_speed_10m',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,rain_sum,precipitation_probability_max,wind_speed_10m_max,et0_fao_evapotranspiration',
    timezone: 'auto',
  });

  const url = `https://api.open-meteo.com/v1/forecast?${params.toString()}`;

  // Abort controller with 12s timeout for direct browser fetch
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort(new Error('Weather request timed out after 12 seconds'));
  }, 12000);

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error(`Open-Meteo API returned HTTP status ${response.status}`);
    }

    const rawData: OpenMeteoApiResponse = await response.json();
    const weatherData = transformOpenMeteoResponse(rawData, locationName);

    // Save to cache
    weatherCache.set(cacheKey, {
      data: weatherData,
      cachedAt: Date.now(),
    });

    return weatherData;
  } catch (err: any) {
    clearTimeout(timeoutId);
    console.warn(`[weatherService] Open-Meteo live query notice for [${latitude}, ${longitude}]: ${err?.message || err}. Using offline fallback.`);

    // Check if we have stale cached data to fall back on
    const staleCached = weatherCache.get(cacheKey);
    if (staleCached) {
      return {
        ...staleCached.data,
        dataSource: 'Weather data: Open-Meteo (Cached)',
      };
    }

    // Graceful offline fallback so the farmer's dashboard never crashes
    const fallbackDemo = getDemoWeatherData(latitude, longitude, locationName);
    fallbackDemo.dataSource = 'Weather data: Open-Meteo (Offline Fallback)';
    fallbackDemo.isLive = false;
    weatherCache.set(cacheKey, { data: fallbackDemo, cachedAt: Date.now() });
    return fallbackDemo;
  }
}

/**
 * Backward compatibility wrapper for existing dashboard hooks
 */
export async function getWeatherData(
  lat = 10.957,
  lng = 78.082,
  locationName = 'Karur, Tamil Nadu'
): Promise<{
  today: {
    temp: number;
    condition: string;
    rainProb: number;
    humidity: number;
    windSpeedKmH: number;
    solarRadiation: string;
  };
  forecast: DailyWeatherForecast[];
  dataSource: string;
  weatherData?: FarmWeatherData;
}> {
  try {
    const data = await getWeather(lat, lng, { locationName });

    const forecast: DailyWeatherForecast[] = data.forecast.map((d) => ({
      dayName: d.dayName,
      date: d.date,
      tempMax: d.tempMax,
      tempMin: d.tempMin,
      rainProb: d.rainProb,
      condition: d.condition,
      icon: d.icon,
    }));

    return {
      today: {
        temp: data.current.temperatureC,
        condition: data.current.condition,
        rainProb: data.current.rainProbability,
        humidity: data.current.humidityPercent,
        windSpeedKmH: data.current.windSpeedKmh,
        solarRadiation: data.et0Today ? `${data.et0Today} mm ET₀` : 'Moderate',
      },
      forecast,
      dataSource: data.dataSource,
      weatherData: data,
    };
  } catch (err) {
    console.warn('Falling back to default demo weather values:', err);
    const demo = getDemoWeatherData(lat, lng, locationName);
    const forecast: DailyWeatherForecast[] = demo.forecast.map((d) => ({
      dayName: d.dayName,
      date: d.date,
      tempMax: d.tempMax,
      tempMin: d.tempMin,
      rainProb: d.rainProb,
      condition: d.condition,
      icon: d.icon,
    }));

    return {
      today: {
        temp: demo.current.temperatureC,
        condition: demo.current.condition,
        rainProb: demo.current.rainProbability,
        humidity: demo.current.humidityPercent,
        windSpeedKmH: demo.current.windSpeedKmh,
        solarRadiation: 'Moderate',
      },
      forecast,
      dataSource: demo.dataSource,
      weatherData: demo,
    };
  }
}
