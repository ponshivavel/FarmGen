export interface GeoJSONPolygon {
  type: 'Polygon';
  coordinates: number[][][]; // [ [ [lng, lat], [lng, lat], ... ] ]
}

export interface FarmRecord {
  id: string;
  name: string;
  farmerId?: string;
  farmer_id?: string;
  locationName?: string;
  location?: string;
  district: string;
  state: string;
  crop: string;
  cropVariety?: string;
  variety?: string;
  soilType: string;
  sowingDate: string;
  irrigationMethod?: string;
  irrigationType?: string;
  areaAcres: number;
  areaHectares: number;
  boundary: GeoJSONPolygon;
  boundaryPolygon: [number, number][]; // Leaflet [lat, lng][]
  coordinates: {
    lat: number;
    lng: number;
  };
  createdAt: string;
  updatedAt: string;
  isDemo?: boolean;
}

export interface FarmProfile {
  id: string;
  name: string;
  farmerId?: string;
  farmer_id?: string;
  location: string;
  locationName?: string;
  district: string;
  state: string;
  crop: string;
  cropVariety?: string;
  areaAcres: number;
  areaHectares?: number;
  soilType: string;
  sowingDate: string;
  irrigationType: string;
  coordinates: {
    lat: number;
    lng: number;
  };
  boundaryPolygon: [number, number][];
  boundaryGeoJSON?: GeoJSONPolygon;
  isDemo?: boolean;
}

export interface SummaryCardData {
  cropHealth: {
    value: number; // e.g. 78%
    status: 'Healthy' | 'Moderate' | 'Stressed';
    trend: string; // e.g. "↑ 4.2% from last analysis"
    trendDirection: 'up' | 'down' | 'neutral';
  };
  waterStatus: {
    level: 'Low' | 'Moderate' | 'High' | 'Severe';
    stressPercentage: number; // e.g. 32%
    status: 'Monitor' | 'Adequate' | 'Action Needed';
    supportingText: string; // e.g. "Rain expected tomorrow"
    label: string; // "estimated water stress"
  };
  weather: {
    temperature: number; // 29
    condition: string; // "Partly cloudy"
    rainProbability: number; // 40
    humidity: number; // 68
    icon: string;
  };
  marketPrice: {
    commodity: string;
    marketName: string;
    currentPrice: number; // 2850
    unit: string; // "/ quintal"
    statusText: string; // "Latest available"
    updatedDate: string; // "20 Aug 2026"
    trendText: string; // "↑ 6.4% this week"
    trendDirection: 'up' | 'down' | 'neutral';
  };
}

export interface FarmActionRecommendation {
  id: string;
  title: string;
  primaryAction: string;
  reason: string;
  label: string; // "AI-assisted recommendation" or "FarmGen Deterministic Rules"
  timestamp: string;
  evidence: {
    cropHealth: string; // "78%"
    rainForecast: string; // "40%"
    waterStress: string; // "Moderate"
  };
  primaryButtonText: string;
  primaryButtonRoute: string;
  secondaryButtonText: string;
  secondaryButtonRoute: string;
  aiStatus?: 'REAL_GEMINI' | 'DETERMINISTIC_FALLBACK' | string;
  sourceStatus?: 'REAL_DATA' | 'DEMO_DATA' | 'UNAVAILABLE' | 'MODEL_DERIVED' | string;
  sourceLabel?: string;
  isFallback?: boolean;
}

export interface DailyWeatherForecast {
  dayName: string;
  date: string;
  tempMax: number;
  tempMin: number;
  rainProb: number;
  condition: string;
  icon: string;
}

export interface MarketPricePoint {
  day: string;
  date: string;
  price: number;
  formattedPrice: string;
}

export interface MarketOverviewData {
  commodity: string;
  market: string;
  currentPrice: number;
  unit: string;
  priceTrend: MarketPricePoint[];
  statusLabel: string;
  updatedDate: string;
  recommendationBadge: 'MONITOR' | 'SELL' | 'HOLD' | 'SELL_NOW' | 'INSUFFICIENT_DATA';
  disclaimer: string;
  confidence?: 'HIGH' | 'MEDIUM' | 'LOW';
  decision?: 'SELL_NOW' | 'HOLD' | 'MONITOR' | 'INSUFFICIENT_DATA';
  decisionReason?: string;
  decisionExplanation?: string;
  sevenDayChange?: {
    absolute: number;
    percentage: number;
    formatted: string;
    direction: 'up' | 'down' | 'neutral';
  };
  trendStatus?: 'RISING' | 'FALLING' | 'STABLE' | 'INSUFFICIENT_DATA';
  dataSource?: string;
  dataSourceStatus?: 'REAL_DATA' | 'DEMO_DATA' | 'UNAVAILABLE' | 'NO_DATA';
  dataSourceLabel?: string;
  sourceStatus?: 'REAL_DATA' | 'DEMO_DATA' | 'UNAVAILABLE' | string;
  sourceLabel?: string;
  isDemo?: boolean;
  comparison?: {
    bestMarket?: string;
    bestModalPrice?: number;
    lowestMarket?: string;
    lowestModalPrice?: number;
    averageMarketPrice?: number;
    note?: string;
    totalMarketsFound?: number;
  };
  apiStatus?: string;
  dataStatus?: string;
}

export interface CropHealthPoint {
  date: string;
  formattedDate: string;
  ndvi: number;
  status: 'Healthy' | 'Moderate' | 'Stressed';
}

export interface CropHealthTrendData {
  currentNdvi: number;
  statusText: string;
  trendPercentage: string;
  label: string;
  source: string;
  history: CropHealthPoint[];
}

export interface RecentActivityItem {
  id: string;
  title: string;
  date: string;
  type: 'satellite' | 'weather' | 'market' | 'farm' | 'system';
  description?: string;
}

export type NavRoute =
  | '/dashboard'
  | '/my-farm'
  | '/irrigation'
  | '/fertilizer'
  | '/crop-recommendation'
  | '/market'
  | '/ai-advisor'
  | '/analytics'
  | '/settings'
  | '/admin';

export type CropLifecycleStatus = 'NOT_PLANTED' | 'PLANTED' | 'HARVESTED';

export interface CentralFarmState {
  farm_id: string;
  farmer_id?: string;
  farm_name: string;
  location: string;
  district?: string;
  state?: string;
  area_acres: number;
  area_hectares?: number;
  soil_type: string;
  crop_status: CropLifecycleStatus;
  crop_name?: string | null;
  variety?: string | null;
  sowing_date?: string | null;
  expected_harvest_date?: string | null;
  harvest_date?: string | null;
  growth_stage?: string | null;
  irrigation_method?: string;
  pump_flow_rate_lph?: number;
  irrigation_enabled: boolean;
  fertilizer_enabled: boolean;
  crop_health_enabled: boolean;
  market_enabled: boolean;
  warnings: string[];
  coordinates?: { lat: number; lng: number } | [number, number];
  boundary_polygon?: [number, number][];
  boundary_geojson?: GeoJSONPolygon;
  is_demo?: boolean;
  updated_at?: string;
}

export interface UnifiedFarmContext {
  status: string;
  generatedAt: string;
  farm: CentralFarmState;
  farmer?: FarmerProfile;
  crop?: any;
  crop_status: CropLifecycleStatus;
  weather: any;
  satellite: any;
  irrigation: any;
  fertilizer: any;
  market: any;
  ai: {
    status?: string;
    aiStatus?: string;
    sourceStatus?: string;
    sourceLabel?: string;
    summary?: string;
    cropStatus?: string;
    waterStatus?: string;
    weatherStatus?: string;
    marketStatus?: string;
    safetyNote?: string;
    dataSources?: string[];
    isDemo?: boolean;
  };
  dataSources?: Record<string, { sourceStatus: string; sourceLabel: string; isCached?: boolean }>;
  capabilities: {
    irrigation_enabled: boolean;
    fertilizer_enabled: boolean;
    crop_health_enabled: boolean;
    market_enabled: boolean;
  };
  warnings: string[];
}

export interface FarmerProfile {
  farmer_id: string;
  farmer_name: string;
  language: 'en' | 'ta';
  unit_preference: 'metric' | 'imperial';
  created_at?: string;
  updated_at?: string;
}

export interface SystemDataSourceStatus {
  status: string;
  provider?: string;
  isReal: boolean;
}

export interface SystemStatus {
  sentinel2: SystemDataSourceStatus;
  weather: SystemDataSourceStatus;
  market: SystemDataSourceStatus;
  aiAdvisor: SystemDataSourceStatus;
}

export interface AdminDashboardData {
  total_farmers: number;
  total_farms: number;
  planted_farms: number;
  harvested_farms: number;
  total_area_acres: number;
  recent_farms: Array<{
    farm_id: string;
    farm_name: string;
    farmer_id: string;
    crop_name: string | null;
    crop_status: string;
    area_acres: number;
    location: string;
  }>;
  services: {
    earth_engine: string;
    weather: string;
    market: string;
    ai_advisor: string;
    database: string;
  };
  sourceStatus: string;
  isDemo: boolean;
  currentUser: string;
  timestamp: string;
}

