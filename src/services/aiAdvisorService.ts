import { FarmProfile } from '../types/farm';
import { FarmWeatherData } from '../types/weather';
import { SatelliteAnalysisResult } from '../types/satellite';
import { SmartIrrigationPlan } from '../types/irrigation';
import { FertilizerRecommendationResponse } from '../types/fertilizer';
import { MarketOverviewData } from '../types/farm';

export interface AiHealthResponse {
  status: 'ok' | 'degraded';
  provider: string;
  configured: boolean;
  reason?: string;
}

export interface AiAdvisorRequest {
  question: string;
  farm?: Partial<FarmProfile> | Record<string, any>;
  weather?: Partial<FarmWeatherData> | Record<string, any>;
  satellite?: Partial<SatelliteAnalysisResult> | Record<string, any>;
  irrigation?: Partial<SmartIrrigationPlan> | Record<string, any>;
  fertilizer?: Partial<FertilizerRecommendationResponse> | Record<string, any>;
  market?: Partial<MarketOverviewData> | Record<string, any>;
  preferredLanguage?: string;
}

export interface AiAdvisorResponse {
  status: 'ok' | 'degraded' | 'API_KEY_MISSING' | 'INVALID_QUESTION' | 'ERROR';
  answer: string;
  summary: string;
  keyFactors: string[];
  dataSources: string[];
  warnings: string[];
  isDemo: boolean;
  aiStatus: 'LIVE' | 'FALLBACK' | 'API_KEY_MISSING';
}

export interface DailySummaryResponse {
  status: 'ok' | 'degraded';
  summary: string;
  cropStatus: string;
  waterStatus: string;
  weatherStatus: string;
  marketStatus: string;
  safetyNote: string;
  dataSources: string[];
  isDemo: boolean;
}

/**
 * Checks backend AI Advisor configuration & Gemini readiness
 */
export async function fetchAiHealth(): Promise<AiHealthResponse> {
  try {
    const res = await fetch('/api/ai/health');
    if (!res.ok) {
      return {
        status: 'degraded',
        provider: 'Gemini',
        configured: false,
        reason: `HTTP ${res.status}`,
      };
    }
    return await res.json();
  } catch (err: any) {
    return {
      status: 'degraded',
      provider: 'Gemini',
      configured: false,
      reason: err?.message || 'Network error',
    };
  }
}

/**
 * Sends a farmer query with complete FarmGen agronomic context to the AI Advisor
 */
export async function askAiAdvisor(payload: AiAdvisorRequest): Promise<AiAdvisorResponse> {
  try {
    const res = await fetch('/api/ai/advisor', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      throw new Error(`Server returned status ${res.status}`);
    }

    return await res.json();
  } catch (err: any) {
    console.error('AI Advisor request failed:', err);
    // Client-side fallback if backend is unreachable
    return {
      status: 'degraded',
      answer:
        'FarmGen AI Advisor is temporarily unable to reach the Python service. ' +
        'Please rely on the deterministic calculations shown on your Irrigation, Fertilizer, and Market tabs.',
      summary: 'Advisory service temporarily disconnected.',
      keyFactors: ['Backend communication interruption.'],
      dataSources: ['Client Cache'],
      warnings: ['Service disconnected; check local network or backend server.'],
      isDemo: true,
      aiStatus: 'FALLBACK',
    };
  }
}

/**
 * Fetches the daily agricultural briefing
 */
export async function fetchDailySummary(
  payload: Omit<AiAdvisorRequest, 'question'>
): Promise<DailySummaryResponse> {
  try {
    const res = await fetch('/api/ai/daily-summary', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      throw new Error(`Server returned status ${res.status}`);
    }

    return await res.json();
  } catch (err: any) {
    console.error('Daily summary request failed:', err);
    return {
      status: 'degraded',
      summary:
        "TODAY'S FARM SUMMARY\n\n" +
        '🌱 Crop:\nVegetative indices are stable.\n\n' +
        '💧 Water:\nReview your smart irrigation card for today.\n\n' +
        '🌦️ Weather:\nCheck local weather updates.\n\n' +
        '📈 Market:\nTrack local APMC Mandi rates.\n\n' +
        '⚠️ Note:\nSatellite NDWI is a canopy water-status indicator and is not direct soil moisture.',
      cropStatus: 'Vegetative growth tracked via Sentinel-2.',
      waterStatus: 'Irrigation schedule active.',
      weatherStatus: 'Forecast observed via Open-Meteo.',
      marketStatus: 'APMC wholesale rates available.',
      safetyNote: 'Satellite NDWI is a canopy water-status indicator and is not direct soil moisture.',
      dataSources: ['FarmGen Agronomic Engines'],
      isDemo: true,
    };
  }
}
