import logging
import json
import os
from datetime import datetime, date, timezone, timedelta
from typing import Dict, Any, Optional, Tuple, List, Union

from python_backend.models.farm_state import (
    CropLifecycleStatus,
    CropDetail,
    FarmState,
    FarmerProfile,
    FarmerLoginRequest,
)
from python_backend.database.postgres import (
    init_db,
    is_postgres_available,
    db_save_farmer,
    db_get_farmer,
    db_list_farmers,
    db_save_farm,
    db_get_farm,
    db_list_farms,
    db_delete_farm,
    db_set_app_state,
    db_get_app_state,
)

logger = logging.getLogger("farmgen.farm_state")

# Known varieties for agronomic cross-verification to prevent silent mismatches
KNOWN_CROP_VARIETIES: Dict[str, List[str]] = {
    "tomato": ["arka rakshak", "arka vikas", "pusa ruby", "vaishnavi", "avtar", "namdhari", "rashmi"],
    "sugarcane": ["co 86032", "co 0238", "co 86027", "co 92005", "nayanam", "coc 671"],
    "rice": ["bpt 5204", "sona masuri", "ir64", "cr 1009", "ponni", "adt 45", "swarna", "co 51", "deluxe"],
    "paddy": ["bpt 5204", "sona masuri", "ir64", "cr 1009", "ponni", "adt 45", "swarna", "co 51", "deluxe"],
    "cotton": ["bt cotton", "rch 2", "bunny", "dch 32", "suraj", "bollgard"],
    "maize": ["pioneer", "dekalb", "ganga 11", "shaktiman", "co 6"],
    "groundnut": ["tmv 7", "jl 24", "kadiri 6", "tag 24", "dharani", "vri 2"],
    "chilli": ["guntur sannam", "byadagi", "pusa jwala", "arka meghana"],
    "banana": ["grand naine", "robusta", "nendran", "red banana", "poovan", "rasthali"],
}

# Crop calendar stage progression (days from sowing)
CROP_CALENDAR: Dict[str, List[Dict[str, Any]]] = {
    "tomato": [
        {"stage": "Initial / Transplanting", "min_days": 0, "max_days": 15},
        {"stage": "Vegetative Growth", "min_days": 16, "max_days": 35},
        {"stage": "Flowering & Fruit Setting", "min_days": 36, "max_days": 65},
        {"stage": "Fruit Development & Ripening", "min_days": 66, "max_days": 100},
        {"stage": "Harvesting", "min_days": 101, "max_days": 130},
    ],
    "sugarcane": [
        {"stage": "Germination", "min_days": 0, "max_days": 35},
        {"stage": "Tillering & Formative", "min_days": 36, "max_days": 100},
        {"stage": "Grand Growth", "min_days": 101, "max_days": 270},
        {"stage": "Ripening & Maturity", "min_days": 271, "max_days": 360},
    ],
    "maize": [
        {"stage": "Emergence & Seedling", "min_days": 0, "max_days": 20},
        {"stage": "Vegetative Growth", "min_days": 21, "max_days": 45},
        {"stage": "Tasseling & Silking", "min_days": 46, "max_days": 70},
        {"stage": "Grain Filling", "min_days": 71, "max_days": 95},
        {"stage": "Maturity", "min_days": 96, "max_days": 120},
    ],
    "rice": [
        {"stage": "Transplanting / Nursery", "min_days": 0, "max_days": 15},
        {"stage": "Active Tillering", "min_days": 16, "max_days": 35},
        {"stage": "Panicle Initiation", "min_days": 36, "max_days": 60},
        {"stage": "Flowering / Heading", "min_days": 61, "max_days": 85},
        {"stage": "Grain Ripening / Maturity", "min_days": 86, "max_days": 120},
    ],
    "paddy": [
        {"stage": "Transplanting / Nursery", "min_days": 0, "max_days": 15},
        {"stage": "Active Tillering", "min_days": 16, "max_days": 35},
        {"stage": "Panicle Initiation", "min_days": 36, "max_days": 60},
        {"stage": "Flowering / Heading", "min_days": 61, "max_days": 85},
        {"stage": "Grain Ripening / Maturity", "min_days": 86, "max_days": 120},
    ],
    "cotton": [
        {"stage": "Emergence & Seedling", "min_days": 0, "max_days": 25},
        {"stage": "Vegetative & Squaring", "min_days": 26, "max_days": 60},
        {"stage": "Flowering & Boll Formation", "min_days": 61, "max_days": 110},
        {"stage": "Boll Opening & Maturity", "min_days": 111, "max_days": 160},
    ],
    "groundnut": [
        {"stage": "Germination & Emergence", "min_days": 0, "max_days": 15},
        {"stage": "Vegetative Growth", "min_days": 16, "max_days": 30},
        {"stage": "Flowering & Pegging", "min_days": 31, "max_days": 55},
        {"stage": "Pod Development", "min_days": 56, "max_days": 85},
        {"stage": "Maturity & Harvesting", "min_days": 86, "max_days": 115},
    ],
}

DEFAULT_DEMO_COORDINATES = {"lat": 10.95738, "lng": 78.08198}
DEFAULT_DEMO_POLYGON = [
    [10.95786, 78.08122],
    [10.95801, 78.08244],
    [10.95746, 78.08258],
    [10.95686, 78.08249],
    [10.95674, 78.08136],
]

# Central Repository of Farms to support Farm Switching without leaking data
_FARM_STORE: Dict[str, Dict[str, Any]] = {
    "farm-karur-01": {
        "farm_id": "farm-karur-01",
        "farm_name": "Green Valley Farm",
        "location": "Karur, Tamil Nadu",
        "district": "Karur",
        "state": "Tamil Nadu",
        "area_acres": 4.21,
        "area_hectares": 1.70,
        "boundary_polygon": DEFAULT_DEMO_POLYGON,
        "coordinates": DEFAULT_DEMO_COORDINATES,
        "soil_type": "Red Loam",
        "soil_test": {
            "nitrogenStatus": "LOW",
            "phosphorusStatus": "MEDIUM",
            "potassiumStatus": "HIGH",
            "ph": 6.8,
            "ec": 0.45,
            "organicCarbon": 0.52,
        },
        "crop_status": CropLifecycleStatus.PLANTED.value,
        "crop_name": "Tomato",
        "variety": "Arka Rakshak (Hybrid)",
        "sowing_date": "2026-07-15",
        "expected_harvest_date": "2026-10-30",
        "harvest_date": None,
        "growth_stage": "Flowering & Fruit Setting",
        "irrigation_method": "Drip Irrigation",
        "pump_flow_rate_lph": 4500.0,
        "is_demo": True,
    },
    "farm-karur-02": {
        "farm_id": "farm-karur-02",
        "farm_name": "Cauvery River Farm",
        "location": "Karur, Tamil Nadu",
        "district": "Karur",
        "state": "Tamil Nadu",
        "area_acres": 3.50,
        "area_hectares": 1.42,
        "boundary_polygon": [
            [10.9810, 78.0920],
            [10.9825, 78.0945],
            [10.9805, 78.0960],
            [10.9790, 78.0930],
        ],
        "coordinates": {"lat": 10.9805, "lng": 78.0938},
        "soil_type": "Alluvial Loam",
        "soil_test": {
            "nitrogenStatus": "MEDIUM",
            "phosphorusStatus": "MEDIUM",
            "potassiumStatus": "MEDIUM",
            "ph": 7.2,
        },
        "crop_status": CropLifecycleStatus.PLANTED.value,
        "crop_name": "Sugarcane",
        "variety": "CO 86032",
        "sowing_date": "2026-03-10",
        "expected_harvest_date": "2027-02-15",
        "harvest_date": None,
        "growth_stage": "Grand Growth",
        "irrigation_method": "Drip Irrigation",
        "pump_flow_rate_lph": 5000.0,
        "is_demo": True,
    },
    "farm-namakkal-03": {
        "farm_id": "farm-namakkal-03",
        "farm_name": "Drylands Plot",
        "location": "Namakkal, Tamil Nadu",
        "district": "Namakkal",
        "state": "Tamil Nadu",
        "area_acres": 2.00,
        "area_hectares": 0.81,
        "boundary_polygon": [
            [11.2210, 78.1650],
            [11.2225, 78.1675],
            [11.2205, 78.1690],
            [11.2190, 78.1660],
        ],
        "coordinates": {"lat": 11.2205, "lng": 78.1668},
        "soil_type": "Red Sandy Loam",
        "soil_test": None,
        "crop_status": CropLifecycleStatus.NOT_PLANTED.value,
        "crop_name": None,
        "variety": None,
        "sowing_date": None,
        "expected_harvest_date": None,
        "harvest_date": None,
        "growth_stage": None,
        "irrigation_method": "Drip",
        "pump_flow_rate_lph": 3000.0,
        "is_demo": True,
    },
    "farm-salem-04": {
        "farm_id": "farm-salem-04",
        "farm_name": "Salem Organic Plot",
        "location": "Salem, Tamil Nadu",
        "district": "Salem",
        "state": "Tamil Nadu",
        "area_acres": 1.80,
        "area_hectares": 0.73,
        "boundary_polygon": [
            [11.6620, 78.1440],
            [11.6640, 78.1465],
            [11.6615, 78.1480],
            [11.6600, 78.1450],
        ],
        "coordinates": {"lat": 11.6620, "lng": 78.1458},
        "soil_type": "Clay Loam",
        "soil_test": None,
        "crop_status": CropLifecycleStatus.HARVESTED.value,
        "crop_name": "Rice",
        "variety": "Ponni",
        "sowing_date": "2026-03-01",
        "expected_harvest_date": "2026-07-10",
        "harvest_date": "2026-07-08",
        "growth_stage": None,
        "irrigation_method": "Flood",
        "pump_flow_rate_lph": 6000.0,
        "is_demo": True,
    },
}

_ACTIVE_FARM_ID: str = "farm-karur-01"

DEFAULT_FARMER = {
    "farmer_id": "FARM001",
    "farmer_name": "Murugan",
    "language": "en",
    "unit_preference": "metric",
    "created_at": "2026-09-01T00:00:00Z",
    "updated_at": "2026-09-14T00:00:00Z",
}

_FARMER_STORE: Dict[str, Dict[str, Any]] = {
    "FARM001": {
        "farmer_id": "FARM001",
        "farmer_name": "Murugan",
        "language": "en",
        "unit_preference": "metric",
        "created_at": "2026-09-01T00:00:00Z",
        "updated_at": "2026-09-14T00:00:00Z",
    }
}

_ACTIVE_FARMER_ID: str = "FARM001"

DATA_DIR = os.path.join(os.path.dirname(__file__), "..", "data")
STORE_FILE_PATH = os.path.join(DATA_DIR, "farm_state_store.json")

def _save_store_to_disk(target_farmer: Optional[str] = None, target_farm: Optional[str] = None) -> None:
    # 1. Primary PostgreSQL / SQLite persistence (only sync active or updated entities to stay non-blocking)
    try:
        if target_farmer and target_farmer in _FARMER_STORE:
            db_save_farmer(_FARMER_STORE[target_farmer])
        elif _ACTIVE_FARMER_ID and _ACTIVE_FARMER_ID in _FARMER_STORE:
            db_save_farmer(_FARMER_STORE[_ACTIVE_FARMER_ID])

        if target_farm and target_farm in _FARM_STORE:
            db_save_farm(_FARM_STORE[target_farm])
        elif _ACTIVE_FARM_ID and _ACTIVE_FARM_ID in _FARM_STORE:
            db_save_farm(_FARM_STORE[_ACTIVE_FARM_ID])

        db_set_app_state("active_farmer_id", _ACTIVE_FARMER_ID)
        db_set_app_state("active_farm_id", _ACTIVE_FARM_ID)
    except Exception as e:
        logger.warning(f"Failed to sync to database: {e}")

    # 2. Local JSON backup persistence
    try:
        os.makedirs(DATA_DIR, exist_ok=True)
        data = {
            "active_farmer_id": _ACTIVE_FARMER_ID,
            "farmers": _FARMER_STORE,
            "active_farm_id": _ACTIVE_FARM_ID,
            "farms": _FARM_STORE,
        }
        with open(STORE_FILE_PATH, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2, ensure_ascii=False)
    except Exception as e:
        logger.warning(f"Failed to persist farm store to disk: {e}")

def _load_store_from_disk() -> None:
    global _ACTIVE_FARM_ID, _ACTIVE_FARMER_ID

    # 1. Initialize PostgreSQL if available
    pg_ready = False
    try:
        pg_ready = init_db()
    except Exception as e:
        logger.warning(f"Database init check: {e}")

    # 2. If PostgreSQL has existing records, load them directly (production source of truth)
    if pg_ready:
        try:
            db_farmers = db_list_farmers()
            db_farms = db_list_farms()
            active_farmer = db_get_app_state("active_farmer_id")
            active_farm = db_get_app_state("active_farm_id")

            if db_farms:
                for f in db_farmers:
                    _FARMER_STORE[f["farmer_id"]] = f
                for f in db_farms:
                    _FARM_STORE[f["farm_id"]] = f
                if active_farmer and active_farmer in _FARMER_STORE:
                    _ACTIVE_FARMER_ID = active_farmer
                if active_farm and active_farm in _FARM_STORE:
                    _ACTIVE_FARM_ID = active_farm
                logger.info(f"Loaded {len(_FARM_STORE)} farms and {len(_FARMER_STORE)} farmers from PostgreSQL.")
                return
        except Exception as e:
            logger.warning(f"Failed to query from PostgreSQL: {e}")

    # 3. Load from disk backup if PostgreSQL is empty or not yet seeded
    if os.path.exists(STORE_FILE_PATH):
        try:
            with open(STORE_FILE_PATH, "r", encoding="utf-8") as f:
                data = json.load(f)

            # Load Farmers
            loaded_farmers = data.get("farmers")
            if isinstance(loaded_farmers, dict) and len(loaded_farmers) > 0:
                for fid, fprofile in loaded_farmers.items():
                    if isinstance(fprofile, dict) and "farmer_id" in fprofile:
                        _FARMER_STORE[fid] = fprofile

            loaded_active_farmer = data.get("active_farmer_id")
            if loaded_active_farmer and loaded_active_farmer in _FARMER_STORE:
                _ACTIVE_FARMER_ID = loaded_active_farmer

            # Load Farms
            loaded_farms = data.get("farms")
            if isinstance(loaded_farms, dict) and len(loaded_farms) > 0:
                from python_backend.utils.geo import validate_farm_boundary
                for fid, fdict in loaded_farms.items():
                    if not isinstance(fdict, dict):
                        continue
                    is_valid, err_msg, area_acres, bbox = validate_farm_boundary(fdict)
                    if not is_valid:
                        logger.warning(f"Skipping invalid farm {fid} from disk store: {err_msg}")
                        continue
                    if "farmer_id" not in fdict:
                        fdict["farmer_id"] = "FARM001"
                    _FARM_STORE[fid] = fdict

            loaded_active = data.get("active_farm_id")
            if loaded_active and loaded_active in _FARM_STORE:
                _ACTIVE_FARM_ID = loaded_active
            elif "farm-karur-01" in _FARM_STORE:
                _ACTIVE_FARM_ID = "farm-karur-01"
            elif len(_FARM_STORE) > 0:
                _ACTIVE_FARM_ID = list(_FARM_STORE.keys())[0]

            logger.info(f"Loaded {len(_FARM_STORE)} valid farms from disk store (Active: {_ACTIVE_FARM_ID}, Farmer: {_ACTIVE_FARMER_ID})")
        except Exception as e:
            logger.warning(f"Failed to load farm store from disk: {e}")

    # 4. If PostgreSQL is initialized, migrate/seed current data into PostgreSQL
    if pg_ready:
        try:
            for f in _FARMER_STORE.values():
                db_save_farmer(f)
            for f in _FARM_STORE.values():
                db_save_farm(f)
            db_set_app_state("active_farmer_id", _ACTIVE_FARMER_ID)
            db_set_app_state("active_farm_id", _ACTIVE_FARM_ID)
            logger.info("Migrated initial farmer and farm data into PostgreSQL successfully.")
        except Exception as e:
            logger.warning(f"Failed to seed data into PostgreSQL: {e}")

# Attempt loading from disk store on module import
_load_store_from_disk()


# ==============================================================================
# Farmer Profile & Session Helpers
# ==============================================================================

def get_active_farmer_id() -> str:
    global _ACTIVE_FARMER_ID
    return _ACTIVE_FARMER_ID


def set_active_farmer_id(farmer_id: str) -> bool:
    global _ACTIVE_FARMER_ID
    if farmer_id in _FARMER_STORE:
        _ACTIVE_FARMER_ID = farmer_id
        _save_store_to_disk()
        return True
    return False


def get_farmer_profile(farmer_id: Optional[str] = None) -> Dict[str, Any]:
    fid = farmer_id or _ACTIVE_FARMER_ID
    if fid in _FARMER_STORE:
        return dict(_FARMER_STORE[fid])
    if _ACTIVE_FARMER_ID in _FARMER_STORE:
        return dict(_FARMER_STORE[_ACTIVE_FARMER_ID])
    return dict(_FARMER_STORE.get("FARM001", DEFAULT_FARMER))


def update_farmer_profile(payload: Dict[str, Any]) -> Dict[str, Any]:
    global _ACTIVE_FARMER_ID
    old_fid = _ACTIVE_FARMER_ID
    fid = str(payload.get("farmer_id") or payload.get("farmerId") or _ACTIVE_FARMER_ID).strip()
    if not fid:
        fid = "FARM001"

    now_iso = datetime.now(timezone.utc).isoformat()
    fname = str(payload.get("farmer_name") or payload.get("farmerName") or "").strip()
    if not fname and fid in _FARMER_STORE:
        fname = _FARMER_STORE[fid].get("farmer_name", "Murugan")
    if not fname:
        fname = "Murugan"

    if fid not in _FARMER_STORE:
        _FARMER_STORE[fid] = {
            "farmer_id": fid,
            "farmer_name": fname,
            "language": str(payload.get("language") or "en").strip(),
            "unit_preference": str(payload.get("unit_preference") or payload.get("unit") or "metric").strip(),
            "created_at": now_iso,
            "updated_at": now_iso,
        }
    else:
        profile = _FARMER_STORE[fid]
        if "farmer_name" in payload or "farmerName" in payload:
            profile["farmer_name"] = fname
        if "language" in payload:
            profile["language"] = str(payload["language"]).strip()
        if "unit_preference" in payload or "unit" in payload:
            profile["unit_preference"] = str(payload.get("unit_preference") or payload.get("unit")).strip()
        profile["updated_at"] = now_iso

    _ACTIVE_FARMER_ID = fid

    # Reassociate farms: active farm is always associated with the active farmer ID
    if _ACTIVE_FARM_ID in _FARM_STORE:
        _FARM_STORE[_ACTIVE_FARM_ID]["farmer_id"] = fid
    # Also if the user changed farmer ID, update any farms previously tagged with old_fid to fid
    if old_fid and old_fid != fid:
        for f in _FARM_STORE.values():
            if f.get("farmer_id") == old_fid:
                f["farmer_id"] = fid

    _save_store_to_disk()
    
    # Issue a session token for this farmer so browser /api/auth/me retains session
    import secrets
    from python_backend.database.postgres import db_save_user_session
    token = secrets.token_hex(32)
    expires_at = datetime.now(timezone.utc) + timedelta(days=7)
    db_save_user_session(token, fid, "FARMER", expires_at)
    res_dict = dict(_FARMER_STORE[fid])
    res_dict["token"] = token
    return res_dict


def list_all_farmers() -> List[Dict[str, Any]]:
    return list(_FARMER_STORE.values())


def farmer_login(farmer_id: str, farmer_name: Optional[str] = None) -> Dict[str, Any]:
    global _ACTIVE_FARMER_ID, _ACTIVE_FARM_ID
    fid = str(farmer_id or "FARM001").strip()
    now_iso = datetime.now(timezone.utc).isoformat()

    if fid in _FARMER_STORE:
        if farmer_name and str(farmer_name).strip():
            _FARMER_STORE[fid]["farmer_name"] = str(farmer_name).strip()
            _FARMER_STORE[fid]["updated_at"] = now_iso
    else:
        _FARMER_STORE[fid] = {
            "farmer_id": fid,
            "farmer_name": str(farmer_name).strip() if (farmer_name and str(farmer_name).strip()) else f"Farmer {fid}",
            "language": "en",
            "unit_preference": "metric",
            "created_at": now_iso,
            "updated_at": now_iso,
        }

    _ACTIVE_FARMER_ID = fid

    # Select the first farm of this farmer, or default farm
    farmer_farms = [f for f in _FARM_STORE.values() if f.get("farmer_id") == fid]
    if farmer_farms:
        _ACTIVE_FARM_ID = farmer_farms[0]["farm_id"]
    elif fid == "FARM001" and "farm-karur-01" in _FARM_STORE:
        _ACTIVE_FARM_ID = "farm-karur-01"

    _save_store_to_disk()
    
    # Issue a session token for this farmer so browser /api/auth/me retains session
    import secrets
    from python_backend.database.postgres import db_save_user_session
    token = secrets.token_hex(32)
    expires_at = datetime.now(timezone.utc) + timedelta(days=7)
    db_save_user_session(token, fid, "FARMER", expires_at)
    res_dict = dict(_FARMER_STORE[fid])
    res_dict["token"] = token
    return res_dict


def farmer_logout() -> Dict[str, Any]:
    return {"success": True, "message": "Logged out successfully"}


# ==============================================================================
# Farm Repository Operations
# ==============================================================================

def get_active_farm_id() -> str:
    global _ACTIVE_FARM_ID
    return _ACTIVE_FARM_ID


def set_active_farm_id(farm_id: str) -> bool:
    global _ACTIVE_FARM_ID
    if farm_id in _FARM_STORE:
        _ACTIVE_FARM_ID = farm_id
        _save_store_to_disk()
        return True
    return False


def delete_farm(farm_id: str) -> bool:
    global _ACTIVE_FARM_ID
    if farm_id in _FARM_STORE:
        del _FARM_STORE[farm_id]
        try:
            db_delete_farm(farm_id)
        except Exception as e:
            logger.warning(f"Failed to delete farm from PostgreSQL: {e}")
        if _ACTIVE_FARM_ID == farm_id:
            remaining = list(_FARM_STORE.keys())
            _ACTIVE_FARM_ID = remaining[0] if remaining else "farm-karur-01"
        _save_store_to_disk()
        return True
    return False


def reset_demo_farm() -> Dict[str, Any]:
    global _ACTIVE_FARM_ID
    _FARM_STORE["farm-karur-01"] = {
        "farm_id": "farm-karur-01",
        "farmer_id": "FARM001",
        "farm_name": "Green Valley Farm",
        "location": "Karur, Tamil Nadu",
        "district": "Karur",
        "state": "Tamil Nadu",
        "area_acres": 4.21,
        "area_hectares": 1.70,
        "boundary_polygon": DEFAULT_DEMO_POLYGON,
        "coordinates": DEFAULT_DEMO_COORDINATES,
        "soil_type": "Red Loam",
        "soil_test": {
            "nitrogenStatus": "LOW",
            "phosphorusStatus": "MEDIUM",
            "potassiumStatus": "HIGH",
            "ph": 6.8,
            "ec": 0.45,
            "organicCarbon": 0.52,
        },
        "crop_status": CropLifecycleStatus.PLANTED.value,
        "crop_name": "Tomato",
        "variety": "Arka Rakshak (Hybrid)",
        "sowing_date": "2026-07-15",
        "expected_harvest_date": "2026-10-30",
        "harvest_date": None,
        "growth_stage": "Flowering & Fruit Setting",
        "irrigation_method": "Drip Irrigation",
        "pump_flow_rate_lph": 4500.0,
        "is_demo": True,
    }
    _ACTIVE_FARM_ID = "farm-karur-01"
    _save_store_to_disk()
    return _FARM_STORE["farm-karur-01"]


def list_all_farms(farmer_id: Optional[str] = None) -> List[Dict[str, Any]]:
    target_farmer = farmer_id or _ACTIVE_FARMER_ID
    if target_farmer:
        matched = [f for f in _FARM_STORE.values() if f.get("farmer_id") == target_farmer or (target_farmer == "FARM001" and not f.get("farmer_id"))]
        if matched:
            return matched
    return list(_FARM_STORE.values())


def validate_crop_variety_consistency(crop: Optional[str], variety: Optional[str]) -> Tuple[bool, Optional[str]]:
    """
    Checks if a variety is known to belong to a different crop.
    Never silently corrects the user's data; issues a clear diagnostic warning.
    """
    if not crop or not variety:
        return True, None

    crop_lower = crop.strip().lower()
    variety_lower = variety.strip().lower()

    # 1. If variety matches current crop's registered varieties, it is definitively valid
    current_crop_varieties = KNOWN_CROP_VARIETIES.get(crop_lower, [])
    for v in current_crop_varieties:
        if v in variety_lower:
            return True, None

    # 2. Check if it matches another crop's exclusive variety
    for other_crop, known_varieties in KNOWN_CROP_VARIETIES.items():
        if other_crop == crop_lower or (crop_lower in ("rice", "paddy") and other_crop in ("rice", "paddy")):
            continue
        for v in known_varieties:
            if v in variety_lower:
                warning_msg = (
                    f"Crop/variety mismatch: Variety '{variety}' is traditionally registered for "
                    f"{other_crop.capitalize()}, but crop is currently set to {crop}."
                )
                logger.warning(warning_msg)
                return False, warning_msg

    return True, None


def estimate_growth_stage_from_calendar(crop_name: Optional[str], sowing_date_str: Optional[str]) -> Tuple[Optional[str], Optional[int]]:
    """
    Deterministically computes growth stage and age in days from sowing date.
    """
    if not crop_name or not sowing_date_str:
        return None, None

    try:
        s_date = datetime.strptime(sowing_date_str[:10], "%Y-%m-%d").date()
        today = date.today()
        age_days = max(0, (today - s_date).days)
    except Exception:
        return None, None

    crop_key = crop_name.strip().lower()
    calendar = CROP_CALENDAR.get(crop_key)
    if not calendar:
        # Generic default calendar
        if age_days <= 20:
            return "Vegetative / Early", age_days
        elif age_days <= 60:
            return "Active Growth", age_days
        elif age_days <= 100:
            return "Flowering & Fruiting", age_days
        else:
            return "Maturity / Ripening", age_days

    for item in calendar:
        if item["min_days"] <= age_days <= item["max_days"]:
            return item["stage"], age_days

    last_stage = calendar[-1]["stage"]
    return last_stage, age_days


def build_normalized_farm_state(raw: Dict[str, Any]) -> FarmState:
    """
    Transforms raw dictionary into a strictly validated, normalized FarmState.
    Enforces deterministic crop lifecycle rules:
    - NOT_PLANTED -> crop is None, recommendations disabled
    - PLANTED -> requires crop and sowing date, calculates growth stage, recommendations enabled
    - HARVESTED -> preserves historical crop, disables active recommendations
    """
    crop_name = raw.get("crop_name") or raw.get("crop")
    status_raw = str(raw.get("crop_status") or raw.get("cropStatus") or "").strip().upper()
    if not status_raw or status_raw not in (CropLifecycleStatus.NOT_PLANTED.value, CropLifecycleStatus.PLANTED.value, CropLifecycleStatus.HARVESTED.value):
        status_raw = CropLifecycleStatus.PLANTED.value if (crop_name and str(crop_name).strip()) else CropLifecycleStatus.NOT_PLANTED.value

    crop_status = CropLifecycleStatus(status_raw)
    variety = raw.get("variety") or raw.get("cropVariety")
    sowing_date = raw.get("sowing_date") or raw.get("sowingDate")
    expected_harvest_date = raw.get("expected_harvest_date") or raw.get("expectedHarvestDate")
    harvest_date = raw.get("harvest_date") or raw.get("harvestDate")

    warnings: List[str] = list(raw.get("warnings") or [])

    # Lifecycle Rule 1: NOT_PLANTED
    if crop_status == CropLifecycleStatus.NOT_PLANTED:
        crop_name = None
        variety = None
        sowing_date = None
        expected_harvest_date = None
        harvest_date = None
        growth_stage = None
        crop_age_days = None
        crop_detail = None
        irrigation_enabled = False
        fertilizer_enabled = False
        crop_health_enabled = False
        market_enabled = False

    # Lifecycle Rule 2: PLANTED
    elif crop_status == CropLifecycleStatus.PLANTED:
        if not crop_name:
            # If marked planted but no crop specified, record warning and fallback to NOT_PLANTED
            warnings.append("Farm is marked as PLANTED but no crop name is provided. Transitioned to NOT_PLANTED.")
            crop_status = CropLifecycleStatus.NOT_PLANTED
            crop_name = None
            variety = None
            sowing_date = None
            expected_harvest_date = None
            harvest_date = None
            growth_stage = None
            crop_age_days = None
            crop_detail = None
            irrigation_enabled = False
            fertilizer_enabled = False
            crop_health_enabled = False
            market_enabled = False
        else:
            # Validate variety consistency
            is_valid_variety, variety_warning = validate_crop_variety_consistency(crop_name, variety)
            if not is_valid_variety and variety_warning:
                warnings.append(variety_warning)

            # Growth stage calculation
            est_stage, age = estimate_growth_stage_from_calendar(crop_name, sowing_date)
            provided_stage = raw.get("growth_stage") or raw.get("cropStage")
            growth_stage = provided_stage if provided_stage else est_stage
            crop_age_days = age

            crop_detail = CropDetail(
                name=crop_name,
                variety=variety,
                sowing_date=sowing_date,
                expected_harvest_date=expected_harvest_date,
                harvest_date=None,
                growth_stage=growth_stage,
                crop_age_days=crop_age_days,
            )
            irrigation_enabled = True
            fertilizer_enabled = True
            crop_health_enabled = True
            market_enabled = True

    # Lifecycle Rule 3: HARVESTED
    else:  # HARVESTED
        # Preserve historical crop info, but disable current growth stage and active recommendations
        crop_detail = CropDetail(
            name=crop_name,
            variety=variety,
            sowing_date=sowing_date,
            expected_harvest_date=expected_harvest_date,
            harvest_date=harvest_date,
            growth_stage=None,  # Disabled for harvested
            crop_age_days=None,
        )
        growth_stage = None
        irrigation_enabled = False
        fertilizer_enabled = False
        crop_health_enabled = False
        market_enabled = False

    # Extract geometry coordinates
    from python_backend.utils.geo import extract_polygon_coordinates, compute_polygon_area_sqm
    poly_coords = extract_polygon_coordinates(raw)

    calc_acres = None
    calculated_center = None
    derived_boundary_polygon = raw.get("boundary_polygon") or raw.get("boundaryPolygon")
    derived_boundary_geojson = raw.get("boundary_geojson") or raw.get("boundary")

    if poly_coords and len(poly_coords) > 0 and len(poly_coords[0]) >= 3:
        ring = poly_coords[0]
        pts = ring[:-1] if (len(ring) > 3 and ring[0] == ring[-1]) else ring
        try:
            sqm = compute_polygon_area_sqm(ring)
            if sqm > 10.0:
                calc_acres = round(sqm / 4046.8564, 2)
        except Exception:
            calc_acres = None

        if pts:
            c_lng = sum(p[0] for p in pts) / len(pts)
            c_lat = sum(p[1] for p in pts) / len(pts)
            calculated_center = {"lat": round(c_lat, 6), "lng": round(c_lng, 6)}

            # Generate boundary_polygon ([lat, lng]) and boundary_geojson ([lng, lat])
            # Guarantee boundary_polygon is always Leaflet [lat, lng] format:
            derived_boundary_polygon = [[round(p[1], 6), round(p[0], 6)] for p in pts]
            
            closed_ring = [[round(p[0], 6), round(p[1], 6)] for p in pts] + [[round(pts[0][0], 6), round(pts[0][1], 6)]]
            derived_boundary_geojson = {"type": "Polygon", "coordinates": [closed_ring]}

    # Priority for area:
    # 1. Explicit override if area was specifically updated without polygon change
    # 2. Calculated from drawn polygon
    # 3. Explicitly passed area
    # 4. Default (only if demo)
    explicit_acres = raw.get("area_acres") if raw.get("area_acres") is not None else raw.get("areaAcres")
    if raw.get("_explicit_area") and explicit_acres is not None:
        try:
            area_acres = float(explicit_acres)
        except (ValueError, TypeError):
            area_acres = calc_acres if calc_acres is not None else (4.21 if raw.get("is_demo", True) else 0.0)
    elif calc_acres is not None and calc_acres > 0:
        area_acres = calc_acres
    elif explicit_acres is not None:
        try:
            area_acres = float(explicit_acres)
        except (ValueError, TypeError):
            area_acres = 4.21 if raw.get("is_demo", True) else 0.0
    else:
        area_acres = 4.21 if raw.get("is_demo", True) else 0.0

    area_hectares = round(area_acres * 0.404686, 2)

    # Coordinates: prioritize centroid of actual polygon
    coordinates = calculated_center or raw.get("coordinates") or DEFAULT_DEMO_COORDINATES

    farm_id = str(raw.get("farm_id") or raw.get("id") or "farm-karur-01")
    is_demo = bool(raw.get("is_demo", True)) if raw.get("is_demo") is not None else (farm_id.startswith("farm-karur-01"))

    location_str = str(raw.get("location") or raw.get("locationName") or "Karur, Tamil Nadu")
    district_str = raw.get("district")
    if not district_str:
        district_str = location_str.split(",")[0].strip() if location_str else "Karur"

    farm_state = FarmState(
        farm_id=farm_id,
        farmer_id=str(raw.get("farmer_id") or _ACTIVE_FARMER_ID or "FARM001"),
        farm_name=str(raw.get("farm_name") or raw.get("name") or "Green Valley Farm"),
        location=location_str,
        district=district_str,
        state=raw.get("state") or "Tamil Nadu",
        area_acres=area_acres,
        area_hectares=area_hectares,
        boundary_geojson=derived_boundary_geojson,
        boundary_polygon=derived_boundary_polygon,
        coordinates=coordinates,
        soil_type=raw.get("soil_type") or raw.get("soilType") or "Red Loam",
        soil_test=raw.get("soil_test") or raw.get("soilTest"),
        crop_status=crop_status.value,
        crop_name=crop_name,
        variety=variety,
        sowing_date=sowing_date,
        expected_harvest_date=expected_harvest_date,
        harvest_date=harvest_date,
        growth_stage=growth_stage,
        irrigation_method=raw.get("irrigation_method") or raw.get("irrigationType") or "Drip Irrigation",
        pump_flow_rate_lph=float(raw.get("pump_flow_rate_lph") or 4500.0) if raw.get("pump_flow_rate_lph") is not None else None,
        crop=crop_detail,
        irrigation_enabled=irrigation_enabled,
        fertilizer_enabled=fertilizer_enabled,
        crop_health_enabled=crop_health_enabled,
        market_enabled=market_enabled,
        warnings=warnings,
        is_demo=is_demo,
        updated_at=datetime.now(timezone.utc).isoformat(),
    )
    return farm_state


def get_farm_state(farm_id: Optional[str] = None) -> FarmState:
    """
    Returns normalized FarmState for the specified or active farm.
    """
    target_id = farm_id or get_active_farm_id()
    if target_id not in _FARM_STORE:
        # Check if there is a farm matching active farmer
        matched = [fid for fid, f in _FARM_STORE.items() if f.get("farmer_id") == _ACTIVE_FARMER_ID]
        if matched:
            target_id = matched[0]
        elif "farm-karur-01" in _FARM_STORE:
            target_id = "farm-karur-01"
        elif len(_FARM_STORE) > 0:
            target_id = list(_FARM_STORE.keys())[0]
        else:
            target_id = "farm-karur-01"
            _FARM_STORE["farm-karur-01"] = {
                "farm_id": "farm-karur-01",
                "farm_name": "Green Valley Farm",
                "location": "Karur, Tamil Nadu",
                "district": "Karur",
                "state": "Tamil Nadu",
                "area_acres": 4.21,
                "area_hectares": 1.70,
                "boundary_polygon": DEFAULT_DEMO_POLYGON,
                "coordinates": DEFAULT_DEMO_COORDINATES,
                "soil_type": "Red Loam",
                "crop_status": CropLifecycleStatus.PLANTED.value,
                "crop_name": "Tomato",
                "variety": "Arka Rakshak (Hybrid)",
                "sowing_date": "2026-07-15",
                "expected_harvest_date": "2026-10-30",
                "irrigation_method": "Drip Irrigation",
                "pump_flow_rate_lph": 4500.0,
                "is_demo": True,
            }

    raw = _FARM_STORE[target_id]
    return build_normalized_farm_state(raw)


def update_farm_state(payload: Dict[str, Any]) -> FarmState:
    """
    Updates the farm state in the store and returns the normalized FarmState.
    Python FarmState is the single source of truth.
    """
    farm_id = payload.get("farm_id") or payload.get("id") or get_active_farm_id()
    
    # Validate boundary if updated: reject invalid shapes, continent-spanning boxes, or ocean boundaries
    has_boundary = (
        payload.get("boundary_polygon")
        or payload.get("boundaryPolygon")
        or payload.get("boundary")
        or payload.get("boundary_geojson")
    )
    if has_boundary:
        from python_backend.utils.geo import validate_farm_boundary
        is_valid, err_msg, b_acres, bbox = validate_farm_boundary(payload)
        if not is_valid:
            logger.error(f"Rejecting invalid farm boundary for {farm_id}: {err_msg}")
            raise ValueError(f"Invalid farm boundary: {err_msg}")

    # If the farm doesn't exist in store yet, create it
    if farm_id not in _FARM_STORE:
        _FARM_STORE[farm_id] = {
            "farm_id": farm_id,
            "farmer_id": payload.get("farmer_id") or payload.get("farmerId") or _ACTIVE_FARMER_ID or "FARM001",
            "farm_name": payload.get("farm_name") or payload.get("name") or "My Farm",
            "location": payload.get("location") or "Tamil Nadu",
            "district": payload.get("district") or "Karur",
            "state": payload.get("state") or "Tamil Nadu",
            "area_acres": float(payload.get("area_acres") or payload.get("areaAcres") or 4.21),
            "soil_type": payload.get("soil_type") or "Red Loam",
            "crop_status": CropLifecycleStatus.NOT_PLANTED.value,
            "is_demo": False,
        }

    # Update in-place
    target = _FARM_STORE[farm_id]
    if payload.get("farmer_id") or payload.get("farmerId"):
        target["farmer_id"] = str(payload.get("farmer_id") or payload.get("farmerId")).strip()
    elif "farmer_id" not in target or not target["farmer_id"]:
        target["farmer_id"] = _ACTIVE_FARMER_ID or "FARM001"

    if "area_acres" in payload or "areaAcres" in payload:
        target["_explicit_area"] = True
    if "boundary_polygon" in payload or "boundaryPolygon" in payload or "boundary" in payload or "boundary_geojson" in payload:
        target.pop("_explicit_area", None)

    for k, v in payload.items():
        if v is not None:
            target[k] = v

    # Normalize and sync back all fields to the store
    normalized = build_normalized_farm_state(target)
    target["farm_id"] = normalized.farm_id
    target["farmer_id"] = normalized.farmer_id
    target["farm_name"] = normalized.farm_name
    target["location"] = normalized.location
    target["district"] = normalized.district
    target["state"] = normalized.state
    target["area_acres"] = normalized.area_acres
    target["area_hectares"] = normalized.area_hectares
    target["boundary_polygon"] = normalized.boundary_polygon
    target["boundary_geojson"] = normalized.boundary_geojson
    target["coordinates"] = normalized.coordinates
    target["soil_type"] = normalized.soil_type
    target["crop_status"] = normalized.crop_status
    target["crop_name"] = normalized.crop_name
    target["variety"] = normalized.variety
    target["sowing_date"] = normalized.sowing_date
    target["expected_harvest_date"] = normalized.expected_harvest_date
    target["harvest_date"] = normalized.harvest_date
    target["growth_stage"] = normalized.growth_stage
    target["irrigation_method"] = normalized.irrigation_method
    target["is_demo"] = normalized.is_demo
    target["warnings"] = normalized.warnings
    target["updated_at"] = normalized.updated_at

    # Set as active farm and save to disk
    set_active_farm_id(farm_id)
    _save_store_to_disk()

    # Invalidate water-zone spatial analysis cache for this farm
    try:
        from python_backend.services.water_zone import clear_water_zone_cache
        clear_water_zone_cache(farm_id)
    except Exception:
        pass

    return normalized


save_farm_state = update_farm_state



# ==============================================================================
# Central Guard & Capability Helpers
# ==============================================================================

def is_crop_active(farm_state: Optional[Union[FarmState, Dict[str, Any]]] = None) -> bool:
    """
    Returns True ONLY if a crop is currently planted and active.
    """
    if farm_state is None:
        farm_state = get_farm_state()
    
    if isinstance(farm_state, FarmState):
        return farm_state.crop_status == CropLifecycleStatus.PLANTED.value and bool(farm_state.crop_name)
    
    status = str(farm_state.get("crop_status") or farm_state.get("cropStatus") or "").upper()
    crop = farm_state.get("crop_name") or farm_state.get("crop")
    return status == CropLifecycleStatus.PLANTED.value and bool(crop)


def require_planted_crop(farm_state: Optional[Union[FarmState, Dict[str, Any]]] = None) -> Tuple[bool, Optional[str], Optional[str]]:
    """
    Validates if an active planted crop exists.
    Returns: (is_allowed, reason_code, user_message)
    """
    if farm_state is None:
        farm_state = get_farm_state()

    status = farm_state.crop_status if isinstance(farm_state, FarmState) else farm_state.get("crop_status") or farm_state.get("cropStatus")
    status = str(status).upper() if status else CropLifecycleStatus.NOT_PLANTED.value

    if status == CropLifecycleStatus.NOT_PLANTED.value:
        return False, "NO_ACTIVE_CROP", "No crop is currently planted. Crop recommendations are unavailable."
    elif status == CropLifecycleStatus.HARVESTED.value:
        return False, "CROP_HARVESTED", "The crop has been harvested. Active seasonal recommendations are disabled."
    elif status == CropLifecycleStatus.PLANTED.value:
        crop = farm_state.crop_name if isinstance(farm_state, FarmState) else (farm_state.get("crop_name") or farm_state.get("crop"))
        if not crop:
            return False, "NO_ACTIVE_CROP", "No active crop specified. Please plant or register a crop."
        return True, None, None
    else:
        return False, "UNKNOWN_STATUS", f"Invalid crop status '{status}'."


def _extract_status_str(status_or_farm: Any) -> str:
    if hasattr(status_or_farm, "crop_status"):
        val = status_or_farm.crop_status
    elif isinstance(status_or_farm, dict):
        val = status_or_farm.get("crop_status") or status_or_farm.get("cropStatus")
    else:
        val = status_or_farm

    if isinstance(val, CropLifecycleStatus):
        return val.value
    return str(val).upper() if val else CropLifecycleStatus.NOT_PLANTED.value


def can_use_irrigation(status: Any) -> Tuple[bool, Optional[str], Optional[str]]:
    val = _extract_status_str(status)
    if val == CropLifecycleStatus.NOT_PLANTED.value:
        return False, "NO_ACTIVE_CROP", "No crop is currently planted. Irrigation recommendation is unavailable."
    if val == CropLifecycleStatus.HARVESTED.value:
        return False, "CROP_HARVESTED", "The crop has been harvested. Active irrigation recommendation is disabled."
    return True, None, None


def can_use_fertilizer(status: Any) -> Tuple[bool, Optional[str], Optional[str]]:
    val = _extract_status_str(status)
    if val == CropLifecycleStatus.NOT_PLANTED.value:
        return False, "NO_ACTIVE_CROP", "No crop is currently planted. Fertilizer planning paused."
    if val == CropLifecycleStatus.HARVESTED.value:
        return False, "CROP_HARVESTED", "The crop has been harvested. Active fertilizer planning is disabled."
    return True, None, None


def can_use_crop_health(status: Any) -> Tuple[bool, Optional[str], Optional[str]]:
    val = _extract_status_str(status)
    if val == CropLifecycleStatus.NOT_PLANTED.value:
        return False, "NO_ACTIVE_CROP", "No crop is currently planted. Satellite index represents land/vegetation cover only."
    if val == CropLifecycleStatus.HARVESTED.value:
        return False, "CROP_HARVESTED", "Crop has been harvested. Satellite imagery reflects post-harvest soil and cover."
    return True, None, None


def can_use_crop_market(status: Any) -> Tuple[bool, Optional[str], Optional[str]]:
    val = _extract_status_str(status)
    if val == CropLifecycleStatus.NOT_PLANTED.value:
        return False, "NO_ACTIVE_CROP", "No crop is currently planted. Crop-specific market selling advice is unavailable."
    if val == CropLifecycleStatus.HARVESTED.value:
        return False, "CROP_HARVESTED", "The crop has been harvested. Active market selling advice is paused."
    return True, None, None


can_use_market = can_use_crop_market

