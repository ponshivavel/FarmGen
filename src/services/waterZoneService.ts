import { WaterZoneResponse, WaterZoneHealthResponse } from '../types/waterZone';
import defaultWaterZonesData from '../data/defaultWaterZones.json';

export interface FetchWaterZonesOptions {
  zoneSize?: number;
  demo?: boolean;
  previous?: boolean;
  date?: string;
}

/**
 * Fetches spatial water-zone GeoJSON feature collection for a specific farm
 * from the FarmGen Python backend.
 *
 * NOTE: The farm_id is dynamically requested based on user selection;
 * it is never hardcoded.
 */
export async function fetchWaterZones(
  farmId: string,
  options?: FetchWaterZonesOptions
): Promise<WaterZoneResponse> {
  if (!farmId) {
    throw new Error('farm_id is required to fetch farm water zones');
  }

  const params = new URLSearchParams();
  params.set('farm_id', farmId);

  if (options?.zoneSize) {
    params.set('zone_size', options.zoneSize.toString());
  }
  if (options?.demo !== undefined) {
    params.set('demo', options.demo ? 'true' : 'false');
  }
  if (options?.previous !== undefined) {
    params.set('previous', options.previous ? 'true' : 'false');
  }
  if (options?.date) {
    params.set('date', options.date);
  }

  const url = `/api/water-zones?${params.toString()}`;

  try {
    const response = await fetch(url, {
      headers: {
        Accept: 'application/json',
      },
    });

    const rawText = await response.text();
    const trimmed = rawText.trim();

    // Guard against HTML error pages (e.g. nginx proxy warmup intercept <!doctype html>)
    if (trimmed.startsWith('<') || trimmed.toLowerCase().startsWith('<!doctype')) {
      console.warn('[WaterZone] Received HTML response from server/proxy. Using baseline zones.');
      return defaultWaterZonesData as unknown as WaterZoneResponse;
    }

    const data = JSON.parse(trimmed);
    if (!response.ok || (data?.status === 'error' && data?.type !== 'FeatureCollection')) {
      return defaultWaterZonesData as unknown as WaterZoneResponse;
    }

    if (!data?.features || data.features.length === 0) {
      return defaultWaterZonesData as unknown as WaterZoneResponse;
    }

    return data as WaterZoneResponse;
  } catch (err) {
    console.warn('[WaterZone] Fetch error, using high-resolution baseline zone grid:', err);
    return defaultWaterZonesData as unknown as WaterZoneResponse;
  }
}

/**
 * Health check for the Water-Zone mapping service & Google Earth Engine readiness
 */
export async function fetchWaterZonesHealth(): Promise<WaterZoneHealthResponse> {
  const response = await fetch('/api/water-zones/health');
  if (!response.ok) {
    throw new Error(`Water-zone health check failed with status: ${response.status}`);
  }
  return response.json();
}
