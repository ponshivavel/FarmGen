"""
FarmGen Unified Farm Context Service
python_backend/services/farm_context.py

Orchestrates existing domain services into a single source-of-truth context:
FarmState + Weather + Satellite + Irrigation + Fertilizer + Market + AI = UnifiedFarmContext

Does NOT recalculate underlying agronomic science.
Delegates to:
- services.farm_state
- services.irrigation
- services.fertilizer
- services.market
- services.satellite
- services.ai_advisor

Strictly adheres to FarmState lifecycle rules:
- NOT_PLANTED: crop-specific engines return available=false with reasons.
- HARVESTED: active in-season engines return available=false.
- PLANTED: full decision support enabled with crop-variety verification.
Unavailable external services return available=false instead of fabricated data.
"""

import json
import logging
import time
import urllib.request
import urllib.error
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from python_backend.models.farm_state import CropLifecycleStatus, FarmState
from python_backend.services.farm_state import (
    get_farm_state,
    build_normalized_farm_state,
    can_use_irrigation,
    can_use_fertilizer,
    can_use_crop_health,
    can_use_market,
    save_farm_state,
    get_farmer_profile,
)
from python_backend.services.irrigation import calculate_smart_irrigation_plan
from python_backend.services.fertilizer import calculate_fertilizer_recommendation
from python_backend.services.market import get_market_intelligence
from python_backend.services.ai_advisor import get_daily_summary

logger = logging.getLogger("farmgen.farm_context")

# In-memory weather cache: key -> (timestamp, data)
_WEATHER_CACHE: Dict[str, tuple[float, Dict[str, Any]]] = {}
_WEATHER_RAW_CACHE: Dict[str, tuple[float, Dict[str, Any]]] = {}
_WEATHER_CACHE_TTL_SECONDS = 900  # 15 minutes


def fetch_open_meteo_raw(lat: float, lng: float, timeout_sec: float = 5.0) -> Optional[Dict[str, Any]]:
    """
    Fetches raw Open-Meteo forecast JSON for direct client consumption.
    Cached for 15 minutes to reduce external network traffic.
    """
    cache_key = f"{round(lat, 3)}_{round(lng, 3)}"
    now_ts = time.time()
    if cache_key in _WEATHER_RAW_CACHE:
        ts, cached_raw = _WEATHER_RAW_CACHE[cache_key]
        if now_ts - ts < _WEATHER_CACHE_TTL_SECONDS:
            return cached_raw

    url = (
        f"https://api.open-meteo.com/v1/forecast?"
        f"latitude={lat}&longitude={lng}"
        f"&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,rain,weather_code,wind_speed_10m"
        f"&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,rain_sum,precipitation_probability_max,wind_speed_10m_max,et0_fao_evapotranspiration"
        f"&timezone=auto"
    )

    req = urllib.request.Request(
        url,
        headers={"User-Agent": "FarmGen/1.0 (Agriculture Decision Support System)"},
    )

    try:
        with urllib.request.urlopen(req, timeout=timeout_sec) as resp:
            if resp.status == 200:
                raw_body = resp.read().decode("utf-8")
                data = json.loads(raw_body)
                _WEATHER_RAW_CACHE[cache_key] = (now_ts, data)
                return data
    except Exception as e:
        logger.warning(f"Open-Meteo raw API request failed for [{lat}, {lng}]: {e}")
    return None


def fetch_open_meteo_weather(lat: float, lng: float, timeout_sec: float = 3.5) -> Dict[str, Any]:
    """
    Fetches real-time weather and 7-day forecast directly from Open-Meteo API.
    Returns clean dictionary or available=False if unavailable.
    Does NOT invent synthetic rain or temperature.
    """
    cache_key = f"{round(lat, 3)}_{round(lng, 3)}"
    now_ts = time.time()
    if cache_key in _WEATHER_CACHE:
        ts, cached_data = _WEATHER_CACHE[cache_key]
        if now_ts - ts < _WEATHER_CACHE_TTL_SECONDS:
            cached_copy = dict(cached_data)
            cached_copy["sourceStatus"] = "REAL_DATA"
            cached_copy["sourceLabel"] = "Cached Open-Meteo Data"
            cached_copy["isCached"] = True
            return cached_copy

    url = (
        f"https://api.open-meteo.com/v1/forecast?"
        f"latitude={lat}&longitude={lng}"
        f"&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m"
        f"&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,et0_fao_evapotranspiration"
        f"&timezone=auto"
    )

    req = urllib.request.Request(
        url,
        headers={"User-Agent": "FarmGen/1.0 (Agriculture Decision Support System)"},
    )

    try:
        with urllib.request.urlopen(req, timeout=timeout_sec) as resp:
            if resp.status != 200:
                return {
                    "available": False,
                    "source": "OPEN_METEO",
                    "status": "UNAVAILABLE",
                    "sourceStatus": "UNAVAILABLE",
                    "sourceLabel": "Weather data unavailable",
                    "message": f"Open-Meteo returned HTTP status {resp.status}",
                }
            raw_body = resp.read().decode("utf-8")
            data = json.loads(raw_body)
    except Exception as e:
        logger.warning(f"Open-Meteo API request failed: {e}")
        return {
            "available": False,
            "source": "OPEN_METEO",
            "status": "UNAVAILABLE",
            "sourceStatus": "UNAVAILABLE",
            "sourceLabel": "Weather data unavailable",
            "message": f"Weather service network call failed: {str(e)}",
        }

    current = data.get("current", {})
    daily = data.get("daily", {})

    # Transform daily forecast into structured list for irrigation engine
    dates = daily.get("time", [])
    t_max = daily.get("temperature_2m_max", [])
    t_min = daily.get("temperature_2m_min", [])
    precip_sums = daily.get("precipitation_sum", [])
    rain_probs = daily.get("precipitation_probability_max", [])
    et0_vals = daily.get("et0_fao_evapotranspiration", [])

    forecast_days = []
    for idx, d_str in enumerate(dates):
        try:
            d_obj = datetime.strptime(d_str, "%Y-%m-%d")
            day_name = "Today" if idx == 0 else d_obj.strftime("%a")
            formatted_date = d_obj.strftime("%d %b")
        except Exception:
            day_name = f"Day {idx+1}"
            formatted_date = d_str

        forecast_days.append({
            "isoDate": d_str,
            "date": formatted_date,
            "dayName": day_name,
            "tempMax": t_max[idx] if idx < len(t_max) else None,
            "tempMin": t_min[idx] if idx < len(t_min) else None,
            "precipitationSum": precip_sums[idx] if idx < len(precip_sums) else 0.0,
            "rainProb": rain_probs[idx] if idx < len(rain_probs) else 0,
            "et0Evapotranspiration": et0_vals[idx] if idx < len(et0_vals) else None,
        })

    result = {
        "available": True,
        "source": "OPEN_METEO",
        "status": "LIVE_DATA",
        "sourceStatus": "REAL_DATA",
        "sourceLabel": "Live Open-Meteo Data",
        "isCached": False,
        "isDemo": False,
        "current": {
            "temperature": current.get("temperature_2m"),
            "relativeHumidity": current.get("relative_humidity_2m"),
            "precipitation": current.get("precipitation"),
            "windSpeed": current.get("wind_speed_10m"),
            "weatherCode": current.get("weather_code"),
        },
        "temperature": current.get("temperature_2m"),
        "rainForecastMm": precip_sums[0] if precip_sums else 0.0,
        "rainProbability": rain_probs[0] if rain_probs else 0,
        "et0Evapotranspiration": et0_vals[0] if et0_vals else None,
        "forecast": forecast_days,
        "daily": daily,
        "fetchedAt": datetime.now(timezone.utc).isoformat(),
    }

    _WEATHER_CACHE[cache_key] = (now_ts, result)
    return result


def get_unified_farm_context(
    farm_id: Optional[str] = None,
    client_payload: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Assembles the complete unified farm context.
    Orchestrates:
    1. Central FarmState
    2. Weather (real Open-Meteo or client-passed or explicit UNAVAILABLE)
    3. Satellite (client-passed Sentinel-2 analysis or UNAVAILABLE)
    4. Irrigation (FAO-56 plan, respects NOT_PLANTED/HARVESTED)
    5. Fertilizer (Nutrient balance schedule, respects NOT_PLANTED/HARVESTED)
    6. Market (APMC mandi prices for the specific crop, respects NOT_PLANTED/HARVESTED)
    7. AI Advisor (Unified daily summary grounded strictly in real outputs)
    """
    payload = client_payload or {}

    # 1. Farm State Resolution
    base_state: FarmState = get_farm_state(farm_id)
    raw_dict = base_state.model_dump() if hasattr(base_state, "model_dump") else base_state.dict()
    if payload:
        # Check if farm-specific fields or overrides are in payload
        farm_overrides = payload.get("farm") if isinstance(payload.get("farm"), dict) else {}
        for k in [
            "crop_status", "cropStatus", "crop_name", "crop", "variety",
            "cropVariety", "sowing_date", "sowingDate", "growth_stage", "cropStage"
        ]:
            if k in payload:
                raw_dict[k] = payload[k]
        for k, v in farm_overrides.items():
            raw_dict[k] = v
        farm_state = build_normalized_farm_state(raw_dict)
    else:
        farm_state = base_state

    crop_name = farm_state.crop_name
    crop_variety = farm_state.variety
    crop_stage = farm_state.growth_stage
    crop_status = farm_state.crop_status.value if hasattr(farm_state.crop_status, "value") else str(farm_state.crop_status)

    # 2. Weather Context
    weather_data: Dict[str, Any]
    if payload.get("weather") and isinstance(payload["weather"], dict) and payload["weather"].get("available") is not False:
        weather_data = payload["weather"]
        if "available" not in weather_data:
            weather_data["available"] = True
    elif farm_state.coordinates:
        if isinstance(farm_state.coordinates, dict):
            lat = float(farm_state.coordinates.get("lat", 10.957))
            lng = float(farm_state.coordinates.get("lng", 78.082))
        elif isinstance(farm_state.coordinates, (list, tuple)) and len(farm_state.coordinates) >= 2:
            lat, lng = float(farm_state.coordinates[0]), float(farm_state.coordinates[1])
        else:
            lat, lng = 10.957, 78.082
        weather_data = fetch_open_meteo_weather(lat, lng)
    else:
        weather_data = {
            "available": False,
            "source": "OPEN_METEO",
            "status": "UNAVAILABLE",
            "sourceStatus": "UNAVAILABLE",
            "sourceLabel": "Weather data unavailable",
            "message": "Farm coordinates not specified for live weather.",
        }

    # 3. Satellite Context
    satellite_data: Dict[str, Any]
    if payload.get("satellite") and isinstance(payload["satellite"], dict):
        satellite_data = dict(payload["satellite"])
        sat_status = satellite_data.get("sourceStatus")
        if not sat_status:
            if satellite_data.get("isDemo") or satellite_data.get("demo"):
                sat_status = "DEMO_DATA"
            elif satellite_data.get("available") is False or satellite_data.get("status") == "error":
                sat_status = "UNAVAILABLE"
            else:
                sat_status = "REAL_DATA"
        satellite_data["sourceStatus"] = sat_status
        if sat_status == "REAL_DATA":
            satellite_data["sourceLabel"] = "Live Sentinel-2 Data"
        elif sat_status == "DEMO_DATA":
            satellite_data["sourceLabel"] = "Demo Satellite Data"
        else:
            satellite_data["sourceLabel"] = "Satellite data unavailable"

        # Ensure label matches crop status
        if crop_status == CropLifecycleStatus.NOT_PLANTED.value:
            if "interpretationLabel" in satellite_data:
                satellite_data["interpretationLabel"] = "Vegetation/Land Monitoring (No Crop Planted)"
            if "statusBadge" in satellite_data:
                satellite_data["statusBadge"] = "Land Monitored"
        elif crop_status == CropLifecycleStatus.HARVESTED.value:
            if "interpretationLabel" in satellite_data:
                satellite_data["interpretationLabel"] = "Post-Harvest Land Monitoring"
            if "statusBadge" in satellite_data:
                satellite_data["statusBadge"] = "Post-Harvest"
    else:
        # Check if satellite is available or return explicit unavailable
        satellite_data = {
            "available": False,
            "source": "SENTINEL_2_EARTH_ENGINE",
            "status": "UNAVAILABLE",
            "sourceStatus": "UNAVAILABLE",
            "sourceLabel": "Satellite data unavailable",
            "message": "Satellite vegetation index data not loaded for this cycle.",
        }

    # Extract NDWI and NDVI if present for agronomic models
    ndwi_value: Optional[float] = None
    if satellite_data.get("available") is not False:
        ndwi_value = satellite_data.get("ndwi") or (
            satellite_data.get("indices", {}).get("ndwi")
            if isinstance(satellite_data.get("indices"), dict)
            else None
        )

    # 4. Irrigation Decision Engine
    irrigation_data: Dict[str, Any]
    can_irrigate, irr_reason, irr_message = can_use_irrigation(farm_state)
    if not can_irrigate:
        irrigation_data = {
            "available": False,
            "status": crop_status,
            "reason": irr_reason or ("NO_ACTIVE_CROP" if crop_status == CropLifecycleStatus.NOT_PLANTED.value else "CROP_HARVESTED"),
            "message": irr_message or (
                "No crop is currently planted. Irrigation recommendation is unavailable."
                if crop_status == CropLifecycleStatus.NOT_PLANTED.value
                else "The crop has been harvested. Active irrigation recommendation is disabled."
            ),
            "recommendation": "UNAVAILABLE",
            "dataSources": ["FarmGen Central Farm State Guard"],
        }
    else:
        # Build payload for irrigation calculation
        irr_payload = {
            "crop": crop_name,
            "cropVariety": crop_variety,
            "cropStage": crop_stage,
            "areaAcres": farm_state.area_acres,
            "soilType": farm_state.soil_type,
            "irrigationMethod": farm_state.irrigation_method,
            "pumpFlowRateLph": farm_state.pump_flow_rate_lph,
            "cropStatus": crop_status,
            "ndwi": ndwi_value,
            "forecast": weather_data.get("forecast") or [],
            "demo": farm_state.is_demo,
        }
        irrigation_data = calculate_smart_irrigation_plan(irr_payload)

    # 5. Fertilizer Recommendation Engine
    fertilizer_data: Dict[str, Any]
    can_fertilize, fert_reason, fert_message = can_use_fertilizer(farm_state)
    if not can_fertilize:
        fertilizer_data = {
            "available": False,
            "status": crop_status,
            "reason": fert_reason or ("NO_ACTIVE_CROP" if crop_status == CropLifecycleStatus.NOT_PLANTED.value else "CROP_HARVESTED"),
            "message": fert_message or (
                "No crop is currently planted. Fertilizer planning paused."
                if crop_status == CropLifecycleStatus.NOT_PLANTED.value
                else "The crop has been harvested. Active fertilizer planning is disabled."
            ),
            "headline": "Fertilizer Planning Paused",
            "actionBadge": "Paused",
            "currentStageRecommendation": None,
            "fullCropSchedule": [],
            "warnings": [
                "No active crop planted. Chemical fertilizer planning paused."
                if crop_status == CropLifecycleStatus.NOT_PLANTED.value
                else "The crop has been harvested. In-season fertilizer planning disabled."
            ],
        }
    else:
        fert_payload = {
            "crop": crop_name,
            "variety": crop_variety,
            "cropStage": crop_stage,
            "cropAgeDays": farm_state.crop.crop_age_days if farm_state.crop else None,
            "areaAcres": farm_state.area_acres,
            "soilType": farm_state.soil_type,
            "irrigationMethod": farm_state.irrigation_method,
            "cropStatus": crop_status,
            "soilTest": farm_state.soil_test,
            "demo": farm_state.is_demo,
        }
        fertilizer_data = calculate_fertilizer_recommendation(fert_payload)

    # 6. Market Intelligence Engine
    market_data: Dict[str, Any]
    can_market, mkt_reason, mkt_message = can_use_market(farm_state)
    if not can_market:
        market_data = {
            "available": False,
            "status": mkt_reason or ("NO_ACTIVE_CROP" if crop_status == CropLifecycleStatus.NOT_PLANTED.value else "CROP_HARVESTED"),
            "reason": mkt_reason or ("NO_ACTIVE_CROP" if crop_status == CropLifecycleStatus.NOT_PLANTED.value else "CROP_HARVESTED"),
            "message": mkt_message or (
                "No crop is currently planted. Crop-specific market recommendation is unavailable."
                if crop_status == CropLifecycleStatus.NOT_PLANTED.value
                else "The crop has been harvested. Active market selling advice is paused."
            ),
            "dataStatus": "NO_DATA",
            "crop": "",
            "prices": [],
            "trend": None,
            "recommendation": None,
        }
    else:
        market_payload = {
            "crop": crop_name,
            "cropStatus": crop_status,
            "state": farm_state.state,
            "district": farm_state.district,
            "demo": farm_state.is_demo,
        }
        market_data = get_market_intelligence(market_payload)

    # Normalize market source status and label
    mkt_status = market_data.get("sourceStatus") or market_data.get("dataStatus")
    if not mkt_status:
        if market_data.get("isDemo") or market_data.get("demo") or market_data.get("dataSource") == "DEMO_DATA":
            mkt_status = "DEMO_DATA"
        elif market_data.get("available") is False or market_data.get("status") in ("error", "NO_DATA"):
            mkt_status = "UNAVAILABLE"
        else:
            mkt_status = "REAL_DATA"
    market_data["sourceStatus"] = mkt_status
    if mkt_status == "REAL_DATA":
        market_data["sourceLabel"] = "Live APMC Mandi Data"
    elif mkt_status == "DEMO_DATA":
        market_data["sourceLabel"] = "Demo Mandi Data"
    else:
        market_data["sourceLabel"] = "Market data unavailable"

    # 7. AI Farm Advisor Orchestration
    # Provide the unified factual state to generate daily briefing
    summary_input = {
        "farm": {
            "name": farm_state.farm_name,
            "farm_name": farm_state.farm_name,
            "crop": crop_name,
            "variety": crop_variety,
            "cropStage": crop_stage,
            "crop_status": crop_status,
            "cropStatus": crop_status,
            "areaAcres": farm_state.area_acres,
            "soilType": farm_state.soil_type,
            "irrigationMethod": farm_state.irrigation_method,
            "district": farm_state.district,
            "state": farm_state.state,
        },
        "weather": weather_data if weather_data.get("available") is not False else {},
        "satellite": satellite_data if satellite_data.get("available") is not False else {},
        "irrigation": irrigation_data,
        "fertilizer": fertilizer_data,
        "market": market_data,
    }
    ai_data = get_daily_summary(summary_input)
    ai_data["sourceStatus"] = "DETERMINISTIC_FALLBACK"
    ai_data["sourceLabel"] = "Deterministic Agronomic Rules"
    ai_data["aiStatus"] = "DETERMINISTIC_FALLBACK"

    # Assemble transparent dataSources manifest
    sat_status = satellite_data.get("sourceStatus", "UNAVAILABLE")
    weather_status = weather_data.get("sourceStatus", "REAL_DATA" if weather_data.get("available") else "UNAVAILABLE")
    if sat_status == "REAL_DATA" and weather_status == "REAL_DATA":
        overall_status = "REAL_DATA"
        overall_label = "Live Sentinel-2 & Weather"
    elif sat_status == "DEMO_DATA":
        overall_status = "HYBRID" if weather_status == "REAL_DATA" else "DEMO_DATA"
        overall_label = "Live Weather • Demo Satellite" if weather_status == "REAL_DATA" else "Demo Mode"
    elif sat_status == "UNAVAILABLE":
        overall_status = "HYBRID" if weather_status == "REAL_DATA" else "UNAVAILABLE"
        overall_label = "Live Weather • Satellite Offline" if weather_status == "REAL_DATA" else "Data Unavailable"
    else:
        overall_status = "HYBRID"
        overall_label = "Hybrid Data Sources"

    data_sources_manifest = {
        "overall": {
            "sourceStatus": overall_status,
            "sourceLabel": overall_label,
        },
        "satellite": {
            "sourceStatus": sat_status,
            "sourceLabel": satellite_data.get("sourceLabel", "Satellite data unavailable"),
        },
        "weather": {
            "sourceStatus": weather_status,
            "sourceLabel": weather_data.get("sourceLabel", "Live Open-Meteo Data" if weather_data.get("available") else "Weather data unavailable"),
            "isCached": weather_data.get("isCached", False),
        },
        "market": {
            "sourceStatus": market_data.get("sourceStatus", "DEMO_DATA" if market_data.get("isDemo") else "REAL_DATA"),
            "sourceLabel": market_data.get("sourceLabel", "Demo Mandi Data" if market_data.get("isDemo") else "Live APMC Mandi Data"),
        },
        "ai": {
            "sourceStatus": "DETERMINISTIC_FALLBACK",
            "sourceLabel": "Deterministic Agronomic Rules",
        },
        "farm": {
            "sourceStatus": "USER_PROVIDED",
            "sourceLabel": "User Farm Profile",
        },
        "irrigation": {
            "sourceStatus": "MODEL_DERIVED",
            "sourceLabel": "FAO-56 Irrigation Model",
        },
        "fertilizer": {
            "sourceStatus": "MODEL_DERIVED",
            "sourceLabel": "ICAR/TNAU Agronomic Engine",
        },
    }

    # Assembled Unified Response
    farm_dict = farm_state.model_dump() if hasattr(farm_state, "model_dump") else farm_state.dict()
    crop_dict = (
        farm_state.crop.model_dump()
        if farm_state.crop and hasattr(farm_state.crop, "model_dump")
        else (farm_state.crop.dict() if farm_state.crop else None)
    )

    unified_context = {
        "status": "success",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "farm": farm_dict,
        "farmer": get_farmer_profile(farm_state.farmer_id),
        "crop": crop_dict,
        "crop_status": crop_status,
        "weather": weather_data,
        "satellite": satellite_data,
        "irrigation": irrigation_data,
        "fertilizer": fertilizer_data,
        "market": market_data,
        "ai": ai_data,
        "dataSources": data_sources_manifest,
        "capabilities": {
            "irrigation_enabled": farm_state.irrigation_enabled,
            "fertilizer_enabled": farm_state.fertilizer_enabled,
            "crop_health_enabled": farm_state.crop_health_enabled,
            "market_enabled": farm_state.market_enabled,
        },
        "warnings": farm_state.warnings,
    }

    return unified_context
