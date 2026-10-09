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

# In-memory lightweight cache: key -> (timestamp, data_dict)
_MARKET_CACHE: Dict[str, Tuple[float, Dict[str, Any]]] = {}
CACHE_TTL_SECONDS = 600  # 10 minutes

# Cache key authorization status to avoid repeated 401/403 hammering
_KEY_AUTH_CACHE: Dict[str, Any] = {
    "key": "",
    "authorized": True,
    "last_checked": 0.0,
    "error_message": None,
}

# Standard crop baseline reference prices (INR/quintal) for realistic demo mode
DEMO_CROP_BASELINES: Dict[str, Dict[str, Any]] = {
    "tomato": {
        "modalPrice": 2850.0,
        "minPrice": 2600.0,
        "maxPrice": 3100.0,
        "dailyStep": 35.0,  # upward trend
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
    # extract numeric token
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
    # Try YYYY-MM-DD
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

    # Handle multiple field name casings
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

    # Validity checks: must have market, positive modal_price, and date
    if not market or not modal_price:
        return None

    # If min/max missing, synthesize around modal price
    if not min_price:
        min_price = modal_price * 0.95
    if not max_price:
        max_price = modal_price * 1.05

    # If date missing, default to today ISO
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
    }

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

    # Sort chronological by date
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

    # Trend categorization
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
        }

    # Group by market and select latest modal price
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

    return {
        "totalMarketsFound": len(summaries),
        "bestMarket": best["market"],
        "bestModalPrice": best["modalPrice"],
        "lowestMarket": lowest["market"],
        "lowestModalPrice": lowest["modalPrice"],
        "averageMarketPrice": avg_modal,
        "note": "Highest observed modal price among returned markets.",
        "marketSummaries": [
            {
                "market": s["market"],
                "district": s.get("district"),
                "modalPrice": s["modalPrice"],
                "date": s["date"],
            }
            for s in sorted_by_price
        ],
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
    Uses IS_DEMO / DEMO_DATA flags transparently.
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

    # Generate daily price history for the primary market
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
        })

    # Add today's quotation for comparison markets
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
            })

    # Primary market records for trend calculation
    primary_series = [p for p in prices if p["market"] == primary_market]
    trend = calculate_price_trend(primary_series, days=days)
    comparison = calculate_market_comparison(prices)
    decision = generate_selling_decision(crop, trend, comparison)

    return {
        "available": True,
        "status": "ok",
        "dataStatus": "DEMO_DATA",
        "dataSource": "DEMO_DATA",
        "isDemo": True,
        "dataSources": {
            "market": "DATA_GOV_INDIA",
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
            "Market intelligence and selling indicators are decision-support aids based on reported APMC mandi rates. "
            "FarmGen does not guarantee future prices, arrival volumes, or commercial margins. "
            "Farmers should verify local mandi conditions and transport logistics before dispatch."
        ),
        "lastUpdated": end_date.strftime("%Y-%m-%d %H:%M"),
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

    # Avoid hammering if key was rejected recently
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
    market = payload.get("market")
    days = int(payload.get("days", 7))
    limit = int(payload.get("limit", 50))
    demo = bool(payload.get("demo", False))
    force_refresh = bool(payload.get("forceRefresh", False))

    cache_key = _make_cache_key(crop, state, district, market, days, demo)

    # Check in-memory cache
    if not force_refresh and cache_key in _MARKET_CACHE:
        cached_time, cached_val = _MARKET_CACHE[cache_key]
        if time.time() - cached_time < CACHE_TTL_SECONDS:
            logger.info("Serving market intelligence from cache: %s", cache_key)
            return cached_val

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

    # 2. Live Government Data Check
    if not DATA_GOV_API_KEY:
        # Strictly adhere to prompt rule:
        # "If the key is missing: Return a clear status such as: 'MARKET_API_KEY_MISSING'
        # Do NOT crash the complete FarmGen application. Do NOT invent live market data."
        res = {
            "status": "MARKET_API_KEY_MISSING",
            "dataStatus": "NO_DATA",
            "dataSource": "UNAVAILABLE",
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
                "DATA_GOV_API_KEY environment variable is not configured on the server. "
                "Live government APMC mandi data cannot be retrieved. "
                "Please configure DATA_GOV_API_KEY in the environment or request demo data."
            ),
            "lastUpdated": datetime.now().strftime("%Y-%m-%d %H:%M"),
        }
        return res

    # 3. Query Live Government Mandi Data
    records, err = fetch_government_market_prices(
        crop=crop,
        state=state,
        district=district,
        market=market,
        limit=limit,
    )

    if err:
        res = {
            "status": "error",
            "dataStatus": "NO_DATA",
            "dataSource": "DATA_GOV_INDIA",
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
            "disclaimer": f"Government market API query failed: {err}. Real data temporarily unavailable.",
            "lastUpdated": datetime.now().strftime("%Y-%m-%d %H:%M"),
        }
        _MARKET_CACHE[cache_key] = (time.time(), res)
        return res

    # If government API returns 0 records
    if not records:
        res = {
            "status": "ok",
            "dataStatus": "NO_DATA",
            "dataSource": "DATA_GOV_INDIA",
            "isDemo": False,
            "dataSources": {
                "market": "DATA_GOV_INDIA",
                "status": "REAL_DATA",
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
                "reason": f"No APMC market records found in data.gov.in for {crop} in {state}.",
                "explanation": f"The national agricultural portal returned zero trading records for {crop}. Check with your local APMC office for physical auction quotes.",
                "supportingData": {"totalRecords": 0},
            },
            "disclaimer": "Government APMC API returned zero records for the specified commodity and location.",
            "lastUpdated": datetime.now().strftime("%Y-%m-%d %H:%M"),
        }
        _MARKET_CACHE[cache_key] = (time.time(), res)
        return res

    # Real data exists: Compute trends, comparison, and recommendation
    # Filter for selected market if specified, otherwise take all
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
        "isDemo": False,
        "dataSources": {
            "market": "DATA_GOV_INDIA",
            "status": "REAL_DATA",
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
        "apiKeyConfigured": key_configured,
        "apiKeyStatus": key_status,
        "apiConnection": conn_status,
        "cacheStatus": {
            "cachedQueriesCount": len(_MARKET_CACHE),
            "cacheTtlSeconds": CACHE_TTL_SECONDS,
        },
    }
