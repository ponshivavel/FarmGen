import os
import socket
import unittest
import urllib.error
from unittest.mock import patch, MagicMock

from python_backend.services.ai_advisor import (
    check_ai_health,
    build_farmgen_context,
    get_ai_advisory,
    get_daily_summary,
    generate_rule_based_fallback,
)


class TestAiAdvisorEngine(unittest.TestCase):
    """
    Comprehensive test suite for FarmGen AI Farm Advisor (Day 9).
    Verifies all 14 required scenarios, strict safety guardrails,
    NDWI/soil-moisture disclaimers, mocked Gemini integration, and fallback modes.
    """

    def setUp(self):
        self.sample_farm = {
            "name": "Green Valley Farm",
            "crop": "Tomato",
            "variety": "Arka Rakshak",
            "cropStage": "Flowering & Fruit Setting",
            "areaAcres": 4.2,
            "soilType": "Red Loam",
            "irrigationMethod": "Drip Irrigation",
            "location": "Karur, Tamil Nadu",
        }
        self.sample_weather = {
            "temperature": 32.5,
            "rainProbability": 45.0,
            "rainForecastMm": 14.2,
            "et0Evapotranspiration": 5.4,
            "condition": "Scattered Clouds",
        }
        self.sample_satellite = {
            "ndvi": 0.68,
            "ndwi": 0.22,
            "cloudCoverPercent": 8.5,
            "observationDate": "2026-08-15",
            "isDemo": False,
        }
        self.sample_irrigation = {
            "recommendation": "MONITOR",
            "reason": "Rainfall forecast of 14.2 mm exceeds short-term water deficit.",
            "etcCropWaterDemandMm": 4.8,
            "effectiveRainfallMm": 11.4,
            "totalWaterLiters": 0,
            "pumpDurationMinutes": 0,
        }
        self.sample_fertilizer = {
            "headline": "Flowering Stage Nutrient Boost",
            "cropStage": "Flowering & Fruit Setting",
            "recommendationSummary": "Apply 19:19:19 via fertigation with Micronutrient blend.",
            "isSoilTestAdjusted": False,
            "warnings": ["Do not apply under heavy rain forecast."],
        }
        self.sample_market = {
            "currentModalPrice": 2850.0,
            "trend": {
                "currentModalPrice": 2850.0,
                "trendStatus": "RISING",
                "percentageChange": 8.5,
            },
            "recommendation": {
                "decision": "HOLD",
            },
            "comparison": {
                "bestMarket": "Ottanchatram",
            },
            "isDemo": False,
        }

    # 1. Valid question
    @patch("python_backend.services.ai_advisor.call_gemini_generate_content")
    def test_1_valid_question(self, mock_gemini):
        mock_gemini.return_value = (
            '{"answer": "Based on FarmGen data, holding irrigation is recommended today '
            'due to incoming 14.2 mm rainfall.", "summary": "Monitor rainfall and hold irrigation.", '
            '"keyFactors": ["Forecast rain of 14.2 mm", "Low water stress"], "warnings": []}'
        )
        with patch.dict(os.environ, {"GEMINI_API_KEY": "dummy_test_key"}):
            res = get_ai_advisory({
                "question": "Should I irrigate my tomato crop today?",
                "farm": self.sample_farm,
                "weather": self.sample_weather,
                "irrigation": self.sample_irrigation,
            })
            self.assertEqual(res["status"], "ok")
            self.assertIn("irrigation", res["answer"].lower())
            self.assertTrue(len(res["keyFactors"]) > 0)
            self.assertEqual(res["aiStatus"], "LIVE")

    # 2. Empty question
    def test_2_empty_question(self):
        res = get_ai_advisory({"question": "   "})
        self.assertEqual(res["status"], "INVALID_QUESTION")
        self.assertIn("cannot be empty", res["summary"].lower())
        self.assertEqual(res["aiStatus"], "FALLBACK")

    # 3. Missing API key
    def test_3_missing_api_key(self):
        with patch.dict(os.environ, {"GEMINI_API_KEY": ""}):
            res = get_ai_advisory({
                "question": "Should I irrigate today?",
                "farm": self.sample_farm,
                "irrigation": self.sample_irrigation,
            })
            self.assertEqual(res["status"], "API_KEY_MISSING")
            self.assertEqual(res["aiStatus"], "API_KEY_MISSING")
            self.assertIn("MONITOR", res["answer"])
            self.assertIn("reasonNote", res)

    # 4. Gemini timeout
    @patch("python_backend.services.ai_advisor.call_gemini_generate_content")
    def test_4_gemini_timeout(self, mock_gemini):
        mock_gemini.side_effect = socket.timeout("timed out")
        with patch.dict(os.environ, {"GEMINI_API_KEY": "dummy_test_key"}):
            res = get_ai_advisory({
                "question": "Should I irrigate today?",
                "farm": self.sample_farm,
                "irrigation": self.sample_irrigation,
            })
            self.assertEqual(res["status"], "ok")
            self.assertEqual(res["aiStatus"], "FALLBACK")
            self.assertIn("recommend", res["answer"].lower())
            # Ensure farmer-facing warnings do NOT contain technical timeout error banners
            self.assertFalse(any("timed out" in w.lower() for w in res["warnings"]))
            self.assertIn("timed out", res.get("reasonNote", "").lower())

    # 5. Gemini API failure
    @patch("python_backend.services.ai_advisor.call_gemini_generate_content")
    def test_5_gemini_api_failure(self, mock_gemini):
        mock_gemini.side_effect = urllib.error.HTTPError(
            "url", 503, "Service Unavailable", {}, None
        )
        with patch.dict(os.environ, {"GEMINI_API_KEY": "dummy_test_key"}):
            res = get_ai_advisory({
                "question": "When should I fertilize?",
                "farm": self.sample_farm,
                "fertilizer": self.sample_fertilizer,
            })
            self.assertEqual(res["status"], "ok")
            self.assertEqual(res["aiStatus"], "FALLBACK")
            # Ensure farmer-facing warnings do NOT contain technical 503 HTTP error banners
            self.assertFalse(any("503" in w or "error" in w.lower() for w in res["warnings"]))
            self.assertIn("503", res.get("reasonNote", ""))
            self.assertIn("Flowering Stage Nutrient Boost", res["answer"])

    # 6. Missing satellite data
    def test_6_missing_satellite_data(self):
        context_str, sources, is_demo = build_farmgen_context(
            farm=self.sample_farm,
            satellite=None,
        )
        self.assertIn("SATELLITE: Unavailable or not provided", context_str)
        self.assertNotIn("NDVI", context_str)
        self.assertFalse(any("Sentinel-2" in s for s in sources))

    # 7. Demo satellite data
    def test_7_demo_satellite_data(self):
        demo_sat = dict(self.sample_satellite)
        demo_sat["isDemo"] = True
        context_str, sources, is_demo = build_farmgen_context(
            farm=self.sample_farm,
            satellite=demo_sat,
        )
        self.assertTrue(is_demo)
        self.assertIn("DEMO / SYNTHETIC DATA", context_str)
        self.assertTrue(any("Demo" in s for s in sources))

    # 8. Irrigation recommendation context
    def test_8_irrigation_recommendation_context(self):
        context_str, sources, is_demo = build_farmgen_context(
            irrigation=self.sample_irrigation
        )
        self.assertIn("Engine Recommendation: MONITOR", context_str)
        self.assertIn("14.2 mm", context_str)
        self.assertTrue(any("irrigation model" in s.lower() for s in sources))

    # 9. Fertilizer recommendation context
    def test_9_fertilizer_recommendation_context(self):
        context_str, sources, is_demo = build_farmgen_context(
            fertilizer=self.sample_fertilizer
        )
        self.assertIn("Flowering Stage Nutrient Boost", context_str)
        self.assertIn("Baseline regional agronomic profile used", context_str)
        self.assertTrue(any("fertilizer engine" in s.lower() for s in sources))

    # 10. Market recommendation context
    def test_10_market_recommendation_context(self):
        context_str, sources, is_demo = build_farmgen_context(
            market=self.sample_market
        )
        self.assertIn("2,850", context_str)
        self.assertIn("RISING", context_str)
        self.assertIn("HOLD", context_str)
        self.assertIn("Ottanchatram", context_str)
        self.assertTrue(any("APMC" in s or "Market" in s for s in sources))

    # 11. NDWI safety
    def test_11_ndwi_safety(self):
        res = generate_rule_based_fallback(
            question="What does NDWI mean for my tomato plants?",
            satellite=self.sample_satellite,
        )
        self.assertIn("canopy water", res["answer"].lower())
        self.assertIn("not volumetric soil moisture", res["answer"].lower())

    # 12. No fabricated soil moisture
    def test_12_no_fabricated_soil_moisture(self):
        res = generate_rule_based_fallback(
            question="What is my soil moisture percentage right now?",
            satellite=self.sample_satellite,
        )
        # Verify exact required safety phrasing
        expected_statement = "FarmGen currently does not have a calibrated soil-moisture percentage"
        self.assertIn(expected_statement, res["answer"])
        self.assertIn("canopy water-status indicator", res["answer"])
        self.assertNotIn("60% soil moisture", res["answer"])
        self.assertNotIn("35% soil moisture", res["answer"])

    # 13. Fallback response structure
    def test_13_fallback_response_structure(self):
        res = generate_rule_based_fallback(
            question="Should I sell my tomato crop now?",
            farm=self.sample_farm,
            market=self.sample_market,
        )
        for field in ["status", "answer", "summary", "keyFactors", "dataSources", "warnings", "isDemo", "aiStatus"]:
            self.assertIn(field, res)
        self.assertEqual(res["status"], "ok")
        self.assertEqual(res["aiStatus"], "FALLBACK")
        self.assertIsInstance(res["keyFactors"], list)
        self.assertIsInstance(res["dataSources"], list)
        self.assertIsInstance(res["warnings"], list)
        self.assertIn("HOLD", res["answer"])

    # 14. Health endpoint
    def test_14_health_endpoint(self):
        with patch.dict(os.environ, {"GEMINI_API_KEY": "test_key_123"}):
            health = check_ai_health()
            self.assertEqual(health["status"], "ok")
            self.assertTrue(health["configured"])
            self.assertEqual(health["provider"], "Gemini")

        with patch.dict(os.environ, {"GEMINI_API_KEY": ""}):
            health = check_ai_health()
            self.assertEqual(health["status"], "degraded")
            self.assertFalse(health["configured"])
            self.assertIn("missing", health["reason"].lower())

    # Bonus: Daily summary endpoint test
    def test_daily_summary(self):
        summary = get_daily_summary({
            "farm": self.sample_farm,
            "weather": self.sample_weather,
            "satellite": self.sample_satellite,
            "irrigation": self.sample_irrigation,
            "fertilizer": self.sample_fertilizer,
            "market": self.sample_market,
        })
        self.assertEqual(summary["status"], "ok")
        self.assertIn("TODAY'S FARM SUMMARY", summary["summary"])
        self.assertIn("Crop:", summary["summary"])
        self.assertIn("Water:", summary["summary"])
        self.assertIn("Weather:", summary["summary"])
        self.assertIn("Market:", summary["summary"])
        self.assertEqual(
            summary["safetyNote"],
            "Satellite NDWI is a canopy water-status indicator and is not direct soil moisture.",
        )


if __name__ == "__main__":
    unittest.main()
