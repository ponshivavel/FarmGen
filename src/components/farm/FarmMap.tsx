import React, { useEffect, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import {
  MapPin,
  Layers,
  Crosshair,
  Pencil,
  Check,
  X,
  Trash2,
  Maximize2,
  Navigation,
  Info,
  AlertCircle,
  Undo2,
  Plus,
  Satellite,
  Map as MapIcon,
  Sprout,
} from 'lucide-react';
import { calculateGeodesicArea, convertArea, calculatePolygonCenter } from '../../utils/geoUtils';
import { POPULAR_LOCATIONS } from '../../config/constants';

interface FarmMapProps {
  boundary: [number, number][];
  onBoundaryChange: (newBoundary: [number, number][]) => void;
  isDrawing: boolean;
  isEditing: boolean;
  onStartDrawing: () => void;
  onFinishDrawing: () => void;
  onCancelDrawing: () => void;
  onStartEditing: () => void;
  onFinishEditing: () => void;
  onClearBoundary: () => void;
  onLocationSelect?: (locationName: string, coords: { lat: number; lng: number }) => void;
}

type MapLayer = 'streets' | 'satellite';

interface GeocodeResult {
  name: string;
  district: string;
  lat: number;
  lng: number;
}

export const FarmMap: React.FC<FarmMapProps> = ({
  boundary,
  onBoundaryChange,
  isDrawing,
  isEditing,
  onStartDrawing,
  onFinishDrawing,
  onCancelDrawing,
  onStartEditing,
  onFinishEditing,
  onClearBoundary,
  onLocationSelect,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const polygonLayerRef = useRef<L.Polygon | null>(null);
  const drawingLineRef = useRef<L.Polyline | null>(null);
  const markersGroupRef = useRef<L.LayerGroup | null>(null);
  const midpointGroupRef = useRef<L.LayerGroup | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const hasFittedInitialRef = useRef(false);

  // Backup of boundary when starting edit mode, for cancel support
  const editBackupRef = useRef<[number, number][]>([]);

  // Map state
  const [activeLayer, setActiveLayer] = useState<MapLayer>('satellite');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GeocodeResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isSearchingOnline, setIsSearchingOnline] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [drawPoints, setDrawPoints] = useState<[number, number][]>([]);
  const [editNotice, setEditNotice] = useState<string | null>(null);

  // Calculated live area
  const currentPoints = isDrawing ? drawPoints : boundary;
  const areaM2 = calculateGeodesicArea(currentPoints);
  const areaInfo = convertArea(areaM2);

  // Base tile configurations
  const TILE_URLS = {
    streets: {
      url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    },
    satellite: {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      attribution: 'Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP',
      maxZoom: 18,
    },
  };

  // Custom vertex marker icon generator
  const createVertexIcon = (index: number, isDraggable: boolean, totalCount: number) => {
    return L.divIcon({
      className: 'custom-vertex-pin',
      html: `
        <div class="relative group flex items-center justify-center -translate-x-1/2 -translate-y-1/2 cursor-pointer">
          <div class="w-6 h-6 rounded-full bg-emerald-600 border-2 border-white shadow-md flex items-center justify-center text-white text-[11px] font-bold ${
            isDraggable ? 'cursor-move ring-2 ring-emerald-400 ring-offset-1 hover:scale-110 hover:bg-emerald-500' : ''
          } transition-transform">
            ${index + 1}
          </div>
          ${
            isDraggable && totalCount > 3
              ? `<div class="absolute -top-6 bg-slate-900/90 text-white text-[9px] px-1.5 py-0.5 rounded opacity-0 group-hover:opacity-100 transition pointer-events-none whitespace-nowrap shadow">
                  Drag to move / Click to delete
                </div>`
              : ''
          }
        </div>
      `,
      iconSize: [24, 24],
      iconAnchor: [12, 12],
    });
  };

  // Midpoint '+' handle icon generator for adding vertices
  const createMidpointIcon = () => {
    return L.divIcon({
      className: 'custom-midpoint-pin',
      html: `
        <div class="flex items-center justify-center -translate-x-1/2 -translate-y-1/2 cursor-pointer group hover:scale-125 transition-transform" title="Click or drag to add a vertex corner here">
          <div class="w-5 h-5 rounded-full bg-amber-500 hover:bg-amber-400 border-2 border-white shadow-md flex items-center justify-center text-white text-[12px] font-extrabold leading-none">
            +
          </div>
        </div>
      `,
      iconSize: [20, 20],
      iconAnchor: [10, 10],
    });
  };

  // Drawing point icon generator
  const createDrawingPointIcon = (index: number, isFirstPoint: boolean, totalPoints: number) => {
    const canClose = isFirstPoint && totalPoints >= 3;
    return L.divIcon({
      className: 'custom-draw-pin',
      html: `
        <div class="relative flex items-center justify-center -translate-x-1/2 -translate-y-1/2 ${
          canClose ? 'cursor-pointer animate-bounce' : ''
        }">
          <div class="w-5 h-5 rounded-full ${
            canClose
              ? 'bg-emerald-500 ring-4 ring-emerald-300'
              : 'bg-amber-500'
          } border-2 border-white shadow-md flex items-center justify-center text-white text-[10px] font-bold">
            ${index + 1}
          </div>
          ${
            canClose
              ? `<div class="absolute -bottom-6 bg-emerald-800 text-white text-[9px] font-bold px-1.5 py-0.5 rounded whitespace-nowrap shadow">
                  Click to close polygon
                </div>`
              : ''
          }
        </div>
      `,
      iconSize: [20, 20],
      iconAnchor: [10, 10],
    });
  };

  // 1. Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    // Initial center: if boundary exists, center on boundary; otherwise default Tamil Nadu agricultural region
    const initialCenter =
      boundary && boundary.length >= 3
        ? calculatePolygonCenter(boundary)
        : { lat: 10.957, lng: 78.082 };

    const map = L.map(mapContainerRef.current, {
      center: [initialCenter.lat, initialCenter.lng],
      zoom: boundary && boundary.length >= 3 ? 15 : 13,
      zoomControl: false,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const tileLayer = L.tileLayer(TILE_URLS.satellite.url, {
      attribution: TILE_URLS.satellite.attribution,
      maxZoom: TILE_URLS.satellite.maxZoom,
    }).addTo(map);

    tileLayerRef.current = tileLayer;
    markersGroupRef.current = L.layerGroup().addTo(map);
    midpointGroupRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    // Fit boundary once on initial load if present
    if (boundary && boundary.length >= 3 && !hasFittedInitialRef.current) {
      const bounds = L.latLngBounds(boundary);
      map.fitBounds(bounds, { padding: [50, 50], maxZoom: 16 });
      hasFittedInitialRef.current = true;
    }

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // 2. Handle Layer Switch
  useEffect(() => {
    if (!mapInstanceRef.current || !tileLayerRef.current) return;
    const layerConfig = TILE_URLS[activeLayer];
    tileLayerRef.current.setUrl(layerConfig.url);
  }, [activeLayer]);

  // 3. Render Polygon, Vertex Handles & Midpoint Handles
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    // Clear previous polygon & marker layers
    if (polygonLayerRef.current) {
      map.removeLayer(polygonLayerRef.current);
      polygonLayerRef.current = null;
    }
    if (drawingLineRef.current) {
      map.removeLayer(drawingLineRef.current);
      drawingLineRef.current = null;
    }
    if (markersGroupRef.current) {
      markersGroupRef.current.clearLayers();
    }
    if (midpointGroupRef.current) {
      midpointGroupRef.current.clearLayers();
    }

    // DRAWING MODE ACTIVE
    if (isDrawing) {
      if (drawPoints.length > 0) {
        // Line connecting points
        const line = L.polyline(drawPoints, {
          color: '#10B981',
          weight: 3,
          dashArray: '6, 6',
          opacity: 0.9,
        }).addTo(map);
        drawingLineRef.current = line;

        // If >= 3 points, show translucent polygon fill preview
        if (drawPoints.length >= 3) {
          const previewPolygon = L.polygon(drawPoints, {
            color: '#10B981',
            fillColor: '#10B981',
            fillOpacity: 0.25,
            weight: 2,
            dashArray: '4, 4',
          }).addTo(map);
          polygonLayerRef.current = previewPolygon;
        }

        // Add markers for each placed point
        drawPoints.forEach((pt, idx) => {
          const isFirst = idx === 0;
          const marker = L.marker(pt, {
            icon: createDrawingPointIcon(idx, isFirst, drawPoints.length),
          });

          // Clicking first point closes the polygon!
          if (isFirst && drawPoints.length >= 3) {
            marker.on('click', (e: L.LeafletEvent) => {
              L.DomEvent.stopPropagation(e);
              handleFinishDrawingInternal();
            });
          }

          markersGroupRef.current?.addLayer(marker);
        });
      }
      return;
    }

    // NORMAL / EDITING MODE (Existing boundary polygon)
    if (boundary && boundary.length >= 3) {
      const polygon = L.polygon(boundary, {
        color: '#059669',
        fillColor: '#10B981',
        fillOpacity: isEditing ? 0.4 : 0.3,
        weight: 3,
        dashArray: isEditing ? '5, 5' : undefined,
      }).addTo(map);

      polygonLayerRef.current = polygon;

      // Add vertex corner markers
      boundary.forEach((coord, idx) => {
        const marker = L.marker(coord, {
          icon: createVertexIcon(idx, isEditing, boundary.length),
          draggable: isEditing,
        });

        if (isEditing) {
          // Drag vertex corner -> live update polygon & area
          marker.on('drag', (e: L.LeafletEvent) => {
            const dragMarker = e.target as L.Marker;
            const newLatLng = dragMarker.getLatLng();
            const updatedBoundary: [number, number][] = [...boundary];
            updatedBoundary[idx] = [Number(newLatLng.lat.toFixed(6)), Number(newLatLng.lng.toFixed(6))];

            polygon.setLatLngs(updatedBoundary);
            onBoundaryChange(updatedBoundary);
          });

          // Click vertex corner -> delete vertex if boundary > 3 points
          marker.on('click', (e: L.LeafletEvent) => {
            L.DomEvent.stopPropagation(e);
            if (boundary.length <= 3) {
              setEditNotice('A field polygon must have at least 3 boundary corners.');
              setTimeout(() => setEditNotice(null), 3500);
              return;
            }

            const updatedBoundary = boundary.filter((_, i) => i !== idx);
            onBoundaryChange(updatedBoundary);
            setEditNotice(`Corner #${idx + 1} deleted. Boundary updated.`);
            setTimeout(() => setEditNotice(null), 3000);
          });
        }

        markersGroupRef.current?.addLayer(marker);
      });

      // ADD MIDPOINT '+' HANDLES IN EDITING MODE (allows adding new vertices anywhere)
      if (isEditing) {
        for (let i = 0; i < boundary.length; i++) {
          const p1 = boundary[i];
          const p2 = boundary[(i + 1) % boundary.length];
          const midLat = Number(((p1[0] + p2[0]) / 2).toFixed(6));
          const midLng = Number(((p1[1] + p2[1]) / 2).toFixed(6));

          const midMarker = L.marker([midLat, midLng], {
            icon: createMidpointIcon(),
            draggable: true,
          });

          // When midpoint handle is dragged, insert new vertex and move it
          midMarker.on('drag', (e: L.LeafletEvent) => {
            const dragMarker = e.target as L.Marker;
            const newLatLng = dragMarker.getLatLng();
            const newPoint: [number, number] = [
              Number(newLatLng.lat.toFixed(6)),
              Number(newLatLng.lng.toFixed(6)),
            ];

            const updatedBoundary = [...boundary];
            updatedBoundary.splice(i + 1, 0, newPoint);
            onBoundaryChange(updatedBoundary);
          });

          // When midpoint handle is clicked, insert new vertex at the midpoint
          midMarker.on('click', (e: L.LeafletEvent) => {
            L.DomEvent.stopPropagation(e);
            const newPoint: [number, number] = [midLat, midLng];
            const updatedBoundary = [...boundary];
            updatedBoundary.splice(i + 1, 0, newPoint);
            onBoundaryChange(updatedBoundary);
            setEditNotice('New corner point added to boundary.');
            setTimeout(() => setEditNotice(null), 2500);
          });

          midpointGroupRef.current?.addLayer(midMarker);
        }
      }
    }
  }, [boundary, drawPoints, isDrawing, isEditing]);

  // 4. Map Click and Double Click Handlers for Drawing
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const handleMapClick = (e: L.LeafletMouseEvent) => {
      if (!isDrawing) return;

      const clickLat = Number(e.latlng.lat.toFixed(6));
      const clickLng = Number(e.latlng.lng.toFixed(6));

      // If clicked very close to first point and we have >= 3 points, close polygon
      if (drawPoints.length >= 3) {
        const first = drawPoints[0];
        const dist = map.distance([clickLat, clickLng], first);
        if (dist < 15) {
          handleFinishDrawingInternal();
          return;
        }
      }

      const newPoint: [number, number] = [clickLat, clickLng];
      setDrawPoints((prev) => [...prev, newPoint]);
    };

    const handleDoubleClick = (e: L.LeafletMouseEvent) => {
      if (!isDrawing) return;
      L.DomEvent.stopPropagation(e);
      if (drawPoints.length >= 3) {
        handleFinishDrawingInternal();
      }
    };

    map.on('click', handleMapClick);
    map.on('dblclick', handleDoubleClick);

    const container = map.getContainer();
    if (isDrawing) {
      container.style.cursor = 'crosshair';
    } else {
      container.style.cursor = '';
    }

    return () => {
      map.off('click', handleMapClick);
      map.off('dblclick', handleDoubleClick);
    };
  }, [isDrawing, drawPoints]);

  // Drawing Mode Controls
  const handleStartDrawingInternal = () => {
    setDrawPoints([]);
    onStartDrawing();
  };

  const handleFinishDrawingInternal = () => {
    if (drawPoints.length < 3) {
      alert('Please click at least 3 points on the map to define an irregular farm boundary.');
      return;
    }
    onBoundaryChange(drawPoints);
    onFinishDrawing();
    setDrawPoints([]);

    // Fit map bounds to newly drawn polygon
    if (mapInstanceRef.current && drawPoints.length >= 3) {
      const bounds = L.latLngBounds(drawPoints);
      mapInstanceRef.current.fitBounds(bounds, { padding: [45, 45], maxZoom: 17 });
    }
  };

  const handleCancelDrawingInternal = () => {
    setDrawPoints([]);
    onCancelDrawing();
  };

  const handleUndoPoint = () => {
    if (drawPoints.length > 0) {
      setDrawPoints((prev) => prev.slice(0, -1));
    }
  };

  // Editing Mode Controls
  const handleStartEditingInternal = () => {
    editBackupRef.current = [...boundary];
    onStartEditing();
  };

  const handleCancelEditingInternal = () => {
    if (editBackupRef.current && editBackupRef.current.length >= 3) {
      onBoundaryChange(editBackupRef.current);
    }
    onFinishEditing();
    setEditNotice(null);
  };

  // Zoom to fit current polygon
  const handleFitBounds = useCallback(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (boundary && boundary.length >= 3) {
      const bounds = L.latLngBounds(boundary);
      map.fitBounds(bounds, { padding: [50, 50], maxZoom: 17 });
    } else {
      // Gentle fit without jumping to Karur
      const center = map.getCenter();
      map.setView([center.lat, center.lng], 14);
    }
  }, [boundary]);

  // Geolocation: "Use My Location"
  const handleUseMyLocation = () => {
    setGeoError(null);
    setIsLocating(true);

    if (!navigator.geolocation) {
      setGeoError('Geolocation is not supported by your browser.');
      setIsLocating(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setIsLocating(false);
        const { latitude, longitude } = position.coords;
        const map = mapInstanceRef.current;

        if (map) {
          map.flyTo([latitude, longitude], 16, { duration: 1.5 });

          if (userMarkerRef.current) {
            map.removeLayer(userMarkerRef.current);
          }

          const userPin = L.circleMarker([latitude, longitude], {
            radius: 8,
            fillColor: '#3B82F6',
            color: '#FFFFFF',
            weight: 3,
            opacity: 1,
            fillOpacity: 0.9,
          }).addTo(map);

          userMarkerRef.current = userPin as unknown as L.Marker;
        }

        if (onLocationSelect) {
          onLocationSelect('My Location', { lat: latitude, lng: longitude });
        }
      },
      (error) => {
        setIsLocating(false);
        let errorMsg = 'Could not fetch GPS location.';
        if (error.code === error.PERMISSION_DENIED) {
          errorMsg = 'Location access was denied. You can still search or navigate freely on the map.';
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          errorMsg = 'Location information is currently unavailable.';
        } else if (error.code === error.TIMEOUT) {
          errorMsg = 'Location request timed out. Please try again.';
        }
        setGeoError(errorMsg);
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
    );
  };

  // Location search filter & Nominatim online search
  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setSearchQuery(val);
    if (val.trim().length > 1) {
      const filtered = POPULAR_LOCATIONS.filter(
        (loc) =>
          loc.name.toLowerCase().includes(val.toLowerCase()) ||
          loc.district.toLowerCase().includes(val.toLowerCase())
      );
      setSearchResults(filtered);
      setIsSearching(true);
    } else {
      setSearchResults([]);
      setIsSearching(false);
    }
  };

  // Search online via OpenStreetMap Nominatim for any village/district in India
  const handleSearchOnline = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!searchQuery.trim()) return;

    setIsSearchingOnline(true);
    try {
      const q = encodeURIComponent(`${searchQuery.trim()}, Tamil Nadu, India`);
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${q}&countrycodes=in&limit=5`);
      if (res.ok) {
        const data = await res.json();
        if (data && data.length > 0) {
          const parsedResults: GeocodeResult[] = data.map((item: any) => ({
            name: item.display_name.split(',')[0],
            district: item.display_name.split(',')[1]?.trim() || item.display_name,
            lat: parseFloat(item.lat),
            lng: parseFloat(item.lon),
          }));
          setSearchResults(parsedResults);
          setIsSearching(true);
        } else {
          setGeoError(`No locations found for "${searchQuery}". Please try another town or district.`);
        }
      }
    } catch (err) {
      console.warn('Online geocoding lookup failed:', err);
    } finally {
      setIsSearchingOnline(false);
    }
  };

  const handleSelectLocation = (loc: GeocodeResult) => {
    setSearchQuery(loc.name);
    setIsSearching(false);
    const map = mapInstanceRef.current;
    if (map) {
      map.flyTo([loc.lat, loc.lng], 15, { duration: 1.2 });
    }
    if (onLocationSelect) {
      onLocationSelect(`${loc.name}, ${loc.district}`, { lat: loc.lat, lng: loc.lng });
    }
  };

  return (
    <div id="farmgen-map-wrapper" className="relative flex flex-col h-full bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
      {/* Top Map Control Bar */}
      <div className="p-3.5 sm:p-4 bg-white border-b border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* Location Search Box */}
        <div className="relative flex-1 max-w-md">
          <form onSubmit={handleSearchOnline} className="relative flex items-center">
            <MapPin className="absolute left-3 w-4 h-4 text-emerald-600 pointer-events-none" />
            <input
              id="farm-location-search"
              type="text"
              value={searchQuery}
              onChange={handleSearchChange}
              onFocus={() => {
                if (POPULAR_LOCATIONS.length > 0) setIsSearching(true);
              }}
              placeholder="Search village, town or district (e.g. Coimbatore, Thanjavur)"
              className="w-full pl-9 pr-14 py-2 bg-slate-50 hover:bg-slate-100/70 focus:bg-white text-sm text-slate-800 rounded-xl border border-slate-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 focus:outline-none transition-all placeholder:text-slate-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchResults([]);
                  setIsSearching(false);
                }}
                className="absolute right-8 p-1 text-slate-400 hover:text-slate-600 rounded-md"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="submit"
              title="Search online"
              className="absolute right-2 p-1 text-emerald-700 hover:text-emerald-900 font-bold text-xs"
            >
              {isSearchingOnline ? '...' : 'Go'}
            </button>
          </form>

          {/* Autocomplete dropdown */}
          {isSearching && (
            <div className="absolute z-50 left-0 right-0 mt-1.5 bg-white rounded-xl border border-slate-200 shadow-lg max-h-60 overflow-y-auto py-1">
              <div className="px-3 py-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center justify-between">
                <span>Suggested Agricultural Locations</span>
                <span className="text-[10px] text-emerald-700">Tamil Nadu</span>
              </div>
              {(searchResults.length > 0 ? searchResults : POPULAR_LOCATIONS).map((loc) => (
                <button
                  key={`${loc.name}-${loc.lat}`}
                  type="button"
                  onClick={() => handleSelectLocation(loc)}
                  className="w-full px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-800 flex items-center justify-between transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    {loc.name}
                  </span>
                  <span className="text-[10px] text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
                    {loc.district}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Action Controls Header */}
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {/* Use My Location GPS Button */}
          <button
            id="use-my-location-btn"
            type="button"
            onClick={handleUseMyLocation}
            disabled={isLocating}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors disabled:opacity-50"
            title="Center map on your current GPS location"
          >
            <Navigation className={`w-3.5 h-3.5 text-blue-600 ${isLocating ? 'animate-spin' : ''}`} />
            <span>{isLocating ? 'Locating...' : 'Use My Location'}</span>
          </button>

          {/* Map Layer Switcher */}
          <div className="inline-flex bg-slate-100 p-0.5 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => setActiveLayer('satellite')}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                activeLayer === 'satellite'
                  ? 'bg-white text-emerald-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span className="inline-flex items-center gap-1.5"><Satellite className="w-3.5 h-3.5" /> Satellite</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveLayer('streets')}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                activeLayer === 'streets'
                  ? 'bg-white text-emerald-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span className="inline-flex items-center gap-1.5"><MapIcon className="w-3.5 h-3.5" /> Map</span>
            </button>
          </div>
        </div>
      </div>

      {/* Geolocation Notice / Error Banner */}
      {geoError && (
        <div className="px-4 py-2 bg-amber-50 border-b border-amber-200 text-amber-800 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{geoError}</span>
          </div>
          <button
            type="button"
            onClick={() => setGeoError(null)}
            className="text-amber-700 hover:text-amber-900 font-semibold p-1 flex items-center justify-center"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Drawing Mode Active Notice Bar */}
      {isDrawing && (
        <div className="px-4 py-2.5 bg-emerald-700 text-white text-xs flex flex-wrap items-center justify-between gap-2 shadow-sm animate-fadeIn">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-amber-300 animate-ping" />
            <span className="font-bold">Drawing Mode:</span>
            <span>
              Click corners of your field boundary ({drawPoints.length} points). Click the 1st point or double-click to close polygon.
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {drawPoints.length > 0 && (
              <button
                type="button"
                onClick={handleUndoPoint}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-800 hover:bg-emerald-900 text-white rounded-lg font-medium text-xs transition-colors"
                title="Undo last placed corner point"
              >
                <Undo2 className="w-3.5 h-3.5" />
                Undo
              </button>
            )}
            <button
              id="finish-boundary-btn"
              type="button"
              onClick={handleFinishDrawingInternal}
              disabled={drawPoints.length < 3}
              className="inline-flex items-center gap-1 px-3 py-1 bg-white text-emerald-900 hover:bg-emerald-50 rounded-lg font-bold text-xs shadow-xs disabled:opacity-50 disabled:cursor-not-allowed transition-all"
            >
              <Check className="w-3.5 h-3.5 text-emerald-600" />
              Finish ({drawPoints.length}/3+)
            </button>
            <button
              type="button"
              onClick={handleCancelDrawingInternal}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-800 hover:bg-emerald-900 text-white rounded-lg font-medium text-xs transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Editing Mode Active Notice Bar */}
      {isEditing && (
        <div className="px-4 py-2.5 bg-amber-600 text-white text-xs flex flex-wrap items-center justify-between gap-2 shadow-sm">
          <div className="flex items-center gap-2">
            <Pencil className="w-4 h-4 text-amber-200" />
            <span className="font-bold">Edit Boundary Mode:</span>
            <span>
              Drag numbered corner pins • Drag midpoint <strong>(+)</strong> handles to add new corners • Click a corner to delete it.
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCancelEditingInternal}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-700 hover:bg-amber-800 text-white rounded-lg font-medium text-xs transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              Cancel
            </button>
            <button
              type="button"
              onClick={onFinishEditing}
              className="inline-flex items-center gap-1 px-3 py-1 bg-white text-amber-900 hover:bg-amber-50 rounded-lg font-bold text-xs shadow-xs transition-all"
            >
              <Check className="w-3.5 h-3.5 text-amber-600" />
              Done Editing
            </button>
          </div>
        </div>
      )}

      {/* Editing Tooltip Notice */}
      {editNotice && (
        <div className="px-4 py-1.5 bg-slate-900 text-white text-xs flex items-center justify-between">
          <span>{editNotice}</span>
          <button type="button" onClick={() => setEditNotice(null)} className="text-slate-400 hover:text-white ml-2 flex items-center justify-center">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Map Viewport */}
      <div className="relative flex-1 min-h-[440px] sm:min-h-[520px] w-full bg-slate-100">
        <div ref={mapContainerRef} className="absolute inset-0 w-full h-full z-0" />

        {/* Floating Area & Boundary Stats Badge */}
        {currentPoints.length >= 3 && (
          <div className="absolute top-3 left-3 z-10 bg-white/95 backdrop-blur-xs px-3.5 py-2.5 rounded-xl border border-slate-200 shadow-md flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 flex items-center justify-center text-emerald-700">
              <Sprout className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[10px] uppercase font-bold tracking-wider text-slate-500">
                Calculated Farm Area
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-base font-extrabold text-slate-900">
                  {areaInfo.acres} acres
                </span>
                <span className="text-xs font-medium text-slate-500">
                  ({areaInfo.hectares} ha)
                </span>
                <span className="text-[10px] text-emerald-700 font-semibold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                  {currentPoints.length} vertices
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Floating Quick Action Buttons on Map */}
        <div className="absolute bottom-4 left-3 z-10 flex items-center gap-2 flex-wrap">
          {!isDrawing && !isEditing && (
            <>
              <button
                id="draw-field-map-btn"
                type="button"
                onClick={handleStartDrawingInternal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl font-bold text-xs shadow-md transition-all hover:scale-[1.02]"
              >
                <Pencil className="w-3.5 h-3.5" />
                {boundary.length >= 3 ? 'Re-draw Field' : 'Draw Field Boundary'}
              </button>

              {boundary.length >= 3 && (
                <>
                  <button
                    id="edit-boundary-map-btn"
                    type="button"
                    onClick={handleStartEditingInternal}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 rounded-xl font-bold text-xs border border-slate-200 shadow-md transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5 text-amber-600" />
                    Edit Boundary
                  </button>

                  <button
                    id="clear-boundary-map-btn"
                    type="button"
                    onClick={onClearBoundary}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-rose-50 text-rose-600 rounded-xl font-semibold text-xs border border-slate-200 shadow-md transition-colors"
                    title="Clear field boundary"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear
                  </button>
                </>
              )}
            </>
          )}

          {boundary.length >= 3 && (
            <button
              type="button"
              onClick={handleFitBounds}
              className="p-2 bg-white hover:bg-slate-50 text-slate-700 rounded-xl border border-slate-200 shadow-md transition-colors"
              title="Fit map to field boundary"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Map Footer Informational Notice */}
      <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
        <div className="flex items-center gap-1.5">
          <Info className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>
            Draw any irregular field shape. Area is calculated dynamically using WGS84 ellipsoidal geometry.
          </span>
        </div>
        <div className="hidden md:flex items-center gap-1 font-mono text-[10px] text-slate-400">
          EPSG:4326 (WGS84)
        </div>
      </div>
    </div>
  );
};
