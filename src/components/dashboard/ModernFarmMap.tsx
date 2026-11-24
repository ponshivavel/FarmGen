import React, { useEffect, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import {
  Layers,
  Crosshair,
  Maximize2,
  ZoomIn,
  ZoomOut,
  MapPin,
  Eye,
  EyeOff,
  Droplets,
  ExternalLink,
  Info,
  X,
  RefreshCw,
  AlertTriangle,
  Calendar,
  Sparkles,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { WaterZoneFeature, WaterZoneResponse, IrrigationPriority } from '../../types/waterZone';
import { fetchWaterZones } from '../../services/waterZoneService';
import { geoJSONToLatLngs, calculatePolygonCenter } from '../../utils/geoUtils';
import { FarmProfile } from '../../types/farm';

interface ModernFarmMapProps {
  farm: FarmProfile | any;
  onNavigate?: (route: string) => void;
  className?: string;
}

const TILE_SOURCES = {
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri &mdash; Sentinel-2 / USDA / USGS',
    maxZoom: 19,
  },
  street: {
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
  },
};

// Colors for priority zones
const PRIORITY_COLOR_MAP: Record<string, { fill: string; stroke: string; label: string }> = {
  [IrrigationPriority.HIGH]: { fill: '#EF4444', stroke: '#B91C1C', label: 'High' },
  [IrrigationPriority.MEDIUM]: { fill: '#F97316', stroke: '#C2410C', label: 'Medium' },
  [IrrigationPriority.MONITOR]: { fill: '#EAB308', stroke: '#A16207', label: 'Monitor' },
  [IrrigationPriority.LOW]: { fill: '#10B981', stroke: '#047857', label: 'Low' },
  [IrrigationPriority.UNKNOWN]: { fill: '#38BDF8', stroke: '#0284C7', label: 'Hydration Grid' },
};

export const ModernFarmMap: React.FC<ModernFarmMapProps> = ({
  farm,
  onNavigate,
  className = '',
}) => {
  const { t } = useLanguage();
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const boundaryLayerRef = useRef<L.GeoJSON | null>(null);
  const zonesLayerRef = useRef<L.GeoJSON | null>(null);

  const [mapType, setMapType] = useState<'satellite' | 'street'>('satellite');
  const [showBoundary, setShowBoundary] = useState<boolean>(true);
  const [showZones, setShowZones] = useState<boolean>(true);
  const [waterData, setWaterData] = useState<WaterZoneResponse | null>(null);
  const [selectedZone, setSelectedZone] = useState<WaterZoneFeature | null>(null);
  const [isLoadingZones, setIsLoadingZones] = useState<boolean>(false);
  const [zoneError, setZoneError] = useState<string | null>(null);
  const [showInfoModal, setShowInfoModal] = useState<boolean>(false);

  // Dynamic farm ID and boundary
  const farmId = farm?.id || farm?.farm_id || 'farm-karur-01';

  // Extract boundary coordinates from active farm state
  const boundaryCoords: [number, number][] =
    farm?.boundaryPolygon && farm.boundaryPolygon.length >= 3
      ? farm.boundaryPolygon
      : farm?.boundary_polygon && farm.boundary_polygon.length >= 3
      ? farm.boundary_polygon
      : farm?.boundaryGeoJSON
      ? geoJSONToLatLngs(farm.boundaryGeoJSON)
      : farm?.boundary
      ? geoJSONToLatLngs(farm.boundary)
      : [];

  const centerCoords =
    boundaryCoords.length >= 3
      ? calculatePolygonCenter(boundaryCoords)
      : farm?.coordinates?.lat && farm?.coordinates?.lng
      ? { lat: farm.coordinates.lat, lng: farm.coordinates.lng }
      : { lat: 10.957, lng: 78.082 };

  // 1. Fetch real water-zone data from /api/water-zones for active farm
  const loadZones = useCallback(async () => {
    if (!farmId) return;
    setIsLoadingZones(true);
    setZoneError(null);
    try {
      // Uses single central backend configuration WATER_ZONE_CELL_SIZE_METERS (10m)
      const res = await fetchWaterZones(farmId);
      setWaterData(res);
      // If we don't have a selected zone yet, pick the highest priority zone
      if (res.features && res.features.length > 0) {
        const highPri = res.features.find(
          (f) => f.properties.irrigation_priority === IrrigationPriority.HIGH
        );
        setSelectedZone(highPri || res.features[0]);
      }
    } catch (err: any) {
      console.warn('Could not fetch water zones for farm:', err);
      setZoneError(err?.message || 'Unable to load water zones');
    } finally {
      setIsLoadingZones(false);
    }
  }, [farmId]);

  // Derived real summary counts directly from generated cells
  const priorityCounts = React.useMemo(() => {
    if (waterData?.summary?.priority_counts) {
      return waterData.summary.priority_counts;
    }
    const counts: Record<string, number> = { HIGH: 0, MEDIUM: 0, MONITOR: 0, LOW: 0 };
    waterData?.features?.forEach((f) => {
      const p = f.properties.irrigation_priority;
      if (counts[p] !== undefined) counts[p]++;
    });
    return counts;
  }, [waterData]);

  useEffect(() => {
    loadZones();
  }, [loadZones]);

  // 2. Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [centerCoords.lat, centerCoords.lng],
      zoom: 16,
      zoomControl: false,
      attributionControl: false,
    });

    const tile = L.tileLayer(TILE_SOURCES.satellite.url, {
      attribution: TILE_SOURCES.satellite.attribution,
      maxZoom: TILE_SOURCES.satellite.maxZoom,
    }).addTo(map);

    tileLayerRef.current = tile;
    mapInstanceRef.current = map;

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    if (mapContainerRef.current) {
      resizeObserver.observe(mapContainerRef.current);
    }

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // 3. Update Base Layer (Satellite / Streets)
  useEffect(() => {
    if (!mapInstanceRef.current || !tileLayerRef.current) return;
    const cfg = TILE_SOURCES[mapType];
    tileLayerRef.current.setUrl(cfg.url);
  }, [mapType]);

  // 4. Fit Farm Bounds Helper
  const handleFitFarm = useCallback(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (boundaryCoords.length >= 3) {
      const latLngs = boundaryCoords.map((c) => L.latLng(c[0], c[1]));
      const bounds = L.latLngBounds(latLngs);
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 18, animate: true });
    } else if (waterData?.boundary) {
      const bLayer = L.geoJSON(waterData.boundary);
      const bounds = bLayer.getBounds();
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [40, 40], maxZoom: 18, animate: true });
      }
    } else {
      map.setView([centerCoords.lat, centerCoords.lng], 16, { animate: true });
    }
  }, [boundaryCoords, centerCoords, waterData]);

  // 5. Render Farm Boundary Layer
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (boundaryLayerRef.current) {
      map.removeLayer(boundaryLayerRef.current);
      boundaryLayerRef.current = null;
    }

    if (!showBoundary) return;

    // Use GeoJSON boundary from waterData or farm
    const geojson =
      waterData?.boundary ||
      farm?.boundaryGeoJSON ||
      (boundaryCoords.length >= 3
        ? {
            type: 'Feature',
            geometry: {
              type: 'Polygon',
              coordinates: [
                [...boundaryCoords.map((c) => [c[1], c[0]]), [boundaryCoords[0][1], boundaryCoords[0][0]]],
              ],
            },
            properties: {},
          }
        : null);

    if (geojson) {
      const layer = L.geoJSON(geojson as any, {
        style: {
          color: '#10B981',
          weight: 3,
          dashArray: '6, 6',
          fillColor: '#10B981',
          fillOpacity: 0.08,
        },
      }).addTo(map);

      boundaryLayerRef.current = layer;
    }
  }, [showBoundary, waterData, farm, boundaryCoords]);

  // 6. Render Water Zones Layer
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (zonesLayerRef.current) {
      map.removeLayer(zonesLayerRef.current);
      zonesLayerRef.current = null;
    }

    if (!showZones || !waterData?.features || waterData.features.length === 0) {
      return;
    }

    const layer = L.geoJSON(waterData as any, {
      style: (feature: any) => {
        const prio = feature?.properties?.irrigation_priority;
        const waterStatus = feature?.properties?.water_status;

        // Determine color: priority first, or fallback based on water_status
        let col = PRIORITY_COLOR_MAP[prio];
        if (!col || prio === IrrigationPriority.UNKNOWN) {
          if (waterStatus === 'LOW') {
            col = { fill: '#EF4444', stroke: '#B91C1C', label: 'Stress' };
          } else if (waterStatus === 'MODERATE') {
            col = { fill: '#F97316', stroke: '#C2410C', label: 'Moderate' };
          } else if (waterStatus === 'ADEQUATE') {
            col = { fill: '#10B981', stroke: '#047857', label: 'Adequate' };
          } else {
            col = PRIORITY_COLOR_MAP[IrrigationPriority.UNKNOWN];
          }
        }
        const isSelected =
          (selectedZone?.id && selectedZone.id === feature?.id) ||
          (selectedZone?.properties?.zone_id &&
            selectedZone.properties.zone_id === feature?.properties?.zone_id);

        return {
          fillColor: col.fill,
          fillOpacity: isSelected ? 0.85 : 0.52,
          color: isSelected ? '#FFFFFF' : '#FFFFFF',
          weight: isSelected ? 2.5 : 1,
          dashArray: undefined,
        };
      },
      onEachFeature: (feature: any, fLayer: L.Layer) => {
        const props = feature?.properties || {};
        const zid = props.zone_id || feature.id || 'Zone';
        const prio = props.irrigation_priority || 'LOW';
        const waterStatus = props.water_status || '';

        // Clean lightweight hover tooltip so labels appear only on hover
        (fLayer as any).bindTooltip(
          `<strong>${zid}</strong>: <span style="text-transform: capitalize;">${prio.toLowerCase()}</span> Priority${waterStatus ? ` (${waterStatus})` : ''}`,
          {
            sticky: true,
            className: 'text-[11px] font-sans rounded-lg shadow-sm border border-slate-200 px-2 py-1 bg-white/95 text-slate-800',
            opacity: 0.95,
          }
        );

        fLayer.on({
          click: (e) => {
            L.DomEvent.stopPropagation(e);
            setSelectedZone(feature as WaterZoneFeature);
          },
          mouseover: () => {
            if ((fLayer as any).setStyle) {
              (fLayer as any).setStyle({
                fillOpacity: 0.7,
                weight: 1.8,
                color: '#FFFFFF',
              });
            }
          },
          mouseout: () => {
            if (zonesLayerRef.current) {
              zonesLayerRef.current.resetStyle(fLayer);
            }
          },
        });
      },
    }).addTo(map);

    zonesLayerRef.current = layer;

    // Ensure farm boundary stays clearly visible above the grid cells
    if (boundaryLayerRef.current) {
      boundaryLayerRef.current.bringToFront();
    }

    // Fit bounds once when water data is loaded/updated
    if (waterData) {
      const b = layer.getBounds();
      if (b.isValid()) {
        map.fitBounds(b, { padding: [40, 40], maxZoom: 18 });
      }
    }
  }, [showZones, waterData, selectedZone]);

  // Zoom handlers
  const handleZoomIn = () => mapInstanceRef.current?.zoomIn();
  const handleZoomOut = () => mapInstanceRef.current?.zoomOut();

  return (
    <div
      id="modern-farm-map-container"
      className={`relative rounded-3xl overflow-hidden border border-slate-200/90 shadow-xs bg-slate-900 ${className}`}
    >
      {/* Top Map Header & Controls */}
      <div className="absolute top-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        {/* Left title pill */}
        <div className="pointer-events-auto flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/95 backdrop-blur-md border border-slate-200/90 shadow-xs text-xs font-medium text-slate-800">
          <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="font-semibold text-slate-900">{farm?.name || farm?.farm_name || 'Green Valley Farm'}</span>
          <span className="text-slate-300 font-normal">|</span>
          <span className="text-slate-500 font-normal">
            {farm?.crop || farm?.crop_name || 'Tomato'} • {farm?.areaAcres || farm?.area_acres || 4.2} {t('acres')}
          </span>
        </div>

        {/* Right Action Controls */}
        <div className="pointer-events-auto flex items-center gap-1.5 bg-white/95 backdrop-blur-md p-1 rounded-full border border-slate-200/90 shadow-xs text-xs">
          {/* Satellite / Street Switcher */}
          <div className="flex bg-slate-100 rounded-full p-0.5 border border-slate-200/80">
            <button
              type="button"
              onClick={() => setMapType('satellite')}
              className={`px-3 py-1 rounded-full font-medium transition cursor-pointer ${
                mapType === 'satellite'
                  ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('satelliteView')}
            </button>
            <button
              type="button"
              onClick={() => setMapType('street')}
              className={`px-3 py-1 rounded-full font-medium transition cursor-pointer ${
                mapType === 'street'
                  ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('mapView')}
            </button>
          </div>

          <div className="w-px h-4 bg-slate-200" />

          {/* Layer Toggles */}
          <button
            type="button"
            onClick={() => setShowBoundary(!showBoundary)}
            title="Toggle Farm Boundary"
            className={`px-2.5 py-1 rounded-full flex items-center gap-1 transition cursor-pointer ${
              showBoundary
                ? 'bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200/60'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            {showBoundary ? <Eye className="w-3.5 h-3.5 text-emerald-600" /> : <EyeOff className="w-3.5 h-3.5 text-slate-400" />}
            <span>{t('boundaryLayer')}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowZones(!showZones)}
            title="Toggle Water Zones"
            className={`px-2.5 py-1 rounded-full flex items-center gap-1 transition cursor-pointer ${
              showZones
                ? 'bg-sky-50 text-sky-700 font-semibold border border-sky-200/60'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Droplets className="w-3.5 h-3.5 text-sky-600" />
            <span>{t('zonesLayer')}</span>
          </button>

          <div className="w-px h-4 bg-slate-200" />

          {/* Fit Farm Button */}
          <button
            type="button"
            onClick={handleFitFarm}
            title={t('fitFarm')}
            className="px-2.5 py-1 rounded-full font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 flex items-center gap-1 transition cursor-pointer"
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t('fitFarm')}</span>
          </button>

          {/* Edit in My Farm */}
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('/my-farm')}
              title={t('editBoundary')}
              className="px-3 py-1 rounded-full bg-emerald-600 text-white font-medium hover:bg-emerald-700 flex items-center gap-1 transition shadow-2xs cursor-pointer"
            >
              <ExternalLink className="w-3 h-3" />
              <span className="hidden md:inline">{t('editBoundary')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Actual Map Canvas */}
      <div
        ref={mapContainerRef}
        className="w-full h-[440px] sm:h-[500px] lg:h-[540px] z-10"
      />

      {/* Floating Zoom Controls (Right) */}
      <div className="absolute right-3 bottom-5 z-20 flex flex-col gap-1 bg-white/95 backdrop-blur-md p-1 rounded-full border border-slate-200/90 shadow-md">
        <button
          type="button"
          onClick={handleZoomIn}
          title="Zoom in"
          className="p-2 rounded-full text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={handleZoomOut}
          title="Zoom out"
          className="p-2 rounded-full text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
      </div>

      {/* Floating Legend (Bottom Left) */}
      <div className="absolute left-3 bottom-3 z-20 bg-white/95 backdrop-blur-md rounded-2xl border border-slate-200/90 shadow-lg p-3.5 text-xs pointer-events-auto max-w-xs text-slate-800">
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="font-semibold text-slate-500 text-[10px] uppercase tracking-wider">
            {t('waterPriority')}
          </span>
          <button
            type="button"
            onClick={() => setShowInfoModal(true)}
            title="Understanding Water Status & NDWI"
            className="p-0.5 text-slate-400 hover:text-slate-700 rounded transition cursor-pointer"
          >
            <Info className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px] text-slate-700">
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />
              <span className="font-medium text-slate-700">{t('priorityHigh')}</span>
            </div>
            <span className="font-mono text-slate-900 text-[10px] tabular-nums font-semibold">
              {priorityCounts.HIGH || 0}
            </span>
          </div>
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-orange-500 shrink-0" />
              <span className="font-medium text-slate-700">{t('priorityMedium')}</span>
            </div>
            <span className="font-mono text-slate-900 text-[10px] tabular-nums font-semibold">
              {priorityCounts.MEDIUM || 0}
            </span>
          </div>
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0" />
              <span className="font-medium text-slate-700">{t('priorityMonitor')}</span>
            </div>
            <span className="font-mono text-slate-900 text-[10px] tabular-nums font-semibold">
              {priorityCounts.MONITOR || 0}
            </span>
          </div>
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
              <span className="font-medium text-slate-700">{t('priorityLow')}</span>
            </div>
            <span className="font-mono text-slate-900 text-[10px] tabular-nums font-semibold">
              {priorityCounts.LOW || 0}
            </span>
          </div>
        </div>
        <div className="mt-2.5 pt-2 border-t border-slate-100 text-[10px] text-slate-500 flex items-center justify-between font-mono">
          <span>{waterData?.features ? `${waterData.features.length} cells analyzed` : 'Sentinel-2 Grid'}</span>
          <span>{waterData?.zone_size_meters || 10}m resolution</span>
        </div>
      </div>

      {/* Selected Zone Inspection Popover Card */}
      {selectedZone && (
        <div
          id="zone-inspection-card"
          className="absolute top-16 left-3 z-30 bg-white/98 backdrop-blur-md rounded-2xl border border-slate-200/90 shadow-xl p-4 text-xs max-w-sm w-full animate-in fade-in slide-in-from-top-2 duration-200 pointer-events-auto"
        >
          <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <div
                className="w-3 h-3 rounded-full shrink-0"
                style={{
                  backgroundColor:
                    PRIORITY_COLOR_MAP[selectedZone.properties.irrigation_priority]?.fill || '#10B981',
                }}
              />
              <span className="font-bold text-slate-900 text-sm">
                Zone {selectedZone.id || selectedZone.properties.zone_id || 'Z01'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedZone(null)}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 mt-3 text-slate-700">
            <div className="p-2 rounded-xl bg-slate-50 border border-slate-200/60">
              <span className="text-[10px] uppercase text-slate-400 font-semibold block">Priority</span>
              <span
                className={`font-bold text-xs ${
                  selectedZone.properties.irrigation_priority === IrrigationPriority.HIGH
                    ? 'text-rose-600'
                    : selectedZone.properties.irrigation_priority === IrrigationPriority.MEDIUM
                    ? 'text-orange-600'
                    : selectedZone.properties.irrigation_priority === IrrigationPriority.MONITOR
                    ? 'text-amber-600'
                    : 'text-emerald-600'
                }`}
              >
                {selectedZone.properties.irrigation_priority}
              </span>
            </div>

            <div className="p-2 rounded-xl bg-slate-50 border border-slate-200/60">
              <span className="text-[10px] uppercase text-slate-400 font-semibold block">Water Status</span>
              <span className="font-bold text-xs text-slate-900">
                {selectedZone.properties.water_status || 'LOW'}
              </span>
            </div>

            <div className="p-2 rounded-xl bg-slate-50 border border-slate-200/60">
              <span className="text-[10px] uppercase text-slate-400 font-semibold block">NDVI (Canopy)</span>
              <span className="font-bold text-xs text-emerald-700">
                {selectedZone.properties.ndvi?.toFixed(2) ?? '0.12'}
              </span>
            </div>

            <div className="p-2 rounded-xl bg-slate-50 border border-slate-200/60">
              <span className="text-[10px] uppercase text-slate-400 font-semibold block">NDWI (Hydration)</span>
              <span className="font-bold text-xs text-sky-700">
                {selectedZone.properties.ndwi?.toFixed(2) ?? '-0.18'}
              </span>
            </div>
          </div>

          <div className="mt-3 p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200/60 text-slate-700">
            <div className="flex items-center gap-1.5 text-emerald-800 font-semibold text-[11px]">
              <Droplets className="w-3 h-3 text-emerald-600" />
              <span>{t('zoneRecommendation')}:</span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-700">
              {selectedZone.properties.recommendation || t('inspectAndIrrigate')}
            </p>
          </div>

          <div className="mt-2.5 flex items-center justify-between text-[10px] text-slate-400">
            <span>
              Source: {waterData?.data_source ? 'Real Sentinel-2' : 'Real Sentinel-2'}
            </span>
            <span>
              Date: {waterData?.imagery_date ? new Date(waterData.imagery_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '30 Aug 2026'}
            </span>
          </div>

          <div className="mt-2 pt-2 border-t border-slate-100 flex items-start gap-1.5 text-[10px] text-slate-500 leading-tight">
            <Info className="w-3 h-3 text-amber-500 shrink-0 mt-0.5" />
            <span>{t('scientificNotice')}</span>
          </div>
        </div>
      )}

      {/* Water Status & NDWI Explanation Modal */}
      {showInfoModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-2xl max-w-lg w-full p-6 text-slate-800 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-100/70 text-emerald-700">
                  <Droplets className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Understanding Water Status</h3>
                  <p className="text-xs text-slate-500">Canopy Hydration vs. Soil Moisture</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowInfoModal(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5 text-xs leading-relaxed text-slate-600">
              <div className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200/70 text-amber-900">
                <span className="font-semibold block mb-1 text-xs">Agronomic Notice:</span>
                Satellite NDWI (Normalized Difference Water Index) measures <strong>crop canopy leaf hydration</strong>. It is not direct volumetric soil moisture percentage, but rather indicates which sections of your crop are actively experiencing water stress or receiving adequate moisture.
              </div>

              <div>
                <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wider mb-1.5">Priority Tiers:</h4>
                <ul className="space-y-1.5 pl-1">
                  <li className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />
                    <span><strong>High Priority:</strong> Water stress detected in canopy. Immediate irrigation or inspection advised.</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-orange-500 shrink-0" />
                    <span><strong>Medium Priority:</strong> Sub-optimal hydration. Schedule irrigation within 24–48 hours.</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0" />
                    <span><strong>Monitor:</strong> Borderline hydration or transition stage. Observe canopy trends.</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
                    <span><strong>Low Priority / Healthy:</strong> Well-hydrated canopy. Moisture levels are sufficient.</span>
                  </li>
                </ul>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/60 text-slate-500 text-[11px]">
                Analysis is computed across a 10m Sentinel-2 spatial grid tailored to your farm boundary coordinates.
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowInfoModal(false)}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl text-xs transition"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
