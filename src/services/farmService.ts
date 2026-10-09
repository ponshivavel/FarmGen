import {
  FarmProfile,
  FarmRecord,
  SummaryCardData,
  CentralFarmState,
  UnifiedFarmContext,
} from '../types/farm';
import { SAMPLE_FARM, SAMPLE_FARM_RECORD } from '../config/constants';
import { latLngsToGeoJSON, geoJSONToLatLngs, calculatePolygonCenter } from '../utils/geoUtils';
import { clearSatelliteCache } from './satelliteService';
import { fetchFarmerProfile } from './farmerService';

const FARM_STORAGE_KEY = 'farmgen_active_farm';

/**
 * Converts Python backend CentralFarmState into the frontend FarmRecord
 */
export function centralStateToFarmRecord(central: CentralFarmState): FarmRecord {
  const boundary: [number, number][] =
    central.boundary_polygon && central.boundary_polygon.length >= 3
      ? (central.boundary_polygon as [number, number][])
      : central.boundary_geojson
      ? geoJSONToLatLngs(central.boundary_geojson)
      : [];

  const coords = central.coordinates
    ? Array.isArray(central.coordinates)
      ? { lat: central.coordinates[0], lng: central.coordinates[1] }
      : central.coordinates
    : boundary.length >= 3
    ? calculatePolygonCenter(boundary)
    : { lat: 10.957, lng: 78.082 };

  const loc = central.location || 'Karur, Tamil Nadu';

  return {
    id: central.farm_id,
    farmerId: central.farmer_id || 'FARM001',
    farmer_id: central.farmer_id || 'FARM001',
    name: central.farm_name,
    location: loc,
    locationName: loc,
    district: central.district || loc.split(',')[0]?.trim() || 'Karur',
    state: central.state || 'Tamil Nadu',
    crop: central.crop_name || 'Tomato',
    cropVariety: central.variety || '',
    variety: central.variety || '',
    areaAcres: central.area_acres,
    areaHectares: central.area_hectares || Number((central.area_acres * 0.404686).toFixed(2)),
    soilType: central.soil_type || 'Red Loam',
    sowingDate: central.sowing_date || '',
    irrigationType: central.irrigation_method || 'Drip Irrigation',
    irrigationMethod: central.irrigation_method || 'Drip Irrigation',
    coordinates: coords,
    boundaryPolygon: boundary,
    boundary: central.boundary_geojson || latLngsToGeoJSON(boundary),
    isDemo: central.is_demo ?? false,
    createdAt: central.updated_at || new Date().toISOString(),
    updatedAt: central.updated_at || new Date().toISOString(),
  };
}

/**
 * =========================================================================
 * PYTHON BACKEND CENTRAL FARM STATE & DASHBOARD API INTEGRATION
 * =========================================================================
 */

export async function fetchCentralFarmState(farmId?: string): Promise<CentralFarmState> {
  const url = farmId ? `/api/farm/state?farm_id=${encodeURIComponent(farmId)}` : '/api/farm/state';
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch central farm state: ${res.statusText}`);
  }
  return res.json();
}

export async function fetchUnifiedFarmDashboard(
  farmId?: string,
  overrides?: Record<string, any>
): Promise<UnifiedFarmContext> {
  const url = farmId ? `/api/farm/dashboard?farm_id=${encodeURIComponent(farmId)}` : '/api/farm/dashboard';
  const res = await fetch(url, {
    method: overrides ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json' },
    body: overrides ? JSON.stringify({ farm_id: farmId, ...overrides }) : undefined,
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch unified farm dashboard: ${res.statusText}`);
  }
  return res.json();
}

export async function updateCentralFarmState(
  payload: Partial<CentralFarmState> & { farm_id?: string }
): Promise<CentralFarmState> {
  const res = await fetch('/api/farm/state', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(`Failed to update farm state: ${res.statusText}`);
  }
  return res.json();
}

export async function switchActiveFarm(
  farmId: string
): Promise<{ success: boolean; activeFarmId: string; farm: CentralFarmState }> {
  const res = await fetch('/api/farm/switch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ farm_id: farmId }),
  });
  if (!res.ok) {
    throw new Error(`Failed to switch active farm: ${res.statusText}`);
  }
  return res.json();
}

export async function fetchFarmList(farmerId?: string): Promise<{ farms: any[]; activeFarmId: string }> {
  const url = farmerId ? `/api/farm/list?farmer_id=${encodeURIComponent(farmerId)}` : '/api/farm/list';
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch farm list: ${res.statusText}`);
  }
  return res.json();
}


/**
 * =========================================================================
 * FUTURE INTEGRATION ARCHITECTURE NOTE (Google Earth Engine & Supabase):
 * =========================================================================
 * Flow for Page 2 boundary downstream consumption:
 *
 *  1. Farmer Field Boundary (Polygon Lat/Lngs)
 *       ↓
 *  2. GeoJSON Standard Polygon (`boundary` attribute)
 *       ↓
 *  3. Google Earth Engine API / Cloud Run proxy service
 *       - Ingests `farm.boundary.coordinates`
 *       - Queries Sentinel-2 MSI MultiSpectral Instrument Level-2A imagery
 *       - Clips raster tiles to field bounds (Cloud Masked)
 *       ↓
 *  4. Index computation:
 *       - NDVI = (B8 - B4) / (B8 + B4) -> Crop Health / Biomass Vigor
 *       - NDWI / NDMI = (B8 - B11) / (B8 + B11) -> Satellite-based Water-Stress
 *       ↓
 *  5. Feeds FarmGen Dashboard, Irrigation Advisory & Crop Recommendation
 * =========================================================================
 */

/**
 * Retrieves the stored Farm Record.
 * Queries Python backend CentralFarmState as single source of truth,
 * with localStorage as transparent offline cache.
 */
export async function getFarm(farmId?: string): Promise<FarmRecord | null> {
  try {
    const central = await fetchCentralFarmState(farmId);
    if (central && central.farm_id) {
      const record = centralStateToFarmRecord(central);
      try {
        localStorage.setItem(FARM_STORAGE_KEY, JSON.stringify(record));
      } catch (_) {}
      return record;
    }
  } catch (err) {
    console.warn('Could not fetch farm state from Python backend, checking local cache:', err);
  }

  try {
    const raw = localStorage.getItem(FARM_STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (err) {
    console.error('Failed to parse stored farm record:', err);
  }

  return { ...SAMPLE_FARM_RECORD };
}

/**
 * Saves a new or updated FarmRecord to Python backend (source of truth),
 * cleans satellite caches, and stores locally.
 */
export async function saveFarm(farm: FarmRecord): Promise<FarmRecord> {
  const center = calculatePolygonCenter(farm.boundaryPolygon);
  const boundaryGeoJSON = latLngsToGeoJSON(farm.boundaryPolygon);
  const farmerProfile = await fetchFarmerProfile().catch(() => null);
  const fid = farm.farmerId || farm.farmer_id || farmerProfile?.farmer_id || 'FARM001';

  const payload: Partial<CentralFarmState> & { farm_id?: string; farmer_id?: string } = {
    farm_id: farm.id || `farm-${Date.now()}`,
    farmer_id: fid,
    farm_name: farm.name,
    location: farm.location || farm.locationName || 'Karur, Tamil Nadu',
    district: farm.district || farm.location?.split(',')[0]?.trim() || 'Karur',
    state: farm.state || 'Tamil Nadu',
    area_acres: farm.areaAcres,
    area_hectares: farm.areaHectares,
    boundary_polygon: farm.boundaryPolygon,
    boundary_geojson: boundaryGeoJSON,
    coordinates: center,
    crop_name: farm.crop,
    variety: farm.variety || farm.cropVariety || '',
    soil_type: farm.soilType,
    sowing_date: farm.sowingDate,
    irrigation_method: farm.irrigationType || farm.irrigationMethod || 'Drip Irrigation',
    crop_status: 'PLANTED',
    is_demo: false,
  };

  try {
    const updatedCentral = await updateCentralFarmState(payload);
    const updatedRecord = centralStateToFarmRecord(updatedCentral);

    // Clear client-side satellite analysis cache to force analysis for new boundary
    clearSatelliteCache();

    try {
      localStorage.setItem(FARM_STORAGE_KEY, JSON.stringify(updatedRecord));
    } catch (_) {}

    return updatedRecord;
  } catch (err) {
    console.error('Failed to save farm to Python backend:', err);
    // Fallback save locally
    const fallbackRecord: FarmRecord = {
      ...farm,
      coordinates: center,
      boundary: boundaryGeoJSON,
      updatedAt: new Date().toISOString(),
      isDemo: false,
    };
    clearSatelliteCache();
    try {
      localStorage.setItem(FARM_STORAGE_KEY, JSON.stringify(fallbackRecord));
    } catch (_) {}
    return fallbackRecord;
  }
}

/**
 * Updates an existing farm profile.
 */
export async function updateFarm(farm: FarmRecord): Promise<FarmRecord> {
  return saveFarm(farm);
}

/**
 * Deletes the farm profile from backend and local storage.
 */
export async function deleteFarm(farmId?: string): Promise<boolean> {
  try {
    await fetch('/api/farm/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ farm_id: farmId }),
    });
  } catch (err) {
    console.warn('Failed to delete farm from Python backend:', err);
  }

  try {
    localStorage.removeItem(FARM_STORAGE_KEY);
  } catch (err) {
    console.error('Failed to clear local storage:', err);
  }

  clearSatelliteCache();
  return true;
}

/**
 * Clears the farm record completely (resulting in empty state).
 */
export async function clearFarm(): Promise<void> {
  await deleteFarm();
}

/**
 * Resets backend and local storage back to the default Green Valley Farm demo.
 */
export async function resetToDemoFarm(): Promise<FarmRecord> {
  try {
    const res = await fetch('/api/farm/reset-demo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    if (res.ok) {
      const central = await res.json();
      const record = centralStateToFarmRecord(central);
      clearSatelliteCache();
      try {
        localStorage.setItem(FARM_STORAGE_KEY, JSON.stringify(record));
      } catch (_) {}
      return record;
    }
  } catch (err) {
    console.warn('Failed to reset demo farm on Python backend:', err);
  }

  clearSatelliteCache();
  try {
    localStorage.setItem(FARM_STORAGE_KEY, JSON.stringify(SAMPLE_FARM_RECORD));
  } catch (err) {
    console.error('Failed to set demo farm:', err);
  }
  return { ...SAMPLE_FARM_RECORD };
}

/**
 * Compatibility method for existing Dashboard:
 * Returns the current active farm in FarmProfile format.
 * Synchronizes with Python backend central farm state as single source of truth.
 */
export async function getFarmProfile(): Promise<FarmProfile> {
  try {
    const central = await fetchCentralFarmState();
    if (central && central.farm_id) {
      const boundary: [number, number][] =
        central.boundary_polygon && central.boundary_polygon.length >= 3
          ? (central.boundary_polygon as [number, number][])
          : central.boundary_geojson
          ? geoJSONToLatLngs(central.boundary_geojson)
          : [];

      const coords = central.coordinates
        ? Array.isArray(central.coordinates)
          ? { lat: central.coordinates[0], lng: central.coordinates[1] }
          : central.coordinates
        : boundary.length >= 3
        ? calculatePolygonCenter(boundary)
        : { lat: 10.957, lng: 78.082 };

      return {
        id: central.farm_id,
        name: central.farm_name,
        location: central.location,
        district: central.district || 'Karur',
        state: central.state || 'Tamil Nadu',
        crop: central.crop_name || '',
        cropVariety: central.variety || undefined,
        areaAcres: central.area_acres,
        areaHectares: central.area_hectares,
        soilType: central.soil_type,
        sowingDate: central.sowing_date || '',
        irrigationType: central.irrigation_method || 'Drip Irrigation',
        coordinates: coords,
        boundaryPolygon: boundary,
        boundaryGeoJSON: central.boundary_geojson,
      };
    }
  } catch (err) {
    // If backend is booting or temporarily unreachable, gracefully fallback to local record
    console.warn('Central farm state API unavailable, using local cache:', err);
  }

  const record = await getFarm();
  if (!record) {
    return SAMPLE_FARM;
  }

  const boundary = record.boundaryPolygon && record.boundaryPolygon.length >= 3
    ? record.boundaryPolygon
    : geoJSONToLatLngs(record.boundary);

  return {
    id: record.id,
    farmerId: record.farmerId || record.farmer_id || 'FARM001',
    farmer_id: record.farmerId || record.farmer_id || 'FARM001',
    name: record.name,
    location: record.location || record.locationName || 'Karur, Tamil Nadu',
    district: record.district || 'Karur',
    state: record.state || 'Tamil Nadu',
    crop: record.crop,
    cropVariety: record.cropVariety || record.variety,
    areaAcres: record.areaAcres,
    areaHectares: record.areaHectares,
    soilType: record.soilType,
    sowingDate: record.sowingDate,
    irrigationType: record.irrigationType || record.irrigationMethod || 'Drip Irrigation',
    coordinates: record.coordinates || calculatePolygonCenter(boundary),
    boundaryPolygon: boundary,
    boundaryGeoJSON: record.boundary,
  };
}

/**
 * Returns summary cards for the Dashboard.
 */
export async function getSummaryCards(): Promise<SummaryCardData> {
  await new Promise((res) => setTimeout(res, 120));

  const farm = await getFarm();
  const cropName = farm?.crop || 'Tomato';
  const marketLocation = farm?.locationName ? `${farm.locationName.split(',')[0]} Market` : 'Karur Market';

  return {
    cropHealth: {
      value: 78,
      status: 'Healthy',
      trend: '↑ 4.2% from last analysis',
      trendDirection: 'up',
    },
    waterStatus: {
      level: 'Moderate',
      stressPercentage: 32,
      status: 'Monitor',
      supportingText: 'Rain expected tomorrow',
      label: 'estimated water stress',
    },
    weather: {
      temperature: 29,
      condition: 'Partly cloudy',
      rainProbability: 40,
      humidity: 68,
      icon: 'partly-cloudy',
    },
    marketPrice: {
      commodity: cropName,
      marketName: marketLocation,
      currentPrice: 2850,
      unit: '/ quintal',
      statusText: 'Latest available',
      updatedDate: '20 Aug 2026',
      trendText: '↑ 6.4% this week',
      trendDirection: 'up',
    },
  };
}
