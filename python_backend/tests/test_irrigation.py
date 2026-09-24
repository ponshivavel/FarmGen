import unittest
from python_backend.services.irrigation import (
    calculate_smart_irrigation_plan,
    calculate_effective_rainfall,
    estimate_reference_et0,
    evaluate_canopy_water_status,
    get_crop_kc,
    estimate_stage_from_sowing_date,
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
        """Test Case G: Invalid farm area (<=0) -> Fails safely with default & notes in defaultsUsed"""
        res = calculate_smart_irrigation_plan({
            "crop": "Tomato",
            "areaAcres": -5.0,
        })
        self.assertEqual(res["status"], "success")
        self.assertGreater(res["areaAcres"], 0)
        self.assertTrue(any("areaAcres" in d for d in res["defaultsUsed"]))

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

if __name__ == "__main__":
    unittest.main()
