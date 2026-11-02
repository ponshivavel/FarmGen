import os
import re
import time
import json
import logging
import urllib.request
import urllib.parse
from datetime import datetime, timedelta
from typing import List, Dict, Any, Optional, Tuple

logger = logging.getLogger("farmgen.market")

DATA_GOV_API_KEY = os.getenv("DATA_GOV_API_KEY", "").strip()
DEFAULT_RESOURCE_ID = os.getenv("DATA_GOV_RESOURCE_ID", "9ef84268-d588-465a-a308-a864a43d0070").strip()
DATA_GOV_BASE_URL = "https://api.data.gov.in/resource"

TN_AGRIMARK_BASE_URL = "https://agrimark.tn.gov.in/home/us_dist_report_api"
TN_AGRIMARK_OFFICIAL_URL = "https://agrimark.tn.gov.in/"

# In-memory lightweight cache: key -> (timestamp, data_dict)
_MARKET_CACHE: Dict[str, Tuple[float, Dict[str, Any]]] = {}
CACHE_TTL_SECONDS = 600  # 10 minutes

from python_backend.database.postgres import (
    db_get_latest_admin_market_rate,
    db_get_admin_market_rates,
    db_match_buyer_listings_for_crop,
)

# Cache key authorization status to avoid repeated 401/403 hammering for data.gov.in
_KEY_AUTH_CACHE: Dict[str, Any] = {
    "key": "",
    "authorized": True,
    "last_checked": 0.0,
    "error_message": None,
}

# Mapping of crop names to official Tamil Nadu Department of Agricultural Marketing (agrimark.tn.gov.in) crop IDs
TN_AGRIMARK_CROP_MAP: Dict[str, int] = {
    "tomato": 8,
    "potato": 9,
    "small onion": 10,
    "big onion": 11,
    "onion": 10,
    "shallot": 10,
    "chilli": 12,
    "green chilli": 12,
    "red chilli": 100,
    "brinjal": 13,
    "eggplant": 13,
    "bhendi": 14,
    "okra": 14,
    "ladies finger": 14,
    "drumstick": 15,
    "moringa": 15,
    "ribbed gourd": 16,
    "bottle gourd": 17,
    "snake gourd": 18,
    "bitter gourd": 19,
    "coconut": 20,
    "radish": 21,
    "beans": 22,
    "avarai": 23,
    "broad beans": 23,
    "carrot": 24,
    "betel vine": 25,
    "mango": 26,
    "banana": 27,
    "ginger": 32,
    "guava": 35,
    "custard apple": 36,
    "papaya": 37,
    "cluster beans": 38,
    "ash gourd": 39,
    "yam": 40,
    "elephant foot yam": 40,
    "tapioca": 42,
    "baby corn": 43,
    "amla": 44,
    "greens": 49,
    "coriander": 50,
    "curry leaf": 51,
    "mint": 52,
    "pumpkin": 53,
    "lemon": 55,
    "beetroot": 56,
    "chow chow": 57,
    "cabbage": 58,
    "garlic": 59,
    "cowpea": 60,
    "mochai": 61,
    "sweet potato": 63,
    "cucumber": 65,
    "cauliflower": 66,
    "groundnut": 67,
    "peanut": 67,
    "sweet corn": 68,
    "corn": 68,
    "maize": 68,
    "mushroom": 69,
    "peas": 72,
    "broccoli": 73,
    "capsicum": 74,
    "bell pepper": 74,
    "pomegranate": 75,
    "grapes": 76,
    "apple": 77,
    "orange": 78,
    "sweet lime": 79,
    "watermelon": 82,
    "muskmelon": 81,
    "jackfruit": 83,
    "tamarind": 90,
    "sugarcane": 117,
    "turmeric": 123,
}

# District name mapping for Tamil Nadu mandis
TN_DISTRICT_MAP: Dict[str, str] = {
    "karur": "Karur",
    "erode": "Erode",
    "dindigul": "Dindigul",
    "salem": "Salem",
    "namakkal": "Namakkal",
    "tiruchirapalli": "Tiruchirappalli",
    "trichy": "Tiruchirappalli",
    "coimbatore": "Coimbatore",
    "madurai": "Madurai",
    "thanjavur": "Thanjavur",
    "tiruppur": "Tiruppur",
    "tirupur": "Tiruppur",
    "dharmapuri": "Dharmapuri",
    "krishnagiri": "Krishnagiri",
    "cuddalore": "Cuddalore",
    "kancheepuram": "Kancheepuram",
    "tiruvallur": "Tiruvallur",
    "vellore": "Vellore",
    "villupuram": "Villupuram",
    "tirunelveli": "Tirunelveli",
    "thoothukudi": "Thoothukudi",
    "pudukkottai": "Pudukkottai",
    "sivagangai": "Sivagangai",
    "virudhunagar": "Virudhunagar",
    "theni": "Theni",
    "nilgiris": "The Nilgiris",
    "ooty": "The Nilgiris",
}

# Standard crop baseline reference prices (INR/quintal) for explicit demo mode
DEMO_CROP_BASELINES: Dict[str, Dict[str, Any]] = {
    "tomato": {
        "modalPrice": 2850.0,
        "minPrice": 2600.0,
        "maxPrice": 3100.0,
        "dailyStep": 35.0,
        "markets": [
            {"market": "Karur", "modalPrice": 2850.0, "district": "Karur"},
            {"market": "Erode", "modalPrice": 2920.0, "district": "Erode"},
            {"market": "Coimbatore", "modalPrice": 2760.0, "district": "Coimbatore"},
            {"market": "Dindigul", "modalPrice": 2810.0, "district": "Dindigul"},
        ],
    },
    "sugarcane": {
        "modalPrice": 340.0,
        "minPrice": 315.0,
        "maxPrice": 360.0,
        "dailyStep": 2.0,
        "markets": [
            {"market": "Karur", "modalPrice": 340.0, "district": "Karur"},
            {"market": "Erode", "modalPrice": 345.0, "district": "Erode"},
            {"market": "Namakkal", "modalPrice": 335.0, "district": "Namakkal"},
        ],
    },
    "maize": {
        "modalPrice": 2180.0,
        "minPrice": 2050.0,
        "maxPrice": 2250.0,
        "dailyStep": -15.0,
        "markets": [
            {"market": "Karur", "modalPrice": 2180.0, "district": "Karur"},
            {"market": "Dindigul", "modalPrice": 2220.0, "district": "Dindigul"},
            {"market": "Tiruchirappalli", "modalPrice": 2150.0, "district": "Tiruchirappalli"},
        ],
    },
    "rice": {
        "modalPrice": 2420.0,
        "minPrice": 2300.0,
        "maxPrice": 2550.0,
        "dailyStep": 10.0,
        "markets": [
            {"market": "Thanjavur", "modalPrice": 2480.0, "district": "Thanjavur"},
            {"market": "Tiruchirappalli", "modalPrice": 2440.0, "district": "Tiruchirappalli"},
            {"market": "Karur", "modalPrice": 2420.0, "district": "Karur"},
        ],
    },
    "paddy": {
        "modalPrice": 2420.0,
        "minPrice": 2300.0,
        "maxPrice": 2550.0,
        "dailyStep": 10.0,
        "markets": [
            {"market": "Thanjavur", "modalPrice": 2480.0, "district": "Thanjavur"},
            {"market": "Tiruchirappalli", "modalPrice": 2440.0, "district": "Tiruchirappalli"},
            {"market": "Karur", "modalPrice": 2420.0, "district": "Karur"},
        ],
    },
    "cotton": {
        "modalPrice": 6850.0,
        "minPrice": 6500.0,
        "maxPrice": 7200.0,
        "dailyStep": 40.0,
        "markets": [
            {"market": "Kongu (Tirupur)", "modalPrice": 6920.0, "district": "Tirupur"},
            {"market": "Erode", "modalPrice": 6880.0, "district": "Erode"},
            {"market": "Karur", "modalPrice": 6850.0, "district": "Karur"},
        ],
    },
    "groundnut": {
        "modalPrice": 6450.0,
        "minPrice": 6200.0,
        "maxPrice": 6700.0,
        "dailyStep": 25.0,
        "markets": [
            {"market": "Dindigul", "modalPrice": 6500.0, "district": "Dindigul"},
            {"market": "Karur", "modalPrice": 6450.0, "district": "Karur"},
            {"market": "Salem", "modalPrice": 6400.0, "district": "Salem"},
        ],
    },
    "chilli": {
        "modalPrice": 14200.0,
        "minPrice": 13500.0,
        "maxPrice": 15000.0,
        "dailyStep": -120.0,
        "markets": [
            {"market": "Erode", "modalPrice": 14350.0, "district": "Erode"},
            {"market": "Karur", "modalPrice": 14200.0, "district": "Karur"},
            {"market": "Dindigul", "modalPrice": 14100.0, "district": "Dindigul"},
        ],
    },
}


def _make_cache_key(crop: str, state: Optional[str], district: Optional[str], market: Optional[str], days: int, demo: bool) -> str:
    parts = [
        crop.strip().lower(),
        (state or "").strip().lower(),
        (district or "").strip().lower(),
        (market or "").strip().lower(),
        str(days),
        "demo" if demo else "live",
    ]
    return ":".join(parts)


def _clean_numeric(val: Any) -> Optional[float]:
    """Safely converts string or number to float, stripping currency and commas."""
    if val is None:
        return None
    if isinstance(val, (int, float)):
        return float(val) if val > 0 else None
    s = str(val).strip().replace(",", "").replace("₹", "").replace("/-", "")
    m = re.search(r"[-+]?\d*\.?\d+", s)
    if m:
        try:
            num = float(m.group(0))
            return num if num > 0 else None
        except ValueError:
            return None
    return None


def _parse_date(date_str: Any) -> Optional[str]:
    """Normalizes dates (DD/MM/YYYY, YYYY-MM-DD, DD-MM-YYYY) to ISO YYYY-MM-DD."""
    if not date_str:
        return None
    s = str(date_str).strip()
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y", "%d.%m.%Y", "%Y/%m/%d"):
        try:
            dt = datetime.strptime(s, fmt)
            return dt.strftime("%Y-%m-%d")
        except ValueError:
            continue
    return None


def normalize_government_record(raw: Dict[str, Any], target_crop: str) -> Optional[Dict[str, Any]]:
    """
    Normalizes a single record from data.gov.in Agmarknet API.
    Rejects malformed or incomplete entries.
    """
    if not isinstance(raw, dict):
        return None

    commodity = (
        raw.get("commodity")
        or raw.get("Commodity")
        or raw.get("commodity_name")
        or raw.get("Commodity_Name")
        or ""
    ).strip()

    market = (
        raw.get("market")
        or raw.get("Market")
        or raw.get("market_name")
        or raw.get("Market_Name")
        or ""
    ).strip()

    district = (
        raw.get("district")
        or raw.get("District")
        or raw.get("district_name")
        or raw.get("District_Name")
        or ""
    ).strip()

    state = (
        raw.get("state")
        or raw.get("State")
        or raw.get("state_name")
        or raw.get("State_Name")
        or ""
    ).strip()

    variety = (
        raw.get("variety")
        or raw.get("Variety")
        or raw.get("variety_name")
        or "Standard"
    ).strip()

    date_raw = (
        raw.get("arrival_date")
        or raw.get("Arrival_Date")
        or raw.get("arrivalDate")
        or raw.get("ArrivalDate")
        or raw.get("date")
        or raw.get("Date")
        or ""
    )
    parsed_date = _parse_date(date_raw)

    modal_price = _clean_numeric(
        raw.get("modal_price")
        or raw.get("Modal_Price")
        or raw.get("modalPrice")
        or raw.get("ModalPrice")
        or raw.get("modal_rate")
    )
    min_price = _clean_numeric(
        raw.get("min_price")
        or raw.get("Min_Price")
        or raw.get("minPrice")
        or raw.get("MinPrice")
    )
    max_price = _clean_numeric(
        raw.get("max_price")
        or raw.get("Max_Price")
        or raw.get("maxPrice")
        or raw.get("MaxPrice")
    )

    if not market or not modal_price:
        return None

    if not min_price:
        min_price = modal_price * 0.95
    if not max_price:
        max_price = modal_price * 1.05

    if not parsed_date:
        parsed_date = datetime.now().strftime("%Y-%m-%d")

    return {
        "date": parsed_date,
        "market": market,
        "district": district or None,
        "state": state or None,
        "commodity": commodity or target_crop,
        "variety": variety,
        "minPrice": round(min_price, 2),
        "maxPrice": round(max_price, 2),
        "modalPrice": round(modal_price, 2),
        "unit": "INR/quintal",
        "provenance": "LIVE_SOURCE",
        "source": "Government of India (data.gov.in)",
        "sourceUrl": "https://data.gov.in/",
    }


def resolve_crop_id(crop: str) -> Optional[int]:
    """Finds the best matching Agrimark crop ID for a given crop name."""
    c_lower = crop.strip().lower()
    if c_lower in TN_AGRIMARK_CROP_MAP:
        return TN_AGRIMARK_CROP_MAP[c_lower]
    # Check substring matches
    for k, cid in TN_AGRIMARK_CROP_MAP.items():
        if k in c_lower or c_lower in k:
            return cid
    return None


def fetch_tn_agrimark_prices(
    crop: str,
    target_market: Optional[str] = "Karur",
    days: int = 7,
    reference_date: Optional[datetime] = None,
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]], Optional[str]]:
    """
    Fetches genuine, verifiable daily agricultural market prices from the
    Tamil Nadu Department of Agricultural Marketing (https://agrimark.tn.gov.in/).

    Returns: (primary_chronological_records, regional_comparison_records, error_or_none)
    """
    crop_id = resolve_crop_id(crop)
    if not crop_id:
        return [], [], f"Crop '{crop}' is not currently indexed in the Tamil Nadu Daily Marketing bulletin."

    ref_date = reference_date or datetime.now()
    primary_records: List[Dict[str, Any]] = []
    market_histories: Dict[str, List[Dict[str, Any]]] = {}
    regional_latest_markets: Dict[str, Dict[str, Any]] = {}
    last_error: Optional[str] = None
    successful_days = 0

    norm_target = (target_market or "Karur").strip().lower()

    # Query chronological history for the past `days`
    for i in range(days):
        dt = ref_date - timedelta(days=i)
        d_str = dt.strftime("%d-%m-%Y")
        iso_date = dt.strftime("%Y-%m-%d")

        url = f"{TN_AGRIMARK_BASE_URL}/{d_str}/{crop_id}"
        req = urllib.request.Request(
            url,
            data=b"",
            headers={
                "User-Agent": "FarmGen-Agronomy/1.0 (Mozilla/5.0)",
                "Content-Type": "application/x-www-form-urlencoded",
                "X-Requested-With": "XMLHttpRequest",
            },
        )

        try:
            with urllib.request.urlopen(req, timeout=5.0) as resp:
                if resp.status != 200:
                    last_error = f"HTTP {resp.status} from agrimark.tn.gov.in"
                    continue
                body = resp.read().decode("utf-8", errors="ignore")
                data = json.loads(body)

                if not isinstance(data, dict):
                    continue

                successful_days += 1

                for m_name, rec in data.items():
                    if not isinstance(rec, dict):
                        continue
                    try:
                        modal_kg = float(rec.get("modal", 0) or 0)
                        min_kg = float(rec.get("min", modal_kg) or modal_kg)
                        max_kg = float(rec.get("max", modal_kg) or modal_kg)
                        qty_kg = float(rec.get("qty", 0) or 0)

                        if modal_kg <= 0:
                            continue

                        # 1 quintal = 100 kg. Normalize price accurately.
                        clean_modal_qtl = round(modal_kg * 100.0, 2)
                        clean_min_qtl = round(min_kg * 100.0, 2)
                        clean_max_qtl = round(max_kg * 100.0, 2)

                        m_lower = m_name.strip().lower()
                        district_name = TN_DISTRICT_MAP.get(m_lower, None)

                        p_entry = {
                            "date": iso_date,
                            "market": m_name.strip(),
                            "district": district_name,
                            "state": "Tamil Nadu",
                            "commodity": crop.capitalize(),
                            "variety": "FAQ / Fresh Harvest",
                            "minPrice": clean_min_qtl,
                            "maxPrice": clean_max_qtl,
                            "modalPrice": clean_modal_qtl,
                            "unit": "INR/quintal",
                            "originalPriceKg": modal_kg,
                            "originalUnit": "INR/kg",
                            "arrivalQuantityKg": qty_kg,
                            "provenance": "LIVE_SOURCE",
                            "source": "Tamil Nadu Department of Agricultural Marketing (agrimark.tn.gov.in)",
                            "sourceUrl": TN_AGRIMARK_OFFICIAL_URL,
                        }

                        # Group into per-market chronological history
                        if m_lower not in market_histories:
                            market_histories[m_lower] = []
                        market_histories[m_lower].append(p_entry)

                        # Capture most recent quotation for comparison
                        if m_lower not in regional_latest_markets or iso_date >= regional_latest_markets[m_lower]["date"]:
                            regional_latest_markets[m_lower] = p_entry

                    except (ValueError, TypeError):
                        continue

        except urllib.error.HTTPError as e:
            last_error = f"HTTP {e.code}: {e.reason}"
        except urllib.error.URLError as e:
            last_error = f"Network timeout/connection error: {str(e.reason)}"
        except Exception as e:
            last_error = str(e)

    # Strictly assign primary chronological records from a SINGLE market
    if norm_target in market_histories:
        primary_records = market_histories[norm_target]
    else:
        # Check if an alternative market in the same district traded
        target_dist = TN_DISTRICT_MAP.get(norm_target)
        matched_dist_series = None
        if target_dist:
            for m_key, m_list in market_histories.items():
                if m_list and m_list[0].get("district") == target_dist:
                    matched_dist_series = m_list
                    break
        if matched_dist_series:
            primary_records = matched_dist_series
        elif not target_market or target_market.strip().lower() in ("", "all", "default"):
            # If no market specified, select the market with the most complete data series
            if market_histories:
                primary_records = max(
                    market_histories.values(),
                    key=lambda lst: (len(lst), lst[-1].get("arrivalQuantityKg", 0.0))
                )
        else:
            # Requested market had no reported auctions; do not fabricate by mixing different mandis
            primary_records = []

    # Chronological sort for the primary series
    primary_records = sorted(primary_records, key=lambda x: x["date"])
    comparison_records = list(regional_latest_markets.values())

    if not primary_records and not comparison_records:
        return [], [], last_error or "No verified market trading records found for the requested period."

    return primary_records, comparison_records, None


def calculate_price_trend(prices: List[Dict[str, Any]], days: int = 7) -> Dict[str, Any]:
    """
    Calculates deterministic price statistics and trend indicators.
    trendStatus: RISING | FALLING | STABLE | INSUFFICIENT_DATA
    """
    if not prices or len(prices) < 2:
        current_price = prices[0]["modalPrice"] if prices else 0.0
        return {
            "trendPeriodDays": days,
            "trendStatus": "INSUFFICIENT_DATA",
            "currentModalPrice": current_price,
            "previousModalPrice": current_price if prices else None,
            "averagePrice": current_price,
            "minPrice": current_price,
            "maxPrice": current_price,
            "absoluteChange": 0.0,
            "percentageChange": 0.0,
            "trendDirection": "neutral",
            "historicalDataPoints": len(prices),
        }

    sorted_prices = sorted(prices, key=lambda x: x["date"])
    modal_series = [p["modalPrice"] for p in sorted_prices]

    current_price = modal_series[-1]
    previous_price = modal_series[0]

    absolute_change = round(current_price - previous_price, 2)
    percentage_change = (
        round(((current_price - previous_price) / previous_price) * 100.0, 2)
        if previous_price > 0
        else 0.0
    )

    avg_price = round(sum(modal_series) / len(modal_series), 2)
    min_price = min(modal_series)
    max_price = max(modal_series)

    if percentage_change >= 2.0:
        trend_status = "RISING"
        trend_direction = "up"
    elif percentage_change <= -2.0:
        trend_status = "FALLING"
        trend_direction = "down"
    else:
        trend_status = "STABLE"
        trend_direction = "neutral"

    return {
        "trendPeriodDays": days,
        "trendStatus": trend_status,
        "currentModalPrice": current_price,
        "previousModalPrice": previous_price,
        "averagePrice": avg_price,
        "minPrice": min_price,
        "maxPrice": max_price,
        "absoluteChange": absolute_change,
        "percentageChange": percentage_change,
        "trendDirection": trend_direction,
        "historicalDataPoints": len(prices),
    }


def calculate_market_comparison(prices: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Compares prices across multiple returned markets.
    """
    if not prices:
        return {
            "totalMarketsFound": 0,
            "bestMarket": None,
            "bestModalPrice": None,
            "lowestMarket": None,
            "lowestModalPrice": None,
            "averageMarketPrice": None,
            "note": "No active market data found for comparison.",
            "marketSummaries": [],
            "markets": [],
        }

    market_latest: Dict[str, Dict[str, Any]] = {}
    for p in prices:
        m_name = p["market"]
        if m_name not in market_latest or p["date"] >= market_latest[m_name]["date"]:
            market_latest[m_name] = p

    summaries = list(market_latest.values())
    sorted_by_price = sorted(summaries, key=lambda x: x["modalPrice"], reverse=True)

    best = sorted_by_price[0]
    lowest = sorted_by_price[-1]
    avg_modal = round(sum(s["modalPrice"] for s in summaries) / len(summaries), 2)

    items = [
        {
            "market": s["market"],
            "district": s.get("district"),
            "modalPrice": s["modalPrice"],
            "date": s["date"],
        }
        for s in sorted_by_price
    ]

    return {
        "totalMarketsFound": len(summaries),
        "bestMarket": best["market"],
        "bestModalPrice": best["modalPrice"],
        "lowestMarket": lowest["market"],
        "lowestModalPrice": lowest["modalPrice"],
        "averageMarketPrice": avg_modal,
        "note": "Highest observed modal price among returned markets.",
        "marketSummaries": items,
        "markets": items,
    }


def generate_selling_decision(
    crop: str,
    trend: Dict[str, Any],
    comparison: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Deterministic rule-based selling decision engine.
    Returns: SELL_NOW | HOLD | MONITOR | INSUFFICIENT_DATA
    Includes confidence, reasoning, and objective farmer-friendly explanation.
    """
    status = trend.get("trendStatus", "INSUFFICIENT_DATA")
    pts = trend.get("historicalDataPoints", 0)
    pct_change = trend.get("percentageChange", 0.0)
    current_price = trend.get("currentModalPrice", 0.0)
    prev_price = trend.get("previousModalPrice", current_price)
    avg_price = trend.get("averagePrice", current_price)
    max_price = trend.get("maxPrice", current_price)

    # 1. Insufficient Data Rule
    if status == "INSUFFICIENT_DATA" or pts < 2:
        return {
            "decision": "INSUFFICIENT_DATA",
            "confidence": "LOW",
            "reason": "Insufficient historical price points to establish a reliable market trend.",
            "explanation": (
                f"Only {pts} reported mandi trading point(s) were observed for {crop}. "
                "Track daily morning arrivals and prices across nearby mandis before committing to sales."
            ),
            "supportingData": {
                "historicalPoints": pts,
                "percentageChange": 0.0,
                "currentModalPrice": current_price,
            },
        }

    confidence = "HIGH" if pts >= 5 else "MEDIUM"

    # 2. Strong Positive Trend (Rising >= 5%) and above average -> HOLD / MONITOR
    if pct_change >= 5.0 and current_price >= avg_price:
        return {
            "decision": "HOLD",
            "confidence": confidence,
            "reason": (
                f"{crop} wholesale prices have risen {pct_change:+.1f}% over the observation window, "
                f"with the current rate (₹{current_price:,.0f}/qtl) exceeding the average (₹{avg_price:,.0f}/qtl)."
            ),
            "explanation": (
                f"{crop} prices have increased over the recent observation period and the current modal price is above the recent average. "
                "Continue monitoring nearby markets before selling."
            ),
            "supportingData": {
                "percentageChange": pct_change,
                "currentModalPrice": current_price,
                "previousModalPrice": prev_price,
                "averagePrice": avg_price,
            },
        }

    # 3. Moderate Positive Trend (Rising 2% to 5%) -> HOLD
    if pct_change >= 2.0:
        return {
            "decision": "HOLD",
            "confidence": confidence,
            "reason": (
                f"Moderate upward price momentum ({pct_change:+.1f}%). Mandi prices are trending favorably."
            ),
            "explanation": (
                f"Wholesale rates for {crop} show modest upward momentum. "
                "Holding ready stock while checking daily arrival volume in nearby mandis may be advantageous."
            ),
            "supportingData": {
                "percentageChange": pct_change,
                "currentModalPrice": current_price,
                "previousModalPrice": prev_price,
                "averagePrice": avg_price,
            },
        }

    # 4. Strongly Declining Trend (Falling <= -5%) -> SELL_NOW
    if pct_change <= -5.0:
        return {
            "decision": "SELL_NOW",
            "confidence": confidence,
            "reason": (
                f"Significant downward price trend ({pct_change:.1f}%). "
                f"Rates declined from ₹{prev_price:,.0f} to ₹{current_price:,.0f}/qtl."
            ),
            "explanation": (
                f"Mandi rates for {crop} are on a significant downward trajectory ({pct_change:.1f}%). "
                "If produce is ripe and ready for harvest, selling promptly can prevent further price exposure."
            ),
            "supportingData": {
                "percentageChange": pct_change,
                "currentModalPrice": current_price,
                "previousModalPrice": prev_price,
                "averagePrice": avg_price,
            },
        }

    # 5. Moderately Declining Trend (Falling -2% to -5%) -> MONITOR
    if pct_change <= -2.0:
        return {
            "decision": "MONITOR",
            "confidence": confidence,
            "reason": (
                f"Mild price softening ({pct_change:.1f}%). Market is easing without severe collapse."
            ),
            "explanation": (
                f"Mandi rates for {crop} have experienced slight downward pressure. "
                "Keep close watch on morning mandi arrival volumes and grade demands before deciding."
            ),
            "supportingData": {
                "percentageChange": pct_change,
                "currentModalPrice": current_price,
                "previousModalPrice": prev_price,
                "averagePrice": avg_price,
            },
        }

    # 6. Stable Trend (Between -2% and +2%)
    if max_price > 0 and current_price >= max_price * 0.96:
        return {
            "decision": "MONITOR",
            "confidence": confidence,
            "reason": (
                f"Prices are holding steady near the period peak of ₹{max_price:,.0f}/qtl "
                f"({pct_change:+.1f}% change)."
            ),
            "explanation": (
                f"{crop} rates are holding steady close to their recent ceiling. "
                "Maintain close monitoring for potential supply arrivals or rate adjustments."
            ),
            "supportingData": {
                "percentageChange": pct_change,
                "currentModalPrice": current_price,
                "maxPrice": max_price,
                "averagePrice": avg_price,
            },
        }

    return {
        "decision": "MONITOR",
        "confidence": confidence,
        "reason": (
            f"Stable market movement ({pct_change:+.1f}%). Rates remain within a balanced trading range."
        ),
        "explanation": (
            f"Mandi rates for {crop} are currently stable. "
            "Monitor local mandi bulletin updates before arranging transport."
        ),
        "supportingData": {
            "percentageChange": pct_change,
            "currentModalPrice": current_price,
            "averagePrice": avg_price,
        },
    }


def generate_demo_market_data(
    crop: str,
    state: str = "Tamil Nadu",
    district: Optional[str] = "Karur",
    market: Optional[str] = "Karur",
    days: int = 7,
) -> Dict[str, Any]:
    """
    Generates realistic, clearly labeled simulated mandi data.
    Uses REGIONAL_BASELINE and DEMO_DATA flags transparently.
    """
    crop_lower = crop.strip().lower()
    profile = DEMO_CROP_BASELINES.get(crop_lower)
    if not profile:
        profile = {
            "modalPrice": 2500.0,
            "minPrice": 2300.0,
            "maxPrice": 2700.0,
            "dailyStep": 20.0,
            "markets": [
                {"market": market or "Karur", "modalPrice": 2500.0, "district": district or "Karur"},
                {"market": "Erode", "modalPrice": 2560.0, "district": "Erode"},
                {"market": "Coimbatore", "modalPrice": 2480.0, "district": "Coimbatore"},
            ],
        }

    base_modal = profile["modalPrice"]
    step = profile["dailyStep"]
    primary_market = market or profile["markets"][0]["market"]
    primary_dist = district or profile["markets"][0]["district"]

    prices: List[Dict[str, Any]] = []
    end_date = datetime.now()

    start_offset = -(days - 1) * step
    for i in range(days):
        day_date = end_date - timedelta(days=(days - 1 - i))
        day_modal = round(base_modal + start_offset + (i * step), 2)
        day_min = round(day_modal * 0.94, 2)
        day_max = round(day_modal * 1.06, 2)

        prices.append({
            "date": day_date.strftime("%Y-%m-%d"),
            "market": primary_market,
            "district": primary_dist,
            "state": state,
            "commodity": crop.capitalize(),
            "variety": "Hybrid / FAQ",
            "minPrice": day_min,
            "maxPrice": day_max,
            "modalPrice": day_modal,
            "unit": "INR/quintal",
            "provenance": "REGIONAL_BASELINE",
            "source": "FarmGen Regional Agronomic Baseline",
            "sourceUrl": "https://agrimark.tn.gov.in/",
        })

    for comp in profile["markets"]:
        if comp["market"].lower() != primary_market.lower():
            comp_modal = comp["modalPrice"]
            prices.append({
                "date": end_date.strftime("%Y-%m-%d"),
                "market": comp["market"],
                "district": comp.get("district", primary_dist),
                "state": state,
                "commodity": crop.capitalize(),
                "variety": "FAQ",
                "minPrice": round(comp_modal * 0.94, 2),
                "maxPrice": round(comp_modal * 1.06, 2),
                "modalPrice": comp_modal,
                "unit": "INR/quintal",
                "provenance": "REGIONAL_BASELINE",
                "source": "FarmGen Regional Agronomic Baseline",
                "sourceUrl": "https://agrimark.tn.gov.in/",
            })

    primary_series = [p for p in prices if p["market"] == primary_market]
    trend = calculate_price_trend(primary_series, days=days)
    comparison = calculate_market_comparison(prices)
    decision = generate_selling_decision(crop, trend, comparison)

    return {
        "available": True,
        "status": "ok",
        "dataStatus": "DEMO_DATA",
        "dataSource": "DEMO_DATA",
        "provenance": "REGIONAL_BASELINE",
        "provider": "FarmGen Regional Baseline Simulation",
        "sourceUrl": "https://agrimark.tn.gov.in/",
        "isDemo": True,
        "dataSources": {
            "market": "REGIONAL_BASELINE",
            "status": "DEMO_DATA",
        },
        "crop": crop.capitalize(),
        "state": state,
        "district": primary_dist,
        "market": primary_market,
        "prices": prices,
        "trend": trend,
        "comparison": comparison,
        "recommendation": decision,
        "disclaimer": (
            "Regional baseline market figures are simulation estimates for demonstration purposes. "
            "FarmGen does not guarantee future prices, arrival volumes, or commercial margins. "
            "Farmers should verify local mandi conditions and transport logistics before dispatch."
        ),
        "lastUpdated": end_date.strftime("%Y-%m-%d %H:%M"),
        "observationDate": end_date.strftime("%Y-%m-%d"),
    }


def fetch_government_market_prices(
    crop: str,
    state: Optional[str] = "Tamil Nadu",
    district: Optional[str] = None,
    market: Optional[str] = None,
    limit: int = 50,
) -> Tuple[List[Dict[str, Any]], Optional[str]]:
    """
    Fetches mandi price records from the official data.gov.in Agmarknet resource.
    Returns: (normalized_records, error_message)
    """
    if not DATA_GOV_API_KEY:
        return [], "MARKET_API_KEY_MISSING"

    now = time.time()
    if (
        _KEY_AUTH_CACHE["key"] == DATA_GOV_API_KEY
        and not _KEY_AUTH_CACHE["authorized"]
        and now - _KEY_AUTH_CACHE["last_checked"] < 300
    ):
        return [], _KEY_AUTH_CACHE["error_message"] or "API key unauthorized (HTTP 403)"

    url = f"{DATA_GOV_BASE_URL}/{DEFAULT_RESOURCE_ID}"
    params = {
        "api-key": DATA_GOV_API_KEY,
        "format": "json",
        "limit": str(limit),
        "filters[commodity]": crop.strip(),
    }
    if state:
        params["filters[state]"] = state.strip()
    if district:
        params["filters[district]"] = district.strip()
    if market:
        params["filters[market]"] = market.strip()

    full_url = f"{url}?{urllib.parse.urlencode(params)}"
    logger.info("Querying data.gov.in Agmarknet API for crop: %s, state: %s", crop, state)

    req = urllib.request.Request(
        full_url,
        headers={
            "User-Agent": "FarmGen-Agronomy/1.0",
            "Accept": "application/json",
        },
    )

    try:
        with urllib.request.urlopen(req, timeout=10.0) as resp:
            status_code = resp.status
            if status_code != 200:
                return [], f"HTTP error {status_code} from data.gov.in"
            raw_bytes = resp.read()
            payload = json.loads(raw_bytes.decode("utf-8"))
        _KEY_AUTH_CACHE["key"] = DATA_GOV_API_KEY
        _KEY_AUTH_CACHE["authorized"] = True
        _KEY_AUTH_CACHE["last_checked"] = now
        _KEY_AUTH_CACHE["error_message"] = None
    except urllib.error.HTTPError as e:
        if e.code in (401, 403):
            _KEY_AUTH_CACHE["key"] = DATA_GOV_API_KEY
            _KEY_AUTH_CACHE["authorized"] = False
            _KEY_AUTH_CACHE["last_checked"] = time.time()
            _KEY_AUTH_CACHE["error_message"] = f"API key unauthorized (HTTP {e.code})"
            logger.debug("data.gov.in API key unauthorized (HTTP %s: %s).", e.code, e.reason)
            return [], f"API key unauthorized (HTTP {e.code})"
        logger.debug("data.gov.in HTTP error: %s", e)
        return [], f"HTTP {e.code}: {e.reason}"
    except urllib.error.URLError as e:
        _KEY_AUTH_CACHE["key"] = DATA_GOV_API_KEY
        _KEY_AUTH_CACHE["authorized"] = False
        _KEY_AUTH_CACHE["last_checked"] = time.time()
        _KEY_AUTH_CACHE["error_message"] = f"Network connection unavailable ({e.reason})"
        logger.debug("data.gov.in network unavailable: %s", e.reason)
        return [], f"Network error: {str(e.reason)}"
    except Exception as e:
        _KEY_AUTH_CACHE["key"] = DATA_GOV_API_KEY
        _KEY_AUTH_CACHE["authorized"] = False
        _KEY_AUTH_CACHE["last_checked"] = time.time()
        _KEY_AUTH_CACHE["error_message"] = str(e)
        logger.debug("Unexpected error querying data.gov.in: %s", e)
        return [], f"API query failure: {str(e)}"

    raw_records = payload.get("records") or payload.get("data") or []
    if not isinstance(raw_records, list):
        return [], "Invalid records structure from government API"

    normalized: List[Dict[str, Any]] = []
    for r in raw_records:
        norm = normalize_government_record(r, target_crop=crop)
        if norm:
            normalized.append(norm)

    return normalized, None


def get_market_intelligence(payload: Dict[str, Any]) -> Dict[str, Any]:
    """
    Main entry point for market intelligence, price trends, and selling decisions.
    Enforces strict crop validation, caching, API key checking, and source attribution.
    Enforces centralized FarmState lifecycle rules:
    - NOT_PLANTED -> available=False, reason=NO_ACTIVE_CROP
    - HARVESTED -> available=False, reason=CROP_HARVESTED
    """
    crop_status = str(payload.get("cropStatus") or payload.get("crop_status") or "").strip().upper()
    if crop_status == "NOT_PLANTED":
        return {
            "available": False,
            "status": "NO_ACTIVE_CROP",
            "reason": "NO_ACTIVE_CROP",
            "message": "No crop is currently planted. Crop-specific market recommendation is unavailable.",
            "dataStatus": "NO_DATA",
            "dataSource": "UNAVAILABLE",
            "provenance": "UNAVAILABLE",
            "isDemo": False,
            "dataSources": {"market": "DATA_GOV_INDIA", "status": "UNAVAILABLE"},
            "crop": "",
            "prices": [],
            "trend": None,
            "comparison": None,
            "recommendation": None,
            "disclaimer": "No active crop currently planted. Crop-specific market recommendation is unavailable.",
            "lastUpdated": datetime.now().strftime("%Y-%m-%d"),
        }

    if crop_status == "HARVESTED":
        return {
            "available": False,
            "status": "CROP_HARVESTED",
            "reason": "CROP_HARVESTED",
            "message": "The crop has been harvested. Active market selling advice is paused.",
            "dataStatus": "NO_DATA",
            "dataSource": "UNAVAILABLE",
            "provenance": "UNAVAILABLE",
            "isDemo": False,
            "dataSources": {"market": "DATA_GOV_INDIA", "status": "UNAVAILABLE"},
            "crop": payload.get("crop") or "",
            "prices": [],
            "trend": None,
            "comparison": None,
            "recommendation": None,
            "disclaimer": "The crop has been harvested. Active market selling advice is paused.",
            "lastUpdated": datetime.now().strftime("%Y-%m-%d"),
        }

    crop_raw = payload.get("crop")
    crop = crop_raw.strip() if isinstance(crop_raw, str) else ""
    if not crop:
        return {
            "available": False,
            "status": "CROP_REQUIRED",
            "reason": "NO_ACTIVE_CROP",
            "message": "Crop parameter is required. Please specify a crop name.",
            "dataStatus": "NO_DATA",
            "dataSource": "UNAVAILABLE",
            "provenance": "UNAVAILABLE",
            "isDemo": False,
            "dataSources": {"market": "DATA_GOV_INDIA", "status": "UNAVAILABLE"},
            "crop": "",
            "prices": [],
            "trend": None,
            "comparison": None,
            "recommendation": None,
            "disclaimer": "Crop parameter is required. Please specify a crop name.",
            "lastUpdated": datetime.now().strftime("%Y-%m-%d"),
        }

    state = payload.get("state") or "Tamil Nadu"
    district = payload.get("district")
    market = payload.get("market") or "Karur"
    days = int(payload.get("days", 7))
    limit = int(payload.get("limit", 50))
    demo = bool(payload.get("demo", False))
    force_refresh = bool(payload.get("forceRefresh", False))
    prefer_federal = bool(payload.get("prefer_federal", False))

    cache_key = _make_cache_key(crop, state, district, market, days, demo)

    # Check in-memory cache
    if not force_refresh and cache_key in _MARKET_CACHE:
        cached_time, cached_val = _MARKET_CACHE[cache_key]
        if time.time() - cached_time < CACHE_TTL_SECONDS:
            logger.info("Serving market intelligence from cache: %s", cache_key)
            # If serving previously fetched live observations, mark CACHED_REAL_DATA
            result_copy = dict(cached_val)
            if result_copy.get("provenance") == "LIVE_SOURCE":
                result_copy["provenance"] = "CACHED_REAL_DATA"
                result_copy["dataStatus"] = "CACHED_REAL_DATA"
                result_copy["cachedAt"] = datetime.fromtimestamp(cached_time).strftime("%Y-%m-%d %H:%M:%S")
            return result_copy

    # 1. Explicit Demo Mode
    if demo:
        res = generate_demo_market_data(
            crop=crop,
            state=state,
            district=district,
            market=market,
            days=days,
        )
        _MARKET_CACHE[cache_key] = (time.time(), res)
        return res

    # 2. Primary Provider: Tamil Nadu Department of Agricultural Marketing (agrimark.tn.gov.in)
    # If state is Tamil Nadu (or default) and not specifically requesting federal data
    primary_series: List[Dict[str, Any]] = []
    comp_records: List[Dict[str, Any]] = []
    agrimark_err: Optional[str] = None

    if state.strip().lower() in ("tamil nadu", "tn", "") and not prefer_federal:
        primary_series, comp_records, agrimark_err = fetch_tn_agrimark_prices(
            crop=crop,
            target_market=market,
            days=days,
        )

        if primary_series or comp_records:
            # Genuine observations obtained from Tamil Nadu state portal!
            trend = calculate_price_trend(primary_series, days=days) if primary_series else {
                "trendPeriodDays": days,
                "trendStatus": "INSUFFICIENT_DATA",
                "currentModalPrice": 0.0,
                "previousModalPrice": None,
                "averagePrice": 0.0,
                "minPrice": 0.0,
                "maxPrice": 0.0,
                "absoluteChange": 0.0,
                "percentageChange": 0.0,
                "trendDirection": "neutral",
                "historicalDataPoints": 0,
            }
            comparison = calculate_market_comparison(comp_records or primary_series)
            decision = generate_selling_decision(crop, trend, comparison)
            latest_obs_date = primary_series[-1]["date"] if primary_series else (comp_records[0]["date"] if comp_records else None)

            res = {
                "available": True,
                "status": "ok",
                "dataStatus": "REAL_DATA",
                "dataSource": "TN_AGRIMARK_GOV",
                "provenance": "LIVE_SOURCE",
                "provider": "Tamil Nadu Department of Agricultural Marketing (agrimark.tn.gov.in)",
                "sourceUrl": TN_AGRIMARK_OFFICIAL_URL,
                "observationDate": latest_obs_date,
                "isDemo": False,
                "dataSources": {
                    "market": "TN_AGRIMARK_GOV",
                    "status": "REAL_DATA",
                    "provenance": "LIVE_SOURCE",
                },
                "crop": crop.capitalize(),
                "state": state,
                "district": district or "Karur",
                "market": market or (primary_series[0]["market"] if primary_series else (comp_records[0]["market"] if comp_records else None)),
                "prices": primary_series,
                "trend": trend,
                "comparison": comparison,
                "recommendation": decision,
                "disclaimer": (
                    "Market intelligence is based on genuine wholesale and retail auction arrivals from the "
                    "Tamil Nadu Department of Agricultural Marketing (agrimark.tn.gov.in). "
                    "Prices are decision-support aids. FarmGen does not guarantee future trading margins."
                ),
                "lastUpdated": datetime.now().strftime("%Y-%m-%d %H:%M"),
            }
            _MARKET_CACHE[cache_key] = (time.time(), res)
            return res

    # 3. Secondary Provider: data.gov.in Agmarknet API (if configured and applicable)
    if DATA_GOV_API_KEY:
        records, err = fetch_government_market_prices(
            crop=crop,
            state=state,
            district=district,
            market=market,
            limit=limit,
        )

        if records:
            target_series = records
            if market:
                filtered = [r for r in records if r["market"].lower() == market.lower()]
                if filtered:
                    target_series = filtered

            trend = calculate_price_trend(target_series, days=days)
            comparison = calculate_market_comparison(records)
            decision = generate_selling_decision(crop, trend, comparison)

            res = {
                "available": True,
                "status": "ok",
                "dataStatus": "REAL_DATA",
                "dataSource": "DATA_GOV_INDIA",
                "provenance": "LIVE_SOURCE",
                "provider": "Government of India AGMARKNET (data.gov.in)",
                "sourceUrl": "https://data.gov.in/",
                "observationDate": target_series[-1]["date"] if target_series else datetime.now().strftime("%Y-%m-%d"),
                "isDemo": False,
                "dataSources": {
                    "market": "DATA_GOV_INDIA",
                    "status": "REAL_DATA",
                    "provenance": "LIVE_SOURCE",
                },
                "crop": crop.capitalize(),
                "state": state,
                "district": district,
                "market": market or (records[0]["market"] if records else None),
                "prices": records,
                "trend": trend,
                "comparison": comparison,
                "recommendation": decision,
                "disclaimer": (
                    "Market intelligence and selling indicators are decision-support aids based on reported APMC mandi rates. "
                    "FarmGen does not guarantee future prices, arrival volumes, or commercial margins. "
                    "Farmers should verify local mandi conditions and transport logistics before dispatch."
                ),
                "lastUpdated": datetime.now().strftime("%Y-%m-%d %H:%M"),
            }
            _MARKET_CACHE[cache_key] = (time.time(), res)
            return res

        elif err:
            logger.info("Secondary provider data.gov.in returned: %s", err)

    # 4. Fallback to cached real observations if available from an earlier run
    for k, (c_time, c_data) in _MARKET_CACHE.items():
        if k.startswith(f"{crop.strip().lower()}:") and c_data.get("prices"):
            logger.info("Serving previously cached real observations for %s", crop)
            c_res = dict(c_data)
            c_res["provenance"] = "CACHED_REAL_DATA"
            c_res["dataStatus"] = "CACHED_REAL_DATA"
            c_res["cachedAt"] = datetime.fromtimestamp(c_time).strftime("%Y-%m-%d %H:%M:%S")
            return c_res

    # Check for an official admin-published reference rate in the database
    admin_rate = db_get_latest_admin_market_rate(crop, market)
    admin_ref_meta = None
    if admin_rate:
        admin_ref_meta = {
            "rateId": admin_rate["rate_id"],
            "crop": admin_rate["crop"],
            "market": admin_rate["market"],
            "modalPrice": admin_rate["modal_price"],
            "minPrice": admin_rate.get("min_price"),
            "maxPrice": admin_rate.get("max_price"),
            "unit": admin_rate.get("unit", "INR/quintal"),
            "currency": admin_rate.get("currency", "INR"),
            "source": admin_rate.get("source", "FarmGen Official Reference Rate"),
            "publicationDate": admin_rate.get("publication_date"),
            "provenance": "ADMIN_REFERENCE",
            "status": admin_rate.get("status", "ACTIVE"),
        }

    # 5. If an official Admin Reference Rate is available in the database, return it as verified reference baseline
    if admin_rate and admin_ref_meta:
        ref_price = admin_rate["modal_price"]
        ref_min = admin_rate.get("min_price") or round(ref_price * 0.95, 2)
        ref_max = admin_rate.get("max_price") or round(ref_price * 1.05, 2)
        pub_date = admin_rate.get("publication_date") or datetime.now().strftime("%Y-%m-%d")

        p_entry = {
            "date": pub_date,
            "market": admin_rate["market"],
            "district": admin_rate.get("district") or district,
            "state": admin_rate.get("state") or state,
            "commodity": crop.capitalize(),
            "variety": "Admin Reference Standard",
            "minPrice": ref_min,
            "maxPrice": ref_max,
            "modalPrice": ref_price,
            "unit": admin_rate.get("unit", "INR/quintal"),
            "provenance": "ADMIN_REFERENCE",
            "source": admin_rate.get("source", "FarmGen Official Reference Rate"),
            "sourceUrl": "https://farmgen.in/admin",
        }

        res = {
            "available": True,
            "status": "ok",
            "dataStatus": "ADMIN_REFERENCE",
            "dataSource": "ADMIN_REFERENCE",
            "provenance": "ADMIN_REFERENCE",
            "provider": admin_rate.get("source", "FarmGen Official Reference Rate"),
            "sourceUrl": "https://farmgen.in/admin",
            "observationDate": pub_date,
            "isDemo": False,
            "adminReferenceRate": admin_ref_meta,
            "dataSources": {
                "market": "ADMIN_REFERENCE",
                "status": "ADMIN_REFERENCE",
                "provenance": "ADMIN_REFERENCE",
            },
            "crop": crop.capitalize(),
            "state": state,
            "district": district or admin_rate.get("district"),
            "market": market or admin_rate["market"],
            "prices": [p_entry],
            "trend": {
                "trendPeriodDays": days,
                "trendStatus": "STABLE",
                "currentModalPrice": ref_price,
                "previousModalPrice": ref_price,
                "averagePrice": ref_price,
                "minPrice": ref_min,
                "maxPrice": ref_max,
                "absoluteChange": 0.0,
                "percentageChange": 0.0,
                "trendDirection": "neutral",
                "historicalDataPoints": 1,
            },
            "comparison": {
                "totalMarketsFound": 1,
                "bestMarket": admin_rate["market"],
                "bestModalPrice": ref_price,
                "lowestMarket": admin_rate["market"],
                "lowestModalPrice": ref_price,
                "averageMarketPrice": ref_price,
                "note": "Official administrative reference price published by farm management.",
                "marketSummaries": [
                    {
                        "market": admin_rate["market"],
                        "district": admin_rate.get("district"),
                        "modalPrice": ref_price,
                        "date": pub_date,
                    }
                ],
                "markets": [
                    {
                        "market": admin_rate["market"],
                        "district": admin_rate.get("district"),
                        "modalPrice": ref_price,
                        "date": pub_date,
                    }
                ],
            },
            "recommendation": {
                "decision": "MONITOR",
                "confidence": "MEDIUM",
                "reason": f"Official reference benchmark of ₹{ref_price:,.0f}/qtl published on {pub_date}.",
                "explanation": (
                    f"Admin reference rates provide official pricing benchmarks for {crop}. "
                    "Confirm current quality grades and buyer terms before sales."
                ),
                "supportingData": {"currentModalPrice": ref_price},
            },
            "disclaimer": (
                "Official administrative reference price published for regional farm decision support. "
                "FarmGen does not guarantee transactional commercial margins."
            ),
            "lastUpdated": datetime.now().strftime("%Y-%m-%d %H:%M"),
        }
        _MARKET_CACHE[cache_key] = (time.time(), res)
        return res

    # 6. If data.gov.in API key was missing and no state observations could be retrieved:
    if not DATA_GOV_API_KEY and agrimark_err and "not currently indexed" in agrimark_err.lower():
        res = {
            "status": "MARKET_API_KEY_MISSING",
            "dataStatus": "NO_DATA",
            "dataSource": "UNAVAILABLE",
            "provenance": "UNAVAILABLE",
            "isDemo": False,
            "dataSources": {
                "market": "DATA_GOV_INDIA",
                "status": "UNAVAILABLE",
            },
            "crop": crop.capitalize(),
            "state": state,
            "district": district,
            "market": market,
            "prices": [],
            "trend": None,
            "comparison": None,
            "recommendation": None,
            "disclaimer": (
                f"Crop '{crop}' is not indexed in state bulletins, and DATA_GOV_API_KEY is not configured on the server. "
                "Live government APMC mandi data cannot be retrieved."
            ),
            "lastUpdated": datetime.now().strftime("%Y-%m-%d %H:%M"),
        }
        return res

    # 7. Truthful UNAVAILABLE status — no live observations found and no admin rate published
    res = {
        "status": "ok",
        "dataStatus": "NO_DATA",
        "dataSource": "UNAVAILABLE",
        "provenance": "UNAVAILABLE",
        "isDemo": False,
        "dataSources": {
            "market": "TN_AGRIMARK_GOV",
            "status": "UNAVAILABLE",
        },
        "crop": crop.capitalize(),
        "state": state,
        "district": district,
        "market": market,
        "prices": [],
        "trend": None,
        "comparison": None,
        "recommendation": {
            "decision": "INSUFFICIENT_DATA",
            "confidence": "LOW",
            "reason": f"No agricultural mandi quotations or reference rates currently recorded for {crop} in {state}.",
            "explanation": f"Official market bulletins returned zero verified trading records for {crop}. Check with your local APMC office for physical auction quotes.",
            "supportingData": {"totalRecords": 0},
        },
        "disclaimer": f"No verified agricultural mandi quotations currently recorded for {crop} in {state}.",
        "lastUpdated": datetime.now().strftime("%Y-%m-%d %H:%M"),
    }
    _MARKET_CACHE[cache_key] = (time.time(), res)
    return res


def check_market_health() -> Dict[str, Any]:
    """
    Returns system status for Market Intelligence engine.
    """
    key_configured = bool(DATA_GOV_API_KEY)
    is_unauthorized = (
        key_configured
        and _KEY_AUTH_CACHE["key"] == DATA_GOV_API_KEY
        and not _KEY_AUTH_CACHE["authorized"]
    )
    if not key_configured:
        key_status = "MISSING"
        conn_status = "NOT_CONNECTED"
    elif is_unauthorized:
        key_status = "UNAUTHORIZED"
        conn_status = "UNAUTHORIZED"
    else:
        key_status = "DETECTED"
        conn_status = "CONNECTED"

    return {
        "status": "ok",
        "service": "FarmGen Market Intelligence Engine",
        "primaryProvider": "Tamil Nadu Department of Agricultural Marketing (agrimark.tn.gov.in)",
        "primaryProviderStatus": "AVAILABLE",
        "secondaryProvider": "data.gov.in Agmarknet API",
        "secondaryProviderStatus": conn_status,
        "apiKeyConfigured": key_configured,
        "apiKeyStatus": key_status,
        "apiConnection": "CONNECTED",
        "supportedCropsCount": len(TN_AGRIMARK_CROP_MAP),
        "cacheStatus": {
            "cachedQueriesCount": len(_MARKET_CACHE),
            "cacheTtlSeconds": CACHE_TTL_SECONDS,
        },
    }


def get_matching_buyer_demands(crop: str, district: Optional[str] = None, user_token: Optional[str] = None) -> Dict[str, Any]:
    """
    Returns active buyer procurement demands matching a farmer's crop.
    Protects contact privacy: masks phone numbers unless authenticated.
    """
    from python_backend.services.auth_service import verify_session_token

    is_authenticated = bool(verify_session_token(user_token))
    raw_matches = db_match_buyer_listings_for_crop(crop, district)
    demands = []

    for m in raw_matches:
        item = dict(m)
        if not is_authenticated:
            phone = str(item.get("contact_phone") or "")
            if len(phone) >= 6:
                item["contact_phone"] = phone[:3] + "••••" + phone[-2:]
            else:
                item["contact_phone"] = "Sign in to view"
            item["contact_email"] = "Sign in to view"
            item["contact_masked"] = True
        else:
            item["contact_masked"] = False
        demands.append(item)

    return {
        "status": "ok",
        "crop": crop,
        "totalDemands": len(demands),
        "demands": demands,
        "authenticatedViewer": is_authenticated,
    }

