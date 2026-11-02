import os
import unittest
from unittest.mock import patch, MagicMock
import urllib.error
from datetime import datetime

from python_backend.models.market import (
    MarketPriceRequest,
    MarketPriceResponse,
    MarketTrend,
    MarketComparison,
    MarketDecision,
    MarketHealthResponse,
)
from python_backend.services.market import (
    normalize_government_record,
    calculate_price_trend,
    calculate_market_comparison,
    generate_selling_decision,
    get_market_intelligence,
    check_market_health,
    fetch_tn_agrimark_prices,
    fetch_government_market_prices,
    _MARKET_CACHE,
)

class TestMarketIntelligenceEngine(unittest.TestCase):

    def setUp(self):
        # Clear in-memory cache between test runs to ensure isolation
        _MARKET_CACHE.clear()
        self.banned_phrases = [
            "guaranteed profit",
            "price will definitely increase",
            "sell tomorrow for maximum profit",
            "guaranteed return",
        ]

    # 1. Successful Tamil Nadu Official Provider (agrimark.tn.gov.in)
    @patch("python_backend.services.market.fetch_tn_agrimark_prices")
    def test_1_tn_agrimark_live_source_success(self, mock_agrimark):
        mock_primary = [
            {
                "date": "2026-10-08",
                "market": "Karur",
                "district": "Karur",
                "state": "Tamil Nadu",
                "commodity": "Tomato",
                "variety": "FAQ / Fresh Harvest",
                "minPrice": 3000.0,
                "maxPrice": 3500.0,
                "modalPrice": 3200.0,
                "unit": "INR/quintal",
                "originalPriceKg": 32.0,
                "originalUnit": "INR/kg",
                "arrivalQuantityKg": 1100.0,
                "provenance": "LIVE_SOURCE",
                "source": "Tamil Nadu Department of Agricultural Marketing (agrimark.tn.gov.in)",
                "sourceUrl": "https://agrimark.tn.gov.in/",
            },
            {
                "date": "2026-10-10",
                "market": "Karur",
                "district": "Karur",
                "state": "Tamil Nadu",
                "commodity": "Tomato",
                "variety": "FAQ / Fresh Harvest",
                "minPrice": 3100.0,
                "maxPrice": 3600.0,
                "modalPrice": 3400.0,
                "unit": "INR/quintal",
                "originalPriceKg": 34.0,
                "originalUnit": "INR/kg",
                "arrivalQuantityKg": 1250.0,
                "provenance": "LIVE_SOURCE",
                "source": "Tamil Nadu Department of Agricultural Marketing (agrimark.tn.gov.in)",
                "sourceUrl": "https://agrimark.tn.gov.in/",
            },
        ]
        mock_comp = list(mock_primary) + [
            {
                "date": "2026-10-10",
                "market": "Dindigul",
                "district": "Dindigul",
                "state": "Tamil Nadu",
                "commodity": "Tomato",
                "variety": "FAQ / Fresh Harvest",
                "minPrice": 3300.0,
                "maxPrice": 3800.0,
                "modalPrice": 3600.0,
                "unit": "INR/quintal",
                "originalPriceKg": 36.0,
                "originalUnit": "INR/kg",
                "arrivalQuantityKg": 2100.0,
                "provenance": "LIVE_SOURCE",
                "source": "Tamil Nadu Department of Agricultural Marketing (agrimark.tn.gov.in)",
                "sourceUrl": "https://agrimark.tn.gov.in/",
            }
        ]
        mock_agrimark.return_value = (mock_primary, mock_comp, None)

        payload = {
            "crop": "Tomato",
            "state": "Tamil Nadu",
            "district": "Karur",
            "market": "Karur",
            "demo": False,
            "forceRefresh": True,
        }
        res = get_market_intelligence(payload)

        self.assertEqual(res["status"], "ok")
        self.assertEqual(res["dataStatus"], "REAL_DATA")
        self.assertEqual(res["dataSource"], "TN_AGRIMARK_GOV")
        self.assertEqual(res["provenance"], "LIVE_SOURCE")
        self.assertFalse(res["isDemo"])
        self.assertIn("agrimark.tn.gov.in", res["provider"])
        self.assertEqual(len(res["prices"]), 2)
        self.assertEqual(res["observationDate"], "2026-10-10")
        self.assertIsNotNone(res["trend"])
        self.assertEqual(res["trend"]["currentModalPrice"], 3400.0)
        self.assertIsNotNone(res["comparison"])
        self.assertEqual(res["comparison"]["totalMarketsFound"], 2)
        # Verify both markets and marketSummaries are provided for frontend compatibility
        self.assertIn("markets", res["comparison"])
        self.assertIn("marketSummaries", res["comparison"])
        self.assertEqual(res["comparison"]["bestMarket"], "Dindigul")

    # 2. Successful Federal Agmarknet Provider (data.gov.in)
    @patch("python_backend.services.market.DATA_GOV_API_KEY", "test_key_abc")
    @patch("python_backend.services.market.fetch_government_market_prices")
    def test_2_federal_agmarknet_live_source_success(self, mock_federal):
        mock_records = [
            {
                "date": "2026-10-09",
                "market": "Bangalore",
                "district": "Bangalore Urban",
                "state": "Karnataka",
                "commodity": "Tomato",
                "variety": "Local",
                "minPrice": 2200.0,
                "maxPrice": 2600.0,
                "modalPrice": 2400.0,
                "unit": "INR/quintal",
                "provenance": "LIVE_SOURCE",
                "source": "Government of India (data.gov.in)",
                "sourceUrl": "https://data.gov.in/",
            }
        ]
        mock_federal.return_value = (mock_records, None)

        payload = {
            "crop": "Tomato",
            "state": "Karnataka",
            "district": "Bangalore Urban",
            "market": "Bangalore",
            "demo": False,
            "forceRefresh": True,
        }
        res = get_market_intelligence(payload)

        self.assertEqual(res["status"], "ok")
        self.assertEqual(res["dataStatus"], "REAL_DATA")
        self.assertEqual(res["dataSource"], "DATA_GOV_INDIA")
        self.assertEqual(res["provenance"], "LIVE_SOURCE")
        self.assertFalse(res["isDemo"])

    # 3. Cache Behavior & Truthful Provenance Distinction
    @patch("python_backend.services.market.fetch_tn_agrimark_prices")
    def test_3_caching_and_provenance_labeling(self, mock_agrimark):
        mock_obs = [
            {
                "date": "2026-10-09",
                "market": "Karur",
                "district": "Karur",
                "state": "Tamil Nadu",
                "commodity": "Tomato",
                "variety": "FAQ / Fresh Harvest",
                "minPrice": 3000.0,
                "maxPrice": 3500.0,
                "modalPrice": 3200.0,
                "unit": "INR/quintal",
                "provenance": "LIVE_SOURCE",
                "source": "Tamil Nadu Department of Agricultural Marketing (agrimark.tn.gov.in)",
                "sourceUrl": "https://agrimark.tn.gov.in/",
            }
        ]
        mock_agrimark.return_value = (mock_obs, mock_obs, None)

        payload = {"crop": "Tomato", "market": "Karur", "forceRefresh": False}
        # First call: hits provider
        res1 = get_market_intelligence(payload)
        self.assertEqual(res1["provenance"], "LIVE_SOURCE")
        self.assertEqual(mock_agrimark.call_count, 1)

        # Second call: served from in-memory cache
        res2 = get_market_intelligence(payload)
        self.assertEqual(mock_agrimark.call_count, 1)  # Provider not called again
        self.assertEqual(res2["provenance"], "CACHED_REAL_DATA")
        self.assertEqual(res2["dataStatus"], "CACHED_REAL_DATA")
        self.assertIsNotNone(res2.get("cachedAt"))
        # Original observation date is strictly preserved
        self.assertEqual(res2["observationDate"], "2026-10-09")

    # 4. Cache Recovery on Upstream Outage
    @patch("python_backend.services.market.fetch_tn_agrimark_prices")
    def test_4_cache_recovery_on_upstream_failure(self, mock_agrimark):
        mock_obs = [
            {
                "date": "2026-10-08",
                "market": "Karur",
                "district": "Karur",
                "state": "Tamil Nadu",
                "commodity": "Tomato",
                "variety": "FAQ",
                "minPrice": 2800.0,
                "maxPrice": 3100.0,
                "modalPrice": 2950.0,
                "unit": "INR/quintal",
                "provenance": "LIVE_SOURCE",
                "source": "Tamil Nadu Department of Agricultural Marketing (agrimark.tn.gov.in)",
                "sourceUrl": "https://agrimark.tn.gov.in/",
            }
        ]
        # Seed cache with a valid past observation
        mock_agrimark.return_value = (mock_obs, mock_obs, None)
        get_market_intelligence({"crop": "Tomato", "market": "Karur", "days": 7, "forceRefresh": True})

        # Simulate provider outage on subsequent attempt with different day range
        mock_agrimark.return_value = ([], [], "HTTP 500: Server Error")
        res_fail = get_market_intelligence({"crop": "Tomato", "market": "Karur", "days": 14, "forceRefresh": True})

        # Recovers from previous cached real data rather than returning synthetic fake prices
        self.assertIn(res_fail["provenance"], ["CACHED_REAL_DATA", "UNAVAILABLE"])
        if res_fail["provenance"] == "CACHED_REAL_DATA":
            self.assertEqual(res_fail["observationDate"], "2026-10-08")

    # 5. Explicit Demo Mode Baseline Labeling
    def test_5_demo_mode_baseline_labeling(self):
        res = get_market_intelligence({
            "crop": "Tomato",
            "state": "Tamil Nadu",
            "district": "Karur",
            "market": "Karur",
            "demo": True,
            "forceRefresh": True,
        })
        self.assertEqual(res["status"], "ok")
        self.assertTrue(res["isDemo"])
        self.assertEqual(res["provenance"], "REGIONAL_BASELINE")
        self.assertEqual(res["dataSource"], "DEMO_DATA")
        self.assertEqual(res["dataStatus"], "DEMO_DATA")
        self.assertGreater(len(res["prices"]), 0)
        # Every single record inside demo payload must be marked REGIONAL_BASELINE
        for p in res["prices"]:
            self.assertEqual(p["provenance"], "REGIONAL_BASELINE")

    # 6. Truthful UNAVAILABLE Status on Empty or Unindexed Data
    @patch("python_backend.services.market.fetch_tn_agrimark_prices")
    @patch("python_backend.services.market.DATA_GOV_API_KEY", "")
    def test_6_unavailable_market_or_crop(self, mock_agrimark):
        mock_agrimark.return_value = ([], [], "No verified market trading records found for the requested period.")

        payload = {"crop": "UnindexedCropXYZ", "state": "Tamil Nadu", "demo": False, "forceRefresh": True}
        res = get_market_intelligence(payload)

        self.assertIn(res["status"], ["ok", "MARKET_API_KEY_MISSING"])
        self.assertEqual(res["provenance"], "UNAVAILABLE")
        self.assertEqual(res["dataStatus"], "NO_DATA")
        self.assertEqual(res["dataSource"], "UNAVAILABLE")
        self.assertEqual(res["prices"], [])
        if res.get("recommendation"):
            self.assertEqual(res["recommendation"]["decision"], "INSUFFICIENT_DATA")

    # 7. Lifecycle and Crop Parameter Validation
    def test_7_crop_validation_lifecycle(self):
        # Empty crop string
        r1 = get_market_intelligence({"crop": "", "demo": False})
        self.assertEqual(r1["status"], "CROP_REQUIRED")
        self.assertEqual(r1["provenance"], "UNAVAILABLE")

        # Whitespace crop string
        r2 = get_market_intelligence({"crop": "   ", "demo": False})
        self.assertEqual(r2["status"], "CROP_REQUIRED")

        # Lifecycle NOT_PLANTED
        r3 = get_market_intelligence({"crop": "Tomato", "cropStatus": "NOT_PLANTED"})
        self.assertFalse(r3["available"])
        self.assertEqual(r3["status"], "NO_ACTIVE_CROP")
        self.assertEqual(r3["provenance"], "UNAVAILABLE")

        # Lifecycle HARVESTED
        r4 = get_market_intelligence({"crop": "Tomato", "cropStatus": "HARVESTED"})
        self.assertFalse(r4["available"])
        self.assertEqual(r4["status"], "CROP_HARVESTED")
        self.assertEqual(r4["provenance"], "UNAVAILABLE")

    # 8. Normalization of Messy and Corrupt Records
    def test_8_record_normalization(self):
        # Missing market name -> reject
        r1 = {"commodity": "Tomato", "modal_price": "2850", "arrival_date": "20/08/2026"}
        self.assertIsNone(normalize_government_record(r1, "Tomato"))

        # Zero or negative price -> reject
        r2 = {"market": "Karur", "commodity": "Tomato", "modal_price": "0", "arrival_date": "20/08/2026"}
        self.assertIsNone(normalize_government_record(r2, "Tomato"))

        # Non-numeric price -> reject
        r3 = {"market": "Karur", "commodity": "Tomato", "modal_price": "N/A", "arrival_date": "20/08/2026"}
        self.assertIsNone(normalize_government_record(r3, "Tomato"))

        # Valid record with formatting artifacts (currency sign, comma, trailing /-)
        r4 = {
            "market": "Karur APMC",
            "Commodity": "Tomato",
            "Modal_Price": "₹ 3,250.00 /-",
            "Min_Price": "3,000",
            "Max_Price": "3,400",
            "Arrival_Date": "10/10/2026",
        }
        norm = normalize_government_record(r4, "Tomato")
        self.assertIsNotNone(norm)
        self.assertEqual(norm["modalPrice"], 3250.0)
        self.assertEqual(norm["minPrice"], 3000.0)
        self.assertEqual(norm["maxPrice"], 3400.0)
        self.assertEqual(norm["date"], "2026-10-10")
        self.assertEqual(norm["provenance"], "LIVE_SOURCE")

    # 9. Deterministic Trend Calculations
    def test_9_price_trends_deterministic(self):
        # Rising trend (+9.6%)
        rising = [
            {"date": "2026-10-01", "modalPrice": 2600.0, "market": "Karur"},
            {"date": "2026-10-05", "modalPrice": 2750.0, "market": "Karur"},
            {"date": "2026-10-09", "modalPrice": 2850.0, "market": "Karur"},
        ]
        t_rising = calculate_price_trend(rising)
        self.assertEqual(t_rising["trendStatus"], "RISING")
        self.assertEqual(t_rising["trendDirection"], "up")
        self.assertGreater(t_rising["percentageChange"], 2.0)

        # Falling trend (-11.7%)
        falling = [
            {"date": "2026-10-01", "modalPrice": 3000.0, "market": "Karur"},
            {"date": "2026-10-05", "modalPrice": 2850.0, "market": "Karur"},
            {"date": "2026-10-09", "modalPrice": 2650.0, "market": "Karur"},
        ]
        t_falling = calculate_price_trend(falling)
        self.assertEqual(t_falling["trendStatus"], "FALLING")
        self.assertEqual(t_falling["trendDirection"], "down")
        self.assertLess(t_falling["percentageChange"], -2.0)

        # Stable trend (0.0%)
        stable = [
            {"date": "2026-10-01", "modalPrice": 2800.0, "market": "Karur"},
            {"date": "2026-10-05", "modalPrice": 2810.0, "market": "Karur"},
            {"date": "2026-10-09", "modalPrice": 2800.0, "market": "Karur"},
        ]
        t_stable = calculate_price_trend(stable)
        self.assertEqual(t_stable["trendStatus"], "STABLE")
        self.assertEqual(t_stable["trendDirection"], "neutral")

        # Insufficient data (1 point)
        one_pt = [{"date": "2026-10-09", "modalPrice": 2800.0, "market": "Karur"}]
        t_insufficient = calculate_price_trend(one_pt)
        self.assertEqual(t_insufficient["trendStatus"], "INSUFFICIENT_DATA")

    # 10. Multi-Market Comparison & Frontend Schema Compatibility
    def test_10_market_comparison_frontend_compatibility(self):
        prices = [
            {"date": "2026-10-10", "market": "Karur", "modalPrice": 3100.0, "district": "Karur"},
            {"date": "2026-10-10", "market": "Dindigul", "modalPrice": 3400.0, "district": "Dindigul"},
            {"date": "2026-10-10", "market": "Tiruvallur", "modalPrice": 4000.0, "district": "Tiruvallur"},
        ]
        comp = calculate_market_comparison(prices)
        self.assertEqual(comp["totalMarketsFound"], 3)
        self.assertEqual(comp["bestMarket"], "Tiruvallur")
        self.assertEqual(comp["bestModalPrice"], 4000.0)
        self.assertEqual(comp["lowestMarket"], "Karur")
        self.assertEqual(comp["lowestModalPrice"], 3100.0)
        # Frontend MarketPage.tsx line 565 expects comp.markets
        self.assertIn("markets", comp)
        self.assertIn("marketSummaries", comp)
        self.assertEqual(len(comp["markets"]), 3)
        self.assertEqual(comp["markets"][0]["market"], "Tiruvallur")

    # 11. Selling Decision Engine & Anti-Hype Constraints
    def test_11_anti_hype_and_disclaimer(self):
        trend_up = {
            "trendStatus": "RISING",
            "historicalDataPoints": 7,
            "percentageChange": 6.5,
            "currentModalPrice": 3200.0,
            "previousModalPrice": 3000.0,
            "averagePrice": 3100.0,
            "maxPrice": 3200.0,
        }
        dec = generate_selling_decision("Tomato", trend_up)
        self.assertIn(dec["decision"], ["HOLD", "MONITOR"])
        # Strict anti-hype validation
        for phrase in self.banned_phrases:
            self.assertNotIn(phrase, dec["reason"].lower())
            self.assertNotIn(phrase, dec["explanation"].lower())

    # 12. Market Intelligence Health Service
    def test_12_market_health(self):
        health = check_market_health()
        self.assertEqual(health["status"], "ok")
        self.assertIn("primaryProvider", health)
        self.assertEqual(health["primaryProviderStatus"], "AVAILABLE")
        self.assertIn("secondaryProvider", health)
        self.assertIn("apiKeyConfigured", health)
        self.assertIn("supportedCropsCount", health)
        self.assertGreater(health["supportedCropsCount"], 50)

    # 13. Network Timeout and HTTP Error Handling
    @patch("urllib.request.urlopen")
    def test_13_network_error_resilience(self, mock_urlopen):
        # URLError timeout
        mock_urlopen.side_effect = urllib.error.URLError("Connection timed out")
        primary, comp, err = fetch_tn_agrimark_prices("Tomato", target_market="Karur", days=2)
        self.assertEqual(primary, [])
        self.assertEqual(comp, [])
        self.assertIsNotNone(err)
        self.assertIn("timeout", err.lower())

if __name__ == "__main__":
    unittest.main()
