import React, { useEffect, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import {
  Layers,
  Crosshair,
  RefreshCw,
  Eye,
  EyeOff,
  ZoomIn,
  ZoomOut,
  MapPin,
  Shield,
} from 'lucide-react';
import {
  WaterZoneFeature,
  WaterZoneResponse,
  IrrigationPriority,
} from '../../types/waterZone';

interface WaterZoneMapProps {
  data: WaterZoneResponse | null;
  selectedZone: WaterZoneFeature | null;
  onSelectZone: (zone: WaterZoneFeature) => void;
  isLoading?: boolean;
  className?: string;
  heightClass?: string;
}

// Semi-transparent priority palette allowing underlying Sentinel-2 imagery to remain visible
const PRIORITY_STYLES: Record<
  string,
  { fillColor: string; color: string; fillOpacity: number }
> = {
  [IrrigationPriority.HIGH]: {
    fillColor: '#EF4444',
    color: '#DC2626',
    fillOpacity: 0.38,
  },
  [IrrigationPriority.MEDIUM]: {
    fillColor: '#F97316',
    color: '#EA580C',
    fillOpacity: 0.38,
  },
  [IrrigationPriority.MONITOR]: {
    fillColor: '#EAB308',
    color: '#CA8A04',
    fillOpacity: 0.38,
  },
  [IrrigationPriority.LOW]: {
    fillColor: '#10B981',
    color: '#059669',
    fillOpacity: 0.38,
  },
  [IrrigationPriority.UNKNOWN]: {
    fillColor: '#94A3B8',
    color: '#64748B',
    fillOpacity: 0.28,
  },
};

const BASE_TILES = {
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution:
      'Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community',
    maxZoom: 19,
  },
  streets: {
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
  },
};

export const WaterZoneMap: React.FC<WaterZoneMapProps> = ({
  data,
  selectedZone,
  onSelectZone,
  isLoading = false,
  className = '',
  heightClass = 'h-[460px] sm:h-[520px]',
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const zonesLayerRef = useRef<L.GeoJSON | null>(null);
  const boundaryLayerRef = useRef<L.GeoJSON | null>(null);
  const [mapLayerType, setMapLayerType] = useState<'satellite' | 'streets'>('satellite');
  const [showBoundary, setShowBoundary] = useState<boolean>(true);
  const [showZones, setShowZones] = useState<boolean>(true);
  const [hoveredZoneId, setHoveredZoneId] = useState<string | null>(null);

  // Initialize Leaflet map instance once
  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (!mapInstanceRef.current) {
      const map = L.map(mapContainerRef.current, {
        zoomControl: false,
        attributionControl: false,
      }).setView([10.957, 78.082], 16);

      const baseConf = BASE_TILES[mapLayerType];
      const tileLayer = L.tileLayer(baseConf.url, {
        maxZoom: baseConf.maxZoom,
        attribution: baseConf.attribution,
      }).addTo(map);

      tileLayerRef.current = tileLayer;
      mapInstanceRef.current = map;
    }

    const resizeObserver = new ResizeObserver(() => {
      mapInstanceRef.current?.invalidateSize();
    });
    if (mapContainerRef.current) {
      resizeObserver.observe(mapContainerRef.current);
    }

    return () => {
      resizeObserver.disconnect();
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  // Update base tile layer on switcher change
  useEffect(() => {
    if (!mapInstanceRef.current) return;
    if (tileLayerRef.current) {
      mapInstanceRef.current.removeLayer(tileLayerRef.current);
    }
    const conf = BASE_TILES[mapLayerType];
    const newLayer = L.tileLayer(conf.url, {
      maxZoom: conf.maxZoom,
      attribution: conf.attribution,
    }).addTo(mapInstanceRef.current);
    tileLayerRef.current = newLayer;
  }, [mapLayerType]);

  // Fit bounds helper (recenter on farm boundary or zones)
  const handleRecenter = useCallback(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (boundaryLayerRef.current) {
      const bounds = boundaryLayerRef.current.getBounds();
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [40, 40], maxZoom: 18 });
        return;
      }
    }
    if (zonesLayerRef.current) {
      const bounds = zonesLayerRef.current.getBounds();
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [40, 40], maxZoom: 18 });
      }
    }
  }, []);

  // Render Farm Boundary Layer
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (boundaryLayerRef.current) {
      map.removeLayer(boundaryLayerRef.current);
      boundaryLayerRef.current = null;
    }

    if (!data) return;

    // Extract boundary GeoJSON or coordinates
    let boundaryGeo: any = null;
    if (data.boundary && (data.boundary as any).type) {
      boundaryGeo = data.boundary;
    } else if (data.boundary_coordinates && data.boundary_coordinates.length >= 3) {
      boundaryGeo = {
        type: 'Feature',
        geometry: {
          type: 'Polygon',
          coordinates: [data.boundary_coordinates],
        },
      };
    }

    if (boundaryGeo) {
      const boundaryLayer = L.geoJSON(boundaryGeo, {
        style: {
          color: '#F59E0B', // Crisp surveyor amber
          weight: 3.5,
          opacity: 0.95,
          fillColor: '#F59E0B',
          fillOpacity: 0.04, // subtle inner hint
          dashArray: '6, 4',
        },
        onEachFeature: (_, layer) => {
          layer.bindTooltip(
            `
            <div style="font-size: 11px; font-weight: 600; font-family: system-ui, sans-serif; line-height: 1.4;">
              <div style="font-weight: 800; color: #d97706;">Farm Boundary</div>
              <div style="color: #334155;">${data.farm_name || 'Farm'}</div>
              <div style="color: #64748b;">${data.area_acres ? `${data.area_acres} Acres` : 'Survey Parcel'}</div>
            </div>
            `,
            {
              permanent: false,
              sticky: true,
              direction: 'auto',
              className: 'water-zone-boundary-tooltip',
            }
          );
        },
      });

      if (showBoundary) {
        boundaryLayer.addTo(map);
      }
      boundaryLayerRef.current = boundaryLayer;

      // Fit map to boundary on first load if zones not yet rendered
      if (!zonesLayerRef.current) {
        const bounds = boundaryLayer.getBounds();
        if (bounds.isValid()) {
          map.fitBounds(bounds, { padding: [40, 40], maxZoom: 18 });
        }
      }
    }
  }, [data, showBoundary]);

  // Toggle Boundary Layer visibility
  useEffect(() => {
    const map = mapInstanceRef.current;
    const boundaryLayer = boundaryLayerRef.current;
    if (!map || !boundaryLayer) return;

    if (showBoundary) {
      if (!map.hasLayer(boundaryLayer)) {
        boundaryLayer.addTo(map);
      }
    } else {
      if (map.hasLayer(boundaryLayer)) {
        map.removeLayer(boundaryLayer);
      }
    }
  }, [showBoundary]);

  // Render & Update GeoJSON Zones Layer
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (zonesLayerRef.current) {
      map.removeLayer(zonesLayerRef.current);
      zonesLayerRef.current = null;
    }

    if (!data || !data.features || data.features.length === 0) {
      return;
    }

    const geoJsonLayer = L.geoJSON(data as any, {
      style: (feature: any) => {
        const priority =
          feature?.properties?.irrigation_priority || IrrigationPriority.UNKNOWN;
        const style = PRIORITY_STYLES[priority] || PRIORITY_STYLES[IrrigationPriority.UNKNOWN];

        const isSelected = selectedZone?.properties?.zone_id === feature?.properties?.zone_id;

        return {
          fillColor: style.fillColor,
          fillOpacity: isSelected ? 0.65 : style.fillOpacity,
          color: isSelected ? '#FFFFFF' : style.color,
          weight: isSelected ? 3.5 : 1.2,
          opacity: 0.9,
        };
      },
      onEachFeature: (feature: any, layer: L.Layer) => {
        const p = feature.properties;

        layer.bindTooltip(
          `
          <div style="font-size: 11px; font-weight: 600; font-family: system-ui, sans-serif; line-height: 1.4;">
            <div style="font-weight: 800; color: #0f172a;">Zone ${p.zone_id}</div>
            <div style="color: #334155;">Priority: <strong>${p.irrigation_priority}</strong></div>
            <div style="color: #64748b;">Water Status: ${p.water_status}</div>
            ${p.ndwi !== null && p.ndwi !== undefined ? `<div style="color: #0284c7;">NDWI: ${p.ndwi > 0 ? '+' : ''}${p.ndwi.toFixed(3)}</div>` : ''}
            ${p.ndvi !== null && p.ndvi !== undefined ? `<div style="color: #16a34a;">NDVI: ${p.ndvi.toFixed(3)}</div>` : ''}
          </div>
          `,
          {
            permanent: false,
            sticky: true,
            direction: 'auto',
            className: 'water-zone-map-tooltip',
          }
        );

        layer.on({
          click: (e) => {
            L.DomEvent.stopPropagation(e);
            onSelectZone(feature);
          },
          mouseover: () => {
            setHoveredZoneId(p.zone_id);
            if (layer instanceof L.Path && selectedZone?.properties?.zone_id !== p.zone_id) {
              layer.setStyle({
                weight: 2.2,
                color: '#FFFFFF',
                fillOpacity: 0.58,
              });
            }
          },
          mouseout: () => {
            setHoveredZoneId(null);
            if (layer instanceof L.Path && selectedZone?.properties?.zone_id !== p.zone_id) {
              const priority = p.irrigation_priority || IrrigationPriority.UNKNOWN;
              const style = PRIORITY_STYLES[priority] || PRIORITY_STYLES[IrrigationPriority.UNKNOWN];
              layer.setStyle({
                weight: 1.2,
                color: style.color,
                fillOpacity: style.fillOpacity,
              });
            }
          },
        });
      },
    });

    if (showZones) {
      geoJsonLayer.addTo(map);
    }
    zonesLayerRef.current = geoJsonLayer;

    // Bring boundary layer on top of zones if present
    if (boundaryLayerRef.current && map.hasLayer(boundaryLayerRef.current)) {
      boundaryLayerRef.current.bringToFront();
    }

    // Auto-fit bounds on initial load
    const bounds = geoJsonLayer.getBounds();
    if (bounds.isValid()) {
      map.fitBounds(bounds, {
        padding: [40, 40],
        maxZoom: 18,
      });
    }
  }, [data, onSelectZone, showZones]);

  // Toggle Zones Layer visibility
  useEffect(() => {
    const map = mapInstanceRef.current;
    const zonesLayer = zonesLayerRef.current;
    if (!map || !zonesLayer) return;

    if (showZones) {
      if (!map.hasLayer(zonesLayer)) {
        zonesLayer.addTo(map);
        if (boundaryLayerRef.current && map.hasLayer(boundaryLayerRef.current)) {
          boundaryLayerRef.current.bringToFront();
        }
      }
    } else {
      if (map.hasLayer(zonesLayer)) {
        map.removeLayer(zonesLayer);
      }
    }
  }, [showZones]);

  // Highlight selected zone smoothly
  useEffect(() => {
    if (!zonesLayerRef.current) return;

    zonesLayerRef.current.eachLayer((layer: any) => {
      const feat = layer.feature;
      if (!feat || !feat.properties) return;

      const isSelected = selectedZone?.properties?.zone_id === feat.properties.zone_id;
      const priority = feat.properties.irrigation_priority || IrrigationPriority.UNKNOWN;
      const style = PRIORITY_STYLES[priority] || PRIORITY_STYLES[IrrigationPriority.UNKNOWN];

      if (isSelected) {
        layer.setStyle({
          weight: 3.5,
          color: '#FFFFFF',
          fillOpacity: 0.65,
        });
        if (typeof layer.bringToFront === 'function') {
          layer.bringToFront();
        }
      } else {
        layer.setStyle({
          weight: 1.2,
          color: style.color,
          fillOpacity: style.fillOpacity,
        });
      }
    });

    if (boundaryLayerRef.current && mapInstanceRef.current?.hasLayer(boundaryLayerRef.current)) {
      boundaryLayerRef.current.bringToFront();
    }
  }, [selectedZone]);

  const handleZoomIn = () => {
    mapInstanceRef.current?.zoomIn();
  };

  const handleZoomOut = () => {
    mapInstanceRef.current?.zoomOut();
  };

  return (
    <div
      id="water-zone-map-container"
      className={`relative w-full ${heightClass} rounded-2xl overflow-hidden border border-slate-200/90 bg-slate-950 shadow-inner group ${className}`}
    >
      {/* Map Leaflet DOM Element */}
      <div ref={mapContainerRef} className="w-full h-full z-0" />

      {/* Loading Overlay */}
      {isLoading && (
        <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-xs flex flex-col items-center justify-center text-white z-20 space-y-2">
          <RefreshCw className="w-6 h-6 animate-spin text-emerald-400" />
          <span className="text-xs font-semibold tracking-wide">
            Retrieving Sentinel-2 imagery & spatial zones...
          </span>
        </div>
      )}

      {/* Top Left: Resolution Pill & Farm Tag */}
      <div className="absolute top-3 left-3 z-10 flex flex-col sm:flex-row items-start sm:items-center gap-1.5 pointer-events-none">
        <div className="bg-slate-900/90 backdrop-blur-md px-2.5 py-1 rounded-lg text-[10px] font-medium text-slate-200 border border-slate-700/70 flex items-center gap-1.5 shadow-sm pointer-events-auto">
          <Layers className="w-3 h-3 text-emerald-400" />
          <span>Sentinel-2 • 10m–20m</span>
        </div>
        {data?.area_acres && (
          <div className="bg-slate-900/90 backdrop-blur-md px-2.5 py-1 rounded-lg text-[10px] font-medium text-amber-300 border border-amber-500/40 flex items-center gap-1 shadow-sm pointer-events-auto">
            <Shield className="w-3 h-3 text-amber-400" />
            <span>Farm Boundary: {data.area_acres} ac</span>
          </div>
        )}
      </div>

      {/* Top Right: Layer Switcher & Visibility Controls */}
      <div className="absolute top-3 right-3 z-10 flex items-center gap-2">
        {/* Layer Switcher */}
        <div className="inline-flex rounded-lg bg-slate-900/90 backdrop-blur-md p-0.5 text-xs font-medium border border-slate-700/80 shadow-md text-slate-300">
          <button
            type="button"
            onClick={() => setMapLayerType('satellite')}
            className={`px-2.5 py-1 rounded-md transition font-semibold ${
              mapLayerType === 'satellite'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'hover:text-white'
            }`}
          >
            Satellite
          </button>
          <button
            type="button"
            onClick={() => setMapLayerType('streets')}
            className={`px-2.5 py-1 rounded-md transition font-semibold ${
              mapLayerType === 'streets'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'hover:text-white'
            }`}
          >
            Streets
          </button>
        </div>

        {/* Boundary Visibility Toggle */}
        <button
          type="button"
          onClick={() => setShowBoundary((v) => !v)}
          title={showBoundary ? 'Hide Farm Boundary' : 'Show Farm Boundary'}
          className={`px-2 py-1 rounded-lg backdrop-blur-md text-xs font-semibold border transition shadow-sm flex items-center gap-1 ${
            showBoundary
              ? 'bg-amber-500/20 text-amber-300 border-amber-500/60'
              : 'bg-slate-900/80 text-slate-400 border-slate-700/80 hover:text-white'
          }`}
        >
          {showBoundary ? <Eye className="w-3.5 h-3.5 text-amber-400" /> : <EyeOff className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">Boundary</span>
        </button>

        {/* Zones Visibility Toggle */}
        <button
          type="button"
          onClick={() => setShowZones((v) => !v)}
          title={showZones ? 'Hide Water Zones' : 'Show Water Zones'}
          className={`px-2 py-1 rounded-lg backdrop-blur-md text-xs font-semibold border transition shadow-sm flex items-center gap-1 ${
            showZones
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/60'
              : 'bg-slate-900/80 text-slate-400 border-slate-700/80 hover:text-white'
          }`}
        >
          {showZones ? <Eye className="w-3.5 h-3.5 text-emerald-400" /> : <EyeOff className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">Zones</span>
        </button>

        {/* Recenter / Fit to Farm */}
        <button
          type="button"
          onClick={handleRecenter}
          title="Fit to Farm Boundary"
          className="p-1.5 rounded-lg bg-slate-900/90 backdrop-blur-md text-slate-300 hover:text-white border border-slate-700/80 transition shadow-sm hover:border-slate-500"
        >
          <Crosshair className="w-4 h-4" />
        </button>
      </div>

      {/* Bottom Right: Zoom In / Zoom Out Controls */}
      <div className="absolute bottom-3 right-3 z-10 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={handleZoomIn}
          title="Zoom In"
          className="p-1.5 rounded-lg bg-slate-900/90 backdrop-blur-md text-slate-300 hover:text-white border border-slate-700/80 shadow-md hover:border-slate-500 transition"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={handleZoomOut}
          title="Zoom Out"
          className="p-1.5 rounded-lg bg-slate-900/90 backdrop-blur-md text-slate-300 hover:text-white border border-slate-700/80 shadow-md hover:border-slate-500 transition"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
      </div>

      {/* Bottom Left: Live Hovered Zone Pill */}
      {hoveredZoneId && (
        <div className="absolute bottom-3 left-3 bg-slate-900/95 backdrop-blur-md px-3 py-1.5 rounded-lg text-xs font-bold text-white border border-slate-700 z-10 shadow-lg flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>Zone {hoveredZoneId}</span>
        </div>
      )}
    </div>
  );
};
