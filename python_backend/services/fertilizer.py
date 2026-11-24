import math
from datetime import datetime, date
from typing import Dict, Any, List, Optional, Tuple

# ==============================================================================
# AGRONOMIC REFERENCE DATABASE (Per Acre Nutrients: N, P2O5, K2O in kg)
# Based on ICAR & State Agricultural Universities (TNAU/UAS) standard packages
# ==============================================================================

CROP_PROFILES: Dict[str, Dict[str, Any]] = {
    "Tomato": {
        "scientificName": "Solanum lycopersicum",
        "totalNutrientsKgAcre": {"N": 60.0, "P2O5": 50.0, "K2O": 50.0},
        "stages": [
            {
                "name": "Basal / Land Prep",
                "daysRange": (0, 15),
                "splitPercent": {"N": 0.20, "P2O5": 0.50, "K2O": 0.20},
                "timingDescription": "At transplanting / final bed preparation",
                "tips": [
                    "Incorporate well-decomposed FYM (10 tonnes/acre) alongside basal fertilizers.",
                    "Apply basal fertilizer 5-7 cm below and beside the seedlings to prevent root burn.",
                ],
            },
            {
                "name": "Vegetative Growth",
                "daysRange": (16, 35),
                "splitPercent": {"N": 0.30, "P2O5": 0.25, "K2O": 0.30},
                "timingDescription": "15 to 35 days after transplanting (DAT)",
                "tips": [
                    "Side-dress nitrogen along the drip line followed by light irrigation.",
                    "Promotes vigorous branching and strong canopy framework.",
                ],
            },
            {
                "name": "Flowering & Fruit Setting",
                "daysRange": (36, 65),
                "splitPercent": {"N": 0.35, "P2O5": 0.25, "K2O": 0.35},
                "timingDescription": "36 to 65 days after transplanting (peak bloom)",
                "tips": [
                    "Potassium is vital at this stage to prevent blossom-end rot and boost fruit firmness.",
                    "Maintain steady moisture in the root zone during fruit set.",
                ],
            },
            {
                "name": "Fruit Maturation / Harvest",
                "daysRange": (66, 120),
                "splitPercent": {"N": 0.15, "P2O5": 0.00, "K2O": 0.15},
                "timingDescription": "66+ days after transplanting (active picking)",
                "tips": [
                    "Apply light nitrogen and potassium to sustain ongoing flushes without vegetative surge.",
                    "Withhold heavy nitrogen 10 days before final pickings.",
                ],
            },
        ],
    },
    "Sugarcane": {
        "scientificName": "Saccharum officinarum",
        "totalNutrientsKgAcre": {"N": 110.0, "P2O5": 40.0, "K2O": 60.0},
        "stages": [
            {
                "name": "Basal / Planting",
                "daysRange": (0, 30),
                "splitPercent": {"N": 0.25, "P2O5": 1.00, "K2O": 0.25},
                "timingDescription": "At set planting / furrow placement",
                "tips": [
                    "Place all phosphorus (DAP/SSP) in the furrow below cane setts.",
                    "Ensures rapid root initiation and early sett vigor.",
                ],
            },
            {
                "name": "Tillering / Early Vegetative",
                "daysRange": (31, 60),
                "splitPercent": {"N": 0.35, "P2O5": 0.00, "K2O": 0.25},
                "timingDescription": "30 to 60 days after planting (DAP)",
                "tips": [
                    "First top dressing of urea along cane rows followed by earthing up.",
                    "Encourages profuse tiller emergence.",
                ],
            },
            {
                "name": "Grand Growth",
                "daysRange": (61, 120),
                "splitPercent": {"N": 0.40, "P2O5": 0.00, "K2O": 0.50},
                "timingDescription": "90 to 120 days after planting (prior to final earthing up)",
                "tips": [
                    "Complete all nitrogen application before 120 DAP to prevent late vegetative growth and low sugar recovery.",
                    "High potassium enhances cane girth and sucrose accumulation.",
                ],
            },
            {
                "name": "Maturity / Ripening",
                "daysRange": (121, 360),
                "splitPercent": {"N": 0.00, "P2O5": 0.00, "K2O": 0.00},
                "timingDescription": "Maturity & ripening phase (no fertilizer)",
                "tips": [
                    "Fertilizer application is paused during ripening to allow natural sugar concentration.",
                ],
            },
        ],
    },
    "Maize": {
        "scientificName": "Zea mays",
        "totalNutrientsKgAcre": {"N": 55.0, "P2O5": 25.0, "K2O": 20.0},
        "stages": [
            {
                "name": "Basal / Sowing",
                "daysRange": (0, 15),
                "splitPercent": {"N": 0.25, "P2O5": 1.00, "K2O": 0.50},
                "timingDescription": "At sowing / basal band placement",
                "tips": ["Band place fertilizer 5 cm away from seeds to avoid germination injury."],
            },
            {
                "name": "Knee-High (Vegetative)",
                "daysRange": (16, 35),
                "splitPercent": {"N": 0.50, "P2O5": 0.00, "K2O": 0.25},
                "timingDescription": "25 to 35 days after sowing (DAS)",
                "tips": ["Critical stage for nitrogen uptake; side-dress before earthing up."],
            },
            {
                "name": "Tasseling / Silking",
                "daysRange": (36, 65),
                "splitPercent": {"N": 0.25, "P2O5": 0.00, "K2O": 0.25},
                "timingDescription": "45 to 60 days after sowing",
                "tips": ["Final top dressing to ensure full grain filling and reduce cob tip sterility."],
            },
            {
                "name": "Maturity / Grain Filling",
                "daysRange": (66, 110),
                "splitPercent": {"N": 0.00, "P2O5": 0.00, "K2O": 0.00},
                "timingDescription": "Maturity phase (no fertilizer)",
                "tips": ["No additional chemical fertilizer required during dry-down."],
            },
        ],
    },
    "Groundnut": {
        "scientificName": "Arachis hypogaea",
        "totalNutrientsKgAcre": {"N": 10.0, "P2O5": 25.0, "K2O": 30.0},
        "stages": [
            {
                "name": "Basal / Sowing",
                "daysRange": (0, 20),
                "splitPercent": {"N": 0.50, "P2O5": 1.00, "K2O": 0.50},
                "timingDescription": "At sowing",
                "tips": [
                    "Legume crop fixes atmospheric nitrogen; requires minimal starter N.",
                    "Full phosphorus applied basally promotes deep nodulation.",
                ],
            },
            {
                "name": "Pegging & Pod Formation",
                "daysRange": (21, 45),
                "splitPercent": {"N": 0.50, "P2O5": 0.00, "K2O": 0.50},
                "timingDescription": "35 to 45 DAS at early pegging",
                "tips": [
                    "Apply Gypsum (160-200 kg/acre) at 40-45 DAS for essential calcium in the podding zone.",
                    "Calcium prevents 'pops' (empty shells).",
                ],
            },
            {
                "name": "Pod Maturation",
                "daysRange": (46, 110),
                "splitPercent": {"N": 0.00, "P2O5": 0.00, "K2O": 0.00},
                "timingDescription": "Pod hardening stage",
                "tips": ["Avoid late nitrogen which leads to excessive vegetative foliage."],
            },
        ],
    },
    "Cotton": {
        "scientificName": "Gossypium hirsutum",
        "totalNutrientsKgAcre": {"N": 48.0, "P2O5": 24.0, "K2O": 24.0},
        "stages": [
            {
                "name": "Basal / Sowing",
                "daysRange": (0, 20),
                "splitPercent": {"N": 0.20, "P2O5": 1.00, "K2O": 0.25},
                "timingDescription": "At sowing / dibbling",
                "tips": ["Basal application in seed furrows."],
            },
            {
                "name": "Square Formation (Vegetative)",
                "daysRange": (21, 50),
                "splitPercent": {"N": 0.40, "P2O5": 0.00, "K2O": 0.35},
                "timingDescription": "35 to 50 days after emergence",
                "tips": ["Side-dress urea and potash 10 cm from plant stem."],
            },
            {
                "name": "Flowering & Boll Development",
                "daysRange": (51, 90),
                "splitPercent": {"N": 0.40, "P2O5": 0.00, "K2O": 0.40},
                "timingDescription": "60 to 80 days during peak boll set",
                "tips": [
                    "High potassium prevents premature leaf senescence and enhances lint quality.",
                    "Foliar spray of 1% KNO3 (13:0:45) at 70 & 85 DAS can be beneficial.",
                ],
            },
            {
                "name": "Boll Bursting / Harvest",
                "daysRange": (91, 160),
                "splitPercent": {"N": 0.00, "P2O5": 0.00, "K2O": 0.00},
                "timingDescription": "Boll opening phase",
                "tips": ["No fertilizer during boll opening."],
            },
        ],
    },
    "Chilli": {
        "scientificName": "Capsicum annuum",
        "totalNutrientsKgAcre": {"N": 50.0, "P2O5": 30.0, "K2O": 30.0},
        "stages": [
            {
                "name": "Basal / Transplanting",
                "daysRange": (0, 15),
                "splitPercent": {"N": 0.30, "P2O5": 1.00, "K2O": 0.30},
                "timingDescription": "At bed preparation / transplanting",
                "tips": ["Apply all phosphorus basally with FYM and neem cake."],
            },
            {
                "name": "Vegetative Branching",
                "daysRange": (16, 40),
                "splitPercent": {"N": 0.30, "P2O5": 0.00, "K2O": 0.30},
                "timingDescription": "30 days after transplanting (DAT)",
                "tips": ["Top dress along ridges and earth up."],
            },
            {
                "name": "Flowering & Fruit Development",
                "daysRange": (41, 75),
                "splitPercent": {"N": 0.30, "P2O5": 0.00, "K2O": 0.30},
                "timingDescription": "50 to 60 DAT during first flush bloom",
                "tips": ["Balanced N:K prevents blossom drop and enhances pungency."],
            },
            {
                "name": "Harvest / Later Flushes",
                "daysRange": (76, 150),
                "splitPercent": {"N": 0.10, "P2O5": 0.00, "K2O": 0.10},
                "timingDescription": "Between pickings (post 1st picking)",
                "tips": ["Small booster dose to sustain subsequent flower flushes."],
            },
        ],
    },
    "Rice": {
        "scientificName": "Oryza sativa",
        "totalNutrientsKgAcre": {"N": 48.0, "P2O5": 20.0, "K2O": 20.0},
        "stages": [
            {
                "name": "Basal / Puddling",
                "daysRange": (0, 15),
                "splitPercent": {"N": 0.25, "P2O5": 1.00, "K2O": 0.50},
                "timingDescription": "At final puddling before transplanting",
                "tips": ["Incorporate full phosphorus into puddle soil before seedling planting."],
            },
            {
                "name": "Active Tillering (Top Dress 1)",
                "daysRange": (16, 35),
                "splitPercent": {"N": 0.50, "P2O5": 0.00, "K2O": 0.25},
                "timingDescription": "20 to 25 days after transplanting (DAT)",
                "tips": [
                    "Drain standing water before broadcasting urea; re-flood after 24-48 hours.",
                    "Use neem-coated urea for slow release.",
                ],
            },
            {
                "name": "Panicle Initiation (Top Dress 2)",
                "daysRange": (36, 60),
                "splitPercent": {"N": 0.25, "P2O5": 0.00, "K2O": 0.25},
                "timingDescription": "40 to 45 DAT (panicle initiation stage)",
                "tips": ["Crucial top dressing to maximize spikelet count per panicle."],
            },
            {
                "name": "Grain Ripening",
                "daysRange": (61, 120),
                "splitPercent": {"N": 0.00, "P2O5": 0.00, "K2O": 0.00},
                "timingDescription": "Maturity / milky to dough stage",
                "tips": ["No nitrogen application to prevent neck blast and lodging."],
            },
        ],
    },
}

# Alias for Rice / Paddy
CROP_PROFILES["Paddy"] = CROP_PROFILES["Rice"]


# ==============================================================================
# FERTILIZER GRADES
# ==============================================================================
# Standard Granular / Soil Application
FERTILIZERS_SOIL = {
    "Urea": {"N": 0.46, "P2O5": 0.00, "K2O": 0.00, "bagKg": 45, "grade": "46-0-0"},
    "DAP": {"N": 0.18, "P2O5": 0.46, "K2O": 0.00, "bagKg": 50, "grade": "18-46-0"},
    "MOP": {"N": 0.00, "P2O5": 0.00, "K2O": 0.60, "bagKg": 50, "grade": "0-0-60"},
    "SSP": {"N": 0.00, "P2O5": 0.16, "K2O": 0.00, "bagKg": 50, "grade": "0-16-0"},
}

# Water-Soluble Fertilizers (Fertigation)
FERTILIZERS_FERTIGATION = {
    "NPK 19:19:19": {"N": 0.19, "P2O5": 0.19, "K2O": 0.19, "bagKg": 25, "grade": "19-19-19 (100% Water Soluble)"},
    "Potassium Nitrate (13:0:45)": {"N": 0.13, "P2O5": 0.00, "K2O": 0.45, "bagKg": 25, "grade": "13-0-45 (Water Soluble)"},
    "Soluble Urea": {"N": 0.46, "P2O5": 0.00, "K2O": 0.00, "bagKg": 25, "grade": "46-0-0 (Technical Grade)"},
    "Mono Ammonium Phosphate (12:61:0)": {"N": 0.12, "P2O5": 0.61, "K2O": 0.00, "bagKg": 25, "grade": "12-61-0 (Water Soluble)"},
}


def estimate_crop_stage_and_age(crop_name: str, sowing_date_str: Optional[str], provided_stage: Optional[str]) -> Tuple[str, Optional[int]]:
    """
    Estimates crop stage and age in days from sowing date, or uses provided stage.
    """
    crop_info = CROP_PROFILES.get(crop_name, CROP_PROFILES["Tomato"])
    stages = crop_info["stages"]

    age_days = None
    if sowing_date_str:
        try:
            s_date = datetime.strptime(sowing_date_str[:10], "%Y-%m-%d").date()
            today = date.today()
            age_days = max(0, (today - s_date).days)
        except Exception:
            age_days = None

    # If stage is explicitly provided and matches one of the known stages, use it
    if provided_stage:
        for s in stages:
            if provided_stage.strip().lower() in s["name"].lower() or s["name"].lower() in provided_stage.strip().lower():
                return s["name"], age_days
        return provided_stage, age_days

    # Otherwise estimate from age
    if age_days is not None:
        for s in stages:
            min_d, max_d = s["daysRange"]
            if min_d <= age_days <= max_d:
                return s["name"], age_days
        return stages[-1]["name"], age_days

    # Default to 2nd stage if unknown
    return stages[1]["name"] if len(stages) > 1 else stages[0]["name"], age_days


def calculate_fertilizer_components_soil(
    req_n: float, req_p: float, req_k: float, area_acres: float
) -> List[Dict[str, Any]]:
    """
    Calculates granular fertilizer quantities for soil application using standard DAP, Urea, MOP.
    Transparently accounts for N supplied by DAP.
    """
    components = []

    # 1. Phosphorus using DAP (18% N, 46% P2O5)
    dap_kg_acre = 0.0
    n_from_dap = 0.0
    if req_p > 0.001:
        dap_kg_acre = req_p / 0.46
        n_from_dap = dap_kg_acre * 0.18
        total_dap = dap_kg_acre * area_acres
        bags = math.ceil(total_dap / 50) if total_dap > 0 else 0
        components.append({
            "fertilizerName": "DAP (Di-Ammonium Phosphate)",
            "nutrientGrade": "18-46-0",
            "quantityPerAcreKg": round(dap_kg_acre, 1),
            "totalQuantityKg": round(total_dap, 1),
            "commercialBags": f"{bags} bag{'s' if bags != 1 else ''} (50 kg)",
            "nutrientContribution": {
                "N": round(n_from_dap, 2),
                "P2O5": round(req_p, 2),
                "K2O": 0.0,
            },
            "calculationFormula": f"P2O5 Req ({req_p:.1f} kg) ÷ 0.46 = {dap_kg_acre:.1f} kg/acre (supplies {n_from_dap:.1f} kg N)",
        })

    # 2. Nitrogen using Urea (46% N) - deducting N already provided by DAP
    net_n_needed = max(0.0, req_n - n_from_dap)
    if net_n_needed > 0.001:
        urea_kg_acre = net_n_needed / 0.46
        total_urea = urea_kg_acre * area_acres
        bags = math.ceil(total_urea / 45) if total_urea > 0 else 0
        components.append({
            "fertilizerName": "Urea",
            "nutrientGrade": "46-0-0",
            "quantityPerAcreKg": round(urea_kg_acre, 1),
            "totalQuantityKg": round(total_urea, 1),
            "commercialBags": f"{bags} bag{'s' if bags != 1 else ''} (45 kg)",
            "nutrientContribution": {
                "N": round(net_n_needed, 2),
                "P2O5": 0.0,
                "K2O": 0.0,
            },
            "calculationFormula": f"Net N Req ({req_n:.1f} - {n_from_dap:.1f} = {net_n_needed:.1f} kg) ÷ 0.46 = {urea_kg_acre:.1f} kg/acre",
        })

    # 3. Potassium using MOP (60% K2O)
    if req_k > 0.001:
        mop_kg_acre = req_k / 0.60
        total_mop = mop_kg_acre * area_acres
        bags = math.ceil(total_mop / 50) if total_mop > 0 else 0
        components.append({
            "fertilizerName": "MOP (Muriate of Potash)",
            "nutrientGrade": "0-0-60",
            "quantityPerAcreKg": round(mop_kg_acre, 1),
            "totalQuantityKg": round(total_mop, 1),
            "commercialBags": f"{bags} bag{'s' if bags != 1 else ''} (50 kg)",
            "nutrientContribution": {
                "N": 0.0,
                "P2O5": 0.0,
                "K2O": round(req_k, 2),
            },
            "calculationFormula": f"K2O Req ({req_k:.1f} kg) ÷ 0.60 = {mop_kg_acre:.1f} kg/acre",
        })

    return components


def calculate_fertilizer_components_fertigation(
    req_n: float, req_p: float, req_k: float, area_acres: float
) -> List[Dict[str, Any]]:
    """
    Calculates water-soluble fertilizer quantities for drip fertigation (19:19:19, Potassium Nitrate, Soluble Urea).
    """
    components = []

    # If balanced NPK is needed, use 19:19:19 as base
    min_balanced = min(req_n, req_p, req_k) if (req_n > 0 and req_p > 0 and req_k > 0) else 0.0
    if min_balanced > 0.5:
        dose_19_kg_acre = min_balanced / 0.19
        total_19 = dose_19_kg_acre * area_acres
        bags = math.ceil(total_19 / 25) if total_19 > 0 else 0
        components.append({
            "fertilizerName": "Water-Soluble NPK 19:19:19",
            "nutrientGrade": "19-19-19 (100% Soluble)",
            "quantityPerAcreKg": round(dose_19_kg_acre, 1),
            "totalQuantityKg": round(total_19, 1),
            "commercialBags": f"{bags} bag{'s' if bags != 1 else ''} (25 kg)",
            "nutrientContribution": {
                "N": round(min_balanced, 2),
                "P2O5": round(min_balanced, 2),
                "K2O": round(min_balanced, 2),
            },
            "calculationFormula": f"Balanced Nutrient Target ({min_balanced:.1f} kg) ÷ 0.19 = {dose_19_kg_acre:.1f} kg/acre 19:19:19",
        })
        rem_n = max(0.0, req_n - min_balanced)
        rem_p = max(0.0, req_p - min_balanced)
        rem_k = max(0.0, req_k - min_balanced)
    else:
        rem_n, rem_p, rem_k = req_n, req_p, req_k

    # Extra K via Potassium Nitrate (13:0:45)
    if rem_k > 0.5:
        kno3_kg_acre = rem_k / 0.45
        n_from_kno3 = kno3_kg_acre * 0.13
        total_kno3 = kno3_kg_acre * area_acres
        bags = math.ceil(total_kno3 / 25) if total_kno3 > 0 else 0
        components.append({
            "fertilizerName": "Potassium Nitrate (KNO3)",
            "nutrientGrade": "13-0-45 (Water Soluble)",
            "quantityPerAcreKg": round(kno3_kg_acre, 1),
            "totalQuantityKg": round(total_kno3, 1),
            "commercialBags": f"{bags} bag{'s' if bags != 1 else ''} (25 kg)",
            "nutrientContribution": {
                "N": round(n_from_kno3, 2),
                "P2O5": 0.0,
                "K2O": round(rem_k, 2),
            },
            "calculationFormula": f"K2O Req ({rem_k:.1f} kg) ÷ 0.45 = {kno3_kg_acre:.1f} kg/acre (supplies {n_from_kno3:.1f} kg N)",
        })
        rem_n = max(0.0, rem_n - n_from_kno3)

    # Extra N via Technical Grade Urea (46% N)
    if rem_n > 0.5:
        sol_urea_kg_acre = rem_n / 0.46
        total_sol_urea = sol_urea_kg_acre * area_acres
        bags = math.ceil(total_sol_urea / 25) if total_sol_urea > 0 else 0
        components.append({
            "fertilizerName": "Soluble Urea (Technical Grade)",
            "nutrientGrade": "46-0-0 (Drip Compatible)",
            "quantityPerAcreKg": round(sol_urea_kg_acre, 1),
            "totalQuantityKg": round(total_sol_urea, 1),
            "commercialBags": f"{bags} bag{'s' if bags != 1 else ''} (25 kg)",
            "nutrientContribution": {
                "N": round(rem_n, 2),
                "P2O5": 0.0,
                "K2O": 0.0,
            },
            "calculationFormula": f"Supplemental N Req ({rem_n:.1f} kg) ÷ 0.46 = {sol_urea_kg_acre:.1f} kg/acre",
        })

    # Extra P via MAP (12:61:0) if needed
    if rem_p > 0.5:
        map_kg_acre = rem_p / 0.61
        total_map = map_kg_acre * area_acres
        bags = math.ceil(total_map / 25) if total_map > 0 else 0
        components.append({
            "fertilizerName": "Mono Ammonium Phosphate (12:61:0)",
            "nutrientGrade": "12-61-0 (Water Soluble)",
            "quantityPerAcreKg": round(map_kg_acre, 1),
            "totalQuantityKg": round(total_map, 1),
            "commercialBags": f"{bags} bag{'s' if bags != 1 else ''} (25 kg)",
            "nutrientContribution": {
                "N": round(map_kg_acre * 0.12, 2),
                "P2O5": round(rem_p, 2),
                "K2O": 0.0,
            },
            "calculationFormula": f"Supplemental P2O5 Req ({rem_p:.1f} kg) ÷ 0.61 = {map_kg_acre:.1f} kg/acre",
        })

    return components


def calculate_fertilizer_recommendation(payload: Dict[str, Any]) -> Dict[str, Any]:
    """
    Main rule-based agronomic fertilizer recommendation engine.
    """
    defaults_used: List[str] = []
    warnings: List[str] = []
    reasons: List[str] = []
    data_sources: Dict[str, str] = {
        "cropProfile": "ICAR / State Agricultural Universities (TNAU/UAS) Agronomic Benchmark",
    }

    # =========================================================================
    # 1. Validation & Crop Status Check
    # =========================================================================
    crop_status = str(payload.get("cropStatus") or payload.get("crop_status") or "PLANTED").strip().upper()
    crop_param = payload.get("crop")
    if crop_status == "NOT_PLANTED" or (crop_param is not None and not str(crop_param).strip() and crop_status != "PLANTED"):
        return {
            "available": False,
            "status": "NOT_PLANTED",
            "reason": "NO_ACTIVE_CROP",
            "message": "No crop is currently planted. Fertilizer planning paused.",
            "calculatedAt": datetime.utcnow().isoformat(),
            "crop": None,
            "variety": None,
            "cropStatus": "NOT_PLANTED",
            "cropStage": None,
            "cropAgeDays": None,
            "areaAcres": float(payload.get("areaAcres", 4.2)),
            "soilType": payload.get("soilType", "Red Loam"),
            "irrigationMethod": payload.get("irrigationMethod", "Drip Irrigation"),
            "isFertigation": False,
            "isSoilTestAdjusted": False,
            "soilTestSummary": None,
            "headline": "No Active Crop",
            "actionBadge": "Add Crop Details",
            "recommendationSummary": "No active crop. Add crop details before fertilizer planning.",
            "currentStageRecommendation": None,
            "fullCropSchedule": [],
            "totalSeasonNutrientsKgAcre": {},
            "totalSeasonFertilizersTotalKg": {},
            "applicationMethod": "N/A",
            "applicationTiming": "N/A",
            "applicationTips": ["Plant crop or update farm profile to generate customized fertilizer recommendation."],
            "warnings": ["Crop status is set to NOT_PLANTED. Fertilizer planning paused."],
            "reasons": ["No active crop in the field."],
            "dataSources": data_sources,
            "confidence": "LOW",
            "defaultsUsed": defaults_used,
            "isDemo": bool(payload.get("demo", False)),
            "disclaimer": "FarmGen provides decision support, not a substitute for laboratory soil testing or advice from a qualified agricultural professional.",
        }

    if crop_status == "HARVESTED":
        return {
            "available": False,
            "status": "HARVESTED",
            "reason": "CROP_HARVESTED",
            "message": "The crop has been harvested. Active fertilizer planning is disabled.",
            "calculatedAt": datetime.utcnow().isoformat(),
            "crop": payload.get("crop", "Tomato"),
            "variety": payload.get("variety"),
            "cropStatus": "HARVESTED",
            "cropStage": "Harvest Completed",
            "cropAgeDays": None,
            "areaAcres": float(payload.get("areaAcres", 4.2)),
            "soilType": payload.get("soilType", "Red Loam"),
            "irrigationMethod": payload.get("irrigationMethod", "Drip Irrigation"),
            "isFertigation": False,
            "isSoilTestAdjusted": False,
            "soilTestSummary": None,
            "headline": "Crop Harvested",
            "actionBadge": "Harvest Completed",
            "recommendationSummary": "Crop harvested. Fertilizer planning paused.",
            "currentStageRecommendation": None,
            "fullCropSchedule": [],
            "totalSeasonNutrientsKgAcre": {},
            "totalSeasonFertilizersTotalKg": {},
            "applicationMethod": "N/A",
            "applicationTiming": "N/A",
            "applicationTips": [
                "Field is in post-harvest resting state. Soil testing is recommended now before the next cropping cycle.",
                "Incorporate green manure or farmyard manure (FYM) during land preparation.",
            ],
            "warnings": ["Crop cycle ended. Fertilizer planning paused until next sowing."],
            "reasons": ["Crop harvested."],
            "dataSources": data_sources,
            "confidence": "HIGH",
            "defaultsUsed": defaults_used,
            "isDemo": bool(payload.get("demo", False)),
            "disclaimer": "FarmGen provides decision support, not a substitute for laboratory soil testing or advice from a qualified agricultural professional.",
        }

    # =========================================================================
    # 2. Extract & Normalize Crop, Variety, Area, Soil, Irrigation
    # =========================================================================
    crop_input = payload.get("crop")
    if not crop_input or not str(crop_input).strip():
        crop_name = "Tomato"
        defaults_used.append("Crop missing; defaulted to 'Tomato'")
    else:
        # Match crop name in CROP_PROFILES
        matched_crop = None
        for k in CROP_PROFILES.keys():
            if k.lower() in str(crop_input).lower() or str(crop_input).lower() in k.lower():
                matched_crop = k
                break
        crop_name = matched_crop or "Tomato"
        if not matched_crop:
            defaults_used.append(f"Crop '{crop_input}' mapped to nearest agronomic profile '{crop_name}'")

    variety = payload.get("variety") or "Standard Hybrid"
    sowing_date_str = payload.get("sowingDate")
    provided_stage = payload.get("cropStage")

    # Safe Area Handling
    raw_area = payload.get("areaAcres") if payload.get("areaAcres") is not None else (payload.get("acreage") or payload.get("area_acres"))
    try:
        area_acres = float(raw_area) if raw_area is not None else 4.2
        if area_acres <= 0:
            area_acres = 4.2
            defaults_used.append(f"Invalid farm area ({raw_area} acres); safely defaulted to 4.2 acres")
    except (ValueError, TypeError):
        area_acres = 4.2
        defaults_used.append(f"Unparseable farm area '{raw_area}'; safely defaulted to 4.2 acres")

    soil_type = payload.get("soilType") or "Red Loam"
    irrigation_method = payload.get("irrigationMethod") or "Drip Irrigation"
    
    # Fertigation explicit check
    is_fertigation = bool(payload.get("isFertigation", False))
    # Note: If farmer is using drip and has NOT explicitly checked fertigation, default to False (Soil application) as required by prompt!
    if is_fertigation and "drip" not in irrigation_method.lower():
        warnings.append("Fertigation selected without drip irrigation. Ensure compatible application equipment is used.")

    data_sources["farmerInput"] = "User-Provided (Crop, Variety, Area, Soil, Stage)"

    # =========================================================================
    # 3. Stage Determination
    # =========================================================================
    current_stage_name, crop_age_days = estimate_crop_stage_and_age(crop_name, sowing_date_str, provided_stage)

    # =========================================================================
    # 4. Soil Test Interpretation & Adjustment
    # =========================================================================
    soil_test_raw = payload.get("soilTest")
    is_soil_test_adjusted = False
    soil_test_summary = None
    n_factor = 1.0
    p_factor = 1.0
    k_factor = 1.0

    if soil_test_raw and isinstance(soil_test_raw, dict):
        sn = soil_test_raw.get("nitrogenKgHa")
        sp = soil_test_raw.get("phosphorusKgHa")
        sk = soil_test_raw.get("potassiumKgHa")
        sph = soil_test_raw.get("soilPh")

        test_details = []
        # Nitrogen classification (Low: < 280, Med: 280-560, High: > 560 kg/ha)
        if sn is not None:
            sn_val = float(sn)
            if sn_val < 280:
                n_factor = 1.25
                test_details.append(f"Low Soil N ({sn_val:.0f} kg/ha: +25% dose)")
            elif sn_val > 560:
                n_factor = 0.75
                test_details.append(f"High Soil N ({sn_val:.0f} kg/ha: -25% dose)")
            else:
                n_factor = 1.00
                test_details.append(f"Medium Soil N ({sn_val:.0f} kg/ha: 100% dose)")

        # Phosphorus classification (Low: < 11, Med: 11-22, High: > 22 kg/ha P2O5)
        if sp is not None:
            sp_val = float(sp)
            if sp_val < 11:
                p_factor = 1.25
                test_details.append(f"Low Soil P ({sp_val:.1f} kg/ha: +25% dose)")
            elif sp_val > 22:
                p_factor = 0.75
                test_details.append(f"High Soil P ({sp_val:.1f} kg/ha: -25% dose)")
            else:
                p_factor = 1.00
                test_details.append(f"Medium Soil P ({sp_val:.1f} kg/ha: 100% dose)")

        # Potassium classification (Low: < 120, Med: 120-280, High: > 280 kg/ha K2O)
        if sk is not None:
            sk_val = float(sk)
            if sk_val < 120:
                k_factor = 1.25
                test_details.append(f"Low Soil K ({sk_val:.0f} kg/ha: +25% dose)")
            elif sk_val > 280:
                k_factor = 0.75
                test_details.append(f"High Soil K ({sk_val:.0f} kg/ha: -25% dose)")
            else:
                k_factor = 1.00
                test_details.append(f"Medium Soil K ({sk_val:.0f} kg/ha: 100% dose)")

        # pH checks
        if sph is not None:
            sph_val = float(sph)
            if sph_val < 6.0:
                warnings.append(f"Acidic soil pH ({sph_val:.1f}). Phosphorus fixation is high; apply agricultural lime or rock phosphate.")
            elif sph_val > 8.0:
                warnings.append(f"Alkaline soil pH ({sph_val:.1f}). Micronutrient availability (Fe, Zn, Mn) is reduced; gypsum / organic matter recommended.")

        if test_details:
            is_soil_test_adjusted = True
            soil_test_summary = "Calibrated using provided laboratory soil test: " + ", ".join(test_details)
            data_sources["soilTest"] = "Laboratory Soil Test (User-Provided)"
            confidence = "HIGH"
        else:
            confidence = "MEDIUM"
            defaults_used.append("Soil test object empty; baseline agronomic recommendations applied.")
    else:
        confidence = "MEDIUM"
        soil_test_summary = "Baseline rule-based recommendation (Soil test data not provided; laboratory soil test recommended for site-specific precision)"
        data_sources["soilTest"] = "Not Provided (Regional ICAR/TNAU Baseline Used)"

    # =========================================================================
    # 5. Soil Type Texture Nuances
    # =========================================================================
    if "sandy" in soil_type.lower():
        warnings.append("Sandy loam soil has high leaching risk. Split top-dressed nitrogen into smaller, more frequent doses.")
        reasons.append("Sandy soil texture accelerates nitrogen leaching; application frequency adjusted.")
    elif "clay" in soil_type.lower() or "black" in soil_type.lower():
        reasons.append("High cation exchange capacity (CEC) in clay/black soil allows standard bulk fertilizer splits.")

    # =========================================================================
    # 6. Previous Fertilizer Application Check
    # =========================================================================
    prev_fert = payload.get("previousFertilizer")
    if prev_fert and isinstance(prev_fert, dict) and prev_fert.get("appliedRecently"):
        fert_name = prev_fert.get("fertilizerName") or "chemical fertilizer"
        qty = prev_fert.get("approxQuantityKg")
        date_str = prev_fert.get("appliedDate") or "recently"
        warnings.append(
            f"Previous application of {fert_name} recorded ({date_str}{f', ~{qty}kg' if qty else ''}). "
            f"Ensure at least 10-14 days gap before the next heavy nitrogen dose to prevent fertilizer burn."
        )
        reasons.append(f"Adjusted safety guidance based on recent {fert_name} application.")

    # =========================================================================
    # 7. Calculate Nutrient Requirements & Fertilizer Schedules
    # =========================================================================
    crop_info = CROP_PROFILES.get(crop_name, CROP_PROFILES["Tomato"])
    base_n = crop_info["totalNutrientsKgAcre"]["N"] * n_factor
    base_p = crop_info["totalNutrientsKgAcre"]["P2O5"] * p_factor
    base_k = crop_info["totalNutrientsKgAcre"]["K2O"] * k_factor

    full_schedule: List[Dict[str, Any]] = []
    total_season_fert_kg: Dict[str, float] = {}

    current_stage_rec: Optional[Dict[str, Any]] = None

    for stage_def in crop_info["stages"]:
        st_name = stage_def["name"]
        sp_n = stage_def["splitPercent"]["N"]
        sp_p = stage_def["splitPercent"]["P2O5"]
        sp_k = stage_def["splitPercent"]["K2O"]

        st_req_n = base_n * sp_n
        st_req_p = base_p * sp_p
        st_req_k = base_k * sp_k

        if is_fertigation:
            components = calculate_fertilizer_components_fertigation(st_req_n, st_req_p, st_req_k, area_acres)
            app_method = "Drip Fertigation (Water-soluble grade dissolved in fertilizer tank)"
            splits_count = 4 if "sandy" in soil_type.lower() else 3
        else:
            components = calculate_fertilizer_components_soil(st_req_n, st_req_p, st_req_k, area_acres)
            app_method = "Soil Application (Side-dressing / Broad band placement along root zone)"
            splits_count = 2 if "sandy" in soil_type.lower() else 1

        # Accumulate total season fertilizer bags
        for c in components:
            fname = c["fertilizerName"]
            total_season_fert_kg[fname] = round(total_season_fert_kg.get(fname, 0.0) + c["totalQuantityKg"], 1)

        schedule_item = {
            "stage": st_name,
            "timingDescription": stage_def["timingDescription"],
            "targetNutrients": {
                "N": round(st_req_n, 1),
                "P2O5": round(st_req_p, 1),
                "K2O": round(st_req_k, 1),
            },
            "fertilizers": components,
            "applicationMethod": app_method,
            "splitsCount": splits_count,
            "applicationTips": stage_def["tips"],
        }

        full_schedule.append(schedule_item)

        # Match current active stage
        if current_stage_name.lower() in st_name.lower() or st_name.lower() in current_stage_name.lower():
            current_stage_rec = schedule_item

    # If current stage not matched directly, default to first or second
    if not current_stage_rec and full_schedule:
        current_stage_rec = full_schedule[0]

    # =========================================================================
    # 8. Build Headline & Summary
    # =========================================================================
    if current_stage_rec and current_stage_rec["fertilizers"]:
        primary_fert = current_stage_rec["fertilizers"][0]
        fert_summary_str = ", ".join([f"{f['quantityPerAcreKg']} kg/ac {f['fertilizerName']}" for f in current_stage_rec["fertilizers"]])
        headline = f"Apply {primary_fert['fertilizerName']} for {current_stage_rec['stage']}"
        action_badge = f"{current_stage_rec['stage']} Application"
        recommendation_summary = (
            f"For {crop_name} ({variety}) at {current_stage_rec['stage']} stage across {area_acres} acres: "
            f"Recommended dose is {fert_summary_str} ({primary_fert['totalQuantityKg']} kg total field requirement). "
            f"{'Applied via precision drip fertigation.' if is_fertigation else 'Applied via side-dressing along root zone.'}"
        )
        app_timing = current_stage_rec["timingDescription"]
        app_method = current_stage_rec["applicationMethod"]
        app_tips = current_stage_rec["applicationTips"]
    else:
        headline = f"Fertilizer Maintenance for {current_stage_name}"
        action_badge = "Nutrient Monitoring"
        recommendation_summary = f"No heavy chemical fertilizer recommended for {crop_name} during the {current_stage_name} phase to prevent lodging or late vegetative flush."
        app_timing = "Maturity / Ripening Phase"
        app_method = "Maintenance / Irrigation Only"
        app_tips = ["Maintain adequate soil moisture without chemical nitrogen addition."]

    reasons.append(f"Formulated for {crop_name} nutrient uptake curves at {current_stage_name} stage.")
    if is_fertigation:
        reasons.append("Drip fertigation efficiency improves nutrient uptake by 25-35% compared to surface broadcast.")

    return {
        "available": True,
        "status": "SUCCESS",
        "calculatedAt": datetime.utcnow().isoformat(),
        "crop": crop_name,
        "variety": variety,
        "cropStatus": crop_status,
        "cropStage": current_stage_name,
        "cropAgeDays": crop_age_days,
        "areaAcres": area_acres,
        "soilType": soil_type,
        "irrigationMethod": irrigation_method,
        "isFertigation": is_fertigation,
        "isSoilTestAdjusted": is_soil_test_adjusted,
        "soilTestSummary": soil_test_summary,
        "headline": headline,
        "actionBadge": action_badge,
        "recommendationSummary": recommendation_summary,
        "currentStageRecommendation": current_stage_rec,
        "fullCropSchedule": full_schedule,
        "totalSeasonNutrientsKgAcre": {
            "N": round(base_n, 1),
            "P2O5": round(base_p, 1),
            "K2O": round(base_k, 1),
        },
        "totalSeasonFertilizersTotalKg": total_season_fert_kg,
        "applicationMethod": app_method,
        "applicationTiming": app_timing,
        "applicationTips": app_tips,
        "warnings": warnings,
        "reasons": reasons,
        "dataSources": data_sources,
        "confidence": confidence,
        "defaultsUsed": defaults_used,
        "isDemo": bool(payload.get("demo", False)),
        "disclaimer": "FarmGen provides decision support, not a substitute for laboratory soil testing or advice from a qualified agricultural professional.",
    }
