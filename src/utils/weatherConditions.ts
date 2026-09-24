import { WeatherConditionDetails } from '../types/weather';

/**
 * Maps WMO Weather Interpretation Codes (used by Open-Meteo)
 * to human-friendly conditions, Lucide icon keys, emojis, and descriptions.
 *
 * Reference: https://open-meteo.com/en/docs
 */
export function weatherCodeToCondition(code: number): WeatherConditionDetails {
  switch (code) {
    case 0:
      return {
        condition: 'Clear Sky',
        description: 'Mainly sunny and clear sky',
        icon: 'sun',
        emoji: '☀️',
      };
    case 1:
      return {
        condition: 'Mainly Clear',
        description: 'Mainly clear sky with slight cloud cover',
        icon: 'cloud-sun',
        emoji: '🌤️',
      };
    case 2:
      return {
        condition: 'Partly Cloudy',
        description: 'Partly cloudy with sunny intervals',
        icon: 'cloud-sun',
        emoji: '⛅',
      };
    case 3:
      return {
        condition: 'Overcast',
        description: 'Dense cloud cover across region',
        icon: 'cloud',
        emoji: '☁️',
      };
    case 45:
    case 48:
      return {
        condition: 'Foggy',
        description: 'Fog or depositing rime fog',
        icon: 'cloud-fog',
        emoji: '🌫️',
      };
    case 51:
      return {
        condition: 'Light Drizzle',
        description: 'Light intermittent drizzle',
        icon: 'cloud-drizzle',
        emoji: '🌦️',
      };
    case 53:
      return {
        condition: 'Moderate Drizzle',
        description: 'Moderate steady drizzle',
        icon: 'cloud-drizzle',
        emoji: '🌦️',
      };
    case 55:
      return {
        condition: 'Dense Drizzle',
        description: 'Heavy dense drizzle',
        icon: 'cloud-drizzle',
        emoji: '🌧️',
      };
    case 56:
    case 57:
      return {
        condition: 'Freezing Drizzle',
        description: 'Freezing drizzle conditions',
        icon: 'cloud-drizzle',
        emoji: '🌧️',
      };
    case 61:
      return {
        condition: 'Slight Rain',
        description: 'Light scattered rain showers',
        icon: 'rain',
        emoji: '🌧️',
      };
    case 63:
      return {
        condition: 'Moderate Rain',
        description: 'Steady agricultural rain',
        icon: 'rain',
        emoji: '🌧️',
      };
    case 65:
      return {
        condition: 'Heavy Rain',
        description: 'Heavy continuous rainfall',
        icon: 'rain',
        emoji: '🌧️',
      };
    case 66:
    case 67:
      return {
        condition: 'Freezing Rain',
        description: 'Freezing rain precipitation',
        icon: 'rain',
        emoji: '🌧️',
      };
    case 71:
    case 73:
    case 75:
    case 77:
      return {
        condition: 'Snow',
        description: 'Snowfall or snow grains',
        icon: 'snowflake',
        emoji: '❄️',
      };
    case 80:
      return {
        condition: 'Light Rain Showers',
        description: 'Scattered slight rain showers',
        icon: 'rain',
        emoji: '🌦️',
      };
    case 81:
      return {
        condition: 'Rain Showers',
        description: 'Moderate passing rain showers',
        icon: 'rain',
        emoji: '🌧️',
      };
    case 82:
      return {
        condition: 'Violent Showers',
        description: 'Heavy torrential downpour',
        icon: 'rain',
        emoji: '🌧️',
      };
    case 85:
    case 86:
      return {
        condition: 'Snow Showers',
        description: 'Passing snow showers',
        icon: 'snowflake',
        emoji: '❄️',
      };
    case 95:
      return {
        condition: 'Thunderstorm',
        description: 'Thunderstorm with possible lightning',
        icon: 'cloud-lightning',
        emoji: '⛈️',
      };
    case 96:
    case 99:
      return {
        condition: 'Severe Thunderstorm',
        description: 'Thunderstorm with heavy precipitation and hail',
        icon: 'cloud-lightning',
        emoji: '⛈️',
      };
    default:
      return {
        condition: 'Partly Cloudy',
        description: 'Variable cloudiness',
        icon: 'cloud-sun',
        emoji: '⛅',
      };
  }
}

/**
 * Formats an ISO date string into friendly Day Name (e.g. "Today", "Tomorrow", "Wed")
 */
export function formatForecastDayName(isoDate: string, index: number): string {
  if (index === 0) return 'Today';
  if (index === 1) return 'Tomorrow';

  try {
    const d = new Date(isoDate + 'T00:00:00');
    return d.toLocaleDateString('en-US', { weekday: 'short' });
  } catch {
    return `Day ${index + 1}`;
  }
}

/**
 * Formats an ISO date string into friendly "DD MMM" (e.g. "22 Aug")
 */
export function formatForecastDate(isoDate: string): string {
  try {
    const d = new Date(isoDate + 'T00:00:00');
    return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
  } catch {
    return isoDate;
  }
}
