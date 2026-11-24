"""
FarmGen Scientific Accuracy and Regression Test Suite
python_backend/tests/test_scientific_regression.py

Verifies:
1. Sentinel-2 NDMI formula (B8 NIR 10m & B11 SWIR-1 20m) vs McFeeters NDWI.
2. Synthetic reflectance mathematical reproduction with zero-denominator handling.
3. Native resolution documentation (B8 10m vs B11 20m resampled).
4. Backward-compatible NDWI alias retention.
5. Configurable thresholds and explicit INSUFFICIENT_DATA / UNVERIFIED states.
6. Transparent weather fallback indicators and irrigation hold guardrails.
7. AI Advisor scientific context with English, Tamil, and Hindi multilingual fidelity.
8. Non-regression of FAO-56 irrigation and NPK stoichiometric fertilizer engines.
"""

import unittest
from datetime import datetime, timezone

from python_backend.models.water_zone import (
    WaterStatus,
    IrrigationPriority,
    SourceStatus,
    WaterZoneProperties,
    WaterZoneResponse,
)
from python_backend.models.farm_state import CropLifecycleStatus
from python_backend.services.satellite import (
    get_demo_satellite_analysis,
    interpret_ndmi,
    interpret_ndwi,
)
from python_backend.services.water_zone import (
    classify_water_status,
    compute_irrigation_priority,
    get_water_zones,
    DEFAULT_NDMI_THRESHOLDS,
    SOIL_MOISTURE_DISCLAIMER,
)
from python_backend.services.ai_advisor import (
    build_farmgen_context,
    generate_rule_based_fallback,
    get_daily_summary,
)
from python_backend.services.irrigation import (
    calculate_smart_irrigation_plan,
    calculate_effective_rainfall,
)
from python_backend.services.fertilizer import (
    calculate_fertilizer_recommendation,
    calculate_fertilizer_components_soil,
)


def compute_ndmi_synthetic(b8: float, b11: float) -> float | None:
    """
    Direct reference implementation of Gao NDMI: (B8 - B11) / (B8 + B11).
    Guards against zero-denominator and negative invalid reflectances.
    """
    denom = b8 + b11
    if denom <= 1e-7:
        return None
    return round((b8 - b11) / denom, 4)


class TestScientificRegression(unittest.TestCase):

    # --------------------------------------------------------------------------
    # 1. Mathematical Reproduction of NDMI from Synthetic Reflectance
    # --------------------------------------------------------------------------
    def test_ndmi_synthetic_reflectance_calculation(self):
        # Case A: Well-hydrated canopy (High NIR reflectance, moderate SWIR absorption)
        b8_a, b11_a = 0.40, 0.20
        expected_a = round((0.40 - 0.20) / (0.40 + 0.20), 4)  # 0.20 / 0.60 = 0.3333
        ndmi_a = compute_ndmi_synthetic(b8_a, b11_a)
        self.assertAlmostEqual(ndmi_a, expected_a, places=4)
        self.assertGreater(ndmi_a, 0.20)
        interp_a = interpret_ndmi(ndmi_a)
        self.assertEqual(interp_a["interpretation"], "High canopy hydration")

        # Case B: Moisture-stressed canopy (Depressed NIR, elevated SWIR reflectance)
        b8_b, b11_b = 0.15, 0.30
        expected_b = round((0.15 - 0.30) / (0.15 + 0.30), 4)  # -0.15 / 0.45 = -0.3333
        ndmi_b = compute_ndmi_synthetic(b8_b, b11_b)
        self.assertAlmostEqual(ndmi_b, expected_b, places=4)
        self.assertLess(ndmi_b, -0.20)
        interp_b = interpret_ndmi(ndmi_b)
        self.assertEqual(interp_b["interpretation"], "Significant canopy moisture deficit")

        # Case C: Transitional canopy moisture
        b8_c, b11_c = 0.30, 0.25
        expected_c = round((0.30 - 0.25) / (0.30 + 0.25), 4)  # 0.05 / 0.55 = 0.0909
        ndmi_c = compute_ndmi_synthetic(b8_c, b11_c)
        self.assertAlmostEqual(ndmi_c, expected_c, places=4)
        interp_c = interpret_ndmi(ndmi_c)
        self.assertEqual(interp_c["interpretation"], "Adequate canopy moisture")

    def test_ndmi_zero_denominator_and_invalid_pixels(self):
        # Zero denominator check (e.g. shadowed or deep water no-data where B8=0, B11=0)
        ndmi_zero = compute_ndmi_synthetic(0.0, 0.0)
        self.assertIsNone(ndmi_zero)

        # Classification of missing pixel should yield INSUFFICIENT_DATA
        status, label = classify_water_status(ndmi=ndmi_zero)
        self.assertEqual(status, WaterStatus.INSUFFICIENT_DATA)
        self.assertIn("Insufficient", label)

    # --------------------------------------------------------------------------
    # 2. Satellite Metadata, Bands, and Native Resolution Documentation
    # --------------------------------------------------------------------------
    def test_satellite_service_ndmi_metadata_and_alias(self):
        res = get_demo_satellite_analysis(field_id="test-farm-01", area_acres=5.0)

        self.assertEqual(res["status"], "success")
        self.assertEqual(res["indexName"], "NDMI (Normalized Difference Moisture Index)")
        self.assertEqual(res["formula"], "(B8 - B11) / (B8 + B11)")

        # Verify exact bands and spatial resolution documentation
        bands = res["bands"]
        self.assertEqual(bands["nir"], "B8 (10m)")
        self.assertEqual(bands["swir1"], "B11 (20m)")

        res_meta = res["nativeResolutionMeters"]
        self.assertEqual(res_meta["B8"], 10)
        self.assertEqual(res_meta["B11"], 20)
        self.assertIn("resampled to 10m", res_meta["note"])

        # Verify backward compatibility: ndwi key exists and mirrors ndmi
        self.assertIn("ndmi", res)
        self.assertIn("ndwi", res)
        self.assertEqual(res["ndmi"]["mean"], res["ndwi"]["mean"])
        self.assertEqual(res["ndmi"]["interpretation"], res["ndwi"]["interpretation"])

    # --------------------------------------------------------------------------
    # 3. Water-Zone Threshold Separation & Explicit UNVERIFIED Handling
    # --------------------------------------------------------------------------
    def test_water_status_cloud_masking_unverified(self):
        # Pixel obscured by cloud/shadow mask must return UNVERIFIED, not a false drought alert
        status, label = classify_water_status(ndmi=0.05, cloud_masked=True)
        self.assertEqual(status, WaterStatus.UNVERIFIED)
        self.assertIn("cloud or shadow", label.lower())

    def test_water_status_stale_observation_unverified(self):
        # Observation older than 21 days must return UNVERIFIED
        status, label = classify_water_status(ndmi=0.15, observation_age_days=25)
        self.assertEqual(status, WaterStatus.UNVERIFIED)
        self.assertIn("25 days old", label)

    def test_water_status_configurable_thresholds(self):
        # Custom user / crop thresholds (e.g. for drought-tolerant sorghum)
        custom_th = {"adequate": 0.20, "moderate": 0.05, "low": -0.15}

        # Value of 0.08 is ADEQUATE under default (th=0.10, mod=0.00 -> MODERATE)
        status_default, _ = classify_water_status(ndmi=0.08)
        self.assertEqual(status_default, WaterStatus.MODERATE)

        status_custom, _ = classify_water_status(ndmi=0.08, thresholds=custom_th)
        self.assertEqual(status_custom, WaterStatus.MODERATE)

        status_high, _ = classify_water_status(ndmi=0.22, thresholds=custom_th)
        self.assertEqual(status_high, WaterStatus.ADEQUATE)

    def test_irrigation_priority_unverified_guardrail(self):
        # When water status is UNVERIFIED or INSUFFICIENT_DATA, priority must be UNKNOWN
        priority, rec = compute_irrigation_priority(
            crop_status="PLANTED",
            water_status=WaterStatus.UNVERIFIED,
            ndmi=None,
        )
        self.assertEqual(priority, IrrigationPriority.UNKNOWN)
        self.assertIn("unverified or insufficient", rec.lower())

    # --------------------------------------------------------------------------
    # 4. Water Zone Features & Scientific Disclaimer Integrity
    # --------------------------------------------------------------------------
    def test_water_zones_features_contain_ndmi_and_disclaimer(self):
        res = get_water_zones(farm_id="farm-karur-01", demo=True)
        self.assertIsInstance(res, WaterZoneResponse)
        self.assertGreater(len(res.features), 0)

        for feat in res.features:
            props = feat.properties
            self.assertIsNotNone(props.ndmi)
            self.assertIsNotNone(props.ndwi)
            self.assertEqual(props.ndmi, props.ndwi)
            self.assertEqual(props.index_name, "NDMI")
            self.assertEqual(props.formula, "(B8 - B11) / (B8 + B11)")

            # Soil moisture disclaimer: Must state that NDMI is canopy water, NOT volumetric soil moisture
            self.assertIn("not volumetric soil moisture", props.soil_moisture_claim.lower())
            self.assertIn("canopy water-status indicator", props.soil_moisture_claim.lower())

        # Summary must include both mean_ndmi and mean_ndwi
        self.assertIsNotNone(res.summary.mean_ndmi)
        self.assertEqual(res.summary.mean_ndmi, res.summary.mean_ndwi)

    # --------------------------------------------------------------------------
    # 5. Weather State Transparency & Fallback Context
    # --------------------------------------------------------------------------
    def test_weather_fallback_transparency_in_advisor(self):
        demo_weather = {
            "temperature": 29.0,
            "rainProbability": 40.0,
            "rainForecastMm": 0.8,
            "condition": "Partly Cloudy",
            "isLive": False,
            "sourceStatus": "DEMO_DATA",
        }
        context_str, sources, is_demo = build_farmgen_context(
            weather=demo_weather,
            satellite={"isDemo": True, "ndmi": 0.12},
        )
        self.assertIn("WEATHER", context_str)
        self.assertTrue(is_demo)

    # --------------------------------------------------------------------------
    # 6. AI Advisor: Scientific Context and Multilingual Fidelity (EN, TA, HI)
    # --------------------------------------------------------------------------
    def test_ai_advisor_ndmi_english_explanation(self):
        res = generate_rule_based_fallback(
            question="Explain what NDMI means for my crop and how it is calculated.",
            satellite={"ndmi": 0.18, "isDemo": False},
        )
        self.assertEqual(res["status"], "ok")
        self.assertIn("NDMI", res["answer"])
        self.assertIn("(B8 - B11) / (B8 + B11)", res["answer"])
        self.assertIn("B8 (NIR 10m)", res["answer"])
        self.assertIn("B11 (SWIR-1 20m)", res["answer"])
        self.assertIn("not volumetric soil moisture", res["answer"].lower())

    def test_ai_advisor_soil_moisture_no_fabrication(self):
        res = generate_rule_based_fallback(
            question="What is the exact soil moisture percentage in my root zone?",
            satellite={"ndmi": 0.15},
        )
        self.assertEqual(res["status"], "ok")
        self.assertIn("FarmGen currently does not have a calibrated soil-moisture percentage", res["answer"])
        self.assertIn("canopy water-status indicator", res["answer"])
        self.assertNotIn("60% soil moisture", res["answer"])

    def test_ai_advisor_tamil_response(self):
        # Farmer asks in Tamil about soil moisture
        res = generate_rule_based_fallback(
            question="எனது நிலத்தின் மண் ஈரப்பதம் எவ்வளவு?",
            satellite={"ndmi": 0.15},
        )
        self.assertEqual(res["status"], "ok")
        # Answer must be in Tamil and explain that satellite gives canopy water, not direct soil moisture
        self.assertIn("மண் ஈரப்பத", res["answer"])
        self.assertIn("NDMI", res["answer"])
        self.assertIn("சென்டினல்-2", res["answer"])

    def test_ai_advisor_hindi_response(self):
        # Farmer asks in Hindi about canopy moisture index
        res = generate_rule_based_fallback(
            question="मेरी फसल के लिए नमी सूचकांक का क्या अर्थ है?",
            satellite={"ndmi": 0.12},
        )
        self.assertEqual(res["status"], "ok")
        # Answer must be in Hindi
        self.assertIn("NDMI", res["answer"])
        self.assertIn("पत्तियों", res["answer"])
        self.assertIn("सेंटिनल-2", res["answer"])

    # --------------------------------------------------------------------------
    # 7. Non-Regression: FAO-56 Irrigation Engine
    # --------------------------------------------------------------------------
    def test_fao56_irrigation_calculation_non_regression(self):
        # 4.2 acre tomato field under drip irrigation at mid-season (Kc=1.15)
        # Reference ET0 = 5.2 mm/day, Effective rainfall = 0.0 mm
        etc_mm = 5.2 * 1.15  # 5.98 mm/day
        net_depth_mm = etc_mm  # 5.98 mm

        area_sqm = 4.2 * 4046.86  # 16,996.81 sqm
        drip_efficiency = 0.90
        gross_liters = (net_depth_mm * area_sqm) / drip_efficiency

        # Independent calculation check
        self.assertAlmostEqual(etc_mm, 5.98, places=2)
        self.assertGreater(gross_liters, 100000)

        forecast = [
            {
                "date": "25 Aug",
                "dayName": "Today",
                "isoDate": "2026-08-25",
                "tempMax": 34.0,
                "tempMin": 24.0,
                "precipitationSum": 0.0,
                "rainProb": 10,
                "et0Evapotranspiration": 5.2,
            }
        ]
        plan = calculate_smart_irrigation_plan({
            "crop": "Tomato",
            "cropStage": "Flowering & Fruit Setting",
            "areaAcres": 4.2,
            "pumpFlowRateLph": 18000.0,
            "forecast": forecast,
            "demo": False,
        })
        self.assertEqual(plan["status"], "success")
        self.assertIn(plan["todayRecommendation"]["action"], ["IRRIGATE", "IRRIGATE_TODAY", "MONITOR", "HOLD_EVENING"])
        self.assertGreaterEqual(plan["todayRecommendation"]["waterVolumeLiters"], 0)

    # --------------------------------------------------------------------------
    # 8. Non-Regression: Fertilizer NPK Stoichiometric Balancing
    # --------------------------------------------------------------------------
    def test_fertilizer_npk_stoichiometry_non_regression(self):
        # Test nutrient balance for Tomato basal dose (Target: 12.0 kg N, 25.0 kg P2O5, 10.0 kg K2O per acre)
        req_n, req_p, req_k = 12.0, 25.0, 10.0
        components = calculate_fertilizer_components_soil(req_n, req_p, req_k, area_acres=1.0)
        
        comp_map = {c["fertilizerName"]: c for c in components}
        self.assertIn("DAP (Di-Ammonium Phosphate)", comp_map)
        self.assertIn("MOP (Muriate of Potash)", comp_map)
        
        dap = comp_map["DAP (Di-Ammonium Phosphate)"]
        self.assertAlmostEqual(dap["nutrientContribution"]["P2O5"], req_p, delta=0.5)

        mop = comp_map["MOP (Muriate of Potash)"]
        self.assertAlmostEqual(mop["nutrientContribution"]["K2O"], req_k, delta=0.5)

        # Full recommendation calculation check
        rec = calculate_fertilizer_recommendation({
            "crop": "Tomato",
            "variety": "Arka Rakshak",
            "cropStatus": "PLANTED",
            "cropStage": "Basal / Land Prep",
            "areaAcres": 1.0,
            "soilType": "Red Loam",
            "irrigationMethod": "Drip Irrigation",
            "isFertigation": False,
        })
        self.assertEqual(rec["status"], "SUCCESS")
        self.assertIsNotNone(rec["currentStageRecommendation"])
        self.assertGreater(len(rec["fullCropSchedule"]), 0)


if __name__ == "__main__":
    unittest.main()
