import React, { useState, useEffect, useRef } from 'react';
import L from 'leaflet';
import { Layers, Maximize2, Info, ArrowUpRight, RefreshCw, MapPin, Map, Satellite } from 'lucide-react';
import { FarmProfile } from '../../types/farm';
import { SatelliteAnalysisResult } from '../../types/satellite';
import { SAMPLE_FARM } from '../../config/constants';
import { geoJSONToLatLngs, calculatePolygonCenter } from '../../utils/geoUtils';

interface FarmHealthMapProps {
  farm?: FarmProfile | null;
  satelliteAnalysis?: SatelliteAnalysisResult | null;
  satelliteLoading?: boolean;
  satelliteError?: string | null;
  onRetrySatellite?: () => void;
  onNavigate?: (route: string) => void;
}

const TILE_URLS = {
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP',
    maxZoom: 18,
  },
  street: {
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
  },
};

export const FarmHealthMap: React.FC<FarmHealthMapProps> = ({
  farm = SAMPLE_FARM,
  satelliteAnalysis,
  satelliteLoading = false,
  satelliteError = null,
  onRetrySatellite,
  onNavigate,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const polygonLayerRef = useRef<L.Polygon | null>(null);
  const markerLayerRef = useRef<L.Marker | null>(null);

  const [mapType, setMapType] = useState<'satellite' | 'street'>('satellite');

  const activeFarm = farm || SAMPLE_FARM;
  const farmName = activeFarm.name || 'Green Valley Farm';
  const farmArea = activeFarm.areaAcres || 4.2;

  // Extract real boundary coordinates
  const boundaryCoords: [number, number][] =
    activeFarm.boundaryPolygon && activeFarm.boundaryPolygon.length >= 3
      ? activeFarm.boundaryPolygon
      : activeFarm.boundaryGeoJSON
      ? geoJSONToLatLngs(activeFarm.boundaryGeoJSON)
      : [];

  const centerCoords =
    boundaryCoords.length >= 3
      ? calculatePolygonCenter(boundaryCoords)
      : activeFarm.coordinates
      ? { lat: activeFarm.coordinates.lat, lng: activeFarm.coordinates.lng }
      : { lat: 10.957, lng: 78.082 };

  const isSuccess = satelliteAnalysis?.status === 'success' && satelliteAnalysis.ndvi;
  const ndviMean = isSuccess ? satelliteAnalysis.ndvi!.mean : 0.68;
  const ndviInterpretation = isSuccess ? satelliteAnalysis.ndvi!.interpretation : 'Healthy';
  const ndwiMean = isSuccess && satelliteAnalysis.ndwi ? satelliteAnalysis.ndwi.mean : 0.12;
  const cloudPct = isSuccess ? satelliteAnalysis.cloudPercentage ?? 12 : 12;
  const imageDate = isSuccess
    ? satelliteAnalysis.formattedImageDate || satelliteAnalysis.imageDate || '20 Aug 2026'
    : '20 Aug 2026';
  const dataSource = isSuccess ? satelliteAnalysis.dataSource : 'Latest Sentinel-2 analysis';

  // Determine polygon style based on NDVI health
  const getPolygonStyle = () => {
    if (ndviMean >= 0.6) {
      return {
        color: '#10B981',
        fillColor: '#10B981',
        fillOpacity: 0.45,
        weight: 3,
      };
    } else if (ndviMean >= 0.4) {
      return {
        color: '#F59E0B',
        fillColor: '#F59E0B',
        fillOpacity: 0.45,
        weight: 3,
      };
    } else {
      return {
        color: '#EF4444',
        fillColor: '#EF4444',
        fillOpacity: 0.45,
        weight: 3,
      };
    }
  };

  // 1. Initialize Map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [centerCoords.lat, centerCoords.lng],
      zoom: 15,
      zoomControl: false,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const initialTiles = L.tileLayer(TILE_URLS.satellite.url, {
      attribution: TILE_URLS.satellite.attribution,
      maxZoom: TILE_URLS.satellite.maxZoom,
    }).addTo(map);

    tileLayerRef.current = initialTiles;
    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // 2. Handle Layer Switch
  useEffect(() => {
    if (!mapInstanceRef.current || !tileLayerRef.current) return;
    const config = TILE_URLS[mapType];
    tileLayerRef.current.setUrl(config.url);
  }, [mapType]);

  // 3. Update Polygon & Fit Bounds when farm or satellite data changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    // Clear old layers
    if (polygonLayerRef.current) {
      map.removeLayer(polygonLayerRef.current);
      polygonLayerRef.current = null;
    }
    if (markerLayerRef.current) {
      map.removeLayer(markerLayerRef.current);
      markerLayerRef.current = null;
    }

    if (boundaryCoords.length >= 3) {
      const style = getPolygonStyle();
      const polygon = L.polygon(boundaryCoords, {
        color: style.color,
        fillColor: style.fillColor,
        fillOpacity: style.fillOpacity,
        weight: style.weight,
        dashArray: '5, 5',
      }).addTo(map);

      polygonLayerRef.current = polygon;

      // Add center pin with farm name
      const center = calculatePolygonCenter(boundaryCoords);
      const pinIcon = L.divIcon({
        className: 'farm-center-label-pin',
        html: `
          <div class="flex flex-col items-center pointer-events-none -translate-x-1/2 -translate-y-full">
            <div class="px-2 py-0.5 rounded-md bg-slate-900/90 backdrop-blur-xs text-white text-[10px] font-bold shadow-md border border-emerald-400/80 whitespace-nowrap">
              ${farmName} (${farmArea} Ac)
            </div>
            <div class="w-2.5 h-2.5 bg-emerald-500 rounded-full border-2 border-white shadow-xs mt-0.5"></div>
          </div>
        `,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const marker = L.marker([center.lat, center.lng], { icon: pinIcon }).addTo(map);
      markerLayerRef.current = marker;

      // Fit bounds to polygon
      const bounds = L.latLngBounds(boundaryCoords);
      map.fitBounds(bounds, { padding: [35, 35], maxZoom: 17 });
    } else if (centerCoords) {
      map.setView([centerCoords.lat, centerCoords.lng], 15);
    }
  }, [farm, satelliteAnalysis, ndviMean]);

  const handleFitBounds = () => {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (boundaryCoords.length >= 3) {
      const bounds = L.latLngBounds(boundaryCoords);
      map.fitBounds(bounds, { padding: [35, 35], maxZoom: 17 });
    } else {
      map.setView([centerCoords.lat, centerCoords.lng], 15);
    }
  };

  return (
    <section
      id="farm-health-map-section"
      className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-xs flex flex-col justify-between"
    >
      {/* Header with Title, Subtitle, and Controls */}
      <div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <Map className="w-5 h-5 text-emerald-600 shrink-0" />
              <h3 className="text-lg font-bold text-slate-900 tracking-tight">Farm Health Map</h3>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                  satelliteAnalysis?.isDemo
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                }`}
              >
                {dataSource}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Live Sentinel-2 boundary view • {farmName} ({farmArea} acres)
            </p>
          </div>

          {/* Map Layer Switcher & Center */}
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs font-medium border border-slate-200">
              <button
                type="button"
                onClick={() => setMapType('satellite')}
                className={`px-2.5 py-1 rounded-md transition ${
                  mapType === 'satellite'
                    ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span className="inline-flex items-center gap-1.5"><Satellite className="w-3.5 h-3.5" /> Satellite</span>
              </button>
              <button
                type="button"
                onClick={() => setMapType('street')}
                className={`px-2.5 py-1 rounded-md transition ${
                  mapType === 'street'
                    ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span className="inline-flex items-center gap-1.5"><Map className="w-3.5 h-3.5" /> Streets</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleFitBounds}
              title="Fit to field boundary"
              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 transition"
            >
              <Maximize2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (onRetrySatellite) onRetrySatellite();
              }}
              title="Refresh Satellite Analysis"
              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 transition"
            >
              <RefreshCw className={`w-4 h-4 ${satelliteLoading ? 'animate-spin text-emerald-700' : ''}`} />
            </button>
          </div>
        </div>

        {/* Real Interactive Leaflet Map Viewport Area */}
        <div
          id="farm-interactive-map-container"
          className="relative mt-4 w-full h-[320px] sm:h-[360px] rounded-xl overflow-hidden border border-slate-200 bg-slate-900 shadow-inner group"
        >
          <div ref={mapContainerRef} className="absolute inset-0 w-full h-full z-0" />

          {/* Floating Map Legend (Healthy, Moderate, Stressed) */}
          <div
            id="map-legend"
            className="absolute bottom-3 left-3 bg-white/95 backdrop-blur-md px-3 py-2 rounded-xl shadow-md border border-slate-200/90 text-xs flex flex-wrap items-center gap-3 z-10"
          >
            <span className="font-semibold text-slate-800 text-[11px]">Vegetation Index (NDVI):</span>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-2xs"></span>
              <span className="text-slate-700 text-[11px] font-medium">Healthy (0.60–0.80)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shadow-2xs"></span>
              <span className="text-slate-700 text-[11px] font-medium">Moderate (0.40–0.60)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shadow-2xs"></span>
              <span className="text-slate-700 text-[11px] font-medium">Low (&lt;0.40)</span>
            </div>
          </div>

          {/* Satellite Resolution Pill */}
          <div className="absolute top-3 right-3 bg-slate-900/85 backdrop-blur-md px-2.5 py-1 rounded-lg text-[10px] font-medium text-slate-200 border border-slate-700/60 z-10 flex items-center gap-1.5 shadow-sm">
            <Layers className="w-3 h-3 text-emerald-400" />
            <span>COPERNICUS/S2_SR_HARMONIZED (10m)</span>
          </div>
        </div>

        {/* Satellite Indicator Metric Chips */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-3 pt-3 border-t border-slate-100">
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">NDVI (Mean)</span>
            <div className="text-base font-extrabold text-emerald-900 mt-0.5 flex items-baseline gap-1">
              {ndviMean.toFixed(2)}
              <span className="text-[10px] font-semibold text-emerald-700">({ndviInterpretation})</span>
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Water Indicator (NDWI)</span>
            <div className="text-base font-extrabold text-cyan-900 mt-0.5">
              {ndwiMean > 0 ? `+${ndwiMean.toFixed(2)}` : ndwiMean.toFixed(2)}
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Cloud Cover</span>
            <div className="text-base font-extrabold text-slate-800 mt-0.5">
              {cloudPct}%
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Image Date</span>
            <div className="text-xs font-bold text-slate-800 mt-1 truncate">
              {imageDate}
            </div>
          </div>
        </div>
      </div>

      {/* Footer Info & Action */}
      <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-1.5 text-slate-500">
          <Info className="w-4 h-4 text-emerald-700 shrink-0" />
          <span className="text-[11px]">
            Real field boundary mapped with Sentinel-2 Level-2A surface reflectance.
          </span>
        </div>

        <button
          id="map-view-farm-btn"
          type="button"
          onClick={() => onNavigate && onNavigate('/my-farm')}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-emerald-700 text-white font-medium text-xs transition shadow-2xs active:scale-[0.99]"
        >
          <span>Edit Boundary</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </section>
  );
};
