/**
 * Geospatial Utilities for FarmGen
 * Calculates spherical geodesic polygon area and converts between Leaflet LatLngs and GeoJSON.
 */

import { GeoJSONPolygon } from '../types/farm';

/**
 * Calculates geodesic area of a polygon on Earth's surface (WGS84 sphere approximation).
 * Uses spherical excess / Girard's formula.
 *
 * @param coordinates Array of [lat, lng] pairs
 * @returns Area in square meters
 */
export function calculateGeodesicArea(coordinates: [number, number][]): number {
  if (!coordinates || coordinates.length < 3) {
    return 0;
  }

  const RADIUS = 6378137; // Earth's mean radius in meters (WGS84)
  const coords = [...coordinates];

  // If the polygon is not closed, close it for calculation
  if (
    coords[0][0] !== coords[coords.length - 1][0] ||
    coords[0][1] !== coords[coords.length - 1][1]
  ) {
    coords.push(coords[0]);
  }

  let totalAngle = 0;
  const numPoints = coords.length - 1;

  for (let i = 0; i < numPoints; i++) {
    const p1 = coords[i];
    const p2 = coords[i + 1];

    const lat1 = (p1[0] * Math.PI) / 180;
    const lon1 = (p1[1] * Math.PI) / 180;
    const lat2 = (p2[0] * Math.PI) / 180;
    const lon2 = (p2[1] * Math.PI) / 180;

    totalAngle += (lon2 - lon1) * (2 + Math.sin(lat1) + Math.sin(lat2));
  }

  const areaMeters = Math.abs((totalAngle * RADIUS * RADIUS) / 2.0);
  return areaMeters;
}

/**
 * Converts square meters to Acres and Hectares
 */
export function convertArea(areaSqMeters: number): { acres: number; hectares: number } {
  const acres = areaSqMeters * 0.000247105;
  const hectares = areaSqMeters * 0.0001;

  return {
    acres: Number(acres.toFixed(2)),
    hectares: Number(hectares.toFixed(2)),
  };
}

/**
 * Converts [lat, lng][] array to standard GeoJSON Polygon format [[lng, lat], ...]
 */
export function latLngsToGeoJSON(latLngs: [number, number][]): GeoJSONPolygon {
  if (!latLngs || latLngs.length === 0) {
    return {
      type: 'Polygon',
      coordinates: [[]],
    };
  }

  const geoCoords: [number, number][] = latLngs.map(([lat, lng]) => [lng, lat]);

  // Ensure first and last coordinates match in standard GeoJSON Polygon
  if (
    geoCoords.length > 0 &&
    (geoCoords[0][0] !== geoCoords[geoCoords.length - 1][0] ||
      geoCoords[0][1] !== geoCoords[geoCoords.length - 1][1])
  ) {
    geoCoords.push([geoCoords[0][0], geoCoords[0][1]]);
  }

  return {
    type: 'Polygon',
    coordinates: [geoCoords],
  };
}

/**
 * Converts GeoJSON Polygon coordinates [[lng, lat], ...] back to Leaflet [lat, lng][]
 * Robustly detects whether the input was already [lat, lng] or standard GeoJSON [lng, lat] (India: lat ~6-38, lng ~68-98).
 */
export function geoJSONToLatLngs(geoJson: any): [number, number][] {
  if (!geoJson) {
    return [];
  }

  let ring: any[] = [];
  if (geoJson.type === 'Polygon' && Array.isArray(geoJson.coordinates) && geoJson.coordinates[0]) {
    ring = geoJson.coordinates[0];
  } else if (geoJson.geometry && geoJson.geometry.type === 'Polygon' && geoJson.geometry.coordinates?.[0]) {
    ring = geoJson.geometry.coordinates[0];
  } else if (Array.isArray(geoJson)) {
    if (geoJson.length > 0 && Array.isArray(geoJson[0]) && Array.isArray(geoJson[0][0])) {
      ring = geoJson[0];
    } else {
      ring = geoJson;
    }
  }

  if (!ring || ring.length === 0) return [];

  const coords: [number, number][] = ring.map((pt: any) => {
    const c0 = Number(pt[0]);
    const c1 = Number(pt[1]);
    // In India, lat is 6..38 and lng is 68..98
    // If first element is lng (> 55) and second is lat (< 45), flip to [lat, lng]
    if (c0 > 55.0 && c1 < 45.0) {
      return [c1, c0];
    }
    // Already [lat, lng]
    return [c0, c1];
  });

  // Remove the duplicate closing coordinate if present for editing handles
  if (
    coords.length > 3 &&
    Math.abs(coords[0][0] - coords[coords.length - 1][0]) < 1e-7 &&
    Math.abs(coords[0][1] - coords[coords.length - 1][1]) < 1e-7
  ) {
    coords.pop();
  }

  return coords;
}

/**
 * Computes the centroid (mean center) of a polygon
 */
export function calculatePolygonCenter(latLngs: [number, number][]): { lat: number; lng: number } {
  if (!latLngs || latLngs.length === 0) {
    return { lat: 10.957, lng: 78.082 }; // Default Karur
  }

  let sumLat = 0;
  let sumLng = 0;

  for (const [lat, lng] of latLngs) {
    sumLat += lat;
    sumLng += lng;
  }

  return {
    lat: Number((sumLat / latLngs.length).toFixed(6)),
    lng: Number((sumLng / latLngs.length).toFixed(6)),
  };
}

/**
 * Calculates a representative center point (latitude, longitude)
 * from a field boundary or farm object.
 *
 * Accepts:
 * - GeoJSONPolygon
 * - Array of [lat, lng]
 * - Or object with coordinates / boundaryPolygon / boundary
 */
export function getFarmCenter(
  boundaryOrFarm?:
    | GeoJSONPolygon
    | [number, number][]
    | {
        coordinates?: { lat: number; lng: number };
        boundaryPolygon?: [number, number][];
        boundary?: GeoJSONPolygon;
      }
    | null
): { latitude: number; longitude: number } {
  if (!boundaryOrFarm) {
    return { latitude: 10.957, longitude: 78.082 };
  }

  // If it's an array of [lat, lng]
  if (Array.isArray(boundaryOrFarm)) {
    if (boundaryOrFarm.length > 0 && Array.isArray(boundaryOrFarm[0])) {
      const center = calculatePolygonCenter(boundaryOrFarm as [number, number][]);
      return { latitude: center.lat, longitude: center.lng };
    }
    return { latitude: 10.957, longitude: 78.082 };
  }

  // If it's a GeoJSON polygon (has type === 'Polygon')
  if ('type' in boundaryOrFarm && boundaryOrFarm.type === 'Polygon') {
    const latLngs = geoJSONToLatLngs(boundaryOrFarm);
    const center = calculatePolygonCenter(latLngs);
    return { latitude: center.lat, longitude: center.lng };
  }

  // If it's a farm object with coordinates
  const farmObj = boundaryOrFarm as {
    coordinates?: { lat: number; lng: number };
    boundaryPolygon?: [number, number][];
    boundary?: GeoJSONPolygon;
  };

  if (
    farmObj.coordinates &&
    typeof farmObj.coordinates.lat === 'number' &&
    typeof farmObj.coordinates.lng === 'number' &&
    farmObj.coordinates.lat !== 0 &&
    farmObj.coordinates.lng !== 0
  ) {
    return {
      latitude: farmObj.coordinates.lat,
      longitude: farmObj.coordinates.lng,
    };
  }

  // If it has boundaryPolygon
  if (farmObj.boundaryPolygon && farmObj.boundaryPolygon.length > 0) {
    const center = calculatePolygonCenter(farmObj.boundaryPolygon);
    return { latitude: center.lat, longitude: center.lng };
  }

  // If it has boundary GeoJSON
  if (farmObj.boundary) {
    const latLngs = geoJSONToLatLngs(farmObj.boundary);
    const center = calculatePolygonCenter(latLngs);
    return { latitude: center.lat, longitude: center.lng };
  }

  return { latitude: 10.957, longitude: 78.082 };
}
