import os
import re
import json
import logging
import urllib.request
import urllib.error
import socket
from typing import Dict, Any, List, Optional, Tuple

logger = logging.getLogger("farmgen.ai_advisor")

# Ensure IPv4 resolution for external APIs (prevents blackholed IPv6 delays in container)
_orig_getaddrinfo = socket.getaddrinfo

def _getaddrinfo_prefer_ipv4(host, port, family=0, type=0, proto=0, flags=0):
    if host and "googleapis.com" in str(host):
        return _orig_getaddrinfo(host, port, socket.AF_INET, type, proto, flags)
    return _orig_getaddrinfo(host, port, family, type, proto, flags)

socket.getaddrinfo = _getaddrinfo_prefer_ipv4

# Model configuration
DEFAULT_GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.8-flash")
FALLBACK_GEMINI_MODEL = "gemini-3.1-flash-lite"
GEMINI_API_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models"
GEMINI_TIMEOUT_SECONDS = float(os.getenv("GEMINI_TIMEOUT_SECONDS", "10.0"))


def check_ai_health() -> Dict[str, Any]:
    """
    Checks the configuration and availability of the AI Advisor service.
    Returns:
        Dict indicating status, provider, and whether GEMINI_API_KEY is configured.
    """
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        return {
            "status": "degraded",
            "provider": "Gemini",
            "configured": False,
            "reason": "GEMINI_API_KEY missing",
        }
    return {
        "status": "ok",
        "provider": "Gemini",
        "configured": True,
    }


def build_farmgen_context(
    farm: Optional[Dict[str, Any]] = None,
    weather: Optional[Dict[str, Any]] = None,
    satellite: Optional[Dict[str, Any]] = None,
    irrigation: Optional[Dict[str, Any]] = None,
    fertilizer: Optional[Dict[str, Any]] = None,
    market: Optional[Dict[str, Any]] = None,
) -> Tuple[str, List[str], bool]:
    """
    Builds a structured FarmGen context string using ONLY real data provided.
    Does NOT invent or fabricate any missing values.
    Returns:
        (context_text, data_sources_list, has_demo_data)
    """
    lines: List[str] = []
    data_sources: List[str] = []
    is_demo = False

    # 1. Farm Context
    if farm:
        data_sources.append("User-provided farm profile")
        crop_status_val = str(farm.get("crop_status") or farm.get("cropStatus") or "PLANTED").upper()
        crop = farm.get("crop") or ("None" if crop_status_val == "NOT_PLANTED" else "Not specified")
        variety = farm.get("variety") or farm.get("cropVariety") or ("N/A" if crop_status_val == "NOT_PLANTED" else "Standard variety")
        stage = farm.get("cropStage") or ("Land Preparation / Pre-sowing" if crop_status_val == "NOT_PLANTED" else "Not specified")
        area = farm.get("areaAcres") or farm.get("area") or "Not specified"
        soil = farm.get("soilType") or "Not specified"
        irrigation_method = farm.get("irrigationMethod") or farm.get("irrigationType") or "Not specified"
        location = farm.get("location") or farm.get("district") or "Not specified"

        lines.append("FARM PROFILE:")
        lines.append(f"- Crop Lifecycle Status: {crop_status_val}")
        if crop_status_val == "NOT_PLANTED":
            lines.append("- Crop: None (No active crop is currently planted)")
            lines.append("- State Constraint: Crop-specific irrigation, fertilizer, and crop health models are DISABLED.")
            lines.append("- Farmer Advisory Scope: Focus on pre-planting land preparation, tillage, organic matter incorporation, and soil testing.")
        elif crop_status_val == "HARVESTED":
            lines.append(f"- Crop: {crop} (Harvested)")
            lines.append("- State Constraint: In-season crop inputs are DISABLED.")
            lines.append("- Farmer Advisory Scope: Focus on post-harvest handling, residue incorporation, storage, and next season preparation.")
        else:
            lines.append(f"- Crop: {crop} ({variety})")
            lines.append(f"- Growth Stage: {stage}")
        lines.append(f"- Area: {area} acres" if area != "Not specified" else "- Area: Not specified")
        lines.append(f"- Soil Type: {soil}")
        lines.append(f"- Irrigation Method: {irrigation_method}")
        lines.append(f"- Location: {location}")
    else:
        lines.append("FARM PROFILE: Not provided.")

    # 2. Weather Context
    if weather:
        data_sources.append("Weather-derived (Open-Meteo)")
        temp = weather.get("temperature") or weather.get("tempMax")
        rain_prob = weather.get("rainProbability") or weather.get("rainProb")
        rain_mm = weather.get("rainForecastMm") or weather.get("precipitationSum")
        et0 = weather.get("et0Evapotranspiration") or weather.get("et0")
        cond = weather.get("condition") or "Clear"

        lines.append("\nWEATHER (OBSERVED & FORECAST):")
        if temp is not None:
            lines.append(f"- Temperature: {temp}°C")
        if rain_prob is not None:
            lines.append(f"- Rain probability: {rain_prob}%")
        if rain_mm is not None:
            lines.append(f"- Rain forecast: {rain_mm} mm")
        if et0 is not None:
            lines.append(f"- Reference Evapotranspiration (ET0): {et0} mm/day")
        if cond:
            lines.append(f"- General condition: {cond}")
    else:
        lines.append("\nWEATHER: Not provided.")

    # 3. Satellite Context
    if satellite:
        is_sat_demo = bool(satellite.get("isDemo") or satellite.get("demo"))
        if is_sat_demo:
            is_demo = True
            data_sources.append("Sentinel-2 satellite analysis (Demo)")
        else:
            data_sources.append("Sentinel-2 satellite analysis (Live Earth Engine)")

        ndvi = satellite.get("ndvi") or (satellite.get("indices", {}).get("ndvi") if isinstance(satellite.get("indices"), dict) else None)
        ndmi = satellite.get("ndmi") or satellite.get("ndwi") or (satellite.get("indices", {}).get("ndmi") if isinstance(satellite.get("indices"), dict) else None) or (satellite.get("indices", {}).get("ndwi") if isinstance(satellite.get("indices"), dict) else None)
        cloud = satellite.get("cloudCoverPercent") or satellite.get("cloudCover")
        date = satellite.get("observationDate") or satellite.get("acquisitionDate") or satellite.get("date")

        lines.append("\nSATELLITE VEGETATION OBSERVATION (Sentinel-2 Level-2A):")
        if is_sat_demo:
            lines.append("- STATUS: DEMO / SYNTHETIC DATA")
        if ndvi is not None:
            ndvi_val = ndvi.get("mean") if isinstance(ndvi, dict) else ndvi
            ndvi_str = f"{ndvi_val:.2f}" if isinstance(ndvi_val, (int, float)) else str(ndvi_val)
            lines.append(f"- NDVI (Vegetation Vigor Index): {ndvi_str}")
        if ndmi is not None:
            ndmi_val = ndmi.get("mean") if isinstance(ndmi, dict) else ndmi
            ndmi_str = f"{ndmi_val:.2f}" if isinstance(ndmi_val, (int, float)) else str(ndmi_val)
            lines.append(f"- NDMI (Canopy Moisture Index): {ndmi_str} (formula: (B8 - B11)/(B8 + B11), B8 NIR 10m & B11 SWIR-1 20m)")
            lines.append(f"- NDWI Alias: {ndmi_str} (retained for backward compatibility)")
        if cloud is not None:
            lines.append(f"- Scene Cloud Cover: {cloud}%")
        if date:
            lines.append(f"- Acquisition Date: {date}")
        lines.append(
            "- CRITICAL NDMI/NDWI SCIENTIFIC RULE: Sentinel-2 NDMI measures canopy leaf water absorption. "
            "It is NOT volumetric root-zone soil moisture percentage (e.g. NOT '60% soil moisture'). "
            "Do NOT make definitive diagnoses of crop disease or severe water stress without recommending ground verification."
        )
    else:
        lines.append("\nSATELLITE: Unavailable or not provided.")

    # 4. Irrigation Context
    if irrigation:
        data_sources.append("FarmGen irrigation model (FAO-56 Dual Kc)")
        rec = irrigation.get("recommendation") or irrigation.get("action")
        reason = irrigation.get("reason") or irrigation.get("primaryAction")
        etc = irrigation.get("etcCropWaterDemandMm") or irrigation.get("etc")
        rain_eff = irrigation.get("effectiveRainfallMm") or irrigation.get("effectiveRainfall")
        liters = irrigation.get("totalWaterLiters")
        pump_mins = irrigation.get("pumpDurationMinutes") or irrigation.get("pumpRuntimeMinutes")

        lines.append("\nIRRIGATION RECOMMENDATION (FarmGen Python Engine):")
        if rec:
            lines.append(f"- Engine Recommendation: {rec}")
        if reason:
            lines.append(f"- Agronomic Reason: {reason}")
        if etc is not None:
            lines.append(f"- Crop Water Demand (ETc): {etc} mm/day")
        if rain_eff is not None:
            lines.append(f"- Effective Rainfall: {rain_eff} mm")
        if liters is not None:
            lines.append(f"- Recommended Irrigation Depth/Volume: {liters:,} Liters")
        if pump_mins is not None:
            lines.append(f"- Estimated Drip Runtime: {pump_mins} minutes")
    else:
        lines.append("\nIRRIGATION: Not provided.")

    # 5. Fertilizer Context
    if fertilizer:
        data_sources.append("FarmGen fertilizer engine (ICAR/TNAU standard)")
        headline = fertilizer.get("headline")
        rec_stage = fertilizer.get("cropStage")
        summary_rec = fertilizer.get("recommendationSummary")
        soil_test_adj = fertilizer.get("isSoilTestAdjusted", False)
        warnings_list = fertilizer.get("warnings", [])

        lines.append("\nFERTILIZER RECOMMENDATION (FarmGen Python Engine):")
        if headline:
            lines.append(f"- Recommended Schedule: {headline}")
        if rec_stage:
            lines.append(f"- Stage: {rec_stage}")
        if summary_rec:
            lines.append(f"- Plan Summary: {summary_rec}")
        lines.append(
            f"- Soil Test Adjusted: {'Yes (Lab test values applied)' if soil_test_adj else 'No (Baseline regional agronomic profile used)'}"
        )
        if warnings_list:
            lines.append(f"- Agronomic Precautions: {'; '.join(warnings_list[:2])}")
    else:
        lines.append("\nFERTILIZER: Not provided.")

    # 6. Market Context
    if market:
        is_market_demo = bool(market.get("isDemo") or market.get("demo"))
        if is_market_demo:
            is_demo = True
            data_sources.append("Demo Mandi Data")
        else:
            data_sources.append("Official APMC Market Data (data.gov.in)")

        trend = market.get("trend") if isinstance(market.get("trend"), dict) else market
        rec_mkt = market.get("recommendation") if isinstance(market.get("recommendation"), dict) else {}
        comp = market.get("comparison") if isinstance(market.get("comparison"), dict) else {}

        modal_price = trend.get("currentModalPrice") or market.get("modalPrice") or market.get("currentPrice")
        trend_status = trend.get("trendStatus") or market.get("trendStatus")
        pct_change = trend.get("percentageChange") or market.get("percentageChange")
        selling_decision = rec_mkt.get("decision") or market.get("sellingDecision") or market.get("decision")
        best_market = comp.get("bestMarket")

        lines.append("\nMARKET INTELLIGENCE (APMC Wholesale Rates):")
        if modal_price is not None:
            lines.append(f"- Current Modal Price: ₹{modal_price:,.0f}/quintal")
        if trend_status:
            lines.append(f"- 7-Day Trend: {trend_status} ({'+' if (pct_change or 0) >= 0 else ''}{pct_change}%)")
        if selling_decision:
            lines.append(f"- Selling Signal: {selling_decision}")
        if best_market:
            lines.append(f"- Regional Top Realization Market: {best_market} Mandi")
    else:
        lines.append("\nMARKET: Not provided.")

    return "\n".join(lines), data_sources, is_demo


def generate_rule_based_fallback(
    question: str,
    farm: Optional[Dict[str, Any]] = None,
    weather: Optional[Dict[str, Any]] = None,
    satellite: Optional[Dict[str, Any]] = None,
    irrigation: Optional[Dict[str, Any]] = None,
    fertilizer: Optional[Dict[str, Any]] = None,
    market: Optional[Dict[str, Any]] = None,
    data_sources: Optional[List[str]] = None,
    is_demo: bool = False,
    reason_note: str = "AI Advisor is operating in rule-based fallback mode.",
) -> Dict[str, Any]:
    """
    Generates a deterministic, farmer-friendly explanation grounded strictly
    in existing FarmGen engine outputs when Gemini is unavailable or unconfigured.
    """
    q_lower = question.lower()
    crop_name = (farm.get("crop") if farm else None) or "your crop"
    sources = list(data_sources or [])

    key_factors: List[str] = []
    warnings: List[str] = []

    crop_status_val = str((farm.get("crop_status") if farm else None) or (farm.get("cropStatus") if farm else None) or "").upper()

    # Special handling for NOT_PLANTED state
    if crop_status_val == "NOT_PLANTED":
        if any(term in q_lower for term in ["irrigate", "irrigation", "water", "watering", "pump", "drip"]):
            return {
                "answer": (
                    "There is no active crop currently planted on your farm. In-season irrigation recommendations are unavailable. "
                    "Ensure your irrigation pumps, drip lines, and filtration units are serviced and flushed during land preparation."
                ),
                "summary": "No active crop planted. Crop irrigation recommendations are paused.",
                "keyFactors": ["No active crop in the field.", "Irrigation infrastructure should be serviced prior to planting."],
                "warnings": ["Active irrigation scheduling is paused until a crop is planted."],
                "dataSources": sources,
                "isFallback": True,
                "reasonNote": "Rule-based engine: No active crop planted.",
            }
        elif any(term in q_lower for term in ["fertilizer", "nutrient", "urea", "dap", "mop", "nitrogen", "npk"]):
            return {
                "answer": (
                    "There is no active crop currently planted on your farm. In-season chemical fertilizer schedules are paused. "
                    "We recommend conducting a soil laboratory test and applying well-decomposed farmyard manure (FYM) or compost during field preparation."
                ),
                "summary": "No active crop planted. Chemical fertilizer planning paused.",
                "keyFactors": ["Soil testing is recommended prior to sowing.", "Apply organic compost during land preparation."],
                "warnings": ["Do not apply soluble in-season chemical fertilizers to unplanted fields."],
                "dataSources": sources,
                "isFallback": True,
                "reasonNote": "Rule-based engine: No active crop planted.",
            }
        elif any(term in q_lower for term in ["health", "ndvi", "vigor", "vegetation"]):
            return {
                "answer": (
                    "There is no active crop currently planted on your farm. Sentinel-2 satellite observations currently reflect "
                    "bare soil surface and background vegetation rather than an active crop canopy."
                ),
                "summary": "No active crop planted. Satellite reflects soil surface and background cover.",
                "keyFactors": ["No crop canopy present.", "Satellite indices show background land cover."],
                "warnings": ["Crop health monitoring is inactive until sowing."],
                "dataSources": sources,
                "isFallback": True,
                "reasonNote": "Rule-based engine: No active crop planted.",
            }
        elif any(term in q_lower for term in ["market", "price", "sell", "mandi"]):
            return {
                "answer": (
                    "There is no active crop currently planted on your farm. Select or sow a crop in your farm profile to view "
                    "crop-specific APMC mandi price trends and selling decisions."
                ),
                "summary": "No active crop planted. Crop-specific market intelligence paused.",
                "keyFactors": ["No crop selected for market tracking."],
                "warnings": [],
                "dataSources": sources,
                "isFallback": True,
                "reasonNote": "Rule-based engine: No active crop planted.",
            }

    # Special handling for HARVESTED state
    if crop_status_val == "HARVESTED":
        if any(term in q_lower for term in ["irrigate", "irrigation", "water", "watering", "pump"]):
            return {
                "answer": (
                    f"The previous {crop_name} crop has been harvested. Active in-season irrigation recommendations are paused. "
                    "Focus on system flushing and soil moisture management for the next crop cycle."
                ),
                "summary": "Crop has been harvested. In-season irrigation recommendation is paused.",
                "keyFactors": ["Harvest completed.", "Irrigation network maintenance recommended."],
                "warnings": [],
                "dataSources": sources,
                "isFallback": True,
                "reasonNote": "Rule-based engine: Crop harvested.",
            }
        elif any(term in q_lower for term in ["fertilizer", "nutrient", "urea", "dap"]):
            return {
                "answer": (
                    f"The previous {crop_name} crop has been harvested. In-season fertilizer applications are disabled to prevent "
                    "nutrient leaching. Focus on incorporating crop residue and preparing the soil for the next crop."
                ),
                "summary": "Crop has been harvested. In-season fertilizer applications disabled.",
                "keyFactors": ["Harvest completed.", "Residue incorporation recommended."],
                "warnings": ["Avoid chemical fertilizer applications on harvested fields."],
                "dataSources": sources,
                "isFallback": True,
                "reasonNote": "Rule-based engine: Crop harvested.",
            }

    is_tamil = any("\u0B80" <= c <= "\u0BFF" for c in question)
    is_hindi = any("\u0900" <= c <= "\u097F" for c in question)

    # 1. NDMI, NDWI, and Soil Moisture Questions
    if any(term in q_lower for term in ["soil moisture", "moisture percentage", "volumetric soil", "soil water percentage", "மண் ஈரப்பதம்", "मृदा नमी", "मिट्टी की नमी"]):
        if is_tamil:
            answer = (
                "பார்ம்ஜெனில் தற்போது செயற்கைக்கோள் தரவிலிருந்து அளவீடு செய்யப்பட்ட மண் ஈரப்பத சதவீதம் இல்லை. "
                "சென்டினல்-2 NDMI (கனோபி நீர் நிலை காட்டி) பயிர் இலைகளின் ஈரப்பதத்தை அளவிட பயன்படுகிறது. "
                "மண்ணின் உண்மையான ஈரப்பதத்தை அறிய வயல் சென்சார் அல்லது நேரடி பரிசோதனை தேவை."
            )
            summary = "செயற்கைக்கோள் NDMI பயிர் இலைகளின் ஈரப்பதத்தைக் குறிக்கிறது, நேரடி மண் ஈரப்பதம் அல்ல."
        elif is_hindi:
            answer = (
                "फार्मजेन में वर्तमान में उपग्रह डेटा से प्रत्यक्ष मृदा नमी प्रतिशत उपलब्ध नहीं है। "
                "सेंटिनल-2 NDMI का उपयोग पौधों की कैनोपी जल स्थिति के संकेतक के रूप में किया जा रहा है। "
                "सटीक मिट्टी की नमी के लिए फील्ड सेंसर या प्रत्यक्ष जांच आवश्यक है।"
            )
            summary = "उपग्रह NDMI पौधों की पत्तियों की नमी दर्शाता है, प्रत्यक्ष मृदा नमी प्रतिशत नहीं।"
        else:
            answer = (
                "FarmGen currently does not have a calibrated soil-moisture percentage from the satellite data. "
                "Sentinel-2 NDMI (with backward-compatible NDWI alias) is being used as a canopy water-status indicator. "
                "A field soil-moisture sensor or calibrated model would be needed for volumetric soil moisture."
            )
            summary = "Satellite NDWI/NDMI indicates vegetative canopy water status, not calibrated soil moisture percentage."
        key_factors = [
            "NDMI is derived from Sentinel-2 optical bands (B8 NIR 10m and B11 SWIR-1 20m).",
            "Direct volumetric soil moisture requires field TDR/capacitance probes or physical sampling.",
        ]
        warnings.append("Do not interpret satellite canopy water index as direct root-zone soil moisture percentage.")

    elif any(term in q_lower for term in ["ndmi", "ndwi", "canopy moisture", "ஈரப்பத குறியீடு", "नमी सूचकांक"]):
        ndmi_val = None
        if satellite:
            ndmi_val = satellite.get("ndmi") or satellite.get("ndwi") or (satellite.get("indices", {}).get("ndmi") if isinstance(satellite.get("indices"), dict) else None) or (satellite.get("indices", {}).get("ndwi") if isinstance(satellite.get("indices"), dict) else None)
            if isinstance(ndmi_val, dict):
                ndmi_val = ndmi_val.get("mean")
        val_str = f" ({ndmi_val:.2f})" if isinstance(ndmi_val, (int, float)) else ""
        if is_tamil:
            answer = (
                f"NDMI (இயல்பாக்கப்பட்ட வேறுபாடு ஈரப்பதக் குறியீடு){val_str} என்பது சென்டினல்-2 செயற்கைக்கோள் மூலம் "
                f"பயிர் இலைகளின் நீர் உள்ளடக்கத்தை அளவிடும் குறியீடாகும் (சூத்திரம்: (B8 - B11) / (B8 + B11)). "
                f"நேர்மறை மதிப்புகள் நல்ல ஈரப்பதத்தையும், குறைந்த மதிப்புகள் நீர் பற்றாக்குறையையும் குறிக்கின்றன. "
                f"இது பயிர் இலையின் ஈரப்பதம் மட்டுமே; நேரடி மண் ஈரப்பதம் அல்ல."
            )
            summary = "NDMI செயற்கைக்கோள் மூலம் பயிர் இலையின் ஈரப்பதத்தை அளவிடுகிறது."
        elif is_hindi:
            answer = (
                f"NDMI (सामान्यीकृत अंतर नमी सूचकांक){val_str} सेंटिनल-2 उपग्रह से प्राप्त सूचकांक है जो "
                f"पौधों की पत्तियों में जल की मात्रा को दर्शाता है (सूत्र: (B8 - B11) / (B8 + B11))। "
                f"सकारात्मक मान पर्याप्त नमी का संकेत देते हैं। यह प्रत्यक्ष मिट्टी की नमी नहीं है।"
            )
            summary = "NDMI उपग्रह द्वारा पौधों की पत्तियों की नमी का मापन करता है।"
        else:
            answer = (
                f"NDMI (Normalized Difference Moisture Index){val_str} is a satellite-derived indicator that reflects "
                f"the moisture content and water thickness of the plant canopy, calculated as (B8 - B11) / (B8 + B11) "
                f"using Sentinel-2 B8 (NIR 10m) and B11 (SWIR-1 20m). Positive values indicate adequate hydration in the vegetative canopy, "
                f"while declining values signal potential water stress. FarmGen maintains NDWI as a backward-compatible alias. "
                f"Note that NDMI reflects leaf and canopy water status, not volumetric soil moisture percentage."
            )
            summary = "NDMI measures vegetative canopy water status from satellite optical imagery."
        key_factors = [
            "Formula: (B8 - B11) / (B8 + B11) using Sentinel-2 B8 (NIR 10m) and B11 (SWIR-1 20m).",
            "Reflects canopy leaf hydration rather than physical soil moisture.",
        ]

    # 2. Irrigation Questions
    elif any(term in q_lower for term in ["irrigate", "irrigation", "water", "watering", "pump", "drip"]):
        rec = (irrigation.get("recommendation") if irrigation else None) or "MONITOR"
        irr_reason = (irrigation.get("reason") if irrigation else None) or "Weather forecast and canopy indices are being monitored."
        rain_mm = (weather.get("rainForecastMm") or weather.get("precipitationSum")) if weather else None
        rain_prob = (weather.get("rainProbability") or weather.get("rainProb")) if weather else None

        if rec == "MONITOR":
            answer = (
                f"FarmGen recommends to MONITOR irrigation today because {irr_reason.lower() if irr_reason else 'recent conditions suggest holding'}. "
                f"Forecast rainfall may contribute water, and the current canopy water indicator does not show significant stress. "
                f"Check field soil conditions physically after expected rainfall before turning on irrigation."
            )
            summary = "FarmGen recommends holding irrigation and monitoring rainfall."
            if rain_prob:
                key_factors.append(f"Rainfall probability is {rain_prob}%.")
            if rain_mm:
                key_factors.append(f"Forecast precipitation is {rain_mm} mm.")
            key_factors.append("Current canopy hydration does not indicate critical water deficit.")
            warnings.append("Avoid over-irrigating before rain events to prevent nutrient leaching and root suffocation.")
        elif rec == "IRRIGATE":
            liters = irrigation.get("totalWaterLiters") if irrigation else None
            runtime = irrigation.get("pumpDurationMinutes") if irrigation else None
            vol_text = f" of approximately {liters:,} Liters" if liters else ""
            run_text = f" (estimated run time: {runtime} minutes)" if runtime else ""
            answer = (
                f"FarmGen recommends proceeding with scheduled irrigation{vol_text}{run_text}. "
                f"{irr_reason} Regular drip scheduling at the current growth stage prevents moisture stress."
            )
            summary = "FarmGen recommends proceeding with calculated irrigation."
            if liters:
                key_factors.append(f"Recommended volume: {liters:,} Liters.")
            if runtime:
                key_factors.append(f"Drip runtime estimate: {runtime} minutes.")
            key_factors.append("Crop evapotranspiration demand exceeds effective rainfall.")
        else:
            answer = (
                f"FarmGen currently advises to {rec.lower()} irrigation for {crop_name}. "
                f"{irr_reason}"
            )
            summary = f"Irrigation status: {rec}."
            key_factors.append(irr_reason)

    # 3. Fertilizer Questions
    elif any(term in q_lower for term in ["fertilizer", "fertilize", "urea", "dap", "potash", "nutrient", "dose"]):
        headline = (fertilizer.get("headline") if fertilizer else None) or "Standard Agronomic Nutrient Schedule"
        stage = (fertilizer.get("cropStage") if fertilizer else None) or (farm.get("cropStage") if farm else "current stage")
        is_soil_adj = fertilizer.get("isSoilTestAdjusted", False) if fertilizer else False
        plan_summary = fertilizer.get("recommendationSummary") if fertilizer else ""

        soil_note = (
            "This schedule is customized using your lab soil test results."
            if is_soil_adj
            else "No recent laboratory soil test was provided, so FarmGen is applying the baseline ICAR/TNAU regional agronomic profile."
        )

        answer = (
            f"For {crop_name} at the {stage} stage, FarmGen recommends: {headline}. "
            f"{plan_summary} {soil_note} "
            f"Always apply fertilizers when soil has adequate moisture, preferably through fertigation or localized root-zone placement."
        )
        summary = f"Fertilizer advisory for {crop_name}: {headline}."
        key_factors.append(f"Targeted for {stage} stage nutrient uptake requirements.")
        key_factors.append(soil_note)
        warnings.append("Do not apply dry synthetic fertilizers on dry soil or under imminent heavy downpours.")

    # 4. Market / Selling Questions
    elif any(term in q_lower for term in ["sell", "price", "market", "mandi", "rate", "cost"]):
        trend = market.get("trend") if market and isinstance(market.get("trend"), dict) else (market or {})
        rec_mkt = market.get("recommendation") if market and isinstance(market.get("recommendation"), dict) else {}
        decision = rec_mkt.get("decision") or market.get("sellingDecision") or "MONITOR"
        price = trend.get("currentModalPrice") or market.get("modalPrice")
        pct = trend.get("percentageChange")
        best_mkt = market.get("comparison", {}).get("bestMarket") if market and isinstance(market.get("comparison"), dict) else None

        price_text = f"Current modal price is ₹{price:,.0f}/quintal" if price else "Current APMC mandi prices are being analyzed"
        trend_text = f" (7-day trend: {'+' if (pct or 0) >= 0 else ''}{pct}%)" if pct is not None else ""

        if decision == "HOLD":
            answer = (
                f"{price_text}{trend_text}. FarmGen currently suggests a HOLD posture if crop quality and storage life permit, "
                f"as upward price momentum is currently detected in reported wholesale arrivals."
            )
            summary = "FarmGen recommends holding harvest marketing while prices exhibit upward momentum."
        elif decision == "SELL_NOW":
            answer = (
                f"{price_text}{trend_text}. FarmGen suggests marketing harvest-ready produce promptly to secure current price realizations "
                f"and protect against downward price pressure."
            )
            summary = "FarmGen suggests marketing harvest-ready produce now."
        else:
            answer = (
                f"{price_text}{trend_text}. FarmGen recommends monitoring local APMC mandi arrivals. "
                f"Prices are currently consolidating. Verify actual buyer quotes and net transport expenses before dispatch."
            )
            summary = "FarmGen recommends monitoring mandi prices closely."

        if price:
            key_factors.append(f"Reported APMC modal rate: ₹{price:,.0f}/quintal.")
        if best_mkt:
            key_factors.append(f"Nearby top price center: {best_mkt} Mandi.")
        warnings.append("FarmGen provides market decision support strictly as an aid; prices and demand fluctuate daily.")

    # 5. Crop Health / NDVI Questions
    elif any(term in q_lower for term in ["health", "ndvi", "vigor", "condition", "crop healthy"]):
        ndvi_val = None
        if satellite:
            ndvi_val = satellite.get("ndvi") or (satellite.get("indices", {}).get("ndvi") if isinstance(satellite.get("indices"), dict) else None)
        ndvi_str = f"with an NDVI of {ndvi_val:.2f}" if isinstance(ndvi_val, float) else ""
        sat_status = "stable"
        if isinstance(ndvi_val, float):
            sat_status = "robust" if ndvi_val >= 0.65 else ("moderate" if ndvi_val >= 0.45 else "low")

        answer = (
            f"Based on Sentinel-2 satellite observation {ndvi_str}, vegetative vigor for {crop_name} is currently {sat_status}. "
            f"NDVI reflects active chlorophyll density and canopy biomass. "
            f"Regular crop scouting is recommended to ensure no localized pest or fungal issues are masked by average canopy vigor."
        )
        summary = f"Crop vegetative vigor is currently {sat_status}."
        if ndvi_val:
            key_factors.append(f"Sentinel-2 NDVI reading: {ndvi_val:.2f}.")
        key_factors.append("Canopy chlorophyll reflectance indicates steady vegetative growth.")

    # 6. General Farm Condition
    else:
        answer = (
            f"Here is your FarmGen farm overview for {crop_name}: "
            f"Irrigation engine recommendation is {irrigation.get('recommendation', 'MONITOR') if irrigation else 'MONITOR'}, "
            f"vegetation indices are within normal operational limits, and weather forecasts are being tracked for rainfall. "
            f"Feel free to ask specific questions regarding irrigation, fertilizer schedules, NDVI/NDWI, or market prices."
        )
        summary = f"Overall farm condition for {crop_name} is operating within normal parameters."
        key_factors.append("Integrated synthesis across weather, satellite, and agronomic engines.")

    # Agronomic warnings are preserved; technical system fallback reasons are kept internal
    return {
        "status": "ok",
        "answer": answer,
        "summary": summary,
        "keyFactors": key_factors,
        "dataSources": sources,
        "warnings": warnings,
        "isDemo": is_demo,
        "aiStatus": "FALLBACK",
        "reasonNote": reason_note,
    }


def call_gemini_generate_content(prompt: str, api_key: str, model_name: str = DEFAULT_GEMINI_MODEL) -> str:
    """
    Directly calls the Gemini API via standard library urllib with IPv4 preference and strict timeout.
    Automatically fails over to FALLBACK_GEMINI_MODEL (gemini-3.1-flash-lite) if the primary model
    encounters a 503 high demand spike, 429 rate limit, or timeout.
    Never logs the API key.
    """
    candidate_models = [model_name]
    if FALLBACK_GEMINI_MODEL not in candidate_models:
        candidate_models.append(FALLBACK_GEMINI_MODEL)

    last_error: Optional[Exception] = None

    for candidate_model in candidate_models:
        url = f"{GEMINI_API_BASE_URL}/{candidate_model}:generateContent?key={api_key}"
        payload = {
            "contents": [
                {
                    "parts": [
                        {"text": prompt}
                    ]
                }
            ],
            "generationConfig": {
                "temperature": 0.2,
                "topP": 0.9,
                "maxOutputTokens": 1024,
                "responseMimeType": "application/json",
            },
        }

        req_data = json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(
            url,
            data=req_data,
            headers={"Content-Type": "application/json"},
            method="POST",
        )

        try:
            cur_timeout = min(GEMINI_TIMEOUT_SECONDS, 4.0) if candidate_model != candidate_models[-1] else GEMINI_TIMEOUT_SECONDS
            with urllib.request.urlopen(req, timeout=cur_timeout) as response:
                if response.status != 200:
                    raise urllib.error.HTTPError(
                        url, response.status, f"HTTP Error {response.status}", response.headers, None
                    )
                raw_body = response.read().decode("utf-8")
                parsed = json.loads(raw_body)
                candidates = parsed.get("candidates", [])
                if not candidates:
                    raise ValueError(f"Empty candidate list returned by {candidate_model}")
                parts = candidates[0].get("content", {}).get("parts", [])
                if not parts:
                    raise ValueError(f"No content parts in {candidate_model} response")
                return parts[0].get("text", "")
        except urllib.error.HTTPError as e:
            last_error = e
            # If 503 (high demand) or 429 (rate limit) or 404 (unavailable), try the next candidate model
            if e.code in (503, 429, 404, 500) and candidate_model != candidate_models[-1]:
                logger.warning(
                    "Gemini model %s returned HTTP %s. Falling back to %s.",
                    candidate_model,
                    e.code,
                    candidate_models[-1],
                )
                continue
            raise
        except (socket.timeout, TimeoutError) as e:
            last_error = e
            if candidate_model != candidate_models[-1]:
                logger.warning(
                    "Gemini model %s timed out. Falling back to %s.",
                    candidate_model,
                    candidate_models[-1],
                )
                continue
            raise
        except Exception as e:
            last_error = e
            if candidate_model != candidate_models[-1]:
                logger.warning(
                    "Gemini model %s error (%s). Falling back to %s.",
                    candidate_model,
                    e,
                    candidate_models[-1],
                )
                continue
            raise

    if last_error:
        raise last_error
    raise RuntimeError("Failed to generate content from Gemini API")


def parse_gemini_json_response(raw_text: str) -> Optional[Dict[str, Any]]:
    """
    Parses and sanitizes the JSON response returned by Gemini.
    Removes markdown code fences if present.
    """
    cleaned = raw_text.strip()
    if cleaned.startswith("```json"):
        cleaned = cleaned[7:]
    elif cleaned.startswith("```"):
        cleaned = cleaned[3:]
    if cleaned.endswith("```"):
        cleaned = cleaned[:-3]
    cleaned = cleaned.strip()

    try:
        data = json.loads(cleaned)
        if isinstance(data, dict):
            return data
    except Exception:
        pass
    return None


def get_ai_advisory(payload: Dict[str, Any]) -> Dict[str, Any]:
    """
    Main entry point for AI Farm Advisor question answering.
    Synthesizes context, calls Gemini with strict safety prompts,
    and falls back deterministically to FarmGen engines if Gemini is unavailable.
    """
    raw_question = payload.get("question")
    if raw_question is None or not str(raw_question).strip():
        return {
            "status": "INVALID_QUESTION",
            "answer": "Please provide a question about your farm, irrigation, fertilizer, crop health, or market prices.",
            "summary": "Question cannot be empty.",
            "keyFactors": [],
            "dataSources": [],
            "warnings": ["Empty query received."],
            "isDemo": False,
            "aiStatus": "FALLBACK",
        }

    question = str(raw_question).strip()
    farm = payload.get("farm")
    weather = payload.get("weather")
    satellite = payload.get("satellite")
    irrigation = payload.get("irrigation")
    fertilizer = payload.get("fertilizer")
    market = payload.get("market")

    # 1. Build FarmGen structured context
    context_text, data_sources, is_demo = build_farmgen_context(
        farm=farm,
        weather=weather,
        satellite=satellite,
        irrigation=irrigation,
        fertilizer=fertilizer,
        market=market,
    )

    # 2. Check API key
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        logger.warning("GEMINI_API_KEY is missing. Using deterministic rule-based fallback.")
        fallback = generate_rule_based_fallback(
            question=question,
            farm=farm,
            weather=weather,
            satellite=satellite,
            irrigation=irrigation,
            fertilizer=fertilizer,
            market=market,
            data_sources=data_sources,
            is_demo=is_demo,
            reason_note="GEMINI_API_KEY is not configured in the Python backend. Providing deterministic FarmGen advisory.",
        )
        fallback["status"] = "API_KEY_MISSING"
        fallback["aiStatus"] = "API_KEY_MISSING"
        return fallback

    # 3. Construct System & Context Prompt with Strict Agricultural Guardrails
    system_prompt = (
        "You are the FarmGen AI Farm Advisor, a friendly, practical, and highly knowledgeable agricultural "
        "decision-support assistant for farmers.\n\n"
        "STRICT SAFETY & DATA FIDELITY RULES:\n"
        "1. You are explaining existing FarmGen decision-support outputs. Do NOT invent new measurements, weather, "
        "soil moisture percentages, NDVI/NDMI values, market prices, fertilizer doses, or irrigation volumes.\n"
        "2. All numerical facts MUST come directly from the FarmGen context provided below. If information is missing, "
        "clearly state that it is unavailable.\n"
        "3. CRITICAL NDMI & CANOPY WATER SAFETY: Sentinel-2 NDMI (Normalized Difference Moisture Index, calculated from "
        "B8 NIR 10m and B11 SWIR-1 20m; formula (B8 - B11)/(B8 + B11)) is a satellite canopy leaf hydration indicator. "
        "It is NOT volumetric soil moisture percentage (do NOT claim '60% soil moisture' or similar). "
        "If asked about soil moisture percentage, explain that FarmGen does not have calibrated volumetric soil moisture "
        "from satellite data; Sentinel-2 NDMI is used as a canopy water-status indicator, and a field soil sensor or calibrated "
        "model is needed for volumetric root-zone soil moisture.\n"
        "4. AVOID DEFINITIVE DIAGNOSES: Satellite reflectance variations alone do not prove fungal disease or root rot. "
        "Always recommend in-field visual scouting and soil inspection before taking chemical action.\n"
        "5. IRRIGATION INTEGRITY: Never contradict FarmGen's deterministic recommendation. If FarmGen says MONITOR, explain why "
        "and do NOT tell the farmer to irrigate immediately. If FarmGen says IRRIGATE, do not change the calculated water volume.\n"
        "6. FERTILIZER INTEGRITY: Respect the calculated fertilizer schedule. If no soil test is provided, state that the recommendation "
        "uses the baseline regional agronomic profile.\n"
        "7. MARKET INTEGRITY: Do not promise guaranteed profits or guarantee that prices will increase tomorrow. Use prudent decision language.\n"
        "8. DATA TRANSPARENCY: If satellite or weather data is marked as DEMO, SYNTHETIC, or UNVERIFIED, explicitly inform the farmer.\n"
        "9. MULTILINGUAL RESPONSE RULE: Respond in the same language as the farmer's question. If asked in Tamil (தமிழ்), reply in fluent, natural Tamil. If asked in Hindi (हिन्दी), reply in fluent, natural Hindi. If asked in English, reply in English.\n"
        "10. INFORMATIONAL ONLY: FarmGen AI Advisor is an informational decision-support aid. The farmer remains responsible for all field operations.\n\n"
        "RESPONSE FORMAT:\n"
        "You must respond ONLY with a valid JSON object adhering to this structure:\n"
        "{\n"
        '  "answer": "Clear, friendly, farmer-focused explanation in 2-4 sentences.",\n'
        '  "summary": "One-sentence takeaway.",\n'
        '  "keyFactors": ["Factor 1 from context", "Factor 2 from context"],\n'
        '  "warnings": ["Relevant precaution or disclaimer if applicable"]\n'
        "}\n\n"
        f"FARMGEN CONTEXT DATA:\n{context_text}\n\n"
        f"FARMER'S QUESTION:\n\"{question}\"\n"
    )

    # 4. Attempt Gemini Call with Error Handling & Fallback
    try:
        raw_response = call_gemini_generate_content(system_prompt, api_key)
        parsed = parse_gemini_json_response(raw_response)

        if not parsed or not parsed.get("answer"):
            logger.warning("Gemini returned invalid or empty JSON. Falling back to rule-based engine.")
            return generate_rule_based_fallback(
                question=question,
                farm=farm,
                weather=weather,
                satellite=satellite,
                irrigation=irrigation,
                fertilizer=fertilizer,
                market=market,
                data_sources=data_sources,
                is_demo=is_demo,
                reason_note="AI response formatting exception. Deterministic fallback provided.",
            )

        resp_sources = list(data_sources)
        if "AI Explanation (Gemini)" not in resp_sources:
            resp_sources.append("AI Explanation (Gemini)")

        # Additional safety check for NDMI / NDWI / soil moisture in Gemini response
        answer_text = str(parsed.get("answer", ""))
        q_lower = question.lower()
        if ("soil moisture" in q_lower or "மண் ஈரப்பதம்" in question or "मृदा नमी" in question) and ("%" in answer_text or "percent" in answer_text):
            # Enforce the strict NDMI mandate if Gemini slipped an invented percentage
            if not any(phrase in answer_text.lower() for phrase in ["calibrated", "field sensor", "canopy water"]):
                answer_text = (
                    "FarmGen currently does not have a calibrated soil-moisture percentage from the satellite data. "
                    "Sentinel-2 NDMI is being used as a canopy water-status indicator. "
                    "A field soil-moisture sensor or calibrated model would be needed for volumetric soil moisture."
                )

        return {
            "status": "ok",
            "answer": answer_text,
            "summary": str(parsed.get("summary", "FarmGen Advisory grounded in current field data.")),
            "keyFactors": list(parsed.get("keyFactors", [])),
            "dataSources": resp_sources,
            "warnings": list(parsed.get("warnings", [])),
            "isDemo": is_demo,
            "aiStatus": "LIVE",
        }

    except (socket.timeout, TimeoutError):
        logger.warning("Gemini API call timed out after %s seconds. Using fallback.", GEMINI_TIMEOUT_SECONDS)
        return generate_rule_based_fallback(
            question=question,
            farm=farm,
            weather=weather,
            satellite=satellite,
            irrigation=irrigation,
            fertilizer=fertilizer,
            market=market,
            data_sources=data_sources,
            is_demo=is_demo,
            reason_note="Gemini request timed out. FarmGen deterministic recommendation provided.",
        )
    except urllib.error.HTTPError as e:
        logger.warning("Gemini HTTP Error %s: %s. Using fallback.", e.code, e.reason)
        return generate_rule_based_fallback(
            question=question,
            farm=farm,
            weather=weather,
            satellite=satellite,
            irrigation=irrigation,
            fertilizer=fertilizer,
            market=market,
            data_sources=data_sources,
            is_demo=is_demo,
            reason_note=f"Gemini API returned error {e.code}. FarmGen deterministic recommendation provided.",
        )
    except Exception as e:
        err_msg = str(e)
        if "timed out" in err_msg.lower():
            logger.warning("Gemini API call timed out (%s). Using fallback.", err_msg)
            reason_note = "Gemini request timed out. FarmGen deterministic recommendation provided."
        else:
            logger.warning("Notice in AI Advisor (%s). Using fallback.", err_msg)
            reason_note = "AI Advisor is temporarily unavailable. FarmGen deterministic recommendation provided."
        return generate_rule_based_fallback(
            question=question,
            farm=farm,
            weather=weather,
            satellite=satellite,
            irrigation=irrigation,
            fertilizer=fertilizer,
            market=market,
            data_sources=data_sources,
            is_demo=is_demo,
            reason_note=reason_note,
        )


def get_daily_summary(payload: Dict[str, Any]) -> Dict[str, Any]:
    """
    Generates a structured daily farm summary covering crop, water, weather,
    market, and required scientific disclaimers.
    Strictly adapts to FarmState lifecycle status: NOT_PLANTED, HARVESTED, or PLANTED.
    """
    farm = payload.get("farm") or {}
    weather = payload.get("weather") or {}
    satellite = payload.get("satellite") or {}
    irrigation = payload.get("irrigation") or {}
    fertilizer = payload.get("fertilizer") or {}
    market = payload.get("market") or {}

    farm_status_enum = str(farm.get("crop_status") or farm.get("cropStatus") or "").upper()
    crop_name = farm.get("crop") or "Crop"
    stage = farm.get("cropStage") or "Active vegetative"

    # Weather status
    temp = weather.get("temperature") or weather.get("tempMax")
    cond = weather.get("condition") or "Clear"
    rain_mm = weather.get("rainForecastMm") or weather.get("precipitationSum")
    rain_prob = weather.get("rainProbability") or weather.get("rainProb")
    temp_str = f"around {temp}°C" if temp is not None else "normal seasonal range"
    if rain_prob and rain_prob > 30:
        weather_status = f"Temperatures {temp_str} with {rain_prob}% rain probability within the forecast window."
    else:
        weather_status = f"Conditions are {cond.lower()} with temperatures {temp_str}."

    if farm_status_enum == "NOT_PLANTED" or (farm.get("crop") is not None and not str(farm.get("crop")).strip() and farm_status_enum != "PLANTED"):
        crop_status_desc = "No crop currently planted. Field is in pre-planting preparation."
        water_status = "In-season crop irrigation is paused. Service pump and irrigation lines during land preparation."
        market_status = "Crop-specific mandi intelligence paused. Select a crop to view prices."
        summary_text = (
            f"TODAY'S FARM SUMMARY (PRE-PLANTING / FALLOW)\n\n"
            f"Field Status:\n{crop_status_desc}\n\n"
            f"Irrigation:\n{water_status}\n\n"
            f"Weather:\n{weather_status}\n\n"
            f"Market:\n{market_status}\n\n"
            f"Note:\nField has no active crop. Prepare land, conduct soil tests, and ensure organic manuring."
        )
        return {
            "status": "ok",
            "summary": summary_text,
            "cropStatus": crop_status_desc,
            "waterStatus": water_status,
            "weatherStatus": weather_status,
            "marketStatus": market_status,
            "safetyNote": "Satellite NDWI is a canopy water-status indicator and is not direct soil moisture.",
            "dataSources": ["FarmGen Central Farm State", "Open-Meteo Weather"],
            "isDemo": False,
        }

    if farm_status_enum == "HARVESTED":
        crop_status_desc = f"The previous {crop_name} crop has been harvested. Field is in post-harvest phase."
        water_status = "In-season crop irrigation is paused. Flush system and conserve soil moisture."
        market_status = "Active crop selling recommendations paused. Historical APMC mandi trends archived."
        summary_text = (
            f"TODAY'S FARM SUMMARY (POST-HARVEST)\n\n"
            f"Field Status:\n{crop_status_desc}\n\n"
            f"Irrigation:\n{water_status}\n\n"
            f"Weather:\n{weather_status}\n\n"
            f"Market:\n{market_status}\n\n"
            f"Note:\nCrop has been harvested. In-season chemical fertilizer and irrigation recommendations are disabled."
        )
        return {
            "status": "ok",
            "summary": summary_text,
            "cropStatus": crop_status_desc,
            "waterStatus": water_status,
            "weatherStatus": weather_status,
            "marketStatus": market_status,
            "safetyNote": "Satellite NDWI is a canopy water-status indicator and is not direct soil moisture.",
            "dataSources": ["FarmGen Central Farm State", "Open-Meteo Weather"],
            "isDemo": False,
        }

    # Crop status for PLANTED
    ndvi = satellite.get("ndvi") or (satellite.get("indices", {}).get("ndvi") if isinstance(satellite.get("indices"), dict) else None)
    if isinstance(ndvi, float):
        vigor_str = "vigorous" if ndvi >= 0.65 else ("stable" if ndvi >= 0.45 else "low vigor")
        crop_status = f"{crop_name} health is currently {vigor_str} (NDVI: {ndvi:.2f}) at the {stage} stage."
    else:
        crop_status = f"{crop_name} is currently at the {stage} stage with stable growth indicators."

    # Water status
    irr_rec = irrigation.get("recommendation") or "MONITOR"
    rain_mm = weather.get("rainForecastMm") or weather.get("precipitationSum")
    rain_prob = weather.get("rainProbability") or weather.get("rainProb")

    if irr_rec == "MONITOR":
        rain_phrase = f" because rainfall is expected ({rain_mm} mm forecast, {rain_prob}% probability)" if rain_mm or rain_prob else " while soil moisture and weather are observed"
        water_status = f"FarmGen recommends monitoring irrigation{rain_phrase}."
    elif irr_rec == "IRRIGATE":
        liters = irrigation.get("totalWaterLiters")
        vol_str = f" ({liters:,} Liters)" if liters else ""
        water_status = f"FarmGen recommends proceeding with calculated irrigation{vol_str} to meet crop evapotranspiration demand."
    else:
        water_status = f"Irrigation plan status is {irr_rec}."

    # Market status
    trend = market.get("trend") if isinstance(market.get("trend"), dict) else market
    decision = market.get("recommendation", {}).get("decision") if isinstance(market.get("recommendation"), dict) else market.get("sellingDecision")
    modal = trend.get("currentModalPrice") or market.get("modalPrice")
    pct = trend.get("percentageChange")
    if modal:
        trend_label = "rising" if (pct or 0) > 2 else ("falling" if (pct or 0) < -2 else "steady")
        decision_label = f" (Selling signal: {decision})" if decision else ""
        market_status = f"{crop_name} mandi rates are currently {trend_label} at ₹{modal:,.0f}/quintal{decision_label}."
    else:
        market_status = f"Market wholesale price updates are being tracked for {crop_name}."

    # Full summary text
    summary_text = (
        f"TODAY'S FARM SUMMARY\n\n"
        f"Crop:\n{crop_status}\n\n"
        f"Water:\n{water_status}\n\n"
        f"Weather:\n{weather_status}\n\n"
        f"Market:\n{market_status}\n\n"
        f"Note:\nSatellite NDWI is a canopy water-status indicator and is not direct soil moisture."
    )

    is_demo = bool(
        satellite.get("isDemo") or satellite.get("demo") or
        market.get("isDemo") or market.get("demo")
    )

    data_sources = ["FarmGen Python Agronomic Models", "Open-Meteo Weather"]
    if satellite:
        data_sources.append("Sentinel-2 Satellite (Demo)" if is_demo else "Sentinel-2 Satellite (Live)")
    if market:
        data_sources.append("Demo Mandi Data" if is_demo else "APMC Mandi Wholesale Rates")

    return {
        "status": "ok",
        "summary": summary_text,
        "cropStatus": crop_status,
        "waterStatus": water_status,
        "weatherStatus": weather_status,
        "marketStatus": market_status,
        "safetyNote": "Satellite NDWI is a canopy water-status indicator and is not direct soil moisture.",
        "dataSources": data_sources,
        "isDemo": is_demo,
    }
