/**
 * Satellite & Earth Engine Types for FarmGen (Day 4)
 * Models Sentinel-2 Level-2A (COPERNICUS/S2_SR_HARMONIZED) analysis results.
 */

export interface NdviStatistics {
  mean: number;
  min: number;
  max: number;
  pixelCount?: number;
  interpretation: 'Very Low' | 'Low' | 'Moderate' | 'Healthy' | 'Very High';
  interpretationLabel: string; // e.g. "FarmGen indicator: Healthy"
  statusBadge: 'Healthy' | 'Moderate' | 'Stressed';
}

export interface NdwiStatistics {
  mean: number;
  min: number;
  max: number;
  interpretation: string; // e.g. "Adequate canopy moisture"
  label: string; // "Satellite water indicator"
}

export interface SatelliteImageMetadata {
  id?: string;
  date: string; // ISO date string "2026-08-20"
  formattedDate: string; // "20 Aug 2026"
  cloudPercentage: number; // e.g. 12.4
  collection: string; // "COPERNICUS/S2_SR_HARMONIZED"
  sensor: string; // "Sentinel-2 MSI Level-2A"
  resolutionMeters: number; // 10
}

export interface SatelliteAnalysisResult {
  status: 'success' | 'no_data' | 'error';
  analyzedAt: string;
  imageDate?: string;
  formattedImageDate?: string;
  cloudPercentage?: number;
  searchWindowDays?: number;
  maxCloudPercent?: number;
  ndvi?: NdviStatistics;
  ndwi?: NdwiStatistics;
  imageMetadata?: SatelliteImageMetadata;
  dataSource: string; // "Latest Sentinel-2 analysis" | "Demo satellite analysis"
  sourceStatus?: 'REAL_DATA' | 'DEMO_DATA' | 'UNAVAILABLE' | string;
  isDemo: boolean;
  message?: string;
  error?: string;
  fieldId?: string;
  areaAcres?: number;
}

export interface EarthEngineHealthResponse {
  connected: boolean;
  project: string;
  dataset: string;
  authMethod?: string;
  error?: string;
  checkedAt: string;
}

export interface SatelliteHistoryItem {
  date: string;
  formattedDate: string;
  ndvi: number;
  ndwi?: number;
  cloudPercentage?: number;
  status: 'Healthy' | 'Moderate' | 'Stressed';
}

export interface SatelliteAnalysisOptions {
  days?: number; // default 60
  maxCloudPercent?: number; // default 20
  forceRefresh?: boolean;
  demo?: boolean;
}
