import os
import unittest
from unittest.mock import patch
from datetime import datetime, timedelta

from python_backend.models.market import (
    MarketPriceRequest,
    MarketPriceResponse,
    MarketTrend,
    MarketComparison,
    MarketDecision,
)
from python_backend.services.market import (
    normalize_government_record,
    calculate_price_trend,
    calculate_market_comparison,
    generate_selling_decision,
    get_market_intelligence,
    check_market_health,
)

class TestMarketIntelligenceEngine(unittest.TestCase):

    def setUp(self):
        self.banned_phrases = [
            "guaranteed profit",
            "price will definitely increase",
            "sell tomorrow for maximum profit",
            "guaranteed return",
        ]

    # 1. Valid Market Response
    @patch("python_backend.services.market.DATA_GOV_API_KEY", "mock_valid_key_123")
    @patch("python_backend.services.market.fetch_government_market_prices")
    def test_1_valid_market_response(self, mock_fetch):
        mock_records = [
            {
                "date": "2026-08-14",
                "market": "Karur",
                "district": "Karur",
                "state": "Tamil Nadu",
                "commodity": "Tomato",
                "variety": "Hybrid",
                "minPrice": 2500.0,
                "maxPrice": 2750.0,
                "modalPrice": 2620.0,
                "unit": "INR/quintal",
            },
            {
                "date": "2026-08-17",
                "market": "Karur",
                "district": "Karur",
                "state": "Tamil Nadu",
                "commodity": "Tomato",
                "variety": "Hybrid",
                "minPrice": 2600.0,
                "maxPrice": 2850.0,
                "modalPrice": 2740.0,
                "unit": "INR/quintal",
            },
            {
                "date": "2026-08-20",
                "market": "Karur",
                "district": "Karur",
                "state": "Tamil Nadu",
                "commodity": "Tomato",
                "variety": "Hybrid",
                "minPrice": 2700.0,
                "maxPrice": 3000.0,
                "modalPrice": 2850.0,
                "unit": "INR/quintal",
            },
        ]
        mock_fetch.return_value = (mock_records, None)

        payload = {"crop": "Tomato", "state": "Tamil Nadu", "district": "Karur", "market": "Karur", "demo": False, "forceRefresh": True}
        res = get_market_intelligence(payload)

        self.assertEqual(res["status"], "ok")
        self.assertEqual(res["dataStatus"], "REAL_DATA")
        self.assertEqual(res["dataSource"], "DATA_GOV_INDIA")
        self.assertFalse(res["isDemo"])
        self.assertEqual(res["dataSources"]["status"], "REAL_DATA")
        self.assertEqual(len(res["prices"]), 3)
        self.assertEqual(res["trend"]["trendStatus"], "RISING")
        self.assertIsNotNone(res["recommendation"])

    # 2. Malformed API Response
    def test_2_malformed_api_response(self):
        # Missing market name
        r1 = {"commodity": "Tomato", "modal_price": "2850", "arrival_date": "20/08/2026"}
        norm1 = normalize_government_record(r1, "Tomato")
        self.assertIsNone(norm1)

        # Non-numeric or negative price
        r2 = {"market": "Karur", "commodity": "Tomato", "modal_price": "N/A", "arrival_date": "20/08/2026"}
        norm2 = normalize_government_record(r2, "Tomato")
        self.assertIsNone(norm2)

        # Safe parsing of messy formatted price with currency symbol and commas
        r3 = {
            "market": "Karur APMC",
            "Commodity": "Tomato",
            "Modal_Price": "₹ 2,850.00 /-",
            "Min_Price": "2,600",
            "Max_Price": "3,100",
            "Arrival_Date": "20/08/2026",
        }
        norm3 = normalize_government_record(r3, "Tomato")
        self.assertIsNotNone(norm3)
        self.assertEqual(norm3["modalPrice"], 2850.0)
        self.assertEqual(norm3["minPrice"], 2600.0)
        self.assertEqual(norm3["maxPrice"], 3100.0)
        self.assertEqual(norm3["date"], "2026-08-20")

    # 3. Missing API Key
    @patch("python_backend.services.market.DATA_GOV_API_KEY", "")
    def test_3_missing_api_key(self):
        payload = {"crop": "Tomato", "demo": False, "forceRefresh": True}
        res = get_market_intelligence(payload)

        self.assertEqual(res["status"], "MARKET_API_KEY_MISSING")
        self.assertEqual(res["dataStatus"], "NO_DATA")
        self.assertEqual(res["dataSource"], "UNAVAILABLE")
        self.assertFalse(res["isDemo"])
        self.assertEqual(res["dataSources"]["status"], "UNAVAILABLE")
        self.assertEqual(res["prices"], [])
        self.assertIsNone(res["trend"])
        self.assertIsNone(res["recommendation"])

    # 4. Empty Market Data
    @patch("python_backend.services.market.DATA_GOV_API_KEY", "mock_valid_key_123")
    @patch("python_backend.services.market.fetch_government_market_prices")
    def test_4_empty_market_data(self, mock_fetch):
        mock_fetch.return_value = ([], None)

        payload = {"crop": "Tomato", "demo": False, "forceRefresh": True}
        res = get_market_intelligence(payload)

        self.assertEqual(res["status"], "ok")
        self.assertEqual(res["dataStatus"], "NO_DATA")
        self.assertEqual(res["prices"], [])
        self.assertEqual(res["recommendation"]["decision"], "INSUFFICIENT_DATA")

    # 5. Price Trend Rising
    def test_5_price_trend_rising(self):
        prices = [
            {"date": "2026-08-14", "modalPrice": 2600.0, "market": "Karur"},
            {"date": "2026-08-17", "modalPrice": 2720.0, "market": "Karur"},
            {"date": "2026-08-20", "modalPrice": 2850.0, "market": "Karur"},
        ]
        trend = calculate_price_trend(prices)
        self.assertEqual(trend["trendStatus"], "RISING")
        self.assertEqual(trend["trendDirection"], "up")
        self.assertGreater(trend["percentageChange"], 2.0)
        self.assertEqual(trend["currentModalPrice"], 2850.0)
        self.assertEqual(trend["previousModalPrice"], 2600.0)

    # 6. Price Trend Falling
    def test_6_price_trend_falling(self):
        prices = [
            {"date": "2026-08-14", "modalPrice": 3000.0, "market": "Karur"},
            {"date": "2026-08-17", "modalPrice": 2850.0, "market": "Karur"},
            {"date": "2026-08-20", "modalPrice": 2650.0, "market": "Karur"},
        ]
        trend = calculate_price_trend(prices)
        self.assertEqual(trend["trendStatus"], "FALLING")
        self.assertEqual(trend["trendDirection"], "down")
        self.assertLess(trend["percentageChange"], -2.0)
        self.assertEqual(trend["currentModalPrice"], 2650.0)

    # 7. Stable Trend
    def test_7_stable_trend(self):
        prices = [
            {"date": "2026-08-14", "modalPrice": 2700.0, "market": "Karur"},
            {"date": "2026-08-17", "modalPrice": 2715.0, "market": "Karur"},
            {"date": "2026-08-20", "modalPrice": 2705.0, "market": "Karur"},
        ]
        trend = calculate_price_trend(prices)
        self.assertEqual(trend["trendStatus"], "STABLE")
        self.assertEqual(trend["trendDirection"], "neutral")
        self.assertTrue(-2.0 <= trend["percentageChange"] <= 2.0)

    # 8. Insufficient Data
    def test_8_insufficient_data(self):
        # Single record
        prices = [{"date": "2026-08-20", "modalPrice": 2800.0, "market": "Karur"}]
        trend = calculate_price_trend(prices)
        self.assertEqual(trend["trendStatus"], "INSUFFICIENT_DATA")

        decision = generate_selling_decision("Tomato", trend)
        self.assertEqual(decision["decision"], "INSUFFICIENT_DATA")
        self.assertEqual(decision["confidence"], "LOW")

    # 9. Market Comparison
    def test_9_market_comparison(self):
        prices = [
            {"date": "2026-08-20", "market": "Karur", "modalPrice": 2850.0, "district": "Karur"},
            {"date": "2026-08-20", "market": "Erode", "modalPrice": 2920.0, "district": "Erode"},
            {"date": "2026-08-20", "market": "Coimbatore", "modalPrice": 2760.0, "district": "Coimbatore"},
        ]
        comp = calculate_market_comparison(prices)
        self.assertEqual(comp["totalMarketsFound"], 3)
        self.assertEqual(comp["bestMarket"], "Erode")
        self.assertEqual(comp["bestModalPrice"], 2920.0)
        self.assertEqual(comp["lowestMarket"], "Coimbatore")
        self.assertEqual(comp["lowestModalPrice"], 2760.0)
        self.assertEqual(comp["note"], "Highest observed modal price among returned markets.")

    # 10. Recommendation Engine & Anti-Hype checks
    def test_10_recommendation_engine(self):
        # Scenario A: Rising trend (> +5%) -> HOLD
        trend_up = {
            "trendStatus": "RISING",
            "historicalDataPoints": 7,
            "percentageChange": 8.8,
            "currentModalPrice": 2850.0,
            "previousModalPrice": 2620.0,
            "averagePrice": 2730.0,
            "maxPrice": 2850.0,
        }
        dec_up = generate_selling_decision("Tomato", trend_up)
        self.assertIn(dec_up["decision"], ["HOLD", "MONITOR"])
        for phrase in self.banned_phrases:
            self.assertNotIn(phrase, dec_up["explanation"].lower())
            self.assertNotIn(phrase, dec_up["reason"].lower())

        # Scenario B: Falling trend (< -5%) -> SELL_NOW
        trend_down = {
            "trendStatus": "FALLING",
            "historicalDataPoints": 7,
            "percentageChange": -10.5,
            "currentModalPrice": 2400.0,
            "previousModalPrice": 2680.0,
            "averagePrice": 2550.0,
            "maxPrice": 2680.0,
        }
        dec_down = generate_selling_decision("Tomato", trend_down)
        self.assertEqual(dec_down["decision"], "SELL_NOW")
        for phrase in self.banned_phrases:
            self.assertNotIn(phrase, dec_down["explanation"].lower())

        # Scenario C: Stable trend near peak -> MONITOR
        trend_stable = {
            "trendStatus": "STABLE",
            "historicalDataPoints": 5,
            "percentageChange": 0.5,
            "currentModalPrice": 2840.0,
            "previousModalPrice": 2825.0,
            "averagePrice": 2830.0,
            "maxPrice": 2850.0,
        }
        dec_stable = generate_selling_decision("Tomato", trend_stable)
        self.assertEqual(dec_stable["decision"], "MONITOR")
        for phrase in self.banned_phrases:
            self.assertNotIn(phrase, dec_stable["explanation"].lower())

    # 11. Crop Mismatch / Missing Crop
    def test_11_crop_mismatch_missing_crop(self):
        # Missing crop
        res1 = get_market_intelligence({"crop": "", "demo": True})
        self.assertEqual(res1["status"], "CROP_REQUIRED")
        self.assertEqual(res1["dataStatus"], "NO_DATA")

        # Whitespace crop
        res2 = get_market_intelligence({"crop": "   ", "demo": False})
        self.assertEqual(res2["status"], "CROP_REQUIRED")
        self.assertEqual(res2["dataStatus"], "NO_DATA")

    # 12. Demo Mode Attribution
    def test_12_demo_mode_attribution(self):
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
        self.assertEqual(res["dataSource"], "DEMO_DATA")
        self.assertEqual(res["dataStatus"], "DEMO_DATA")
        self.assertEqual(res["dataSources"]["status"], "DEMO_DATA")
        self.assertGreater(len(res["prices"]), 0)
        self.assertIsNotNone(res["trend"])
        self.assertIsNotNone(res["comparison"])
        self.assertIsNotNone(res["recommendation"])

    # Extra: Health check
    def test_market_health_status(self):
        health = check_market_health()
        self.assertEqual(health["status"], "ok")
        self.assertIn("apiKeyConfigured", health)
        self.assertIn("apiKeyStatus", health)
        self.assertIn("apiConnection", health)

if __name__ == "__main__":
    unittest.main()
