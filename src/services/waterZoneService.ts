import { WaterZoneResponse, WaterZoneHealthResponse } from '../types/waterZone';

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

  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
    },
  });

  const rawText = await response.text();
  const trimmed = rawText.trim();

  // Guard against HTML error pages (e.g. nginx proxy warmup intercept <!doctype html>)
  if (trimmed.startsWith('<') || trimmed.toLowerCase().startsWith('<!doctype')) {
    console.warn('[WaterZone] Received HTML response from server/proxy. Triggering simulation fallback.');
    if (!options?.demo) {
      return fetchWaterZones(farmId, { ...options, demo: true });
    }
    throw new Error('Water-zone satellite service is initializing. Please try again in a few moments or switch to simulation mode.');
  }

  let data: any;
  try {
    data = JSON.parse(trimmed);
  } catch {
    if (!options?.demo) {
      return fetchWaterZones(farmId, { ...options, demo: true });
    }
    throw new Error('Invalid response received from satellite analysis backend.');
  }

  if (!response.ok) {
    const errorDetail = data?.detail || data?.message || response.statusText;
    if (!options?.demo) {
      return fetchWaterZones(farmId, { ...options, demo: true });
    }
    throw new Error(`Failed to load water-zones for farm (${farmId}): ${errorDetail}`);
  }

  // If server returned structured error in 200 response
  if (data?.status === 'error' && data?.type !== 'FeatureCollection') {
    if (!options?.demo) {
      return fetchWaterZones(farmId, { ...options, demo: true });
    }
    throw new Error(data.message || data.error || 'Unable to compute spatial water-zones.');
  }

  // If features array is empty and simulation mode wasn't explicitly tried, automatically fallback to simulation
  if ((!data?.features || data.features.length === 0) && !options?.demo) {
    console.info(`[WaterZone] Empty features returned for ${farmId}. Falling back to simulation.`);
    return fetchWaterZones(farmId, { ...options, demo: true });
  }

  return data as WaterZoneResponse;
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
