export enum WaterStatus {
  ADEQUATE = 'ADEQUATE',
  MODERATE = 'MODERATE',
  LOW = 'LOW',
  UNKNOWN = 'UNKNOWN',
}

export enum IrrigationPriority {
  LOW = 'LOW',
  MONITOR = 'MONITOR',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  UNKNOWN = 'UNKNOWN',
}

export enum SourceStatus {
  REAL_DATA = 'REAL_DATA',
  DEMO_DATA = 'DEMO_DATA',
  UNAVAILABLE = 'UNAVAILABLE',
  USER_PROVIDED = 'USER_PROVIDED',
  MODEL_DERIVED = 'MODEL_DERIVED',
}

export interface WaterZoneGeometry {
  type: 'Polygon';
  coordinates: number[][][]; // GeoJSON [lng, lat] format
}

export interface WaterZoneProperties {
  zone_id: string;
  ndvi: number | null;
  ndwi: number | null;
  water_status: WaterStatus;
  irrigation_priority: IrrigationPriority;
  recommendation: string;
  analysis_date: string | null;
  data_source: string;
  source_status: SourceStatus | string;
  ndvi_previous: number | null;
  ndwi_previous: number | null;
  ndvi_change: number | null;
  ndwi_change: number | null;
  previous_data_available: boolean;
  area_sqm: number | null;
  area_acres: number | null;
  water_status_indicator: string | null;
  soil_moisture_claim: string;
}

export interface WaterZoneFeature {
  type: 'Feature';
  geometry: WaterZoneGeometry;
  properties: WaterZoneProperties;
}

export interface WaterZoneSummaryData {
  total_zones: number;
  priority_counts: Record<string, number>;
  status_counts: Record<string, number>;
  mean_ndvi: number | null;
  mean_ndwi: number | null;
}

export interface WaterZoneResponse {
  type: 'FeatureCollection';
  features: WaterZoneFeature[];
  farm_id: string;
  farm_name: string;
  crop_status: 'PLANTED' | 'NOT_PLANTED' | 'HARVESTED' | string;
  crop_name: string | null;
  variety: string | null;
  growth_stage: string | null;
  zone_size_meters: number;
  analysis_date: string | null;
  data_source: string;
  source_status: SourceStatus | string;
  message: string | null;
  summary: WaterZoneSummaryData | null;
  evidence: Record<string, any> | null;
  boundary?: { type: string; coordinates: number[][][] } | null;
  boundary_coordinates?: [number, number][] | number[][] | null;
  area_acres?: number | null;
  area_sqm?: number | null;
}

export interface WaterZoneHealthResponse {
  status: string;
  service: string;
  earth_engine_connected: boolean;
  dataset: string;
  default_zone_size_meters: number;
  timestamp: string;
}
