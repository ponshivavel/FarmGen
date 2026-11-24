import unittest
from python_backend.services.irrigation import (
    calculate_smart_irrigation_plan,
    calculate_effective_rainfall,
    estimate_reference_et0,
    evaluate_canopy_water_status,
    get_crop_kc,
    estimate_stage_from_sowing_date,
    resolve_canonical_crop,
    normalize_text,
    UnknownCropError,
    UnknownStageError,
    CROP_KC_TABLE,
)

class TestSmartIrrigationDecisionEngine(unittest.TestCase):

    def test_case_a_rain_expected(self):
        """Test Case A: Rain expected (precipitation >= 5mm and prob >= 60%) -> Rain Skip"""
        forecast = [
            {
                "date": "24 Aug",
                "dayName": "Today",
                "isoDate": "2026-08-24",
                "tempMax": 30.0,
                "tempMin": 22.0,
                "precipitationSum": 14.5,
                "rainProb": 85,
                "et0Evapotranspiration": 4.2,
            }
        ]
        res = calculate_smart_irrigation_plan({
            "crop": "Tomato",
            "cropStage": "Flowering & Fruit Setting",
            "areaAcres": 4.21,
            "pumpFlowRateLph": 18000.0,
            "forecast": forecast,
            "demo": False,
        })
        self.assertEqual(res["status"], "success")
        today = res["todayRecommendation"]
        self.assertEqual(today["action"], "SKIP_TODAY")
        self.assertIn("Skip", today["actionBadge"])
        self.assertEqual(today["waterVolumeLiters"], 0)
        self.assertEqual(today["waterVolumeMm"], 0.0)

    def test_case_b_dry_weather_high_et0(self):
        """Test Case B: Dry weather + high ET0 -> Active irrigation scheduled"""
        forecast = [
            {
                "date": "24 Aug",
                "dayName": "Today",
                "isoDate": "2026-08-24",
                "tempMax": 36.0,
                "tempMin": 26.0,
                "precipitationSum": 0.0,
                "rainProb": 10,
                "et0Evapotranspiration": 6.8,
            }
        ]
        res = calculate_smart_irrigation_plan({
            "crop": "Tomato",
            "cropStage": "Flowering & Fruit Setting",
            "areaAcres": 4.21,
            "pumpFlowRateLph": 18000.0,
            "forecast": forecast,
            "satelliteNdwi": 0.10,
            "demo": False,
        })
        self.assertEqual(res["status"], "success")
        today = res["todayRecommendation"]
        self.assertEqual(today["action"], "IRRIGATE_TODAY")
        self.assertGreater(today["waterVolumeLiters"], 50000)
        self.assertGreater(today["waterVolumeMm"], 5.0)
        self.assertIsNotNone(today["dripRunTimeMinutes"])

    def test_case_c_moderate_conditions(self):
        """Test Case C: Moderate conditions with light non-interfering showers (1mm)"""
        forecast = [
            {
                "date": "24 Aug",
                "dayName": "Today",
                "isoDate": "2026-08-24",
                "tempMax": 31.0,
                "tempMin": 23.0,
                "precipitationSum": 1.0,  # < 2mm evaporates from canopy
                "rainProb": 30,
                "et0Evapotranspiration": 4.5,
            }
        ]
        res = calculate_smart_irrigation_plan({
            "crop": "Tomato",
            "cropStage": "Vegetative",
            "areaAcres": 2.0,
            "pumpFlowRateLph": 10000.0,
            "forecast": forecast,
        })
        self.assertEqual(res["status"], "success")
        self.assertEqual(res["effectiveRainfallMm"], 0.0)
        self.assertEqual(res["cropCoefficientKc"], 0.85)
        self.assertEqual(res["todayRecommendation"]["action"], "IRRIGATE_TODAY")

    def test_case_d_missing_ndwi(self):
        """Test Case D: Missing NDWI satellite data -> Safe fallback, no crash, stress factor 1.0"""
        res = calculate_smart_irrigation_plan({
            "crop": "Tomato",
            "cropStage": "Flowering & Fruit Setting",
            "areaAcres": 4.21,
            "satelliteNdwi": None,
        })
        self.assertEqual(res["status"], "success")
        self.assertFalse(res["canopyWaterStatus"]["isCalibratedSoilMoisture"])
        self.assertEqual(res["canopyWaterStatus"]["waterStressFactor"], 1.0)
        self.assertIsNone(res["canopyWaterStatus"]["ndwiValue"])

    def test_case_e_missing_et0(self):
        """Test Case E: Missing ET0 in forecast -> Uses local Hargreaves-Samani calculation"""
        forecast = [
            {
                "date": "24 Aug",
                "dayName": "Today",
                "isoDate": "2026-08-24",
                "tempMax": 34.0,
                "tempMin": 24.0,
                "precipitationSum": 0.0,
                "rainProb": 10,
                "et0Evapotranspiration": None,  # Missing
            }
        ]
        res = calculate_smart_irrigation_plan({
            "crop": "Tomato",
            "forecast": forecast,
        })
        self.assertEqual(res["status"], "success")
        self.assertGreater(res["referenceEt0Mm"], 3.0)
        self.assertLess(res["referenceEt0Mm"], 8.0)

    def test_case_f_missing_pump_flow_rate(self):
        """Test Case F: Missing pump flow rate -> Does NOT invent a flow rate; indicates required"""
        res = calculate_smart_irrigation_plan({
            "crop": "Tomato",
            "cropStage": "Flowering & Fruit Setting",
            "areaAcres": 4.21,
            "pumpFlowRateLph": None,  # Unspecified by user
        })
        self.assertEqual(res["status"], "success")
        self.assertFalse(res["pumpFlowProvided"])
        self.assertIsNone(res["pumpFlowRateLph"])
        self.assertIsNone(res["todayRecommendation"]["dripRunTimeMinutes"])
        self.assertEqual(res["todayRecommendation"]["dripRunTimeFormatted"], "Pump flow rate required")
        for day in res["weeklySchedule"]:
            if day["action"] == "IRRIGATE":
                self.assertIsNone(day["dripRunTimeMinutes"])
                self.assertEqual(day["dripRunTimeFormatted"], "Pump flow rate required")

    def test_case_g_invalid_farm_area(self):
        """Test Case G: Explicit invalid area (<0) produces structured error; missing area defaults safely"""
        # Explicit negative area must be rejected with structured error
        res_neg = calculate_smart_irrigation_plan({
            "crop": "Tomato",
            "areaAcres": -5.0,
        })
        self.assertEqual(res_neg["status"], "error")
        self.assertEqual(res_neg["errorCode"], "INVALID_AREA")
        self.assertFalse(res_neg["available"])
        self.assertIsNone(res_neg["todayRecommendation"])

        # Missing area defaults to benchmark 4.21 acres with note in defaultsUsed
        res_missing = calculate_smart_irrigation_plan({
            "crop": "Tomato",
            "areaAcres": None,
        })
        self.assertEqual(res_missing["status"], "success")
        self.assertEqual(res_missing["areaAcres"], 4.21)
        self.assertTrue(any("areaAcres" in d for d in res_missing["defaultsUsed"]))

    def test_case_h_demo_satellite_data(self):
        """Test Case H: Demo satellite data -> Clearly identified in dataSources and isDemo flag"""
        res = calculate_smart_irrigation_plan({
            "crop": "Tomato",
            "satelliteNdwi": 0.12,
            "demo": True,
        })
        self.assertEqual(res["status"], "success")
        self.assertTrue(res["isDemo"])
        self.assertEqual(res["dataSources"]["satelliteStatus"], "DEMO_DATA")

    def test_case_i_real_satellite_data_structure(self):
        """Test Case I: Real satellite data structure -> Correctly categorized and water status evaluated"""
        res = calculate_smart_irrigation_plan({
            "crop": "Tomato",
            "cropStage": "Flowering & Fruit Setting",
            "areaAcres": 4.21,
            "satelliteNdwi": -0.08,  # Mild to high water deficit
            "satelliteNdvi": 0.55,
            "demo": False,
        })
        self.assertEqual(res["status"], "success")
        self.assertFalse(res["isDemo"])
        self.assertEqual(res["dataSources"]["satelliteStatus"], "REAL_DATA")
        self.assertEqual(res["canopyWaterStatus"]["waterStressLevel"], "HIGH_STRESS")
        self.assertEqual(res["canopyWaterStatus"]["waterStressFactor"], 1.10)
        self.assertFalse(res["canopyWaterStatus"]["isCalibratedSoilMoisture"])

    def test_ndwi_safety_no_fake_soil_moisture(self):
        """NDWI Safety: Verify no arbitrary soil moisture % is created"""
        canopy = evaluate_canopy_water_status(0.12)
        self.assertFalse(canopy["isCalibratedSoilMoisture"])
        self.assertNotIn("soilMoisturePercent", canopy)

    def test_sowing_date_stage_calculation(self):
        """Test crop stage estimation from sowing date"""
        stage = estimate_stage_from_sowing_date("Tomato", "2026-06-15T00:00:00Z")
        self.assertIsNotNone(stage)
        self.assertIn("cropAgeDays", stage)
        self.assertIn("stageKc", stage)

    def test_effective_rainfall_scs_formula(self):
        """Test SCS effective rainfall formula values"""
        self.assertEqual(calculate_effective_rainfall(1.5), 0.0)  # Under 2mm
        # P = 10mm -> 10 * (125 - 2) / 125 = 10 * 123 / 125 = 9.84 mm
        self.assertAlmostEqual(calculate_effective_rainfall(10.0), 9.84, places=2)
        # P = 50mm -> 50 * (125 - 10) / 125 = 50 * 115 / 125 = 46.0 mm
        self.assertAlmostEqual(calculate_effective_rainfall(50.0), 46.0, places=2)


class TestCropKcLookupAndAliases(unittest.TestCase):
    """
    Validation and regression test suite for crop-name aliases, growth-stage
    synonyms, case/punctuation normalization, error handling, and irrigation plan integration.
    """

    def test_crop_aliases_normalization(self):
        """Test crop name canonicalization and explicit aliases (e.g., rice -> paddy)"""
        # Rice / Paddy
        self.assertEqual(resolve_canonical_crop("rice"), "paddy")
        self.assertEqual(resolve_canonical_crop("Rice"), "paddy")
        self.assertEqual(resolve_canonical_crop("PADDY"), "paddy")
        self.assertEqual(resolve_canonical_crop("paddy rice"), "paddy")
        self.assertEqual(resolve_canonical_crop("asian rice"), "paddy")
        self.assertEqual(resolve_canonical_crop("dhan"), "paddy")

        # Cotton
        self.assertEqual(resolve_canonical_crop("cotton"), "cotton")
        self.assertEqual(resolve_canonical_crop("Bt Cotton"), "cotton")
        self.assertEqual(resolve_canonical_crop("kapas"), "cotton")

        # Sugarcane
        self.assertEqual(resolve_canonical_crop("sugarcane"), "sugarcane")
        self.assertEqual(resolve_canonical_crop("Sugar Cane"), "sugarcane")
        self.assertEqual(resolve_canonical_crop("sugar-cane"), "sugarcane")
        self.assertEqual(resolve_canonical_crop("ganna"), "sugarcane")

        # Groundnut / Peanut
        self.assertEqual(resolve_canonical_crop("groundnut"), "groundnut")
        self.assertEqual(resolve_canonical_crop("ground nut"), "groundnut")
        self.assertEqual(resolve_canonical_crop("peanut"), "groundnut")
        self.assertEqual(resolve_canonical_crop("peanuts"), "groundnut")

        # Maize / Corn
        self.assertEqual(resolve_canonical_crop("maize"), "maize")
        self.assertEqual(resolve_canonical_crop("corn"), "maize")
        self.assertEqual(resolve_canonical_crop("sweet corn"), "maize")

        # Chilli / Pepper
        self.assertEqual(resolve_canonical_crop("chilli"), "chilli")
        self.assertEqual(resolve_canonical_crop("chili"), "chilli")
        self.assertEqual(resolve_canonical_crop("peppers"), "chilli")

        # Banana / Onion / Tomato
        self.assertEqual(resolve_canonical_crop("banana"), "banana")
        self.assertEqual(resolve_canonical_crop("plantain"), "banana")
        self.assertEqual(resolve_canonical_crop("onion"), "onion")
        self.assertEqual(resolve_canonical_crop("tomato"), "tomato")

    def test_cotton_growth_stage_synonyms(self):
        """Test cotton-specific growth stages, specifically 'Boll Development' -> mid-season (Kc=1.20)"""
        # Reported defect: Cotton 'Boll Development' must match mid-season Kc = 1.20
        self.assertEqual(get_crop_kc("cotton", "Boll Development"), 1.20)
        self.assertEqual(get_crop_kc("cotton", "boll filling"), 1.20)
        self.assertEqual(get_crop_kc("cotton", "boll formation"), 1.20)
        self.assertEqual(get_crop_kc("cotton", "boll set"), 1.20)

        # Other stages
        self.assertEqual(get_crop_kc("cotton", "squaring"), 0.75)
        self.assertEqual(get_crop_kc("cotton", "square formation"), 0.75)
        self.assertEqual(get_crop_kc("cotton", "peak bloom"), 1.15)
        self.assertEqual(get_crop_kc("cotton", "flowering"), 1.15)
        self.assertEqual(get_crop_kc("cotton", "boll opening"), 0.65)
        self.assertEqual(get_crop_kc("cotton", "initial"), 0.45)
        self.assertEqual(get_crop_kc("cotton", "seedling"), 0.45)

    def test_sugarcane_growth_stage_synonyms(self):
        """Test sugarcane FAO-56 coefficients and stages, specifically 'Grand Growth' (Kc=1.25)"""
        # Reported defect: Sugarcane 'Grand Growth' must match grand growth / mid-season Kc = 1.25
        self.assertEqual(get_crop_kc("sugarcane", "Grand Growth"), 1.25)
        self.assertEqual(get_crop_kc("Sugar Cane", "grand-growth"), 1.25)
        self.assertEqual(get_crop_kc("sugarcane", "stem elongation"), 1.25)
        self.assertEqual(get_crop_kc("sugarcane", "cane elongation"), 1.25)

        # Formative / Tillering
        self.assertEqual(get_crop_kc("sugarcane", "tillering"), 0.80)
        self.assertEqual(get_crop_kc("sugarcane", "early vegetative"), 0.80)
        self.assertEqual(get_crop_kc("sugarcane", "formative"), 0.80)

        # Planting / Initial
        self.assertEqual(get_crop_kc("sugarcane", "initial"), 0.40)
        self.assertEqual(get_crop_kc("sugarcane", "basal / planting"), 0.40)
        self.assertEqual(get_crop_kc("sugarcane", "sett planting"), 0.40)

        # Ripening / Maturity
        self.assertEqual(get_crop_kc("sugarcane", "maturity"), 0.75)
        self.assertEqual(get_crop_kc("sugarcane", "ripening"), 0.75)
        self.assertEqual(get_crop_kc("sugarcane", "maturity / ripening"), 0.75)

    def test_rice_alias_to_paddy(self):
        """Test 'rice' alias lookup maps to paddy FAO-56 coefficients"""
        self.assertEqual(get_crop_kc("rice", "initial"), 1.10)
        self.assertEqual(get_crop_kc("Rice", "nursery"), 1.10)
        self.assertEqual(get_crop_kc("rice", "vegetative"), 1.15)
        self.assertEqual(get_crop_kc("Rice", "tillering"), 1.15)
        self.assertEqual(get_crop_kc("rice", "flowering"), 1.25)
        self.assertEqual(get_crop_kc("Rice", "panicle initiation"), 1.25)
        self.assertEqual(get_crop_kc("rice", "grain filling"), 1.25)
        self.assertEqual(get_crop_kc("rice", "maturity"), 1.00)

    def test_case_whitespace_and_punctuation_tolerance(self):
        """Test case insensitivity, leading/trailing whitespace, and harmless punctuation"""
        self.assertEqual(get_crop_kc("  rIcE  ", "  veGEtAtIve  "), 1.15)
        self.assertEqual(get_crop_kc("COTTON", "  boll-development  "), 1.20)
        self.assertEqual(get_crop_kc("Sugar_Cane", "GRAND_GROWTH"), 1.25)
        self.assertEqual(get_crop_kc("Ground-Nut", "pod filling"), 1.05)
        self.assertEqual(get_crop_kc("Tomato", "Flowering & Fruit Setting"), 1.15)
        self.assertEqual(get_crop_kc("Tomato", "flowering/fruit-setting"), 1.15)
        self.assertEqual(get_crop_kc("Paddy / Rice", "panicle initiation & flowering"), 1.25)

    def test_preserved_existing_crop_coefficients(self):
        """Confirm all validated coefficients across all crops remain unchanged"""
        expected_coefficients = {
            "tomato": {"initial": 0.60, "vegetative": 0.85, "flowering": 1.15, "mid-season": 1.15, "maturity": 0.80},
            "paddy": {"initial": 1.10, "vegetative": 1.15, "flowering": 1.25, "mid-season": 1.25, "maturity": 1.00},
            "banana": {"initial": 1.00, "vegetative": 1.10, "flowering": 1.20, "mid-season": 1.20, "maturity": 1.10},
            "maize": {"initial": 0.40, "vegetative": 0.80, "flowering": 1.15, "mid-season": 1.15, "maturity": 0.60},
            "cotton": {"initial": 0.45, "vegetative": 0.75, "flowering": 1.15, "mid-season": 1.20, "maturity": 0.65},
            "groundnut": {"initial": 0.40, "vegetative": 0.75, "flowering": 1.05, "mid-season": 1.05, "maturity": 0.60},
            "chilli": {"initial": 0.60, "vegetative": 0.80, "flowering": 1.05, "mid-season": 1.05, "maturity": 0.80},
            "onion": {"initial": 0.70, "vegetative": 0.90, "flowering": 1.05, "mid-season": 1.05, "maturity": 0.75},
            "sugarcane": {"initial": 0.40, "vegetative": 0.80, "grand growth": 1.25, "mid-season": 1.25, "maturity": 0.75},
        }

        for crop, stages in expected_coefficients.items():
            for stage, expected_kc in stages.items():
                actual_kc = get_crop_kc(crop, stage)
                self.assertEqual(
                    actual_kc,
                    expected_kc,
                    f"Mismatch for {crop} stage {stage}: expected {expected_kc}, got {actual_kc}",
                )

    def test_unknown_crop_behavior_strict_and_non_strict(self):
        """Test unknown crop behavior is distinct, raises UnknownCropError in strict mode"""
        # Strict mode raises UnknownCropError
        with self.assertRaises(UnknownCropError) as ctx:
            get_crop_kc("dragonfruit", "flowering", strict=True)
        self.assertIn("dragonfruit", str(ctx.exception).lower())
        self.assertIn("supported crops", str(ctx.exception).lower())

        with self.assertRaises(UnknownCropError):
            get_crop_kc("", "vegetative", strict=True)

        with self.assertRaises(UnknownCropError):
            get_crop_kc(None, "vegetative", strict=True)

        # Non-strict mode returns explicit default or 1.05
        self.assertEqual(get_crop_kc("dragonfruit", "flowering", strict=False), 1.05)
        self.assertEqual(get_crop_kc("dragonfruit", "flowering", strict=False, default=1.12), 1.12)

    def test_unknown_stage_behavior_strict_and_non_strict(self):
        """Test unknown stage behavior is distinct, raises UnknownStageError in strict mode"""
        # Strict mode raises UnknownStageError
        with self.assertRaises(UnknownStageError) as ctx:
            get_crop_kc("cotton", "martian winter phase", strict=True)
        self.assertIn("martian winter phase", str(ctx.exception).lower())
        self.assertIn("supported stages", str(ctx.exception).lower())

        with self.assertRaises(UnknownStageError):
            get_crop_kc("tomato", "extraterrestrial blooming", strict=True)

        with self.assertRaises(UnknownStageError):
            get_crop_kc("sugarcane", "", strict=True)

        # Non-strict mode returns crop default or explicit default
        self.assertEqual(get_crop_kc("cotton", "martian winter phase", strict=False), 0.95)
        self.assertEqual(get_crop_kc("cotton", "martian winter phase", strict=False, default=0.77), 0.77)

    def test_unknown_crop_and_stage_separately_testable(self):
        """Verify UnknownCropError and UnknownStageError are distinct exception types"""
        self.assertTrue(issubclass(UnknownCropError, ValueError))
        self.assertTrue(issubclass(UnknownStageError, ValueError))
        self.assertIsNot(UnknownCropError, UnknownStageError)

        # Confirm distinct catch blocks
        caught_crop_error = False
        try:
            get_crop_kc("unknown_crop_xyz", "flowering")
        except UnknownCropError:
            caught_crop_error = True
        except UnknownStageError:
            self.fail("UnknownStageError was unexpectedly caught for unknown crop")
        self.assertTrue(caught_crop_error)

        caught_stage_error = False
        try:
            get_crop_kc("cotton", "unknown_stage_xyz")
        except UnknownCropError:
            self.fail("UnknownCropError was unexpectedly caught for unknown stage")
        except UnknownStageError:
            caught_stage_error = True
        self.assertTrue(caught_stage_error)

    def test_irrigation_plan_with_new_aliases_and_synonyms(self):
        """Test end-to-end irrigation plan calculation with newly supported aliases and synonyms"""
        # 1. Rice vegetative -> Kc = 1.15
        res_rice = calculate_smart_irrigation_plan({
            "crop": "Rice",
            "cropStage": "vegetative",
            "areaAcres": 3.0,
            "pumpFlowRateLph": 15000.0,
        })
        self.assertEqual(res_rice["status"], "success")
        self.assertEqual(res_rice["cropCoefficientKc"], 1.15)
        self.assertEqual(res_rice["crop"], "Rice")

        # 2. Cotton Boll Development -> Kc = 1.20
        res_cotton = calculate_smart_irrigation_plan({
            "crop": "Cotton",
            "cropStage": "Boll Development",
            "areaAcres": 4.0,
            "pumpFlowRateLph": 20000.0,
        })
        self.assertEqual(res_cotton["status"], "success")
        self.assertEqual(res_cotton["cropCoefficientKc"], 1.20)

        # 3. Sugarcane Grand Growth -> Kc = 1.25
        res_sugarcane = calculate_smart_irrigation_plan({
            "crop": "Sugarcane",
            "cropStage": "Grand Growth",
            "areaAcres": 5.0,
            "pumpFlowRateLph": 25000.0,
        })
        self.assertEqual(res_sugarcane["status"], "success")
        self.assertEqual(res_sugarcane["cropCoefficientKc"], 1.25)

        # 4. Groundnut Pod Development -> Kc = 1.05
        res_groundnut = calculate_smart_irrigation_plan({
            "crop": "Groundnut",
            "cropStage": "Pod Development",
            "areaAcres": 2.5,
            "pumpFlowRateLph": 12000.0,
        })
        self.assertEqual(res_groundnut["status"], "success")
        self.assertEqual(res_groundnut["cropCoefficientKc"], 1.05)

    def test_irrigation_plan_validation_errors_for_unknown_crop_and_stage(self):
        """Test calculate_smart_irrigation_plan returns clean validation error on unknown crop/stage"""
        # Unknown crop
        res_crop_err = calculate_smart_irrigation_plan({
            "crop": "Dragonfruit",
            "cropStage": "flowering",
            "areaAcres": 2.0,
        })
        self.assertFalse(res_crop_err["available"])
        self.assertEqual(res_crop_err["status"], "error")
        self.assertEqual(res_crop_err["errorCode"], "UNKNOWN_CROP")
        self.assertIn("supported crops", res_crop_err["message"].lower())

        # Unknown stage
        res_stage_err = calculate_smart_irrigation_plan({
            "crop": "Cotton",
            "cropStage": "Martian Winter Phase",
            "areaAcres": 2.0,
        })
        self.assertFalse(res_stage_err["available"])
        self.assertEqual(res_stage_err["status"], "error")
        self.assertEqual(res_stage_err["errorCode"], "UNKNOWN_STAGE")
        self.assertIn("supported stages", res_stage_err["message"].lower())

if __name__ == "__main__":
    unittest.main()

