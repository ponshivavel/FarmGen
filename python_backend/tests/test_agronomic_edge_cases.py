import math
import unittest
from python_backend.services.irrigation import (
    CROP_KC_TABLE,
    CROP_ALIASES,
    CROP_STAGE_SYNONYMS,
    UNIVERSAL_STAGE_SYNONYMS,
    resolve_canonical_crop,
    get_crop_kc,
    calculate_smart_irrigation_plan,
    calculate_effective_rainfall,
    UnknownCropError,
    UnknownStageError,
)

class TestAgronomicEdgeCases(unittest.TestCase):
    """
    Comprehensive agronomic edge-case test suite for:
    - Every supported crop and stage combination
    - Every alias and synonym
    - Unknown, empty, and ambiguous inputs
    - Strict and non-strict modes
    - API-level handling of invalid crop/stage values
    - Zero rainfall, rainfall exceeding crop demand, and zero or invalid flow rate
    - Non-finite and extreme inputs (NaN, Inf, negative values)
    - Unit conversions and rounding behavior
    """

    def test_every_supported_crop_and_stage_combination(self):
        """Verify every crop in CROP_KC_TABLE produces valid, non-zero FAO-56 coefficients"""
        for crop_key, stage_map in CROP_KC_TABLE.items():
            for stage_name, expected_kc in stage_map.items():
                if stage_name == "default":
                    continue
                actual_kc = get_crop_kc(crop_key, stage_name, strict=True)
                self.assertAlmostEqual(actual_kc, expected_kc, places=2)
                self.assertGreater(actual_kc, 0.20, f"Unreasonably low Kc for {crop_key} {stage_name}")
                self.assertLess(actual_kc, 1.80, f"Unreasonably high Kc for {crop_key} {stage_name}")

    def test_every_alias_resolves_to_canonical_crop(self):
        """Verify all 53 aliases in CROP_ALIASES resolve correctly to a valid CROP_KC_TABLE entry"""
        for alias, target_crop in CROP_ALIASES.items():
            resolved = resolve_canonical_crop(alias)
            self.assertEqual(resolved, target_crop, f"Alias '{alias}' did not resolve to '{target_crop}'")
            self.assertIn(resolved, CROP_KC_TABLE, f"Target '{target_crop}' is not in CROP_KC_TABLE")

    def test_every_crop_specific_stage_synonym(self):
        """Verify every crop-specific stage synonym resolves to a positive Kc value"""
        for crop_key, synonyms in CROP_STAGE_SYNONYMS.items():
            for syn_phrase, target_stage in synonyms.items():
                kc = get_crop_kc(crop_key, syn_phrase, strict=True)
                self.assertGreater(kc, 0.0)
                # Verify that it matches the target stage Kc
                norm_table = CROP_KC_TABLE[crop_key]
                self.assertIn(target_stage, norm_table, f"Target stage '{target_stage}' not in {crop_key} table")
                self.assertEqual(kc, norm_table[target_stage])

    def test_every_universal_stage_synonym_across_all_crops(self):
        """Verify all universal stage synonyms resolve successfully across every supported crop"""
        for syn_phrase in UNIVERSAL_STAGE_SYNONYMS.keys():
            for crop_key in CROP_KC_TABLE.keys():
                kc = get_crop_kc(crop_key, syn_phrase, strict=True)
                self.assertGreater(kc, 0.0)

    def test_transplanting_universal_synonym(self):
        """Verify transplant and transplanting resolve to initial stage for all crops"""
        for crop_key in ["chilli", "onion", "tomato", "paddy", "banana"]:
            kc_transplant = get_crop_kc(crop_key, "transplanting", strict=True)
            self.assertEqual(kc_transplant, CROP_KC_TABLE[crop_key]["initial"])

    def test_unknown_crop_strict_mode(self):
        """Verify unknown crops raise UnknownCropError in strict mode"""
        unknown_crops = ["dragonfruit", "quinoa", "avocado", "soybean", "barley", "xyz123"]
        for c in unknown_crops:
            with self.assertRaises(UnknownCropError):
                get_crop_kc(c, "flowering", strict=True)

    def test_unknown_stage_strict_mode(self):
        """Verify unknown stages raise UnknownStageError in strict mode"""
        unknown_stages = ["martian winter", "dormant phase", "quantum superimposition", "stage 99"]
        for s in unknown_stages:
            with self.assertRaises(UnknownStageError):
                get_crop_kc("tomato", s, strict=True)

    def test_non_strict_mode_defaults(self):
        """Verify non-strict mode falls back safely to default Kc without throwing"""
        # Unknown crop with default
        self.assertEqual(get_crop_kc("dragonfruit", "flowering", strict=False), 1.05)
        self.assertEqual(get_crop_kc("dragonfruit", "flowering", strict=False, default=1.12), 1.12)
        # Known crop with unknown stage
        self.assertEqual(get_crop_kc("cotton", "martian winter", strict=False), 0.95)
        self.assertEqual(get_crop_kc("cotton", "martian winter", strict=False, default=0.75), 0.75)

    def test_api_payload_invalid_crop_and_stage(self):
        """Verify calculate_smart_irrigation_plan returns clean error payload for invalid crop/stage"""
        # Unknown crop
        res_crop = calculate_smart_irrigation_plan({"crop": "Dragonfruit", "cropStage": "flowering"})
        self.assertFalse(res_crop["available"])
        self.assertEqual(res_crop["status"], "error")
        self.assertEqual(res_crop["errorCode"], "UNKNOWN_CROP")
        self.assertIn("supported crops", res_crop["message"].lower())

        # Unknown stage
        res_stage = calculate_smart_irrigation_plan({"crop": "Tomato", "cropStage": "Cryogenic Freezing"})
        self.assertFalse(res_stage["available"])
        self.assertEqual(res_stage["status"], "error")
        self.assertEqual(res_stage["errorCode"], "UNKNOWN_STAGE")
        self.assertIn("supported stages", res_stage["message"].lower())

    def test_rainfall_edge_cases(self):
        """Verify rainfall edge cases: zero, trace (<2mm), moderate, rain-skip, and deluge"""
        # 1. Zero rain -> Peff = 0.0
        self.assertEqual(calculate_effective_rainfall(0.0), 0.0)

        # 2. Trace rain (1.5mm < 2.0mm interception) -> Peff = 0.0
        self.assertEqual(calculate_effective_rainfall(1.5), 0.0)

        # 3. Moderate rain (10mm) -> Peff = 10 * (125 - 2) / 125 = 9.84 mm
        self.assertAlmostEqual(calculate_effective_rainfall(10.0), 9.84, places=2)

        # 4. Heavy rain triggering rain skip in plan (18.5mm, 80% prob)
        res_skip = calculate_smart_irrigation_plan({
            "crop": "Tomato",
            "cropStage": "Flowering & Fruit Setting",
            "forecast": [{
                "date": "Today", "dayName": "Today", "isoDate": "2026-10-27",
                "tempMax": 30.0, "tempMin": 22.0, "precipitationSum": 18.5,
                "rainProb": 80, "et0Evapotranspiration": 4.5,
            }],
        })
        self.assertEqual(res_skip["todayRecommendation"]["action"], "SKIP_TODAY")
        self.assertEqual(res_skip["todayRecommendation"]["waterVolumeLiters"], 0)

        # 5. Extreme deluge (300mm) -> Peff = 125 + 0.1 * 300 = 155 mm
        self.assertEqual(calculate_effective_rainfall(300.0), 155.0)

        # 6. Negative rain -> clamped to 0.0
        self.assertEqual(calculate_effective_rainfall(-25.0), 0.0)

    def test_pump_flow_rate_edge_cases(self):
        """Verify pump flow: missing flow rate permits volume with runtime unavailable; invalid flow produces structured error"""
        # 1. Missing flow rate -> valid volume estimate, runtime unavailable
        res_none = calculate_smart_irrigation_plan({"crop": "Tomato", "pumpFlowRateLph": None})
        self.assertEqual(res_none["status"], "success")
        self.assertFalse(res_none["pumpFlowProvided"])
        self.assertIsNone(res_none["pumpFlowRateLph"])
        self.assertIsNone(res_none["todayRecommendation"]["dripRunTimeMinutes"])
        self.assertEqual(res_none["todayRecommendation"]["dripRunTimeFormatted"], "Pump flow rate required")
        self.assertGreater(res_none["todayRecommendation"]["waterVolumeLiters"], 0)

        # 2. Zero flow rate -> structured error INVALID_PUMP_FLOW
        res_zero = calculate_smart_irrigation_plan({"crop": "Tomato", "pumpFlowRateLph": 0.0})
        self.assertEqual(res_zero["status"], "error")
        self.assertEqual(res_zero["errorCode"], "INVALID_PUMP_FLOW")
        self.assertFalse(res_zero["available"])
        self.assertIsNone(res_zero["todayRecommendation"])

        # 3. Negative flow rate -> structured error INVALID_PUMP_FLOW
        res_neg = calculate_smart_irrigation_plan({"crop": "Tomato", "pumpFlowRateLph": -15000.0})
        self.assertEqual(res_neg["status"], "error")
        self.assertEqual(res_neg["errorCode"], "INVALID_PUMP_FLOW")

        # 4. Non-finite flow rates (NaN, Inf, -Inf) -> structured error INVALID_PUMP_FLOW
        res_nan = calculate_smart_irrigation_plan({"crop": "Tomato", "pumpFlowRateLph": float("nan")})
        self.assertEqual(res_nan["status"], "error")
        self.assertEqual(res_nan["errorCode"], "INVALID_PUMP_FLOW")

        res_inf = calculate_smart_irrigation_plan({"crop": "Tomato", "pumpFlowRateLph": float("inf")})
        self.assertEqual(res_inf["status"], "error")
        self.assertEqual(res_inf["errorCode"], "INVALID_PUMP_FLOW")

        res_ninf = calculate_smart_irrigation_plan({"crop": "Tomato", "pumpFlowRateLph": float("-inf")})
        self.assertEqual(res_ninf["status"], "error")
        self.assertEqual(res_ninf["errorCode"], "INVALID_PUMP_FLOW")

        # 5. Non-numeric flow rate string -> structured error INVALID_PUMP_FLOW
        res_str = calculate_smart_irrigation_plan({"crop": "Tomato", "pumpFlowRateLph": "not_a_number"})
        self.assertEqual(res_str["status"], "error")
        self.assertEqual(res_str["errorCode"], "INVALID_PUMP_FLOW")

    def test_area_edge_cases_and_non_finite_inputs(self):
        """Verify areaAcres handling: missing area defaults safely; explicit invalid area produces structured error"""
        # 1. Missing area -> intentional default benchmark 4.21 acres
        res_missing = calculate_smart_irrigation_plan({"crop": "Tomato", "areaAcres": None})
        self.assertEqual(res_missing["status"], "success")
        self.assertEqual(res_missing["areaAcres"], 4.21)
        self.assertTrue(any("areaAcres" in d for d in res_missing["defaultsUsed"]))

        # 2. Zero area -> structured error INVALID_AREA
        res_zero = calculate_smart_irrigation_plan({"crop": "Tomato", "areaAcres": 0.0})
        self.assertEqual(res_zero["status"], "error")
        self.assertEqual(res_zero["errorCode"], "INVALID_AREA")
        self.assertFalse(res_zero["available"])
        self.assertIsNone(res_zero["todayRecommendation"])

        # 3. Negative area -> structured error INVALID_AREA
        res_neg = calculate_smart_irrigation_plan({"crop": "Tomato", "areaAcres": -10.0})
        self.assertEqual(res_neg["status"], "error")
        self.assertEqual(res_neg["errorCode"], "INVALID_AREA")

        # 4. Non-finite area (NaN, Inf, -Inf) -> structured error INVALID_AREA
        res_nan = calculate_smart_irrigation_plan({"crop": "Tomato", "areaAcres": float("nan")})
        self.assertEqual(res_nan["status"], "error")
        self.assertEqual(res_nan["errorCode"], "INVALID_AREA")

        res_inf = calculate_smart_irrigation_plan({"crop": "Tomato", "areaAcres": float("inf")})
        self.assertEqual(res_inf["status"], "error")
        self.assertEqual(res_inf["errorCode"], "INVALID_AREA")

        res_ninf = calculate_smart_irrigation_plan({"crop": "Tomato", "areaAcres": float("-inf")})
        self.assertEqual(res_ninf["status"], "error")
        self.assertEqual(res_ninf["errorCode"], "INVALID_AREA")

        # 5. Non-numeric area string -> structured error INVALID_AREA
        res_str = calculate_smart_irrigation_plan({"crop": "Tomato", "areaAcres": "invalid_acres"})
        self.assertEqual(res_str["status"], "error")
        self.assertEqual(res_str["errorCode"], "INVALID_AREA")

        # Small farm (0.05 acres) -> exact calculation
        res_small = calculate_smart_irrigation_plan({
            "crop": "Tomato",
            "areaAcres": 0.05,
            "pumpFlowRateLph": 5000.0,
            "forecast": [{
                "date": "Today", "dayName": "Today", "isoDate": "2026-10-27",
                "tempMax": 33.0, "tempMin": 24.0, "precipitationSum": 0.0,
                "rainProb": 10, "et0Evapotranspiration": 5.4,
            }],
        })
        self.assertEqual(res_small["areaAcres"], 0.05)
        self.assertGreater(res_small["todayRecommendation"]["waterVolumeLiters"], 1000)
        self.assertLess(res_small["todayRecommendation"]["waterVolumeLiters"], 2000)

    def test_unit_conversions_and_volume_conservation(self):
        """
        Verify physical unit consistency:
        Area: 1 acre = 4046.8564 m2
        Depth: 1 mm depth on 1 m2 = 1 Liter
        Gross Liters = (NIR_mm / Ea) * (Acres * 4046.8564)
        Runtime = (Gross_Liters / Pump_LPH) * 60 minutes
        """
        area_acres = 2.0
        area_m2 = area_acres * 4046.8564  # 8093.7128 m2
        flow_lph = 12000.0
        efficiency = 0.90
        et0 = 5.0
        kc = 1.15
        etc = et0 * kc  # 5.75 mm
        peff = 0.0
        nir = etc - peff  # 5.75 mm
        gross_mm = round(nir / efficiency, 2)  # 6.39 mm
        expected_liters = int(round(gross_mm * area_m2))  # 6.39 * 8093.7128 = 51718.82 -> 51719 L
        expected_mins = max(10, int(round((expected_liters / flow_lph) * 60)))  # (51719 / 12000) * 60 = 258.595 -> 259 min

        res = calculate_smart_irrigation_plan({
            "crop": "Tomato",
            "cropStage": "Flowering & Fruit Setting",
            "areaAcres": area_acres,
            "pumpFlowRateLph": flow_lph,
            "forecast": [{
                "date": "Today", "dayName": "Today", "isoDate": "2026-10-27",
                "tempMax": 32.0, "tempMin": 23.0, "precipitationSum": 0.0,
                "rainProb": 10, "et0Evapotranspiration": et0,
            }],
        })
        today = res["todayRecommendation"]
        self.assertAlmostEqual(today["waterVolumeLiters"], expected_liters, delta=100)
        self.assertAlmostEqual(today["dripRunTimeMinutes"], expected_mins, delta=2)

    def test_satellite_index_validation(self):
        """Verify satelliteNdwi input bounds [-1.0, 1.0], NaN, Inf, and non-numeric rejection"""
        # Valid values
        res_valid = calculate_smart_irrigation_plan({"crop": "Tomato", "satelliteNdwi": 0.15})
        self.assertEqual(res_valid["status"], "success")
        self.assertEqual(res_valid["canopyWaterStatus"]["ndwiValue"], 0.15)

        # Out of bounds (> 1.0)
        res_high = calculate_smart_irrigation_plan({"crop": "Tomato", "satelliteNdwi": 1.5})
        self.assertEqual(res_high["status"], "error")
        self.assertEqual(res_high["errorCode"], "INVALID_SATELLITE_INDEX")

        # Out of bounds (< -1.0)
        res_low = calculate_smart_irrigation_plan({"crop": "Tomato", "satelliteNdwi": -1.2})
        self.assertEqual(res_low["status"], "error")
        self.assertEqual(res_low["errorCode"], "INVALID_SATELLITE_INDEX")

        # Non-finite values (NaN, Inf)
        res_nan = calculate_smart_irrigation_plan({"crop": "Tomato", "satelliteNdwi": float("nan")})
        self.assertEqual(res_nan["status"], "error")
        self.assertEqual(res_nan["errorCode"], "INVALID_SATELLITE_INDEX")

        res_inf = calculate_smart_irrigation_plan({"crop": "Tomato", "satelliteNdwi": float("inf")})
        self.assertEqual(res_inf["status"], "error")
        self.assertEqual(res_inf["errorCode"], "INVALID_SATELLITE_INDEX")

        # Non-numeric string
        res_str = calculate_smart_irrigation_plan({"crop": "Tomato", "satelliteNdwi": "bad_ndwi"})
        self.assertEqual(res_str["status"], "error")
        self.assertEqual(res_str["errorCode"], "INVALID_SATELLITE_INDEX")

    def test_weather_forecast_numeric_validation(self):
        """Verify forecast weather array rejects negative rainfall, NaN temps, and prob > 100"""
        # Negative rainfall in forecast
        res_neg_rain = calculate_smart_irrigation_plan({
            "crop": "Tomato",
            "forecast": [{
                "date": "Today", "tempMax": 32.0, "tempMin": 22.0,
                "precipitationSum": -5.0, "rainProb": 20,
            }],
        })
        self.assertEqual(res_neg_rain["status"], "error")
        self.assertEqual(res_neg_rain["errorCode"], "INVALID_WEATHER_DATA")

        # Probability > 100%
        res_high_prob = calculate_smart_irrigation_plan({
            "crop": "Tomato",
            "forecast": [{
                "date": "Today", "tempMax": 32.0, "tempMin": 22.0,
                "precipitationSum": 0.0, "rainProb": 150,
            }],
        })
        self.assertEqual(res_high_prob["status"], "error")
        self.assertEqual(res_high_prob["errorCode"], "INVALID_WEATHER_DATA")

        # Non-finite temperature (NaN)
        res_nan_temp = calculate_smart_irrigation_plan({
            "crop": "Tomato",
            "forecast": [{
                "date": "Today", "tempMax": float("nan"), "tempMin": 22.0,
                "precipitationSum": 0.0, "rainProb": 20,
            }],
        })
        self.assertEqual(res_nan_temp["status"], "error")
        self.assertEqual(res_nan_temp["errorCode"], "INVALID_WEATHER_DATA")

if __name__ == "__main__":
    unittest.main()
