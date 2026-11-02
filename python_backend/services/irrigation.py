import re
import math
import logging
from datetime import datetime, timezone, timedelta
from typing import Dict, Any, List, Optional

logger = logging.getLogger("farmgen.irrigation")

class UnknownCropError(ValueError):
    """Raised when a crop cannot be resolved to any supported canonical crop."""
    pass

class UnknownStageError(ValueError):
    """Raised when a growth stage cannot be resolved for a given crop."""
    pass

# Crop coefficients (Kc) by crop type and stage according to FAO-56 guidelines
CROP_KC_TABLE: Dict[str, Dict[str, float]] = {
    "tomato": {
        "initial": 0.60,
        "vegetative": 0.85,
        "flowering": 1.15,
        "flowering & fruit setting": 1.15,
        "mid-season": 1.15,
        "maturity": 0.80,
        "late": 0.80,
        "default": 1.05,
    },
    "paddy": {
        "initial": 1.10,
        "vegetative": 1.15,
        "flowering": 1.25,
        "mid-season": 1.25,
        "maturity": 1.00,
        "default": 1.15,
    },
    "banana": {
        "initial": 1.00,
        "vegetative": 1.10,
        "flowering": 1.20,
        "mid-season": 1.20,
        "maturity": 1.10,
        "default": 1.10,
    },
    "maize": {
        "initial": 0.40,
        "vegetative": 0.80,
        "flowering": 1.15,
        "mid-season": 1.15,
        "maturity": 0.60,
        "default": 0.90,
    },
    "cotton": {
        "initial": 0.45,
        "vegetative": 0.75,
        "flowering": 1.15,
        "mid-season": 1.20,
        "maturity": 0.65,
        "default": 0.95,
    },
    "groundnut": {
        "initial": 0.40,
        "vegetative": 0.75,
        "flowering": 1.05,
        "mid-season": 1.05,
        "maturity": 0.60,
        "default": 0.85,
    },
    "chilli": {
        "initial": 0.60,
        "vegetative": 0.80,
        "flowering": 1.05,
        "mid-season": 1.05,
        "maturity": 0.80,
        "default": 0.95,
    },
    "onion": {
        "initial": 0.70,
        "vegetative": 0.90,
        "flowering": 1.05,
        "mid-season": 1.05,
        "maturity": 0.75,
        "default": 0.95,
    },
    "sugarcane": {
        "initial": 0.40,
        "vegetative": 0.80,
        "grand growth": 1.25,
        "flowering": 1.25,
        "mid-season": 1.25,
        "maturity": 0.75,
        "default": 1.05,
    },
}

# Explicit crop aliases mapping normalized variations to canonical CROP_KC_TABLE keys
CROP_ALIASES: Dict[str, str] = {
    "paddy": "paddy",
    "rice": "paddy",
    "paddy rice": "paddy",
    "asian rice": "paddy",
    "oryza sativa": "paddy",
    "dhan": "paddy",
    
    "tomato": "tomato",
    "tomatoes": "tomato",
    "tamatar": "tomato",
    "solanum lycopersicum": "tomato",
    
    "cotton": "cotton",
    "kapas": "cotton",
    "gossypium": "cotton",
    "bt cotton": "cotton",
    
    "sugarcane": "sugarcane",
    "sugar cane": "sugarcane",
    "cane": "sugarcane",
    "ganna": "sugarcane",
    "saccharum officinarum": "sugarcane",
    
    "groundnut": "groundnut",
    "ground nut": "groundnut",
    "peanut": "groundnut",
    "peanuts": "groundnut",
    "moongphali": "groundnut",
    "mungphali": "groundnut",
    "arachis hypogaea": "groundnut",
    
    "maize": "maize",
    "corn": "maize",
    "sweet corn": "maize",
    "sweetcorn": "maize",
    "makka": "maize",
    "makki": "maize",
    "zea mays": "maize",
    
    "banana": "banana",
    "bananas": "banana",
    "plantain": "banana",
    "kela": "banana",
    "musa": "banana",
    
    "chilli": "chilli",
    "chili": "chilli",
    "chillies": "chilli",
    "chilies": "chilli",
    "pepper": "chilli",
    "peppers": "chilli",
    "hot pepper": "chilli",
    "capsicum": "chilli",
    "mirchi": "chilli",
    "mirch": "chilli",
    
    "onion": "onion",
    "onions": "onion",
    "pyaz": "onion",
    "pyaaz": "onion",
    "allium cepa": "onion",
}

# Crop-specific growth stage synonyms: crop -> {normalized_synonym: canonical_stage_key}
CROP_STAGE_SYNONYMS: Dict[str, Dict[str, str]] = {
    "cotton": {
        # Mid-season peak reproductive stage (FAO-56 Table 12: Kc mid = 1.20)
        "boll development": "mid-season",
        "boll formation": "mid-season",
        "boll filling": "mid-season",
        "boll set": "mid-season",
        "boll setting": "mid-season",
        # Vegetative / squaring
        "squaring": "vegetative",
        "square formation": "vegetative",
        # Flowering
        "peak bloom": "flowering",
        "bloom": "flowering",
        # Maturity / boll opening (Kc = 0.65)
        "boll opening": "maturity",
        "boll bursting": "maturity",
        "bursting": "maturity",
        "defoliation": "maturity",
    },
    "sugarcane": {
        # Grand growth / stem elongation (Kc = 1.25)
        "grand growth": "grand growth",
        "stem elongation": "grand growth",
        "cane elongation": "grand growth",
        "boom stage": "grand growth",
        # Tillering / formative (Kc = 0.80)
        "tillering": "vegetative",
        "early vegetative": "vegetative",
        "tillering early vegetative": "vegetative",
        "formative": "vegetative",
        # Planting / basal (Kc = 0.40)
        "basal planting": "initial",
        "sett planting": "initial",
        "sett placement": "initial",
        "sprouting": "initial",
        # Ripening (Kc = 0.75)
        "ripening": "maturity",
        "maturity ripening": "maturity",
        "sugar accumulation": "maturity",
    },
    "paddy": {
        "nursery": "initial",
        "nursery transplant": "initial",
        "transplant": "initial",
        "transplanting": "initial",
        "tillering": "vegetative",
        "active tillering": "vegetative",
        "vegetative tillering": "vegetative",
        "panicle initiation": "flowering",
        "panicle initiation flowering": "flowering",
        "panicle initiation and flowering": "flowering",
        "booting": "flowering",
        "heading": "flowering",
        "milking": "mid-season",
        "dough": "mid-season",
        "grain filling": "mid-season",
        "grain filling maturity": "maturity",
    },
    "tomato": {
        "seedling establishment": "initial",
        "basal land prep": "initial",
        "transplanting": "initial",
        "flowering fruit setting": "flowering",
        "flowering and fruit setting": "flowering",
        "fruit setting": "flowering",
        "fruit set": "flowering",
        "fruit development": "mid-season",
        "fruit enlargement": "mid-season",
        "fruit maturation": "maturity",
        "fruit maturation harvest": "maturity",
    },
    "maize": {
        "knee high": "vegetative",
        "whorl": "vegetative",
        "tasseling": "flowering",
        "silking": "flowering",
        "tasseling silking": "flowering",
        "tasseling and silking": "flowering",
        "grain filling": "mid-season",
        "blister": "mid-season",
        "dough": "mid-season",
        "dent": "mid-season",
        "black layer": "maturity",
    },
    "groundnut": {
        "pegging": "flowering",
        "flowering pegging": "flowering",
        "pod development": "mid-season",
        "pod filling": "mid-season",
        "pod formation": "mid-season",
    },
    "onion": {
        "sets": "initial",
        "bulb initiation": "flowering",
        "bulb formation": "flowering",
        "bulb development": "mid-season",
        "bulb enlargement": "mid-season",
        "neck fall": "maturity",
        "curing": "maturity",
    },
    "banana": {
        "sucker emergence": "initial",
        "shooting": "flowering",
        "bunch emergence": "flowering",
        "bunch development": "mid-season",
        "fruit filling": "mid-season",
    },
    "chilli": {
        "fruit setting": "flowering",
        "fruit set": "flowering",
        "fruit development": "mid-season",
        "picking": "maturity",
    },
}

# Universal stage synonyms applicable across all crops
UNIVERSAL_STAGE_SYNONYMS: Dict[str, str] = {
    "initial": "initial",
    "seedling": "initial",
    "germination": "initial",
    "emergence": "initial",
    "establishment": "initial",
    "basal": "initial",
    "sowing": "initial",
    "planting": "initial",
    "transplant": "initial",
    "transplanting": "initial",
    
    "vegetative": "vegetative",
    "vegetative growth": "vegetative",
    "early vegetative": "vegetative",
    "branching": "vegetative",
    "foliar": "vegetative",
    "foliar growth": "vegetative",
    
    "flowering": "flowering",
    "bloom": "flowering",
    "anthesis": "flowering",
    
    "mid season": "mid-season",
    "midseason": "mid-season",
    "peak season": "mid-season",
    
    "maturity": "maturity",
    "maturation": "maturity",
    "ripening": "maturity",
    "harvest": "maturity",
    "harvesting": "maturity",
    "senescence": "maturity",
    "late": "maturity",
    "late season": "maturity",
}

# Crop growth stage duration benchmarks in days (for sowing date auto-stage estimation)
CROP_STAGE_DAYS: Dict[str, List[Dict[str, Any]]] = {
    "tomato": [
        {"stage": "Initial (Seedling/Establishment)", "key": "initial", "minDays": 0, "maxDays": 25, "kc": 0.60},
        {"stage": "Vegetative Growth", "key": "vegetative", "minDays": 26, "maxDays": 50, "kc": 0.85},
        {"stage": "Flowering & Fruit Setting", "key": "flowering & fruit setting", "minDays": 51, "maxDays": 90, "kc": 1.15},
        {"stage": "Maturity / Harvesting", "key": "maturity", "minDays": 91, "maxDays": 130, "kc": 0.80},
    ],
    "paddy": [
        {"stage": "Initial (Nursery/Transplant)", "key": "initial", "minDays": 0, "maxDays": 30, "kc": 1.10},
        {"stage": "Vegetative (Tillering)", "key": "vegetative", "minDays": 31, "maxDays": 60, "kc": 1.15},
        {"stage": "Panicle Initiation & Flowering", "key": "flowering", "minDays": 61, "maxDays": 95, "kc": 1.25},
        {"stage": "Grain Filling & Maturity", "key": "maturity", "minDays": 96, "maxDays": 135, "kc": 1.00},
    ],
    "maize": [
        {"stage": "Initial", "key": "initial", "minDays": 0, "maxDays": 20, "kc": 0.40},
        {"stage": "Vegetative", "key": "vegetative", "minDays": 21, "maxDays": 50, "kc": 0.80},
        {"stage": "Tasseling & Silking", "key": "flowering", "minDays": 51, "maxDays": 80, "kc": 1.15},
        {"stage": "Maturity", "key": "maturity", "minDays": 81, "maxDays": 115, "kc": 0.60},
    ],
    "sugarcane": [
        {"stage": "Basal / Planting", "key": "initial", "minDays": 0, "maxDays": 30, "kc": 0.40},
        {"stage": "Tillering / Early Vegetative", "key": "vegetative", "minDays": 31, "maxDays": 60, "kc": 0.80},
        {"stage": "Grand Growth", "key": "grand growth", "minDays": 61, "maxDays": 120, "kc": 1.25},
        {"stage": "Maturity / Ripening", "key": "maturity", "minDays": 121, "maxDays": 360, "kc": 0.75},
    ],
    "cotton": [
        {"stage": "Initial (Seedling)", "key": "initial", "minDays": 0, "maxDays": 30, "kc": 0.45},
        {"stage": "Vegetative (Squaring)", "key": "vegetative", "minDays": 31, "maxDays": 60, "kc": 0.75},
        {"stage": "Flowering & Boll Development", "key": "mid-season", "minDays": 61, "maxDays": 110, "kc": 1.20},
        {"stage": "Maturity (Boll Opening)", "key": "maturity", "minDays": 111, "maxDays": 165, "kc": 0.65},
    ],
}

# Application efficiency (Ea)
IRRIGATION_EFFICIENCY: Dict[str, float] = {
    "drip irrigation": 0.90,
    "drip": 0.90,
    "sprinkler": 0.75,
    "micro-sprinkler": 0.80,
    "furrow": 0.60,
    "furrow / basin": 0.60,
    "basin": 0.55,
    "flood": 0.55,
}

def normalize_text(text: Optional[str]) -> str:
    """
    Normalizes input text by lowering case, replacing harmless punctuation
    (dashes, underscores, slashes, ampersands, commas, dots, parentheses) with spaces,
    and collapsing multiple whitespace characters.
    """
    if not text:
        return ""
    s = re.sub(r"[^a-zA-Z0-9]", " ", str(text)).lower()
    return re.sub(r"\s+", " ", s).strip()

def resolve_canonical_crop(crop_name: Optional[str]) -> Optional[str]:
    """
    Resolves a crop name or alias to a canonical key in CROP_KC_TABLE.
    Returns None if the crop is not recognized.
    """
    if not crop_name:
        return None
    norm = normalize_text(crop_name)
    if not norm:
        return None
        
    # 1. Direct match in CROP_ALIASES
    if norm in CROP_ALIASES:
        return CROP_ALIASES[norm]
        
    # 2. Direct match in CROP_KC_TABLE keys
    if norm in CROP_KC_TABLE:
        return norm
        
    # 3. Exact word boundary match for alias in norm (e.g., 'Bt Cotton' -> 'cotton')
    words = norm.split()
    for w in words:
        if w in CROP_ALIASES:
            return CROP_ALIASES[w]
        if w in CROP_KC_TABLE:
            return w
            
    # 4. Longest-phrase matching for multi-word aliases (e.g., 'sugar cane', 'ground nut')
    for alias, canonical in sorted(CROP_ALIASES.items(), key=lambda x: len(x[0]), reverse=True):
        if " " in alias and alias in norm:
            return canonical

    return None

def get_crop_kc(crop: str, stage: str, strict: bool = True, default: Optional[float] = None) -> float:
    """
    Look up FAO-56 crop coefficient (Kc) with canonical crop normalization,
    explicit crop aliases, and growth-stage synonym resolution.
    
    Args:
        crop: Crop name (e.g., 'Rice', 'Paddy', 'Cotton', 'Sugarcane', 'Groundnut')
        stage: Growth stage (e.g., 'Boll Development', 'Grand Growth', 'Flowering & Fruit Setting')
        strict: If True (default), raises UnknownCropError or UnknownStageError instead of guessing.
        default: Optional fallback Kc value if strict=False.
        
    Returns:
        float: FAO-56 crop coefficient (Kc)
        
    Raises:
        UnknownCropError: If crop is not recognized and strict=True.
        UnknownStageError: If growth stage is not recognized for the crop and strict=True.
    """
    canonical_crop = resolve_canonical_crop(crop)
    if not canonical_crop:
        if strict:
            supported = ", ".join(sorted(CROP_KC_TABLE.keys()))
            raise UnknownCropError(f"Unsupported or unrecognized crop: '{crop}'. Supported crops: {supported}")
        return default if default is not None else 1.05

    stage_dict = CROP_KC_TABLE[canonical_crop]
    norm_stage = normalize_text(stage)
    if not norm_stage:
        if strict:
            supported_stages = ", ".join(s for s in stage_dict.keys() if s != "default")
            raise UnknownStageError(f"Empty or missing growth stage for crop '{canonical_crop}'. Supported stages: {supported_stages}")
        return default if default is not None else stage_dict.get("default", 1.05)

    norm_table = {normalize_text(k): (k, v) for k, v in stage_dict.items() if k != "default"}

    # 1. Exact match in crop table keys
    if norm_stage in norm_table:
        return norm_table[norm_stage][1]

    # 2. Crop-specific synonym exact match
    crop_synonyms = CROP_STAGE_SYNONYMS.get(canonical_crop, {})
    if norm_stage in crop_synonyms:
        target_stage = crop_synonyms[norm_stage]
        norm_target = normalize_text(target_stage)
        if norm_target in norm_table:
            return norm_table[norm_target][1]

    # 3. Universal synonym exact match
    if norm_stage in UNIVERSAL_STAGE_SYNONYMS:
        target_stage = UNIVERSAL_STAGE_SYNONYMS[norm_stage]
        norm_target = normalize_text(target_stage)
        if norm_target in norm_table:
            return norm_table[norm_target][1]

    # 4. Longest-phrase matching in crop-specific synonyms with word boundaries
    for syn_phrase, target_stage in sorted(crop_synonyms.items(), key=lambda x: len(x[0]), reverse=True):
        if re.search(rf"\b{re.escape(syn_phrase)}\b", norm_stage):
            norm_target = normalize_text(target_stage)
            if norm_target in norm_table:
                return norm_table[norm_target][1]

    # 5. Longest-phrase matching in universal synonyms with word boundaries
    for syn_phrase, target_stage in sorted(UNIVERSAL_STAGE_SYNONYMS.items(), key=lambda x: len(x[0]), reverse=True):
        if re.search(rf"\b{re.escape(syn_phrase)}\b", norm_stage):
            norm_target = normalize_text(target_stage)
            if norm_target in norm_table:
                return norm_table[norm_target][1]

    # 6. Unmatched stage
    if strict:
        supported_stages = ", ".join(s for s in stage_dict.keys() if s != "default")
        raise UnknownStageError(
            f"Unsupported or unrecognized growth stage: '{stage}' for crop: '{canonical_crop}'. "
            f"Supported stages: {supported_stages}"
        )
    return default if default is not None else stage_dict.get("default", 1.05)

def estimate_stage_from_sowing_date(crop: str, sowing_date_str: Optional[str]) -> Optional[Dict[str, Any]]:
    if not sowing_date_str:
        return None
    try:
        sowing_dt = datetime.fromisoformat(sowing_date_str.replace("Z", "+00:00"))
        if sowing_dt.tzinfo is None:
            sowing_dt = sowing_dt.replace(tzinfo=timezone.utc)
        now = datetime.now(timezone.utc)
        crop_age_days = max(0, (now - sowing_dt).days)
        
        canonical_crop = resolve_canonical_crop(crop) or "tomato"
        stages = CROP_STAGE_DAYS.get(canonical_crop, CROP_STAGE_DAYS["tomato"])
        for s in stages:
            if s["minDays"] <= crop_age_days <= s["maxDays"]:
                return {
                    "cropAgeDays": crop_age_days,
                    "estimatedStage": s["stage"],
                    "stageKey": s["key"],
                    "stageKc": s["kc"],
                }
        # If older than max days, assume last stage
        last_stage = stages[-1]
        return {
            "cropAgeDays": crop_age_days,
            "estimatedStage": last_stage["stage"],
            "stageKey": last_stage["key"],
            "stageKc": last_stage["kc"],
        }
    except Exception as e:
        logger.debug(f"Could not parse sowing date '{sowing_date_str}': {e}")
        return None

def calculate_effective_rainfall(precipitation_mm: float) -> float:
    """
    FAO / USDA Soil Conservation Service (SCS) method for estimated effective rainfall.
    Note: This is an empirical regional estimate, not a field-calibrated runoff measurement.
    Pe = 0                             for P < 2.0 mm (intercepted / evaporated)
    Pe = P * (125 - 0.2 * P) / 125     for 2.0 <= P <= 250 mm
    Pe = 125 + 0.1 * P                 for P > 250 mm
    """
    p = max(0.0, float(precipitation_mm or 0.0))
    if p < 2.0:
        return 0.0
    if p <= 250.0:
        return max(0.0, round(p * (125.0 - 0.2 * p) / 125.0, 2))
    return round(125.0 + 0.1 * p, 2)

def estimate_reference_et0(t_max: float, t_min: float, lat: float = 10.95) -> float:
    """
    Hargreaves-Samani temperature-based approximation for reference evapotranspiration ET0 in mm/day.
    Used ONLY as a fallback when Open-Meteo FAO-56 Penman-Monteith hourly solar radiation data is unavailable.
    Formula: ET0 = 0.0023 * (T_mean + 17.8) * sqrt(T_max - T_min) * Ra
    """
    t_mean = (t_max + t_min) / 2.0
    t_range = max(0.5, t_max - t_min)
    # Extra-terrestrial radiation approximation for ~10-11°N latitude in tropical zone (~15.2 mm/day eq.)
    ra = 15.2
    et0 = 0.0023 * (t_mean + 17.8) * math.sqrt(t_range) * ra
    return round(max(2.0, min(9.5, et0)), 2)

def evaluate_canopy_water_status(ndwi: Optional[float]) -> Dict[str, Any]:
    """
    Evaluates Sentinel-2 NDWI (Normalized Difference Water Index) as a
    vegetation/canopy water-status and water-stress indicator.
    
    SAFETY CHECK: NDWI reflects canopy leaf water content and NIR/SWIR reflectance.
    It is NOT a calibrated direct volumetric soil moisture percentage.
    We do NOT invent arbitrary soil moisture % numbers from NDWI.
    """
    if ndwi is None:
        return {
            "ndwiValue": None,
            "statusLabel": "Canopy Moisture Unknown (No Satellite Data)",
            "waterStressLevel": "MODERATE_ASSUMED",
            "waterStressFactor": 1.0,
            "interpretation": "Satellite NDWI not available; baseline FAO-56 ETc standard crop coefficient applied.",
            "isCalibratedSoilMoisture": False,
        }

    ndwi_val = float(ndwi)

    if ndwi_val >= 0.18:
        return {
            "ndwiValue": round(ndwi_val, 3),
            "statusLabel": "High Canopy Hydration",
            "waterStressLevel": "LOW_STRESS",
            "waterStressFactor": 0.95,  # Robust canopy hydration slightly lowers peak crop transpiration stress
            "interpretation": f"Sentinel-2 NDWI ({ndwi_val:.2f}) indicates well-hydrated vegetation canopy with minimal water stress.",
            "isCalibratedSoilMoisture": False,
        }
    elif ndwi_val >= 0.05:
        return {
            "ndwiValue": round(ndwi_val, 3),
            "statusLabel": "Adequate Canopy Hydration",
            "waterStressLevel": "OPTIMAL",
            "waterStressFactor": 1.0,
            "interpretation": f"Sentinel-2 NDWI ({ndwi_val:.2f}) shows healthy canopy moisture within standard agronomic ranges.",
            "isCalibratedSoilMoisture": False,
        }
    elif ndwi_val >= -0.05:
        return {
            "ndwiValue": round(ndwi_val, 3),
            "statusLabel": "Mild Canopy Water Deficit",
            "waterStressLevel": "MILD_STRESS",
            "waterStressFactor": 1.05,
            "interpretation": f"Sentinel-2 NDWI ({ndwi_val:.2f}) indicates mild canopy water deficit. Timely irrigation advised.",
            "isCalibratedSoilMoisture": False,
        }
    else:
        return {
            "ndwiValue": round(ndwi_val, 3),
            "statusLabel": "Significant Canopy Water Stress",
            "waterStressLevel": "HIGH_STRESS",
            "waterStressFactor": 1.10,
            "interpretation": f"Sentinel-2 NDWI ({ndwi_val:.2f}) reveals low canopy water content and elevated crop water stress.",
            "isCalibratedSoilMoisture": False,
        }

def calculate_smart_irrigation_plan(payload: Dict[str, Any]) -> Dict[str, Any]:
    """
    Calculates field-specific daily and weekly smart irrigation plans using FAO-56 principles.
    Fail-safe input validation with explicit tracking of user-provided vs defaulted variables.
    Enforces central FarmState lifecycle rules:
    - NOT_PLANTED -> available=False, reason=NO_ACTIVE_CROP
    - HARVESTED -> available=False, reason=CROP_HARVESTED
    - PLANTED -> available=True, calculates precision FAO-56 schedule
    """
    # 0. Lifecycle Check
    crop_status = str(payload.get("cropStatus") or payload.get("crop_status") or "").strip().upper()
    crop_param = payload.get("crop")

    # If explicitly NOT_PLANTED, or crop is empty string/None when status is NOT_PLANTED:
    if crop_status == "NOT_PLANTED" or (crop_param is not None and not str(crop_param).strip() and crop_status != "PLANTED"):
        return {
            "available": False,
            "status": "NOT_PLANTED",
            "reason": "NO_ACTIVE_CROP",
            "message": "No crop is currently planted. Irrigation recommendation is unavailable.",
            "recommendation": "UNAVAILABLE",
            "todayRecommendation": None,
            "weeklySchedule": [],
            "dataSources": ["FarmGen Central Farm State Guard"],
            "isDemo": bool(payload.get("demo", False)),
        }

    if crop_status == "HARVESTED":
        return {
            "available": False,
            "status": "HARVESTED",
            "reason": "CROP_HARVESTED",
            "message": "The crop has been harvested. Active irrigation recommendation is disabled.",
            "recommendation": "UNAVAILABLE",
            "todayRecommendation": None,
            "weeklySchedule": [],
            "dataSources": ["FarmGen Central Farm State Guard"],
            "isDemo": bool(payload.get("demo", False)),
        }

    defaults_used = []

    # 1. Farm & Crop Parameters
    crop = payload.get("crop")
    if not crop:
        crop = "Tomato"
        defaults_used.append("crop (defaulted to Tomato)")

    crop_variety = payload.get("cropVariety") or "Arka Rakshak"
    
    sowing_date = payload.get("sowingDate")
    stage_calc = estimate_stage_from_sowing_date(crop, sowing_date)
    
    crop_stage = payload.get("cropStage")
    if not crop_stage:
        if stage_calc:
            crop_stage = stage_calc["estimatedStage"]
        else:
            crop_stage = "Flowering & Fruit Setting"
            defaults_used.append("cropStage (defaulted to Flowering & Fruit Setting)")

    # Farm Area Validation
    raw_area = payload.get("areaAcres")
    if raw_area is None or (isinstance(raw_area, str) and not raw_area.strip()):
        area_acres = 4.21
        defaults_used.append("areaAcres (defaulted to 4.21 acres benchmark)")
    else:
        try:
            area_val = float(raw_area)
            if not math.isfinite(area_val) or area_val <= 0.0:
                return {
                    "available": False,
                    "status": "error",
                    "errorCode": "INVALID_AREA",
                    "reason": "INVALID_AREA",
                    "message": f"Explicit farm area must be a strictly positive, finite number of acres (e.g., 2.5). Received: {raw_area!r}",
                    "recommendation": "UNAVAILABLE",
                    "todayRecommendation": None,
                    "weeklySchedule": [],
                    "dataSources": ["FarmGen FAO-56 Validation Engine"],
                    "isDemo": bool(payload.get("demo", False)),
                }
            if area_val > 100000.0:
                return {
                    "available": False,
                    "status": "error",
                    "errorCode": "INVALID_AREA",
                    "reason": "IMPLAUSIBLE_AREA",
                    "message": f"Explicit farm area ({area_val} acres) exceeds the maximum plausible operational limit (100,000 acres).",
                    "recommendation": "UNAVAILABLE",
                    "todayRecommendation": None,
                    "weeklySchedule": [],
                    "dataSources": ["FarmGen FAO-56 Validation Engine"],
                    "isDemo": bool(payload.get("demo", False)),
                }
            area_acres = max(0.001, area_val)
        except (ValueError, TypeError):
            return {
                "available": False,
                "status": "error",
                "errorCode": "INVALID_AREA",
                "reason": "NON_NUMERIC_AREA",
                "message": f"Explicit farm area must be a numeric value in acres. Received: {raw_area!r}",
                "recommendation": "UNAVAILABLE",
                "todayRecommendation": None,
                "weeklySchedule": [],
                "dataSources": ["FarmGen FAO-56 Validation Engine"],
                "isDemo": bool(payload.get("demo", False)),
            }

    soil_type = payload.get("soilType") or "Red Loam"
    irrigation_method = payload.get("irrigationMethod") or "Drip Irrigation"
    
    # Pump Flow Rate: Check if explicitly provided and finite
    raw_pump_flow = payload.get("pumpFlowRateLph")
    if raw_pump_flow is None or (isinstance(raw_pump_flow, str) and not raw_pump_flow.strip()):
        pump_flow_provided = False
        pump_flow_rate_lph = None
    else:
        try:
            flow_val = float(raw_pump_flow)
            if not math.isfinite(flow_val) or flow_val <= 0.0:
                return {
                    "available": False,
                    "status": "error",
                    "errorCode": "INVALID_PUMP_FLOW",
                    "reason": "INVALID_PUMP_FLOW",
                    "message": f"Explicit pump flow rate must be a strictly positive, finite number in LPH (liters/hour). Received: {raw_pump_flow!r}",
                    "recommendation": "UNAVAILABLE",
                    "todayRecommendation": None,
                    "weeklySchedule": [],
                    "dataSources": ["FarmGen FAO-56 Validation Engine"],
                    "isDemo": bool(payload.get("demo", False)),
                }
            if flow_val > 500000.0:
                return {
                    "available": False,
                    "status": "error",
                    "errorCode": "INVALID_PUMP_FLOW",
                    "reason": "IMPLAUSIBLE_PUMP_FLOW",
                    "message": f"Explicit pump flow rate ({flow_val} LPH) exceeds the maximum plausible agricultural pump limit (500,000 LPH).",
                    "recommendation": "UNAVAILABLE",
                    "todayRecommendation": None,
                    "weeklySchedule": [],
                    "dataSources": ["FarmGen FAO-56 Validation Engine"],
                    "isDemo": bool(payload.get("demo", False)),
                }
            pump_flow_provided = True
            pump_flow_rate_lph = flow_val
        except (ValueError, TypeError):
            return {
                "available": False,
                "status": "error",
                "errorCode": "INVALID_PUMP_FLOW",
                "reason": "NON_NUMERIC_PUMP_FLOW",
                "message": f"Explicit pump flow rate must be a numeric value in LPH. Received: {raw_pump_flow!r}",
                "recommendation": "UNAVAILABLE",
                "todayRecommendation": None,
                "weeklySchedule": [],
                "dataSources": ["FarmGen FAO-56 Validation Engine"],
                "isDemo": bool(payload.get("demo", False)),
            }

    # Satellite Indicators
    raw_ndwi = payload.get("satelliteNdwi")
    if raw_ndwi is not None and (not isinstance(raw_ndwi, str) or raw_ndwi.strip()):
        try:
            ndwi_val = float(raw_ndwi)
            if not math.isfinite(ndwi_val) or ndwi_val < -1.0 or ndwi_val > 1.0:
                return {
                    "available": False,
                    "status": "error",
                    "errorCode": "INVALID_SATELLITE_INDEX",
                    "reason": "OUT_OF_BOUNDS_NDWI",
                    "message": f"Satellite NDWI must be a finite float between -1.0 and +1.0. Received: {raw_ndwi!r}",
                    "recommendation": "UNAVAILABLE",
                    "todayRecommendation": None,
                    "weeklySchedule": [],
                    "dataSources": ["FarmGen FAO-56 Validation Engine"],
                    "isDemo": bool(payload.get("demo", False)),
                }
            clean_ndwi = ndwi_val
        except (ValueError, TypeError):
            return {
                "available": False,
                "status": "error",
                "errorCode": "INVALID_SATELLITE_INDEX",
                "reason": "NON_NUMERIC_NDWI",
                "message": f"Satellite NDWI must be a numeric value between -1.0 and +1.0. Received: {raw_ndwi!r}",
                "recommendation": "UNAVAILABLE",
                "todayRecommendation": None,
                "weeklySchedule": [],
                "dataSources": ["FarmGen FAO-56 Validation Engine"],
                "isDemo": bool(payload.get("demo", False)),
            }
    else:
        clean_ndwi = None

    raw_ndvi = payload.get("satelliteNdvi")
    demo_mode = bool(payload.get("demo", False))
    forecast_list = payload.get("forecast") or []

    # Configurable Rain-Skip Thresholds
    min_rain_skip_mm = float(payload.get("minRainSkipMm") or 5.0)
    min_rain_prob_skip = int(payload.get("minRainProbSkip") or 60)

    # 2. Agronomic & Canopy Evaluations
    try:
        kc = get_crop_kc(crop, crop_stage)
    except UnknownCropError as e:
        logger.warning(f"Irrigation plan rejected for unknown crop '{crop}': {e}")
        return {
            "available": False,
            "status": "error",
            "errorCode": "UNKNOWN_CROP",
            "reason": "UNSUPPORTED_CROP",
            "message": str(e),
            "recommendation": "UNAVAILABLE",
            "todayRecommendation": None,
            "weeklySchedule": [],
            "supportedCrops": sorted(list(CROP_KC_TABLE.keys())),
            "dataSources": ["FarmGen FAO-56 Crop Knowledge Base"],
            "isDemo": bool(payload.get("demo", False)),
        }
    except UnknownStageError as e:
        logger.warning(f"Irrigation plan rejected for unknown stage '{crop_stage}': {e}")
        canonical_crop = resolve_canonical_crop(crop)
        supported_stages = [s for s in CROP_KC_TABLE.get(canonical_crop, {}).keys() if s != "default"] if canonical_crop else []
        return {
            "available": False,
            "status": "error",
            "errorCode": "UNKNOWN_STAGE",
            "reason": "UNSUPPORTED_STAGE",
            "message": str(e),
            "recommendation": "UNAVAILABLE",
            "todayRecommendation": None,
            "weeklySchedule": [],
            "supportedStages": supported_stages,
            "dataSources": ["FarmGen FAO-56 Crop Knowledge Base"],
            "isDemo": bool(payload.get("demo", False)),
        }

    efficiency = IRRIGATION_EFFICIENCY.get(irrigation_method.lower(), 0.90)
    canopy_status = evaluate_canopy_water_status(clean_ndwi)
    ndwi_factor = canopy_status["waterStressFactor"]

    # 3. Process Weather Forecast & ET0
    now = datetime.now(timezone.utc)
    schedule_days = []
    weather_source_is_open_meteo = False
    
    if not forecast_list:
        defaults_used.append("weatherForecast (using regional historical benchmark)")
        default_temps = [
            {"day": "Today", "offset": 0, "max": 33.2, "min": 24.1, "rain": 0.0, "prob": 15, "et0": 5.4},
            {"day": "Tomorrow", "offset": 1, "max": 34.0, "min": 24.5, "rain": 0.0, "prob": 20, "et0": 5.6},
            {"day": "Wed", "offset": 2, "max": 32.5, "min": 23.8, "rain": 4.2, "prob": 65, "et0": 4.8},
            {"day": "Thu", "offset": 3, "max": 31.8, "min": 23.5, "rain": 12.5, "prob": 80, "et0": 3.9},
            {"day": "Fri", "offset": 4, "max": 32.0, "min": 23.0, "rain": 2.0, "prob": 40, "et0": 4.6},
            {"day": "Sat", "offset": 5, "max": 33.5, "min": 24.0, "rain": 0.0, "prob": 10, "et0": 5.2},
            {"day": "Sun", "offset": 6, "max": 34.2, "min": 24.6, "rain": 0.0, "prob": 15, "et0": 5.5},
        ]
        for item in default_temps:
            d_date = now + timedelta(days=item["offset"])
            schedule_days.append({
                "date": d_date.strftime("%d %b"),
                "dayName": item["day"],
                "isoDate": d_date.strftime("%Y-%m-%d"),
                "tempMax": item["max"],
                "tempMin": item["min"],
                "rainMm": item["rain"],
                "rainProbability": item["prob"],
                "referenceEt0Mm": item["et0"],
                "et0Source": "ESTIMATED_HARGREAVES",
            })
    else:
        weather_source_is_open_meteo = True
        for idx, f in enumerate(forecast_list):
            try:
                t_max = float(f.get("tempMax") if f.get("tempMax") is not None else 33.0)
                t_min = float(f.get("tempMin") if f.get("tempMin") is not None else 24.0)
                rain_mm = float(f.get("precipitationSum") if f.get("precipitationSum") is not None else (f.get("rainSum") or 0.0))
                raw_prob = f.get("rainProb") if f.get("rainProb") is not None else 0.0
                rain_prob_f = float(raw_prob)
            except (ValueError, TypeError) as e:
                return {
                    "available": False,
                    "status": "error",
                    "errorCode": "INVALID_WEATHER_DATA",
                    "reason": "NON_NUMERIC_FORECAST",
                    "message": f"Forecast day {idx+1} contains non-numeric weather numbers: {e}",
                    "recommendation": "UNAVAILABLE",
                    "todayRecommendation": None,
                    "weeklySchedule": [],
                    "dataSources": ["FarmGen FAO-56 Validation Engine"],
                    "isDemo": bool(payload.get("demo", False)),
                }

            if not (math.isfinite(t_max) and math.isfinite(t_min) and math.isfinite(rain_mm) and math.isfinite(rain_prob_f)):
                return {
                    "available": False,
                    "status": "error",
                    "errorCode": "INVALID_WEATHER_DATA",
                    "reason": "NON_FINITE_FORECAST",
                    "message": f"Forecast day {idx+1} contains non-finite (NaN/Inf) weather numbers.",
                    "recommendation": "UNAVAILABLE",
                    "todayRecommendation": None,
                    "weeklySchedule": [],
                    "dataSources": ["FarmGen FAO-56 Validation Engine"],
                    "isDemo": bool(payload.get("demo", False)),
                }

            if rain_mm < 0.0 or rain_prob_f < 0.0 or rain_prob_f > 100.0 or t_max < -60.0 or t_max > 70.0 or t_min < -70.0 or t_min > 60.0:
                return {
                    "available": False,
                    "status": "error",
                    "errorCode": "INVALID_WEATHER_DATA",
                    "reason": "PHYSICALLY_IMPOSSIBLE_WEATHER",
                    "message": f"Forecast day {idx+1} contains physically implausible weather numbers (rain={rain_mm}mm, prob={rain_prob_f}%, max={t_max}°C, min={t_min}°C).",
                    "recommendation": "UNAVAILABLE",
                    "todayRecommendation": None,
                    "weeklySchedule": [],
                    "dataSources": ["FarmGen FAO-56 Validation Engine"],
                    "isDemo": bool(payload.get("demo", False)),
                }
            rain_prob = int(round(rain_prob_f))
            
            et0_val = f.get("et0Evapotranspiration")
            if et0_val is not None and float(et0_val) > 0:
                et0 = round(float(et0_val), 2)
                et0_src = "OPEN_METEO_FAO56"
            else:
                et0 = estimate_reference_et0(t_max, t_min)
                et0_src = "LOCAL_HARGREAVES_ESTIMATE"

            day_label = f.get("dayName") or (f"Day {idx+1}")
            formatted_date = f.get("date") or (now + timedelta(days=idx)).strftime("%d %b")
            iso_date = f.get("isoDate") or (now + timedelta(days=idx)).strftime("%Y-%m-%d")

            schedule_days.append({
                "date": formatted_date,
                "dayName": day_label,
                "isoDate": iso_date,
                "tempMax": t_max,
                "tempMin": t_min,
                "rainMm": rain_mm,
                "rainProbability": rain_prob,
                "referenceEt0Mm": et0,
                "et0Source": et0_src,
            })

    # 4. Weekly Water Balance & Runtime Computation
    weekly_schedule = []
    total_drip_liters = 0
    total_flood_liters = 0
    area_sq_m = area_acres * 4046.8564  # 1 acre = 4046.8564 m2

    for idx, day in enumerate(schedule_days):
        et0 = day["referenceEt0Mm"]
        rain_raw = day["rainMm"]
        rain_prob = day["rainProbability"]

        # Crop Evapotranspiration (ETc = ET0 * Kc * waterStressFactor)
        etc_mm = round(et0 * kc * ndwi_factor, 2)
        
        # Effective Rain (SCS estimate)
        peff_mm = round(calculate_effective_rainfall(rain_raw), 2)

        # Net Irrigation Requirement (NIR = max(0, ETc - Peff))
        nir_mm = max(0.0, round(etc_mm - peff_mm, 2))

        # Rain-skip decision logic:
        # Require BOTH meaningful forecasted rainfall (>= min_rain_skip_mm) AND confidence (prob >= min_rain_prob_skip),
        # OR heavy precipitation (>= 10mm) regardless of probability.
        is_rain_skip = (rain_raw >= min_rain_skip_mm and rain_prob >= min_rain_prob_skip) or (rain_raw >= 10.0)

        if is_rain_skip:
            nir_mm = 0.0
            gross_mm = 0.0
            liters = 0
            runtime_mins = 0 if pump_flow_provided else None
            runtime_formatted = "0 min" if pump_flow_provided else "Hold (Rain Forecast)"
            action = "SKIP_RAIN"
            badge = "Skip (Rain Forecast)"
            time_window = "Pause (Rain Forecast)"
            advisory = f"Forecast of {rain_raw:.1f}mm rain ({rain_prob}% prob) meets crop demand. Hold irrigation to avoid nutrient leaching."
        elif nir_mm < 0.5:
            gross_mm = 0.0
            liters = 0
            runtime_mins = 0 if pump_flow_provided else None
            runtime_formatted = "0 min" if pump_flow_provided else "Moisture Adequate"
            action = "REST"
            badge = "Rest Day"
            time_window = "Adequate canopy hydration"
            advisory = "Effective rainfall and soil reserve cover crop ETc. Rest day recommended."
        else:
            gross_mm = round(nir_mm / efficiency, 2)
            liters = int(round(gross_mm * area_sq_m))
            
            if pump_flow_provided and pump_flow_rate_lph:
                # Runtime (minutes) = (Gross Liters / Pump Flow Rate LPH) * 60
                calc_mins = int(round((liters / pump_flow_rate_lph) * 60))
                runtime_mins = max(10, calc_mins)
                hours = runtime_mins // 60
                mins = runtime_mins % 60
                if hours > 0 and mins > 0:
                    runtime_formatted = f"{hours} hr {mins} min"
                elif hours > 0:
                    runtime_formatted = f"{hours} hr"
                else:
                    runtime_formatted = f"{mins} min"
            else:
                runtime_mins = None
                runtime_formatted = "Pump flow rate required"

            action = "IRRIGATE"
            badge = "Irrigate"
            time_window = "06:00 AM - 08:30 AM" if idx % 2 == 0 else "05:00 PM - 07:15 PM"
            advisory = f"Apply estimated {gross_mm:.1f}mm ({liters:,} L) in early morning or late evening window to minimize evaporation."

        total_drip_liters += liters
        total_flood_liters += int(round((etc_mm / 0.55) * area_sq_m))

        weekly_schedule.append({
            "date": day["date"],
            "dayName": day["dayName"],
            "isoDate": day["isoDate"],
            "tempMax": day["tempMax"],
            "tempMin": day["tempMin"],
            "rainMm": rain_raw,
            "rainProbability": rain_prob,
            "referenceEt0Mm": et0,
            "cropEtcMm": etc_mm,
            "effectiveRainMm": peff_mm,
            "netIrrigationMm": nir_mm,
            "grossIrrigationMm": gross_mm,
            "waterVolumeLiters": liters,
            "dripRunTimeMinutes": runtime_mins,
            "dripRunTimeFormatted": runtime_formatted,
            "action": action,
            "statusBadge": badge,
            "timeWindow": time_window,
            "advisoryNote": advisory,
        })

    # 5. Today's Highlighted Recommendation
    today_item = weekly_schedule[0] if weekly_schedule else None

    if today_item and today_item["action"] == "IRRIGATE":
        rec_action = "IRRIGATE_TODAY"
        rec_badge = "Active Drip Cycle Recommended"
        if pump_flow_provided:
            rec_headline = f"Run Drip for {today_item['dripRunTimeFormatted']} ({today_item['waterVolumeLiters']:,} Liters)"
        else:
            rec_headline = f"Apply {today_item['grossIrrigationMm']:.1f} mm Irrigation ({today_item['waterVolumeLiters']:,} Liters)"
        rec_urgency = "NORMAL"
        rec_status_text = "Scheduled Drip Cycle"
        rec_advisory = (
            f"Apply estimated {today_item['grossIrrigationMm']:.1f}mm irrigation today. Weather shows max temp of {today_item['tempMax']:.1f}°C. "
            f"Drip application ensures direct root-zone delivery without canopy wetting."
        )
        rec_fertigation = "Optimal window for water-soluble fertigation (e.g., 19:19:19 @ 3.5 kg/acre) during the middle 45 minutes of irrigation."
    elif today_item and today_item["action"] == "SKIP_RAIN":
        rec_action = "SKIP_TODAY"
        rec_badge = "Rain Skip Active"
        rec_headline = "Hold Irrigation — Rain Forecast"
        rec_urgency = "LOW"
        rec_status_text = "Irrigation Paused (Precipitation Expected)"
        rec_advisory = f"Rain forecast of {today_item['rainMm']:.1f}mm meets crop water requirements today. Holding drip prevents waterlogging."
        rec_fertigation = "Defer fertigation until rainfall event clears to prevent fertilizer leaching."
    else:
        rec_action = "MINIMAL_TODAY"
        rec_badge = "Canopy Hydration Adequate"
        rec_headline = "No Irrigation Required Today"
        rec_urgency = "LOW"
        rec_status_text = "Moisture Demand Met"
        rec_advisory = "Canopy water status and recent moisture balance indicate adequate root-zone hydration."
        rec_fertigation = None

    weather_factor_desc = f"ET₀: {today_item['referenceEt0Mm']:.1f} mm/day | Rain: {today_item['rainMm']:.1f} mm ({today_item['rainProbability']}%)"

    today_recommendation = {
        "action": rec_action,
        "actionBadge": rec_badge,
        "headline": rec_headline,
        "waterVolumeLiters": today_item["waterVolumeLiters"] if today_item else 0,
        "waterVolumeMm": today_item["grossIrrigationMm"] if today_item else 0.0,
        "dripRunTimeMinutes": today_item["dripRunTimeMinutes"] if today_item else None,
        "dripRunTimeFormatted": today_item["dripRunTimeFormatted"] if today_item else "0 min",
        "optimalTimeWindow": today_item["timeWindow"] if today_item else "Early morning",
        "urgency": rec_urgency,
        "irrigationStatusText": rec_status_text,
        "advisory": rec_advisory,
        "fertigationTip": rec_fertigation,
        "weatherFactor": weather_factor_desc,
    }

    # 6. Water Savings Metrics
    liters_saved = max(0, total_flood_liters - total_drip_liters)
    pct_saved = int(round((liters_saved / max(1, total_flood_liters)) * 100)) if total_flood_liters > 0 else 40
    power_saved_kwh = round((liters_saved / 10000.0) * 3.7, 1)
    cost_saved_inr = round(power_saved_kwh * 8.5, 0)

    savings_metrics = {
        "litersSavedVsFlood": liters_saved,
        "percentWaterSaved": pct_saved,
        "powerSavedKwh": power_saved_kwh,
        "costSavingsInr": cost_saved_inr,
    }

    ref_et0_today = today_item["referenceEt0Mm"] if today_item else 5.4
    crop_etc_today = today_item["cropEtcMm"] if today_item else 6.2
    eff_rain_today = today_item["effectiveRainMm"] if today_item else 0.0

    # Data Source Attribution
    data_sources = {
        "weatherSource": "Open-Meteo FAO-56 Penman-Monteith" if weather_source_is_open_meteo else "Hargreaves-Samani Regional Baseline",
        "satelliteSource": "Copernicus Sentinel-2 (Harmonized MSI)" if not demo_mode and raw_ndwi is not None else "Synthetic Demo Satellite Model",
        "satelliteStatus": "DEMO_DATA" if demo_mode else ("REAL_DATA" if raw_ndwi is not None else "UNAVAILABLE"),
        "agronomicModel": "FAO-56 Irrigation and Drainage Paper No. 56",
        "effectiveRainfallModel": "USDA Soil Conservation Service (SCS) Empirical Estimate",
    }

    confidence_level = "HIGH" if (weather_source_is_open_meteo and not demo_mode and raw_ndwi is not None) else "MODERATE (DEMO/ESTIMATED)"

    return {
        "available": True,
        "status": "success",
        "calculatedAt": now.isoformat(),
        "crop": crop,
        "cropVariety": crop_variety,
        "cropStage": crop_stage,
        "cropStageCalculation": stage_calc,
        "cropCoefficientKc": round(kc, 2),
        "soilType": soil_type,
        "irrigationMethod": irrigation_method,
        "areaAcres": area_acres,
        "referenceEt0Mm": ref_et0_today,
        "cropEvapotranspirationEtcMm": crop_etc_today,
        "effectiveRainfallMm": eff_rain_today,
        "canopyWaterStatus": canopy_status,
        "waterStressIndex": round(1.0 - (clean_ndwi if clean_ndwi is not None else 0.12), 2),
        "waterStressLabel": canopy_status["statusLabel"],
        "pumpFlowRateLph": pump_flow_rate_lph,
        "pumpFlowProvided": pump_flow_provided,
        "rainSkipThresholds": {
            "minRainMm": min_rain_skip_mm,
            "minRainProb": min_rain_prob_skip,
        },
        "todayRecommendation": today_recommendation,
        "weeklySchedule": weekly_schedule,
        "savingsMetrics": savings_metrics,
        "dataSources": data_sources,
        "confidence": confidence_level,
        "defaultsUsed": defaults_used,
        "isDemo": demo_mode,
        "formulaUsed": "ETc = ET0 * Kc * CanopyFactor | NIR = max(0, ETc - Peff) | GIR = NIR / Ea | Vol = GIR * Area | Runtime = Vol / PumpFlow",
    }
