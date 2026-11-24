import { FarmProfile, FarmRecord } from '../types/farm';
import { latLngsToGeoJSON, calculateGeodesicArea, convertArea } from '../utils/geoUtils';

export const IS_DEMO_MODE = true;
export const WEATHER_PROVIDER: 'open-meteo' | 'demo' = 'open-meteo';

export const DEFAULT_DEMO_POLYGON: [number, number][] = [
  [10.9585, 78.0805],
  [10.9592, 78.0832],
  [10.9568, 78.0841],
  [10.9555, 78.0818],
  [10.9570, 78.0801],
];

const demoAreaM2 = calculateGeodesicArea(DEFAULT_DEMO_POLYGON);
const demoAreas = convertArea(demoAreaM2);

export const SAMPLE_FARM_RECORD: FarmRecord = {
  id: 'farm-karur-01',
  name: 'Green Valley Farm',
  locationName: 'Karur, Tamil Nadu',
  district: 'Karur',
  state: 'Tamil Nadu',
  crop: 'Tomato',
  cropVariety: 'Arka Rakshak (Hybrid)',
  soilType: 'Red Soil',
  sowingDate: '2026-07-15',
  irrigationMethod: 'Drip',
  areaAcres: demoAreas.acres || 4.21,
  areaHectares: demoAreas.hectares || 1.7,
  boundary: latLngsToGeoJSON(DEFAULT_DEMO_POLYGON),
  boundaryPolygon: DEFAULT_DEMO_POLYGON,
  coordinates: {
    lat: 10.957,
    lng: 78.082,
  },
  createdAt: '2026-07-15T08:00:00.000Z',
  updatedAt: '2026-08-20T06:30:00.000Z',
  isDemo: true,
};

export const SAMPLE_FARM: FarmProfile = {
  id: SAMPLE_FARM_RECORD.id,
  name: SAMPLE_FARM_RECORD.name,
  location: SAMPLE_FARM_RECORD.locationName,
  district: SAMPLE_FARM_RECORD.district,
  state: SAMPLE_FARM_RECORD.state,
  crop: SAMPLE_FARM_RECORD.crop,
  cropVariety: SAMPLE_FARM_RECORD.cropVariety,
  areaAcres: SAMPLE_FARM_RECORD.areaAcres,
  areaHectares: SAMPLE_FARM_RECORD.areaHectares,
  soilType: SAMPLE_FARM_RECORD.soilType,
  sowingDate: '15 July 2026',
  irrigationType: 'Drip irrigation',
  coordinates: SAMPLE_FARM_RECORD.coordinates,
  boundaryPolygon: SAMPLE_FARM_RECORD.boundaryPolygon,
  boundaryGeoJSON: SAMPLE_FARM_RECORD.boundary,
};

export const POPULAR_LOCATIONS = [
  { name: 'Karur, Tamil Nadu', district: 'Karur', state: 'Tamil Nadu', lat: 10.957, lng: 78.082 },
  { name: 'Dindigul, Tamil Nadu', district: 'Dindigul', state: 'Tamil Nadu', lat: 10.3673, lng: 77.9803 },
  { name: 'Tiruchirappalli, Tamil Nadu', district: 'Tiruchirappalli', state: 'Tamil Nadu', lat: 10.7905, lng: 78.7047 },
  { name: 'Coimbatore, Tamil Nadu', district: 'Coimbatore', state: 'Tamil Nadu', lat: 11.0168, lng: 76.9558 },
  { name: 'Namakkal, Tamil Nadu', district: 'Namakkal', state: 'Tamil Nadu', lat: 11.2189, lng: 78.1674 },
  { name: 'Salem, Tamil Nadu', district: 'Salem', state: 'Tamil Nadu', lat: 11.6643, lng: 78.146 },
  { name: 'Erode, Tamil Nadu', district: 'Erode', state: 'Tamil Nadu', lat: 11.341, lng: 77.7172 },
  { name: 'Madurai, Tamil Nadu', district: 'Madurai', state: 'Tamil Nadu', lat: 9.9252, lng: 78.1198 },
  { name: 'Thanjavur, Tamil Nadu', district: 'Thanjavur', state: 'Tamil Nadu', lat: 10.787, lng: 79.1378 },
];

export const CROP_OPTIONS = [
  'Tomato',
  'Rice',
  'Maize',
  'Groundnut',
  'Cotton',
  'Sugarcane',
  'Other',
];

export const SOIL_OPTIONS = [
  'Red Soil',
  'Black Soil',
  'Alluvial Soil',
  'Sandy Soil',
  'Loamy Soil',
  'Clay Soil',
  'Unknown',
];

export const IRRIGATION_OPTIONS = [
  'Drip',
  'Sprinkler',
  'Flood',
  'Rainfed',
  'Other',
];

export const APP_CONFIG = {
  name: 'FarmGen',
  tagline: 'Smart farming decisions, powered by data and AI.',
  version: '1.0.0-mvp',
  demoDate: '20 Aug 2026',
  farmer: {
    name: 'Murugan Selvam',
    displayName: 'Farmer Murugan',
    role: 'Farmer',
    avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
  },
};
