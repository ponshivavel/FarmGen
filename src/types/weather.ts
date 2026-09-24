/**
 * Weather Types for FarmGen
 * Models real meteorological data from Open-Meteo and transformed models for agricultural decision-making.
 */

export interface OpenMeteoCurrent {
  time: string;
  interval?: number;
  temperature_2m: number;
  relative_humidity_2m: number;
  apparent_temperature?: number;
  precipitation: number;
  rain: number;
  weather_code: number;
  wind_speed_10m: number;
  wind_direction_10m?: number;
}

export interface OpenMeteoDaily {
  time: string[];
  weather_code: number[];
  temperature_2m_max: number[];
  temperature_2m_min: number[];
  precipitation_sum: number[];
  rain_sum: number[];
  precipitation_probability_max: number[];
  wind_speed_10m_max: number[];
  et0_fao_evapotranspiration?: number[];
  uv_index_max?: number[];
}

export interface OpenMeteoApiResponse {
  latitude: number;
  longitude: number;
  generationtime_ms: number;
  utc_offset_seconds: number;
  timezone: string;
  timezone_abbreviation: string;
  elevation: number;
  current_units?: Record<string, string>;
  current?: OpenMeteoCurrent;
  daily_units?: Record<string, string>;
  daily?: OpenMeteoDaily;
}

export interface WeatherConditionDetails {
  condition: string;
  description: string;
  icon: 'sun' | 'cloud-sun' | 'cloud' | 'rain' | 'cloud-drizzle' | 'cloud-lightning' | 'cloud-fog' | 'snowflake';
  emoji: string;
}

export interface CurrentWeather {
  temperatureC: number;
  apparentTemperatureC?: number;
  humidityPercent: number;
  precipitationMm: number;
  rainMm: number;
  rainProbability: number;
  windSpeedKmh: number;
  weatherCode: number;
  condition: string;
  description: string;
  icon: string;
  emoji: string;
  time: string;
  updatedAtFormatted: string;
}

export interface DailyForecastDay {
  dayName: string; // "Today", "Tomorrow", "Mon", "Tue", etc.
  date: string; // "22 Aug"
  isoDate: string; // "2026-08-22"
  tempMax: number;
  tempMin: number;
  rainProb: number;
  precipitationSum: number;
  rainSum: number;
  windSpeedMax: number;
  et0Evapotranspiration?: number; // FAO-56 Reference ET₀ in mm/day
  weatherCode: number;
  condition: string;
  description: string;
  icon: string;
  emoji: string;
}

export interface WeatherLocationInfo {
  latitude: number;
  longitude: number;
  locationName?: string;
  elevation?: number;
  timezone?: string;
}

export interface FarmWeatherData {
  current: CurrentWeather;
  forecast: DailyForecastDay[];
  location: WeatherLocationInfo;
  et0Today?: number;
  dataSource: string;
  isLive: boolean;
  fetchedAt: string;
  rawElevation?: number;
}
