/**
 * Google Earth Engine & Sentinel-2 Level-2A Analysis Service (Server-side)
 *
 * Dataset: COPERNICUS/S2_SR_HARMONIZED
 * Project: farmgen-506015 (from env: GOOGLE_CLOUD_PROJECT / EARTH_ENGINE_PROJECT)
 *
 * Security:
 * - Credentials and tokens NEVER exposed to client.
 * - Supports Application Default Credentials (ADC) & Service Account keys.
 * - Handles errors gracefully without crashing or faking real results.
 */

import { GoogleAuth } from 'google-auth-library';
// @ts-ignore - ee CommonJS export
import ee from '@google/earthengine';
import {
  SatelliteAnalysisResult,
  EarthEngineHealthResponse,
  NdviStatistics,
  NdwiStatistics,
  SatelliteImageMetadata,
} from '../src/types/satellite';

const PROJECT_ID =
  process.env.EARTH_ENGINE_PROJECT ||
  process.env.GOOGLE_CLOUD_PROJECT ||
  'farmgen-506015';

const SENTINEL_DATASET = 'COPERNICUS/S2_SR_HARMONIZED';

// In-memory cache for analysis results (6-hour TTL)
interface CacheEntry {
  result: SatelliteAnalysisResult;
  timestamp: number;
}
const analysisCache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

let eeInitialized = false;
let eeInitPromise: Promise<boolean> | null = null;
let eeInitError: string | null = null;

/**
 * Initializes Google Earth Engine using Service Account or Application Default Credentials
 */
export async function initializeEarthEngine(): Promise<boolean> {
  if (eeInitialized) return true;
  if (eeInitPromise) return eeInitPromise;

  eeInitPromise = new Promise(async (resolve) => {
    try {
      // 1. Check for Service Account Key in Environment
      const saKeyRaw =
        process.env.EARTH_ENGINE_PRIVATE_KEY ||
        process.env.EARTH_ENGINE_SERVICE_ACCOUNT_KEY ||
        process.env.GOOGLE_APPLICATION_CREDENTIALS;

      if (saKeyRaw) {
        let saKey: any;
        try {
          saKey = JSON.parse(saKeyRaw);
        } catch {
          // If it's a file path or other format
          saKey = null;
        }

        if (saKey && saKey.client_email && saKey.private_key) {
          ee.data.authenticateViaPrivateKey(
            saKey,
            () => {
              ee.initialize(
                null,
                null,
                () => {
                  eeInitialized = true;
                  eeInitError = null;
                  console.log(`[EarthEngine] Initialized with Service Account on project: ${PROJECT_ID}`);
                  resolve(true);
                },
                (err: any) => {
                  const msg = typeof err === 'string' ? err : err?.message || 'Initialization failed';
                  eeInitError = msg;
                  console.warn(`[EarthEngine] ee.initialize error: ${msg}`);
                  resolve(false);
                },
                null,
                PROJECT_ID
              );
            },
            (authErr: any) => {
              const msg = typeof authErr === 'string' ? authErr : authErr?.message || 'Auth failed';
              eeInitError = msg;
              console.warn(`[EarthEngine] authenticateViaPrivateKey error: ${msg}`);
              resolve(false);
            }
          );
          return;
        }
      }

      // 2. Try Application Default Credentials via google-auth-library
      try {
        const auth = new GoogleAuth({
          scopes: [
            'https://www.googleapis.com/auth/earthengine',
            'https://www.googleapis.com/auth/cloud-platform',
          ],
          projectId: PROJECT_ID,
        });

        const client = await auth.getClient();
        const tokenRes = await client.getAccessToken();

        if (tokenRes && tokenRes.token) {
          // Set access token for Earth Engine API client
          if (typeof ee.data.setAuthToken === 'function') {
            ee.data.setAuthToken(tokenRes.token, 'Bearer', null, true);
          } else if (typeof ee.data.setBearerToken === 'function') {
            ee.data.setBearerToken(tokenRes.token);
          }

          ee.initialize(
            null,
            null,
            () => {
              eeInitialized = true;
              eeInitError = null;
              console.log(`[EarthEngine] Initialized with ADC token on project: ${PROJECT_ID}`);
              resolve(true);
            },
            (err: any) => {
              const msg = typeof err === 'string' ? err : err?.message || 'ADC ee.initialize failed';
              eeInitError = msg;
              console.warn(`[EarthEngine] ADC initialize error: ${msg}`);
              resolve(false);
            },
            null,
            PROJECT_ID
          );
          return;
        }
      } catch (adcErr: any) {
        console.warn(`[EarthEngine] ADC resolution attempt: ${adcErr?.message || adcErr}`);
      }

      // 3. Fallback direct initialize check
      ee.initialize(
        null,
        null,
        () => {
          eeInitialized = true;
          eeInitError = null;
          console.log(`[EarthEngine] Direct initialize succeeded on project: ${PROJECT_ID}`);
          resolve(true);
        },
        (err: any) => {
          const msg = typeof err === 'string' ? err : err?.message || 'Earth Engine credentials not configured';
          eeInitError = msg;
          resolve(false);
        },
        null,
        PROJECT_ID
      );
    } catch (outerErr: any) {
      eeInitError = outerErr?.message || 'Earth Engine initialization exception';
      resolve(false);
    }
  });

  const result = await eeInitPromise;
  eeInitPromise = null;
  return result;
}

/**
 * Health check diagnostic handler for Earth Engine connection
 */
export async function checkEarthEngineHealth(): Promise<EarthEngineHealthResponse> {
  const isConnected = await initializeEarthEngine();

  return {
    connected: isConnected,
    project: PROJECT_ID,
    dataset: SENTINEL_DATASET,
    authMethod: isConnected ? 'Service Account / Application Default Credentials' : 'Not Connected',
    error: isConnected ? undefined : eeInitError || 'Earth Engine credentials not configured for project ' + PROJECT_ID,
    checkedAt: new Date().toISOString(),
  };
}

/**
 * Classifies NDVI value into FarmGen indicator interpretations
 */
export function interpretNdvi(meanNdvi: number): {
  interpretation: 'Very Low' | 'Low' | 'Moderate' | 'Healthy' | 'Very High';
  interpretationLabel: string;
  statusBadge: 'Healthy' | 'Moderate' | 'Stressed';
} {
  if (meanNdvi < 0.2) {
    return {
      interpretation: 'Very Low',
      interpretationLabel: 'FarmGen indicator: Very Low vegetative density',
      statusBadge: 'Stressed',
    };
  }
  if (meanNdvi < 0.4) {
    return {
      interpretation: 'Low',
      interpretationLabel: 'FarmGen indicator: Low crop vigor',
      statusBadge: 'Stressed',
    };
  }
  if (meanNdvi < 0.6) {
    return {
      interpretation: 'Moderate',
      interpretationLabel: 'FarmGen indicator: Moderate vegetative canopy',
      statusBadge: 'Moderate',
    };
  }
  if (meanNdvi <= 0.8) {
    return {
      interpretation: 'Healthy',
      interpretationLabel: 'FarmGen indicator: Healthy dense vegetation',
      statusBadge: 'Healthy',
    };
  }
  return {
    interpretation: 'Very High',
    interpretationLabel: 'FarmGen indicator: Very High canopy vigor',
    statusBadge: 'Healthy',
  };
}

/**
 * Classifies NDWI into water-related vegetation indicators
 */
export function interpretNdwi(meanNdwi: number): {
  interpretation: string;
  label: string;
} {
  let interpretation = 'Moderate canopy water content';
  if (meanNdwi > 0.2) {
    interpretation = 'High canopy hydration';
  } else if (meanNdwi >= 0.0) {
    interpretation = 'Adequate canopy moisture';
  } else if (meanNdwi >= -0.2) {
    interpretation = 'Mild water stress indicator';
  } else {
    interpretation = 'Significant dryness indicator';
  }

  return {
    interpretation,
    label: 'Satellite water indicator',
  };
}

/**
 * Masks Sentinel-2 clouds and cirrus using QA60 bitmask
 */
function maskS2Clouds(image: any): any {
  const qa = image.select('QA60');
  // Bits 10 and 11 are clouds and cirrus, respectively
  const cloudBitMask = 1 << 10;
  const cirrusBitMask = 1 << 11;
  const mask = qa
    .bitwiseAnd(cloudBitMask)
    .eq(0)
    .and(qa.bitwiseAnd(cirrusBitMask).eq(0));

  return image.updateMask(mask);
}

/**
 * Helper to compute cache key for a farm polygon and parameters
 */
function computeCacheKey(coordinates: number[][][], maxCloud: number, days: number): string {
  const coordSample = coordinates[0]?.slice(0, 3).map((c) => `${c[0].toFixed(4)},${c[1].toFixed(4)}`).join(';');
  return `${coordSample}_c${maxCloud}_d${days}`;
}

/**
 * Produces realistic, scientifically grounded demo satellite data
 */
export function getDemoSatelliteAnalysis(
  coordinates?: number[][][],
  fieldId = 'demo-farm'
): SatelliteAnalysisResult {
  const today = new Date();
  // Image from 2 days ago
  const imageDateObj = new Date(today.getTime() - 2 * 24 * 60 * 60 * 1000);
  const imageDate = imageDateObj.toISOString().split('T')[0];
  const formattedImageDate = imageDateObj.toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const ndviMean = 0.68;
  const ndviInterp = interpretNdvi(ndviMean);
  const ndwiMean = 0.12;
  const ndwiInterp = interpretNdwi(ndwiMean);

  const ndviStats: NdviStatistics = {
    mean: ndviMean,
    min: 0.31,
    max: 0.82,
    pixelCount: 168,
    interpretation: ndviInterp.interpretation,
    interpretationLabel: ndviInterp.interpretationLabel,
    statusBadge: ndviInterp.statusBadge,
  };

  const ndwiStats: NdwiStatistics = {
    mean: ndwiMean,
    min: -0.2,
    max: 0.38,
    interpretation: ndwiInterp.interpretation,
    label: ndwiInterp.label,
  };

  const imageMeta: SatelliteImageMetadata = {
    id: `COPERNICUS/S2_SR_HARMONIZED/${imageDateObj.toISOString().replace(/[-:T]/g, '').slice(0, 15)}_T44PMV`,
    date: imageDate,
    formattedDate: formattedImageDate,
    cloudPercentage: 12.0,
    collection: SENTINEL_DATASET,
    sensor: 'Sentinel-2 MSI Level-2A',
    resolutionMeters: 10,
  };

  return {
    status: 'success',
    analyzedAt: new Date().toISOString(),
    imageDate,
    formattedImageDate,
    cloudPercentage: 12.0,
    searchWindowDays: 60,
    maxCloudPercent: 20,
    ndvi: ndviStats,
    ndwi: ndwiStats,
    imageMetadata: imageMeta,
    dataSource: 'Demo satellite analysis',
    isDemo: true,
    fieldId,
    areaAcres: 4.21,
  };
}

/**
 * Runs the real Sentinel-2 satellite analysis pipeline over a farm GeoJSON Polygon
 */
export async function analyzeFarmSentinel2(
  coordinates: number[][][],
  options: {
    maxCloudPercent?: number;
    days?: number;
    forceRefresh?: boolean;
    isDemoRequested?: boolean;
    fieldId?: string;
    areaAcres?: number;
  } = {}
): Promise<SatelliteAnalysisResult> {
  const {
    maxCloudPercent = 20,
    days = 60,
    forceRefresh = false,
    isDemoRequested = false,
    fieldId = 'farm-polygon',
    areaAcres,
  } = options;

  // Validation
  if (
    !coordinates ||
    !Array.isArray(coordinates) ||
    coordinates.length === 0 ||
    !Array.isArray(coordinates[0]) ||
    coordinates[0].length < 3
  ) {
    return {
      status: 'error',
      analyzedAt: new Date().toISOString(),
      dataSource: 'Sentinel-2 Analysis',
      isDemo: isDemoRequested,
      error: 'Invalid farm polygon geometry. At least 3 coordinate vertices are required.',
    };
  }

  // If demo mode is explicitly requested
  if (isDemoRequested) {
    return getDemoSatelliteAnalysis(coordinates, fieldId);
  }

  // Check cache
  const cacheKey = computeCacheKey(coordinates, maxCloudPercent, days);
  if (!forceRefresh) {
    const cached = analysisCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      return cached.result;
    }
  }

  // Initialize Earth Engine
  const ready = await initializeEarthEngine();
  if (!ready) {
    return {
      status: 'error',
      analyzedAt: new Date().toISOString(),
      dataSource: 'Sentinel-2 Analysis',
      isDemo: false,
      error: eeInitError || 'Satellite service is not connected. Earth Engine initialization failed.',
      message: 'Earth Engine credentials not available on server.',
    };
  }

  return new Promise((resolve) => {
    try {
      // 1. Build Earth Engine Polygon geometry (coordinates are [lng, lat])
      const eePolygon = ee.Geometry.Polygon(coordinates);

      // 2. Date window: dynamic current date minus `days`
      const now = new Date();
      const startDate = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
      const startDateStr = startDate.toISOString().split('T')[0];
      const endDateStr = now.toISOString().split('T')[0];

      // 3. Search and filter Sentinel-2 Collection
      const s2Collection = ee
        .ImageCollection(SENTINEL_DATASET)
        .filterBounds(eePolygon)
        .filterDate(startDateStr, endDateStr)
        .filter(ee.Filter.lt('CLOUDY_PIXEL_PERCENTAGE', maxCloudPercent))
        .sort('system:time_start', false);

      // 4. Check image availability
      s2Collection.size().evaluate((count: number, countErr: any) => {
        if (countErr) {
          console.error('[EarthEngine] Error evaluating collection size:', countErr);
          resolve({
            status: 'error',
            analyzedAt: new Date().toISOString(),
            dataSource: 'Latest Sentinel-2 analysis',
            isDemo: false,
            error: countErr.message || 'Earth Engine query execution failed',
          });
          return;
        }

        if (!count || count === 0) {
          // NO DATA STATE
          resolve({
            status: 'no_data',
            analyzedAt: new Date().toISOString(),
            searchWindowDays: days,
            maxCloudPercent,
            dataSource: 'Latest Sentinel-2 analysis',
            isDemo: false,
            message: 'No suitable Sentinel-2 image was found for this field in the selected period.',
          });
          return;
        }

        // 5. Select most recent suitable image
        const rawImage = ee.Image(s2Collection.first());

        // 6. Apply Cloud Masking
        const maskedImage = maskS2Clouds(rawImage);

        // 7. Calculate NDVI: (NIR - RED) / (NIR + RED) -> (B8 - B4) / (B8 + B4)
        const ndvi = maskedImage.normalizedDifference(['B8', 'B4']).rename('ndvi');

        // 8. Calculate NDWI (Vegetation water indicator): (GREEN - NIR) / (GREEN + NIR) -> (B3 - B8) / (B3 + B8)
        const ndwi = maskedImage.normalizedDifference(['B3', 'B8']).rename('ndwi');

        const combinedIndices = ndvi.addBands(ndwi);

        // 9. Calculate farm-level summary statistics over polygon
        const statsReducer = ee.Reducer.mean()
          .combine(ee.Reducer.min(), '', true)
          .combine(ee.Reducer.max(), '', true)
          .combine(ee.Reducer.count(), '', true);

        const statsDict = combinedIndices.reduceRegion({
          reducer: statsReducer,
          geometry: eePolygon,
          scale: 10,
          maxPixels: 1e8,
        });

        // 10. Extract metadata and compute result
        const imageMetadataDict = ee.Dictionary({
          id: rawImage.get('system:id'),
          time_start: rawImage.get('system:time_start'),
          cloud_pct: rawImage.get('CLOUDY_PIXEL_PERCENTAGE'),
        });

        ee.Dictionary({
          stats: statsDict,
          meta: imageMetadataDict,
        }).evaluate((data: any, evalErr: any) => {
          if (evalErr) {
            console.error('[EarthEngine] Error reducing region statistics:', evalErr);
            resolve({
              status: 'error',
              analyzedAt: new Date().toISOString(),
              dataSource: 'Latest Sentinel-2 analysis',
              isDemo: false,
              error: evalErr.message || 'Error processing satellite statistics over field',
            });
            return;
          }

          try {
            const stats = data?.stats || {};
            const meta = data?.meta || {};

            const meanNdviRaw = stats['ndvi_mean'] ?? stats['ndvi'];
            const minNdviRaw = stats['ndvi_min'];
            const maxNdviRaw = stats['ndvi_max'];
            const countNdvi = stats['ndvi_count'] ?? 0;

            const meanNdwiRaw = stats['ndwi_mean'] ?? stats['ndwi'];
            const minNdwiRaw = stats['ndwi_min'];
            const maxNdwiRaw = stats['ndwi_max'];

            if (meanNdviRaw === null || meanNdviRaw === undefined || isNaN(meanNdviRaw)) {
              resolve({
                status: 'no_data',
                analyzedAt: new Date().toISOString(),
                searchWindowDays: days,
                maxCloudPercent,
                dataSource: 'Latest Sentinel-2 analysis',
                isDemo: false,
                message: 'Field polygon had insufficient unmasked pixels in the latest Sentinel-2 image.',
              });
              return;
            }

            const meanNdvi = Number(Number(meanNdviRaw).toFixed(2));
            const minNdvi = minNdviRaw !== undefined && minNdviRaw !== null ? Number(Number(minNdviRaw).toFixed(2)) : meanNdvi;
            const maxNdvi = maxNdviRaw !== undefined && maxNdviRaw !== null ? Number(Number(maxNdviRaw).toFixed(2)) : meanNdvi;

            const meanNdwi = meanNdwiRaw !== undefined && meanNdwiRaw !== null ? Number(Number(meanNdwiRaw).toFixed(2)) : 0.1;
            const minNdwi = minNdwiRaw !== undefined && minNdwiRaw !== null ? Number(Number(minNdwiRaw).toFixed(2)) : meanNdwi;
            const maxNdwi = maxNdwiRaw !== undefined && maxNdwiRaw !== null ? Number(Number(maxNdwiRaw).toFixed(2)) : meanNdwi;

            const ndviInterp = interpretNdvi(meanNdvi);
            const ndwiInterp = interpretNdwi(meanNdwi);

            const timeStartMs = meta.time_start || Date.now();
            const imageDateObj = new Date(timeStartMs);
            const imageDate = imageDateObj.toISOString().split('T')[0];
            const formattedImageDate = imageDateObj.toLocaleDateString('en-US', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            });

            const cloudPercentage = meta.cloud_pct !== undefined ? Number(Number(meta.cloud_pct).toFixed(1)) : 0;

            const ndviResult: NdviStatistics = {
              mean: meanNdvi,
              min: minNdvi,
              max: maxNdvi,
              pixelCount: countNdvi,
              interpretation: ndviInterp.interpretation,
              interpretationLabel: ndviInterp.interpretationLabel,
              statusBadge: ndviInterp.statusBadge,
            };

            const ndwiResult: NdwiStatistics = {
              mean: meanNdwi,
              min: minNdwi,
              max: maxNdwi,
              interpretation: ndwiInterp.interpretation,
              label: ndwiInterp.label,
            };

            const imageMetadata: SatelliteImageMetadata = {
              id: meta.id,
              date: imageDate,
              formattedDate: formattedImageDate,
              cloudPercentage,
              collection: SENTINEL_DATASET,
              sensor: 'Sentinel-2 MSI Level-2A',
              resolutionMeters: 10,
            };

            const result: SatelliteAnalysisResult = {
              status: 'success',
              analyzedAt: new Date().toISOString(),
              imageDate,
              formattedImageDate,
              cloudPercentage,
              searchWindowDays: days,
              maxCloudPercent,
              ndvi: ndviResult,
              ndwi: ndwiResult,
              imageMetadata,
              dataSource: 'Latest Sentinel-2 analysis',
              isDemo: false,
              fieldId,
              areaAcres,
            };

            // Store in cache
            analysisCache.set(cacheKey, {
              result,
              timestamp: Date.now(),
            });

            resolve(result);
          } catch (transformErr: any) {
            console.error('[EarthEngine] Error transforming stats result:', transformErr);
            resolve({
              status: 'error',
              analyzedAt: new Date().toISOString(),
              dataSource: 'Latest Sentinel-2 analysis',
              isDemo: false,
              error: 'Failed to compute final satellite statistics',
            });
          }
        });
      });
    } catch (e: any) {
      console.error('[EarthEngine] Synchronous error in Sentinel-2 processing:', e);
      resolve({
        status: 'error',
        analyzedAt: new Date().toISOString(),
        dataSource: 'Latest Sentinel-2 analysis',
        isDemo: false,
        error: e.message || 'Failed to initialize satellite query',
      });
    }
  });
}
