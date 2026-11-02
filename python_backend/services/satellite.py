import time
import logging
from datetime import datetime, timedelta
from typing import List, Dict, Any, Optional
from python_backend.services.earth_engine import (
    initialize_earth_engine,
    SENTINEL_DATASET,
)
from python_backend.utils.geo import compute_polygon_cache_key

logger = logging.getLogger("farmgen.satellite")

# In-memory cache for analysis results (6 hours TTL)
_analysis_cache: Dict[str, Dict[str, Any]] = {}
CACHE_TTL_SECONDS = 6 * 3600

def interpret_ndvi(mean_ndvi: float) -> Dict[str, str]:
    """
    Classifies NDVI value into FarmGen indicator interpretations and status badge.
    """
    if mean_ndvi < 0.2:
        return {
            "interpretation": "Very Low",
            "interpretationLabel": "FarmGen indicator: Very Low vegetative density",
            "statusBadge": "Stressed",
        }
    if mean_ndvi < 0.4:
        return {
            "interpretation": "Low",
            "interpretationLabel": "FarmGen indicator: Low crop vigor",
            "statusBadge": "Stressed",
        }
    if mean_ndvi < 0.6:
        return {
            "interpretation": "Moderate",
            "interpretationLabel": "FarmGen indicator: Moderate vegetative canopy",
            "statusBadge": "Moderate",
        }
    if mean_ndvi <= 0.8:
        return {
            "interpretation": "Healthy",
            "interpretationLabel": "FarmGen indicator: Healthy dense vegetation",
            "statusBadge": "Healthy",
        }
    return {
        "interpretation": "Very High",
        "interpretationLabel": "FarmGen indicator: Very High canopy vigor",
        "statusBadge": "Healthy",
    }

def interpret_ndmi(mean_ndmi: float) -> Dict[str, str]:
    """
    Classifies Sentinel-2 NDMI (B8 NIR & B11 SWIR-1) into canopy hydration indicators.
    Scientifically: NDMI measures liquid water content in the plant canopy.
    It does NOT measure volumetric root-zone soil moisture directly.
    """
    if mean_ndmi > 0.2:
        interp = "High canopy hydration"
    elif mean_ndmi >= 0.0:
        interp = "Adequate canopy moisture"
    elif mean_ndmi >= -0.2:
        interp = "Mild canopy moisture deficit"
    else:
        interp = "Significant canopy moisture deficit"

    return {
        "interpretation": interp,
        "label": "Satellite NDMI canopy moisture indicator",
    }

# Backward-compatible alias for existing callers
interpret_ndwi = interpret_ndmi

def get_demo_satellite_analysis(field_id: str = "demo-farm", area_acres: Optional[float] = 4.21) -> Dict[str, Any]:
    """
    Generates realistic, scientifically grounded demo satellite data for preview.
    Uses Sentinel-2 NDMI (B8 NIR 10m & B11 SWIR-1 20m resampled to 10m).
    """
    today = datetime.utcnow()
    image_date_obj = today - timedelta(days=2)
    image_date = image_date_obj.strftime("%Y-%m-%d")
    formatted_date = image_date_obj.strftime("%d %b %Y")

    ndvi_mean = 0.68
    ndvi_interp = interpret_ndvi(ndvi_mean)
    ndmi_mean = 0.12
    ndmi_interp = interpret_ndmi(ndmi_mean)

    ndmi_payload = {
        "mean": ndmi_mean,
        "min": -0.15,
        "max": 0.28,
        "interpretation": ndmi_interp["interpretation"],
        "label": ndmi_interp["label"],
    }

    return {
        "status": "success",
        "analyzedAt": today.isoformat() + "Z",
        "imageDate": image_date,
        "formattedImageDate": formatted_date,
        "cloudPercentage": 12.0,
        "searchWindowDays": 60,
        "maxCloudPercent": 20.0,
        "indexName": "NDMI (Normalized Difference Moisture Index)",
        "formula": "(B8 - B11) / (B8 + B11)",
        "bands": {
            "nir": "B8 (10m)",
            "swir1": "B11 (20m)",
        },
        "nativeResolutionMeters": {
            "B8": 10,
            "B11": 20,
            "composite": 10,
            "note": "B8 NIR native 10m; B11 SWIR-1 native 20m resampled to 10m in GEE composite",
        },
        "ndvi": {
            "mean": ndvi_mean,
            "min": 0.31,
            "max": 0.82,
            "pixelCount": 168,
            "interpretation": ndvi_interp["interpretation"],
            "interpretationLabel": ndvi_interp["interpretationLabel"],
            "statusBadge": ndvi_interp["statusBadge"],
        },
        "ndmi": ndmi_payload,
        "ndwi": ndmi_payload,  # Backward compatibility alias
        "dataSource": "Demo satellite analysis (Sentinel-2 NDMI)",
        "sourceStatus": "DEMO_DATA",
        "isDemo": True,
        "fieldId": field_id,
        "areaAcres": area_acres or 4.21,
    }

def analyze_sentinel2_field(
    coordinates: List[List[List[float]]],
    max_cloud_percent: float = 30.0,
    days: int = 60,
    force_refresh: bool = False,
    demo: bool = False,
    field_id: Optional[str] = "farm-field",
    area_acres: Optional[float] = None,
) -> Dict[str, Any]:
    """
    Executes the Sentinel-2 Level-2A satellite analysis pipeline.
    """
    now = datetime.utcnow()
    now_iso = now.isoformat() + "Z"

    if demo:
        return get_demo_satellite_analysis(field_id=field_id or "demo-farm", area_acres=area_acres)

    # Check in-memory cache
    cache_key = compute_polygon_cache_key(coordinates, max_cloud_percent, days)
    if not force_refresh and cache_key in _analysis_cache:
        entry = _analysis_cache[cache_key]
        if time.time() - entry["timestamp"] < CACHE_TTL_SECONDS:
            logger.info("Serving satellite analysis from in-memory cache")
            return entry["result"]

    # Initialize Earth Engine
    is_ready, init_err = initialize_earth_engine()
    if not is_ready:
        return {
            "status": "error",
            "sourceStatus": "UNAVAILABLE",
            "analyzedAt": now_iso,
            "dataSource": "Sentinel-2 Analysis",
            "isDemo": False,
            "error": init_err or "Satellite service is not connected. Earth Engine initialization failed.",
            "message": "Earth Engine credentials not available on Python server.",
        }

    try:
        import ee

        # 1. Construct Earth Engine Polygon geometry (coordinates in GeoJSON [lng, lat])
        ee_polygon = ee.Geometry.Polygon(coordinates)

        # 2. Date filtering (dynamic current date minus `days`)
        start_date = (now - timedelta(days=days)).strftime("%Y-%m-%d")
        end_date = now.strftime("%Y-%m-%d")

        # 3. Query Sentinel-2 Collection
        s2_collection = (
            ee.ImageCollection(SENTINEL_DATASET)
            .filterBounds(ee_polygon)
            .filterDate(start_date, end_date)
            .filter(ee.Filter.lte("CLOUDY_PIXEL_PERCENTAGE", max_cloud_percent))
            .sort("system:time_start", False)
        )

        # 4. Evaluate collection size
        count = s2_collection.size().getInfo()
        if not count or count == 0:
            return {
                "status": "no_data",
                "sourceStatus": "UNAVAILABLE",
                "analyzedAt": now_iso,
                "searchWindowDays": days,
                "maxCloudPercent": max_cloud_percent,
                "dataSource": "Latest Sentinel-2 analysis",
                "isDemo": False,
                "message": "No suitable Sentinel-2 image was found for this field in the selected period.",
            }

        # 5. Select latest scene with valid unmasked pixels over the farm polygon
        stats_reducer = (
            ee.Reducer.mean()
            .combine(ee.Reducer.min(), "", True)
            .combine(ee.Reducer.max(), "", True)
            .combine(ee.Reducer.count(), "", True)
        )

        img_list = s2_collection.toList(min(count, 5))
        selected_stats = None
        selected_meta = None
        selected_image = None

        candidate_count = min(count, 5)
        for i in range(candidate_count):
            candidate_img = ee.Image(img_list.get(i))
            # 6. Apply QA60 Cloud Masking
            qa = candidate_img.select("QA60")
            cloud_bit_mask = 1 << 10
            cirrus_bit_mask = 1 << 11
            mask = qa.bitwiseAnd(cloud_bit_mask).eq(0).And(qa.bitwiseAnd(cirrus_bit_mask).eq(0))
            masked_image = candidate_img.updateMask(mask)

            # 7. Compute NDVI: (B8 - B4) / (B8 + B4)
            ndvi = masked_image.normalizedDifference(["B8", "B4"]).rename("ndvi")

            # 8. Compute NDMI: (B8 - B11) / (B8 + B11)
            # Sentinel-2 B8 (NIR, 842 nm) native 10m; B11 (SWIR-1, 1610 nm) native 20m.
            # GEE resamples B11 during reduceRegion; this aids composite geometry but does not generate native 10m detail.
            ndmi = masked_image.normalizedDifference(["B8", "B11"]).rename("ndmi")

            combined = ndvi.addBands(ndmi)

            # 9. Compute field-level summary statistics over polygon
            stats_dict = combined.reduceRegion(
                reducer=stats_reducer,
                geometry=ee_polygon,
                scale=10,
                maxPixels=1e8,
            )

            image_metadata = ee.Dictionary({
                "id": candidate_img.get("system:id"),
                "time_start": candidate_img.get("system:time_start"),
                "cloud_pct": candidate_img.get("CLOUDY_PIXEL_PERCENTAGE"),
            })

            eval_result = ee.Dictionary({
                "stats": stats_dict,
                "meta": image_metadata,
            }).getInfo()

            stats_cand = eval_result.get("stats") or {}
            if stats_cand.get("ndvi_mean") is not None and stats_cand.get("ndvi_count", 0) > 0:
                selected_stats = stats_cand
                selected_meta = eval_result.get("meta") or {}
                selected_image = candidate_img
                break

        if not selected_stats:
            return {
                "status": "no_data",
                "sourceStatus": "UNAVAILABLE",
                "analyzedAt": now_iso,
                "searchWindowDays": days,
                "maxCloudPercent": max_cloud_percent,
                "dataSource": "Latest Sentinel-2 analysis",
                "isDemo": False,
                "message": "Field polygon had insufficient unmasked pixels in recent Sentinel-2 images.",
            }

        stats = selected_stats
        meta = selected_meta
        raw_image = selected_image

        mean_ndvi_raw = stats.get("ndvi_mean", stats.get("ndvi"))
        mean_ndvi = round(float(mean_ndvi_raw), 2)
        min_ndvi = round(float(stats.get("ndvi_min", mean_ndvi)), 2)
        max_ndvi = round(float(stats.get("ndvi_max", mean_ndvi)), 2)
        count_ndvi = int(stats.get("ndvi_count", 0))

        mean_ndmi_raw = stats.get("ndmi_mean", stats.get("ndmi", 0.12))
        mean_ndmi = round(float(mean_ndmi_raw), 2) if mean_ndmi_raw is not None else 0.12
        min_ndmi = round(float(stats.get("ndmi_min", mean_ndmi)), 2)
        max_ndmi = round(float(stats.get("ndmi_max", mean_ndmi)), 2)

        ndvi_interp = interpret_ndvi(mean_ndvi)
        ndmi_interp = interpret_ndmi(mean_ndmi)

        time_start_ms = meta.get("time_start") or int(time.time() * 1000)
        image_date_obj = datetime.utcfromtimestamp(time_start_ms / 1000.0)
        image_date = image_date_obj.strftime("%Y-%m-%d")
        formatted_image_date = image_date_obj.strftime("%d %b %Y")
        image_id = meta.get("id")

        cloud_pct = round(float(meta.get("cloud_pct", 0.0)), 1)

        ndmi_payload = {
            "mean": mean_ndmi,
            "min": min_ndmi,
            "max": max_ndmi,
            "interpretation": ndmi_interp["interpretation"],
            "label": ndmi_interp["label"],
        }

        result = {
            "status": "success",
            "analyzedAt": now_iso,
            "imageId": image_id,
            "imageDate": image_date,
            "formattedImageDate": formatted_image_date,
            "cloudPercentage": cloud_pct,
            "searchWindowDays": days,
            "maxCloudPercent": max_cloud_percent,
            "indexName": "NDMI (Normalized Difference Moisture Index)",
            "formula": "(B8 - B11) / (B8 + B11)",
            "bands": {
                "nir": "B8 (10m)",
                "swir1": "B11 (20m)",
            },
            "nativeResolutionMeters": {
                "B8": 10,
                "B11": 20,
                "composite": 10,
                "note": "B8 NIR native 10m; B11 SWIR-1 native 20m resampled to 10m in GEE composite",
            },
            "ndvi": {
                "mean": mean_ndvi,
                "min": min_ndvi,
                "max": max_ndvi,
                "pixelCount": count_ndvi,
                "interpretation": ndvi_interp["interpretation"],
                "interpretationLabel": ndvi_interp["interpretationLabel"],
                "statusBadge": ndvi_interp["statusBadge"],
            },
            "ndmi": ndmi_payload,
            "ndwi": ndmi_payload,  # Backward compatibility alias
            "dataSource": "Latest Sentinel-2 analysis",
            "sourceStatus": "REAL_DATA",
            "isDemo": False,
            "fieldId": field_id,
            "areaAcres": area_acres,
        }

        _analysis_cache[cache_key] = {
            "result": result,
            "timestamp": time.time(),
        }

        return result

    except Exception as e:
        logger.error(f"Error during Sentinel-2 Earth Engine analysis: {e}", exc_info=True)
        return {
            "status": "error",
            "sourceStatus": "UNAVAILABLE",
            "analyzedAt": now_iso,
            "dataSource": "Latest Sentinel-2 analysis",
            "isDemo": False,
            "error": str(e),
        }
