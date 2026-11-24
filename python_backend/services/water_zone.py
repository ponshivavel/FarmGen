import math
import logging
from datetime import datetime, timedelta, timezone
from typing import Dict, Any, List, Optional, Tuple

from python_backend.models.water_zone import (
    WaterStatus,
    IrrigationPriority,
    SourceStatus,
    WaterZoneProperties,
    WaterZoneFeature,
    WaterZoneSummary,
    WaterZoneResponse,
    WaterZoneHealthResponse,
)
from python_backend.models.farm_state import CropLifecycleStatus, FarmState
from python_backend.services.farm_state import get_farm_state, get_active_farm_id
from python_backend.services.earth_engine import (
    initialize_earth_engine,
    check_earth_engine_health,
    SENTINEL_DATASET,
    PROJECT_ID,
)
from python_backend.services.irrigation import calculate_smart_irrigation_plan
from python_backend.utils.geo import (
    extract_polygon_coordinates,
    clip_polygon_to_box,
    compute_polygon_area_sqm,
    point_in_polygon,
    compute_polygon_cache_key,
)

logger = logging.getLogger("farmgen.water_zone")

# ==============================================================================
# Grid Resolution Configuration
# Aligned with native Copernicus Sentinel-2 Level-2A 10m x 10m spatial resolution.
# ==============================================================================
WATER_ZONE_CELL_SIZE_METERS: int = 10

SOIL_MOISTURE_DISCLAIMER = (
    "NDMI is a vegetation/canopy water-status indicator (B8 NIR & B11 SWIR-1) and is not volumetric soil moisture or a direct soil-moisture percentage. Zone ratings represent relative intra-field canopy moisture variations, not calibrated root-zone drought."
)

DEFAULT_NDMI_THRESHOLDS: Dict[str, float] = {
    "adequate": 0.10,
    "moderate": 0.00,
    "low": -0.20,
}

# In-memory spatial analysis cache (10 min TTL)
_WATER_ZONE_CACHE: Dict[str, Tuple[float, WaterZoneResponse]] = {}
CACHE_TTL_SECONDS = 600

def clear_water_zone_cache(farm_id: Optional[str] = None):
    """
    Invalidates the water zone cache for a specific farm or all farms.
    """
    global _WATER_ZONE_CACHE
    if farm_id:
        keys_to_del = [k for k in _WATER_ZONE_CACHE if k.startswith(f"{farm_id}_")]
        for k in keys_to_del:
            _WATER_ZONE_CACHE.pop(k, None)
    else:
        _WATER_ZONE_CACHE.clear()

def classify_water_status(
    ndmi: Optional[float] = None,
    is_crop_planted: bool = True,
    ndwi: Optional[float] = None,
    cloud_masked: bool = False,
    observation_age_days: Optional[int] = None,
    thresholds: Optional[Dict[str, float]] = None,
) -> Tuple[WaterStatus, str]:
    """
    Classifies Sentinel-2 NDMI (B8 NIR & B11 SWIR-1) into canopy / surface water status categories.
    
    SCIENTIFIC RULE:
    NDMI IS NOT VOLUMETRIC SOIL MOISTURE.
    It measures leaf canopy liquid water absorption and NIR/SWIR reflectance.
    Separates raw index calculation from classification and supports explicit unverified states.
    """
    effective_index = ndmi if ndmi is not None else ndwi
    if effective_index is None:
        return (
            WaterStatus.INSUFFICIENT_DATA,
            "Insufficient satellite reflectance data for canopy moisture evaluation",
        )
    
    if cloud_masked:
        return (
            WaterStatus.UNVERIFIED,
            "Unverified canopy hydration: Pixel obscured by cloud or shadow mask",
        )

    if observation_age_days is not None and observation_age_days > 21:
        return (
            WaterStatus.UNVERIFIED,
            f"Unverified canopy hydration: Satellite observation is {observation_age_days} days old",
        )

    th = thresholds or DEFAULT_NDMI_THRESHOLDS
    th_adequate = th.get("adequate", 0.10)
    th_moderate = th.get("moderate", 0.00)

    val = float(effective_index)
    if not is_crop_planted:
        if val >= th_adequate:
            return WaterStatus.ADEQUATE, "Adequate Surface / Vegetation Hydration"
        elif val >= th_moderate:
            return WaterStatus.MODERATE, "Moderate Surface / Vegetation Hydration"
        else:
            return WaterStatus.LOW, "Low Surface / Vegetation Hydration"

    if val >= th_adequate:
        return WaterStatus.ADEQUATE, "Adequate Canopy Hydration"
    elif val >= th_moderate:
        return WaterStatus.MODERATE, "Moderate Canopy Hydration"
    else:
        return WaterStatus.LOW, "Canopy Water Stress Indicator"

def compute_irrigation_priority(
    crop_status: str,
    water_status: WaterStatus,
    ndmi: Optional[float] = None,
    ndmi_change: Optional[float] = None,
    irrigation_result: Optional[Dict[str, Any]] = None,
    field_stats: Optional[Dict[str, float]] = None,
    ndwi: Optional[float] = None,
    ndwi_change: Optional[float] = None,
) -> Tuple[IrrigationPriority, str]:
    """
    Calculates spatial irrigation priority based on multi-source evidence:
    - NDMI canopy water status
    - Temporal NDMI change
    - Intra-field spatial distribution (field_stats)
    - Farm lifecycle state (NOT_PLANTED, PLANTED, HARVESTED)
    - Existing FAO-56 irrigation recommendation (rain skips, high evaporative demand)
    """
    status_str = (crop_status or "PLANTED").upper()
    effective_index = ndmi if ndmi is not None else ndwi
    effective_change = ndmi_change if ndmi_change is not None else ndwi_change

    # Lifecycle Rule: NOT_PLANTED
    if status_str == CropLifecycleStatus.NOT_PLANTED.value:
        return (
            IrrigationPriority.UNKNOWN,
            "Plant a crop to enable crop-specific irrigation analysis.",
        )

    # Lifecycle Rule: HARVESTED
    if status_str == CropLifecycleStatus.HARVESTED.value:
        return (
            IrrigationPriority.UNKNOWN,
            "Crop has been harvested. Active in-season irrigation recommendations are paused.",
        )

    # Unverified or Insufficient Data handling
    if water_status in (WaterStatus.INSUFFICIENT_DATA, WaterStatus.UNVERIFIED, WaterStatus.UNKNOWN):
        return (
            IrrigationPriority.UNKNOWN,
            "Satellite canopy moisture is unverified or insufficient; inspect field manually before altering irrigation.",
        )

    # If overall farm irrigation plan calls for RAIN SKIP
    if irrigation_result and isinstance(irrigation_result, dict):
        today_rec = irrigation_result.get("todayRecommendation", {})
        action = today_rec.get("action", "")
        if action == "SKIP_TODAY":
            return (
                IrrigationPriority.LOW,
                "Rain expected or recent precipitation; hold irrigation across this zone.",
            )

    # If relative field statistics are provided (e.g. from Earth Engine or demo grid reduction)
    if field_stats and "min" in field_stats and "max" in field_stats and effective_index is not None:
        f_min = field_stats["min"]
        f_max = field_stats["max"]
        rng = max(1e-4, f_max - f_min)
        rel = (effective_index - f_min) / rng

        # If spatial variation exists across the field
        if rng >= 0.03:
            if effective_index < -0.20 or (rel < 0.25 and effective_index < -0.10) or (effective_change is not None and effective_change <= -0.05):
                return (
                    IrrigationPriority.HIGH,
                    "High canopy water stress detected in this sector; inspect drip emitters and prioritize irrigation.",
                )
            elif (-0.20 <= effective_index < -0.14) or (rel < 0.50 and effective_index < -0.05):
                return (
                    IrrigationPriority.MEDIUM,
                    "Moderate canopy water stress; schedule irrigation and verify root-zone moisture.",
                )
            elif (-0.14 <= effective_index < -0.08) or rel < 0.75:
                return (
                    IrrigationPriority.MONITOR,
                    "Canopy hydration is transitional; monitor zone before next scheduled irrigation cycle.",
                )
            else:
                return (
                    IrrigationPriority.LOW,
                    "Adequate canopy hydration; maintain regular schedule, no emergency irrigation required.",
                )

    # Standard fallback without relative field statistics
    if water_status == WaterStatus.LOW:
        if effective_change is not None and effective_change <= -0.05:
            return (
                IrrigationPriority.HIGH,
                "Inspect this zone and consider irrigation.",
            )
        elif effective_index is not None and effective_index < -0.18:
            return (
                IrrigationPriority.HIGH,
                "Significant canopy water stress detected; inspect drip emitter flow.",
            )
        else:
            return (
                IrrigationPriority.MEDIUM,
                "Inspect this zone and consider irrigation; check drip emitter flow.",
            )
    elif water_status == WaterStatus.MODERATE:
        if effective_change is not None and effective_change < -0.04:
            return (
                IrrigationPriority.MONITOR,
                "Monitor this zone; canopy hydration shows a declining trend.",
            )
        else:
            return (
                IrrigationPriority.MONITOR,
                "Maintain regular irrigation schedule; monitor canopy vigor.",
            )
    elif water_status == WaterStatus.ADEQUATE:
        return (
            IrrigationPriority.LOW,
            "Adequate canopy hydration; no additional irrigation required.",
        )
    else:  # UNKNOWN
        return (
            IrrigationPriority.UNKNOWN,
            "Satellite water indicator unavailable for this zone.",
        )

def generate_spatial_grid_zones(
    boundary_ring: List[List[float]],
    zone_size_meters: int = WATER_ZONE_CELL_SIZE_METERS,
    max_zones: int = 600,
) -> List[Dict[str, Any]]:
    """
    Subdivides the farm boundary polygon into a spatial grid strictly clipped to the farm.
    Guarantees:
    - Every zone is strictly contained within boundary_ring.
    - No zones outside the farm boundary.
    - Never generates grids over regional/ocean bounding boxes.
    - Total zone area matches farm boundary area.
    Each zone receives a unique sequential ID: Z01, Z02, ...
    """
    if len(boundary_ring) < 4:
        return []

    from python_backend.utils.geo import validate_farm_boundary
    is_valid, err_msg, farm_acres, bbox = validate_farm_boundary([boundary_ring], max_acres=500.0)
    if not is_valid:
        logger.warning(f"Boundary validation failed in generate_spatial_grid_zones: {err_msg}")
        return []

    min_lng, max_lng = bbox["min_lng"], bbox["max_lng"]
    min_lat, max_lat = bbox["min_lat"], bbox["max_lat"]
    span_x, span_y = bbox["span_lng"], bbox["span_lat"]

    # Strict check: boundary span must not exceed agricultural field limits (0.05 degrees ~ 5.5 km)
    if span_x > 0.05 or span_y > 0.05:
        logger.error(f"Refusing to generate zones: span ({span_x:.4f}°, {span_y:.4f}°) exceeds farm boundary limits")
        return []

    center_lat = (min_lat + max_lat) / 2.0
    meters_per_lat_deg = 110574.0
    meters_per_lng_deg = 111320.0 * math.cos(math.radians(center_lat))

    size_m = max(5, min(100, int(zone_size_meters)))
    dy = max(1e-6, size_m / meters_per_lat_deg)
    dx = max(1e-6, size_m / meters_per_lng_deg)

    # Determine grid count and step size based on actual physical farm dimensions
    nx = max(1, min(60, int(math.ceil(span_x / dx))))
    ny = max(1, min(60, int(math.ceil(span_y / dy))))

    if nx * ny > max_zones:
        factor = math.sqrt((nx * ny) / float(max_zones))
        nx = max(1, int(nx / factor))
        ny = max(1, int(ny / factor))

    step_x = span_x / float(nx)
    step_y = span_y / float(ny)

    min_area_thresh = max(5.0, 0.05 * (size_m ** 2))

    cells: List[Dict[str, Any]] = []
    zone_idx = 1

    for j in range(ny):
        c_min_lat = min_lat + j * step_y
        c_max_lat = c_min_lat + step_y
        for i in range(nx):
            c_min_lng = min_lng + i * step_x
            c_max_lng = c_min_lng + step_x

            # Clip the boundary polygon against the grid bounding box
            clipped = clip_polygon_to_box(boundary_ring, c_min_lng, c_min_lat, c_max_lng, c_max_lat)
            if not clipped or len(clipped) < 4:
                continue

            area_sqm = compute_polygon_area_sqm(clipped)
            if area_sqm < min_area_thresh:
                continue

            # Centroid approximation
            c_pts = clipped[:-1]
            c_lng = sum(p[0] for p in c_pts) / len(c_pts)
            c_lat = sum(p[1] for p in c_pts) / len(c_pts)

            zone_id = f"Z{zone_idx:02d}"
            zone_idx += 1

            cells.append({
                "zone_id": zone_id,
                "coordinates": [clipped],
                "centroid": [c_lng, c_lat],
                "area_sqm": round(area_sqm, 1),
                "area_acres": round(area_sqm / 4046.86, 3),
                "grid_col": i,
                "grid_row": j,
                "total_cols": nx,
                "total_rows": ny,
            })

    # If small farm resulted in 0 clipped grid cells, use the validated boundary polygon
    if not cells and 0.05 <= farm_acres <= 10.0:
        closed_b = [p for p in boundary_ring]
        if closed_b[0] != closed_b[-1]:
            closed_b.append(closed_b[0])
        area_sqm = compute_polygon_area_sqm(closed_b)
        c_pts = closed_b[:-1]
        cells.append({
            "zone_id": "Z01",
            "coordinates": [closed_b],
            "centroid": [sum(p[0] for p in c_pts) / len(c_pts), sum(p[1] for p in c_pts) / len(c_pts)],
            "area_sqm": round(area_sqm, 1),
            "area_acres": round(area_sqm / 4046.86, 3),
            "grid_col": 0,
            "grid_row": 0,
            "total_cols": 1,
            "total_rows": 1,
        })

    # Area Sanity Check: Total zones area must approximately match farm area
    if cells:
        total_cell_area_sqm = sum(c["area_sqm"] for c in cells)
        total_cell_acres = total_cell_area_sqm / 4046.8564
        if total_cell_acres > 500.0:
            logger.error(f"Area sanity check failed: total zone area {total_cell_acres:.2f} acres > 500 acres")
            return []
        
        diff = abs(total_cell_acres - farm_acres)
        if farm_acres > 0.2 and (diff / farm_acres) > 0.25:
            logger.error(f"Area sanity check failed: zone area {total_cell_acres:.2f} ac deviates from farm {farm_acres:.2f} ac")
            return []

    return cells

def get_water_zones(
    farm_id: Optional[str] = None,
    zone_size: int = WATER_ZONE_CELL_SIZE_METERS,
    date: Optional[str] = None,
    demo: Optional[bool] = None,
    previous_available: Optional[bool] = True,
) -> WaterZoneResponse:
    """
    Main orchestration service for Farm Water-Zone / Irrigation-Priority Mapping.
    
    1. Resolves canonical FarmState by farm_id.
    2. Validates farm boundary geometry and area sanity.
    3. Divides farm into spatial zones (10m - 30m grid) strictly inside boundary.
    4. Evaluates Sentinel-2 NDWI and NDVI (Earth Engine or scientifically grounded demo).
    5. Evaluates temporal change (NDWI change, NDVI change).
    6. Incorporates existing FAO-56 irrigation recommendations.
    7. Classifies canopy water status and irrigation priority.
    8. Returns GeoJSON FeatureCollection with comprehensive metadata.
    """
    target_farm_id = farm_id or get_active_farm_id()
    farm_state: FarmState = get_farm_state(target_farm_id)

    # Extract & validate boundary polygon
    coords = extract_polygon_coordinates(farm_state)
    if not coords or len(coords) == 0 or len(coords[0]) < 3:
        return WaterZoneResponse(
            type="FeatureCollection",
            features=[],
            farm_id=farm_state.farm_id,
            farm_name=farm_state.farm_name,
            crop_status=farm_state.crop_status,
            crop_name=farm_state.crop_name,
            variety=farm_state.variety,
            growth_stage=farm_state.growth_stage,
            zone_size_meters=zone_size,
            data_source="Sentinel-2 / Google Earth Engine",
            source_status=SourceStatus.UNAVAILABLE.value,
            message="Farm boundary polygon is missing or invalid. Please configure farm field coordinates.",
        )

    # Validate farm boundary geometry and area sanity
    from python_backend.utils.geo import validate_farm_boundary
    is_valid, err_msg, farm_calc_acres, bbox = validate_farm_boundary(coords, max_acres=500.0)
    if not is_valid:
        logger.error(f"[WATER-ZONES] Invalid boundary for {farm_state.farm_id}: {err_msg}")
        return WaterZoneResponse(
            type="FeatureCollection",
            features=[],
            farm_id=farm_state.farm_id,
            farm_name=farm_state.farm_name,
            crop_status=farm_state.crop_status,
            crop_name=farm_state.crop_name,
            variety=farm_state.variety,
            growth_stage=farm_state.growth_stage,
            zone_size_meters=zone_size,
            data_source="Sentinel-2 / Google Earth Engine",
            source_status=SourceStatus.UNAVAILABLE.value,
            message=f"Farm boundary unavailable or invalid: {err_msg}",
            boundary={"type": "Polygon", "coordinates": coords},
            area_acres=farm_state.area_acres,
        )

    boundary_ring = coords[0]

    # Check Earth Engine connectivity
    ee_ready, ee_error = initialize_earth_engine()

    # Determine demo mode flag: prefer real Earth Engine data if available, else fall back to simulation
    if demo is not None:
        is_demo_mode = demo
    else:
        is_demo_mode = False if ee_ready else True

    # Cache lookup
    coords_key = compute_polygon_cache_key(coords, 35.0, 60)
    cache_key = f"{target_farm_id}_{zone_size}_{date}_{is_demo_mode}_{ee_ready}_{previous_available}_{coords_key}"
    current_time = datetime.now(timezone.utc).timestamp()
    if cache_key in _WATER_ZONE_CACHE:
        cached_time, cached_res = _WATER_ZONE_CACHE[cache_key]
        if current_time - cached_time < CACHE_TTL_SECONDS:
            return cached_res

    # Grid Partitioning
    spatial_cells = generate_spatial_grid_zones(boundary_ring, zone_size_meters=zone_size, max_zones=600)
    if not spatial_cells:
        return WaterZoneResponse(
            type="FeatureCollection",
            features=[],
            farm_id=farm_state.farm_id,
            farm_name=farm_state.farm_name,
            crop_status=farm_state.crop_status,
            crop_name=farm_state.crop_name,
            variety=farm_state.variety,
            growth_stage=farm_state.growth_stage,
            zone_size_meters=zone_size,
            data_source="Sentinel-2 / Google Earth Engine",
            source_status=SourceStatus.UNAVAILABLE.value,
            message="Unable to partition farm boundary into valid spatial zones.",
        )

    # If demo is explicitly requested as False (caller specifically requested NO simulation) and EE is down:
    if demo is False and not ee_ready:
        return WaterZoneResponse(
            type="FeatureCollection",
            features=[],
            farm_id=farm_state.farm_id,
            farm_name=farm_state.farm_name,
            crop_status=farm_state.crop_status,
            crop_name=farm_state.crop_name,
            variety=farm_state.variety,
            growth_stage=farm_state.growth_stage,
            zone_size_meters=zone_size,
            data_source="Sentinel-2 / Google Earth Engine",
            source_status=SourceStatus.UNAVAILABLE.value,
            sourceStatus=SourceStatus.UNAVAILABLE.value,
            dataSource="Sentinel-2 / Google Earth Engine",
            isDemo=False,
            is_demo=False,
            message=f"Live satellite data unavailable: {ee_error or 'Credentials missing'}",
        )

    # Automatic graceful fallback to agronomic simulation when Earth Engine is unavailable
    if not ee_ready and not is_demo_mode:
        logger.info(f"Earth Engine unavailable ({ee_error}). Falling back to simulation mode for farm {farm_state.farm_id}")
        is_demo_mode = True

    # Retrieve existing irrigation result for multi-evidence fusion
    irrigation_result: Optional[Dict[str, Any]] = None
    if farm_state.crop_status == CropLifecycleStatus.PLANTED.value:
        try:
            irrigation_result = calculate_smart_irrigation_plan({
                "crop": farm_state.crop_name or "Tomato",
                "cropStage": farm_state.growth_stage or "Flowering & Fruit Setting",
                "areaAcres": farm_state.area_acres,
                "soilType": farm_state.soil_type,
                "irrigationMethod": farm_state.irrigation_method,
                "demo": is_demo_mode,
            })
        except Exception as e:
            logger.warning(f"Failed to fetch irrigation plan for water zones: {e}")
            irrigation_result = None

    now = datetime.now(timezone.utc)
    analysis_date_str = date or (now - timedelta(days=2)).strftime("%Y-%m-%d")

    features: List[WaterZoneFeature] = []

    # REAL EARTH ENGINE SATELLITE PIPELINE
    ee_success = False
    if ee_ready and not is_demo_mode:
        try:
            import ee
            import concurrent.futures

            def _query_earth_engine():
                ee_polygon = ee.Geometry.Polygon(coords)
                start_date = (now - timedelta(days=60)).strftime("%Y-%m-%d")
                end_date = now.strftime("%Y-%m-%d")

                collection = (
                    ee.ImageCollection(SENTINEL_DATASET)
                    .filterBounds(ee_polygon)
                    .filterDate(start_date, end_date)
                    .filter(ee.Filter.lte("CLOUDY_PIXEL_PERCENTAGE", 35.0))
                    .sort("system:time_start", False)
                )

                count = collection.size().getInfo()
                if not count or count == 0:
                    return None, "No suitable cloud-free Sentinel-2 satellite image was found for this field in the last 60 days."

                # Candidate scene selection: inspect up to 2 scenes to avoid long serial RPC latency
                candidate_count = min(count, 2)
                img_list = collection.toList(candidate_count)
                selected_img = None
                selected_date_str = analysis_date_str

                for i in range(candidate_count):
                    c_img = ee.Image(img_list.get(i))
                    c_qa = c_img.select("QA60")
                    c_mask = c_qa.bitwiseAnd(1 << 10).eq(0).And(c_qa.bitwiseAnd(1 << 11).eq(0))
                    c_masked = c_img.updateMask(c_mask)
                    c_ndvi = c_masked.normalizedDifference(["B8", "B4"]).rename("ndvi")
                    
                    chk = c_ndvi.reduceRegion(
                        reducer=ee.Reducer.count(),
                        geometry=ee_polygon,
                        scale=10,
                        maxPixels=1e6,
                    ).getInfo()
                    
                    if chk and chk.get("ndvi", 0) > 0:
                        selected_img = c_masked
                        time_start = c_img.get("system:time_start").getInfo()
                        if time_start:
                            selected_date_str = datetime.fromtimestamp(time_start / 1000.0, tz=timezone.utc).strftime("%Y-%m-%d")
                        break

                if selected_img is None:
                    return None, "Field polygon had insufficient unmasked pixels in recent Sentinel-2 images."

                # Compute bands on selected clear image
                ndvi_img = selected_img.normalizedDifference(["B8", "B4"]).rename("ndvi")
                # NDMI using Sentinel-2 B8 (NIR 10m) and B11 (SWIR-1 20m resampled to 10m)
                ndmi_img = selected_img.normalizedDifference(["B8", "B11"]).rename("ndmi")
                combined_img = ndvi_img.addBands(ndmi_img)

                # Batch reduce all zones in a single server-side Earth Engine call
                ee_features = [
                    ee.Feature(ee.Geometry.Polygon(cell["coordinates"]), {"zone_id": cell["zone_id"]})
                    for cell in spatial_cells
                ]
                ee_fc = ee.FeatureCollection(ee_features)
                batch_results = combined_img.reduceRegions(
                    collection=ee_fc,
                    reducer=ee.Reducer.mean(),
                    scale=10,
                ).getInfo()

                return (batch_results, selected_date_str), None

            # Execute with a strict 8-second timeout so API never hangs
            with concurrent.futures.ThreadPoolExecutor(max_workers=1) as executor:
                future = executor.submit(_query_earth_engine)
                try:
                    ee_data, ee_err = future.result(timeout=8.0)
                except concurrent.futures.TimeoutError:
                    ee_data, ee_err = None, "Earth Engine satellite query timed out (8s limit)."
                    logger.warning("[WaterZone] Earth Engine satellite query timed out after 8s.")

            if ee_err or not ee_data:
                logger.warning(f"[WaterZone] Live Earth Engine query issue: {ee_err}")
                if demo is False:
                    # User explicitly requested real data only
                    return WaterZoneResponse(
                        type="FeatureCollection",
                        features=[],
                        farm_id=farm_state.farm_id,
                        farm_name=farm_state.farm_name,
                        crop_status=farm_state.crop_status,
                        crop_name=farm_state.crop_name,
                        variety=farm_state.variety,
                        growth_stage=farm_state.growth_stage,
                        zone_size_meters=zone_size,
                        data_source="Sentinel-2 / Google Earth Engine",
                        source_status=SourceStatus.UNAVAILABLE.value,
                        message=ee_err or "Live satellite data unavailable.",
                    )
                # Otherwise, automatically proceed to agronomic simulation fallback
            else:
                batch_results, selected_date_str = ee_data
                stats_by_zone = {}
                for f in batch_results.get("features", []):
                    zid = f.get("properties", {}).get("zone_id")
                    if zid:
                        stats_by_zone[zid] = f.get("properties", {})

                # Compute field NDMI statistics for intra-field spatial variation
                all_ndmis = [
                    float(stats_by_zone[c["zone_id"]]["ndmi"])
                    for c in spatial_cells
                    if stats_by_zone.get(c["zone_id"], {}).get("ndmi") is not None
                ]
                field_stats = {
                    "min": min(all_ndmis) if all_ndmis else -0.20,
                    "max": max(all_ndmis) if all_ndmis else 0.10,
                }

                for cell in spatial_cells:
                    zid = cell["zone_id"]
                    z_stats = stats_by_zone.get(zid, {})
                    z_ndvi = round(float(z_stats["ndvi"]), 3) if z_stats.get("ndvi") is not None else None
                    z_ndmi = round(float(z_stats["ndmi"]), 3) if z_stats.get("ndmi") is not None else None

                    z_prev_ndvi = None
                    z_prev_ndmi = None
                    z_ndvi_change = None
                    z_ndmi_change = None

                    water_status, status_label = classify_water_status(ndmi=z_ndmi)
                    priority, rec = compute_irrigation_priority(
                        farm_state.crop_status,
                        water_status,
                        ndmi=z_ndmi,
                        ndmi_change=z_ndmi_change,
                        irrigation_result=irrigation_result,
                        field_stats=field_stats,
                    )

                    props = WaterZoneProperties(
                        zone_id=cell["zone_id"],
                        ndvi=z_ndvi,
                        ndmi=z_ndmi,
                        ndwi=z_ndmi,
                        water_status=water_status,
                        irrigation_priority=priority,
                        recommendation=rec,
                        analysis_date=selected_date_str,
                        data_source="Sentinel-2 / Google Earth Engine",
                        source_status=SourceStatus.REAL_DATA,
                        sourceStatus=SourceStatus.REAL_DATA.value,
                        dataSource="Sentinel-2 / Google Earth Engine (Live Level-2A NDMI)",
                        isDemo=False,
                        is_demo=False,
                        ndvi_previous=z_prev_ndvi,
                        ndmi_previous=z_prev_ndmi,
                        ndwi_previous=z_prev_ndmi,
                        ndvi_change=z_ndvi_change,
                        ndmi_change=z_ndmi_change,
                        ndwi_change=z_ndmi_change,
                        previous_data_available=False,
                        area_sqm=cell["area_sqm"],
                        area_acres=cell["area_acres"],
                        water_status_indicator=status_label,
                        soil_moisture_claim=SOIL_MOISTURE_DISCLAIMER,
                    )

                    features.append(WaterZoneFeature(
                        type="Feature",
                        geometry={"type": "Polygon", "coordinates": cell["coordinates"]},
                        properties=props,
                    ))

                source_status_val = SourceStatus.REAL_DATA.value
                data_source_label = "Sentinel-2 / Google Earth Engine (Live Level-2A)"
                ee_success = True

        except Exception as e:
            logger.error(f"Earth Engine zone processing failed: {e}", exc_info=True)
            if demo is False:
                return WaterZoneResponse(
                    type="FeatureCollection",
                    features=[],
                    farm_id=farm_state.farm_id,
                    farm_name=farm_state.farm_name,
                    crop_status=farm_state.crop_status,
                    crop_name=farm_state.crop_name,
                    variety=farm_state.variety,
                    growth_stage=farm_state.growth_stage,
                    zone_size_meters=zone_size,
                    data_source="Sentinel-2 / Google Earth Engine",
                    source_status=SourceStatus.UNAVAILABLE.value,
                    sourceStatus=SourceStatus.UNAVAILABLE.value,
                    dataSource="Sentinel-2 / Google Earth Engine",
                    isDemo=False,
                    is_demo=False,
                    message=f"Live satellite query error: {e}",
                )
            logger.info("Falling back to simulation mode for water zone extraction")
            ee_success = False

    # SCIENTIFICALLY GROUNDED SIMULATION MODE (Used when demo=True, EE unavailable, or EE times out)
    if not ee_success:
        # Generate realistic, spatially consistent simulated satellite observations
        # based on crop type, lifecycle phase, and spatial gradient
        crop_status_val = farm_state.crop_status
        is_not_planted = crop_status_val == CropLifecycleStatus.NOT_PLANTED.value
        is_harvested = crop_status_val == CropLifecycleStatus.HARVESTED.value
        is_sugarcane = (farm_state.crop_name or "").lower() == "sugarcane"

        # Baseline agronomic profiles:
        # Sugarcane: dense canopy (NDVI 0.65-0.80, NDWI 0.05-0.18)
        # Tomato: moderate-to-high canopy (NDVI 0.50-0.72, NDWI -0.04-0.15)
        # Not planted: bare soil/stubble (NDVI 0.16-0.26, NDWI -0.18 - -0.06)
        # Harvested: residue/cover (NDVI 0.20-0.32, NDWI -0.12 - 0.01)
        if is_not_planted:
            base_ndvi, base_ndmi = 0.21, -0.11
        elif is_harvested:
            base_ndvi, base_ndmi = 0.26, -0.06
        elif is_sugarcane:
            base_ndvi, base_ndmi = 0.73, 0.11
        else:
            base_ndvi, base_ndmi = 0.62, 0.06
        base_ndwi = base_ndmi

        # First pass: compute all simulated indices for spatial field statistics
        raw_cell_metrics = []
        all_demo_ndmis = []
        num_cells = len(spatial_cells)

        for idx, cell in enumerate(spatial_cells):
            col = cell.get("grid_col", 0)
            row = cell.get("grid_row", 0)
            tot_cols = max(1, cell.get("total_cols", 1))
            tot_rows = max(1, cell.get("total_rows", 1))

            norm_x = col / float(tot_cols)
            norm_y = row / float(tot_rows)

            # Continuous 2D agronomic spatial gradient across the field
            # Simulates natural moisture gradient from irrigation line distribution and gentle slope
            gradient_factor = math.sin(norm_x * math.pi) * 0.08 - (norm_y) * 0.09
            micro_variance = ((idx * 7) % 11 - 5) * 0.008

            z_ndvi = round(max(0.10, min(0.88, base_ndvi + gradient_factor * 0.8 + micro_variance)), 3)
            z_ndmi = round(max(-0.25, min(0.35, base_ndmi + gradient_factor + micro_variance)), 3)

            # Previous cycle values (simulating 5 days prior)
            if previous_available is False:
                z_prev_ndmi = None
                z_prev_ndvi = None
                z_ndvi_change = None
                z_ndmi_change = None
                has_prev_flag = False
            else:
                has_prev_flag = True
                if not is_not_planted and not is_harvested:
                    # Spatial sector variation: upper sector has water stress (lower NDMI, declining moisture)
                    dist_to_stress = math.hypot(norm_x - 0.25, norm_y - 0.25)
                    if dist_to_stress < 0.28:
                        # Sector 1: High stress sector (e.g. faulty emitters or high ridge)
                        z_ndmi = round(min(z_ndmi, -0.08) - (0.28 - dist_to_stress) * 0.18, 3)
                        z_prev_ndmi = round(z_ndmi + 0.065, 3)
                        z_prev_ndvi = round(z_ndvi + 0.03, 3)
                    elif dist_to_stress < 0.52:
                        # Sector 2: Moderate stress sector
                        z_ndmi = round(min(z_ndmi, -0.055) - (0.52 - dist_to_stress) * 0.08, 3)
                        z_prev_ndmi = round(z_ndmi + 0.035, 3)
                        z_prev_ndvi = round(z_ndvi + 0.015, 3)
                    elif norm_x > 0.65 and norm_y > 0.65:
                        # Sector 3: Well-hydrated / optimal zone
                        z_ndmi = round(max(0.12, z_ndmi + 0.05), 3)
                        z_prev_ndmi = round(z_ndmi + 0.005, 3)
                        z_prev_ndvi = round(z_ndvi, 3)
                    else:
                        # Sector 4: Transitional monitoring zone
                        z_prev_ndmi = round(z_ndmi + 0.02, 3)
                        z_prev_ndvi = round(z_ndvi + 0.01, 3)
                else:
                    z_prev_ndmi = round(z_ndmi + 0.02, 3)
                    z_prev_ndvi = round(z_ndvi + 0.01, 3)

                z_ndvi_change = round(z_ndvi - z_prev_ndvi, 3)
                z_ndmi_change = round(z_ndmi - z_prev_ndmi, 3)

            all_demo_ndmis.append(z_ndmi)
            raw_cell_metrics.append((cell, z_ndvi, z_ndmi, z_prev_ndvi, z_prev_ndmi, z_ndvi_change, z_ndmi_change, has_prev_flag))

        demo_field_stats = {
            "min": min(all_demo_ndmis) if all_demo_ndmis else -0.20,
            "max": max(all_demo_ndmis) if all_demo_ndmis else 0.10,
        }

        for (cell, z_ndvi, z_ndmi, z_prev_ndvi, z_prev_ndmi, z_ndvi_change, z_ndmi_change, has_prev_flag) in raw_cell_metrics:
            is_crop_planted = (farm_state.crop_status == CropLifecycleStatus.PLANTED.value)
            water_status, status_label = classify_water_status(ndmi=z_ndmi, is_crop_planted=is_crop_planted)
            priority, rec = compute_irrigation_priority(
                farm_state.crop_status,
                water_status,
                ndmi=z_ndmi,
                ndmi_change=z_ndmi_change,
                irrigation_result=irrigation_result,
                field_stats=demo_field_stats,
            )

            props = WaterZoneProperties(
                zone_id=cell["zone_id"],
                ndvi=z_ndvi,
                ndmi=z_ndmi,
                ndwi=z_ndmi,
                water_status=water_status,
                irrigation_priority=priority,
                recommendation=rec,
                analysis_date=analysis_date_str,
                data_source="Sentinel-2 Simulation / FarmGen Agronomic Engine",
                source_status=SourceStatus.DEMO_DATA,
                sourceStatus=SourceStatus.DEMO_DATA.value,
                dataSource="Sentinel-2 Simulation / FarmGen Agronomic Engine (NDMI)",
                isDemo=True,
                is_demo=True,
                ndvi_previous=z_prev_ndvi,
                ndmi_previous=z_prev_ndmi,
                ndwi_previous=z_prev_ndmi,
                ndvi_change=z_ndvi_change,
                ndmi_change=z_ndmi_change,
                ndwi_change=z_ndmi_change,
                previous_data_available=has_prev_flag,
                area_sqm=cell["area_sqm"],
                area_acres=cell["area_acres"],
                water_status_indicator=status_label,
                soil_moisture_claim=SOIL_MOISTURE_DISCLAIMER,
            )

            features.append(WaterZoneFeature(
                type="Feature",
                geometry={"type": "Polygon", "coordinates": cell["coordinates"]},
                properties=props,
            ))

        source_status_val = SourceStatus.DEMO_DATA.value
        data_source_label = "Sentinel-2 Simulation / FarmGen Agronomic Engine (NDMI)"

    # Compute Summary Statistics
    p_counts: Dict[str, int] = {}
    s_counts: Dict[str, int] = {}
    ndvi_sum = 0.0
    ndmi_sum = 0.0
    valid_ndvi_count = 0
    valid_ndmi_count = 0

    for f in features:
        p_key = f.properties.irrigation_priority.value if hasattr(f.properties.irrigation_priority, "value") else str(f.properties.irrigation_priority)
        s_key = f.properties.water_status.value if hasattr(f.properties.water_status, "value") else str(f.properties.water_status)

        p_counts[p_key] = p_counts.get(p_key, 0) + 1
        s_counts[s_key] = s_counts.get(s_key, 0) + 1

        if f.properties.ndvi is not None:
            ndvi_sum += f.properties.ndvi
            valid_ndvi_count += 1
        eff_m = f.properties.ndmi if f.properties.ndmi is not None else f.properties.ndwi
        if eff_m is not None:
            ndmi_sum += eff_m
            valid_ndmi_count += 1

    summary = WaterZoneSummary(
        total_zones=len(features),
        priority_counts=p_counts,
        status_counts=s_counts,
        mean_ndvi=round(ndvi_sum / valid_ndvi_count, 3) if valid_ndvi_count > 0 else None,
        mean_ndmi=round(ndmi_sum / valid_ndmi_count, 3) if valid_ndmi_count > 0 else None,
        mean_ndwi=round(ndmi_sum / valid_ndmi_count, 3) if valid_ndmi_count > 0 else None,
    )

    evidence_dict: Dict[str, Any] = {
        "farm_id": farm_state.farm_id,
        "crop_status": farm_state.crop_status,
        "crop_name": farm_state.crop_name,
        "irrigation_plan_action": irrigation_result.get("todayRecommendation", {}).get("action") if irrigation_result else None,
        "soil_type": farm_state.soil_type,
        "irrigation_method": farm_state.irrigation_method,
        "scientific_rule": "Sentinel-2 NDMI (B8 NIR & B11 SWIR-1) reflects canopy moisture status, not volumetric soil moisture.",
    }

    res = WaterZoneResponse(
        type="FeatureCollection",
        features=features,
        farm_id=farm_state.farm_id,
        farm_name=farm_state.farm_name,
        crop_status=farm_state.crop_status,
        crop_name=farm_state.crop_name,
        variety=farm_state.variety if farm_state.crop_status != CropLifecycleStatus.NOT_PLANTED.value else None,
        growth_stage=farm_state.growth_stage if farm_state.crop_status != CropLifecycleStatus.NOT_PLANTED.value else None,
        zone_size_meters=zone_size,
        analysis_date=analysis_date_str,
        data_source=data_source_label,
        source_status=source_status_val,
        sourceStatus=source_status_val,
        dataSource=data_source_label,
        isDemo=(source_status_val == SourceStatus.DEMO_DATA.value),
        is_demo=(source_status_val == SourceStatus.DEMO_DATA.value),
        summary=summary,
        evidence=evidence_dict,
        message=f"Generated {len(features)} spatial water-zones with {zone_size}m grid resolution.",
        boundary={"type": "Polygon", "coordinates": coords},
        boundary_coordinates=coords[0],
        area_acres=farm_state.area_acres,
        area_sqm=round(farm_state.area_acres * 4046.86, 1),
    )

    # PART 1 GEOMETRY INSPECTION & LOGGING
    if features:
        all_zone_pts = [pt for f in features for pt in f.geometry["coordinates"][0]]
        z_min_lng = min(p[0] for p in all_zone_pts)
        z_max_lng = max(p[0] for p in all_zone_pts)
        z_min_lat = min(p[1] for p in all_zone_pts)
        z_max_lat = max(p[1] for p in all_zone_pts)
        total_z_acres = sum(f.properties.area_acres for f in features if f.properties.area_acres is not None)
        logger.info(
            f"\n=== [PART 1: WATER-ZONE GEOMETRY INSPECTION] ===\n"
            f"Farm ID: {farm_state.farm_id} ({farm_state.farm_name})\n"
            f"Farm Area: {farm_state.area_acres:.2f} acres\n"
            f"Farm Bounding Box: [lng: {bbox['min_lng']:.6f} to {bbox['max_lng']:.6f}, lat: {bbox['min_lat']:.6f} to {bbox['max_lat']:.6f}]\n"
            f"Farm Boundary Coordinates: {boundary_ring}\n"
            f"Number of Zones Generated: {len(features)}\n"
            f"Water-Zone Bounding Box: [lng: {z_min_lng:.6f} to {z_max_lng:.6f}, lat: {z_min_lat:.6f} to {z_max_lat:.6f}]\n"
            f"Water-Zone Total Area: {total_z_acres:.2f} acres\n"
            f"First Zone ({features[0].properties.zone_id}) Coordinates: {features[0].geometry['coordinates']}\n"
            f"Last Zone ({features[-1].properties.zone_id}) Coordinates: {features[-1].geometry['coordinates']}\n"
            f"=================================================="
        )

    # Store in memory cache
    _WATER_ZONE_CACHE[cache_key] = (current_time, res)
    return res

def check_water_zones_health() -> WaterZoneHealthResponse:
    """
    Returns operational health status for the Water-Zone mapping service.
    """
    ee_health = check_earth_engine_health()
    return WaterZoneHealthResponse(
        status="ok",
        service="FarmGen Water-Zone Mapping Service",
        earth_engine_connected=ee_health.get("connected", False),
        dataset=SENTINEL_DATASET,
        default_zone_size_meters=WATER_ZONE_CELL_SIZE_METERS,
        timestamp=datetime.now(timezone.utc).isoformat(),
    )
