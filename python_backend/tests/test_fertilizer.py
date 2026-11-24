import unittest
from python_backend.services.fertilizer import (
    calculate_fertilizer_recommendation,
    CROP_PROFILES,
    calculate_fertilizer_components_soil,
    calculate_fertilizer_components_fertigation,
)


class TestFertilizerRecommendationEngine(unittest.TestCase):
    """
    Unit test suite for Day 7 Fertilizer Recommendation Engine.
    Verifies all 12 required scenarios.
    """

    def test_case_1_tomato_planted(self):
        """1. Tomato + planted -> Full agronomic calculation returned."""
        payload = {
            "crop": "Tomato",
            "variety": "Arka Rakshak",
            "cropStatus": "PLANTED",
            "sowingDate": "2026-07-01",
            "cropStage": "Flowering & Fruit Setting",
            "areaAcres": 4.2,
            "soilType": "Red Loam",
            "irrigationMethod": "Drip Irrigation",
            "isFertigation": False,
        }
        res = calculate_fertilizer_recommendation(payload)
        self.assertEqual(res["status"], "SUCCESS")
        self.assertEqual(res["crop"], "Tomato")
        self.assertEqual(res["cropStatus"], "PLANTED")
        self.assertIsNotNone(res["currentStageRecommendation"])
        self.assertGreater(len(res["fullCropSchedule"]), 0)
        self.assertIn("FarmGen provides decision support", res["disclaimer"])
        # Check nutrient calculation presence
        self.assertIn("totalSeasonNutrientsKgAcre", res)
        self.assertGreater(res["totalSeasonNutrientsKgAcre"]["N"], 0)

    def test_case_2_sugarcane_planted(self):
        """2. Sugarcane + planted -> Sugarcane profile used with 110 kg N baseline."""
        payload = {
            "crop": "Sugarcane",
            "variety": "Co 86032",
            "cropStatus": "PLANTED",
            "cropStage": "Tillering / Early Vegetative",
            "areaAcres": 5.0,
            "soilType": "Clay Loam",
            "irrigationMethod": "Furrow / Basin",
            "isFertigation": False,
        }
        res = calculate_fertilizer_recommendation(payload)
        self.assertEqual(res["status"], "SUCCESS")
        self.assertEqual(res["crop"], "Sugarcane")
        self.assertEqual(res["totalSeasonNutrientsKgAcre"]["N"], 110.0)
        self.assertIsNotNone(res["currentStageRecommendation"])

    def test_case_3_missing_crop(self):
        """3. Missing crop -> Defaults safely to Tomato, logs default in defaultsUsed."""
        payload = {
            "crop": None,
            "cropStatus": "PLANTED",
            "areaAcres": 3.0,
        }
        res = calculate_fertilizer_recommendation(payload)
        self.assertEqual(res["status"], "SUCCESS")
        self.assertEqual(res["crop"], "Tomato")
        self.assertTrue(any("defaulted to 'Tomato'" in d for d in res["defaultsUsed"]))

    def test_case_4_not_planted(self):
        """4. NOT_PLANTED -> 'No active crop. Add crop details before fertilizer planning.' No calculation."""
        payload = {
            "crop": "Tomato",
            "cropStatus": "NOT_PLANTED",
            "areaAcres": 4.2,
        }
        res = calculate_fertilizer_recommendation(payload)
        self.assertEqual(res["status"], "NOT_PLANTED")
        self.assertIn("No active crop. Add crop details before fertilizer planning.", res["recommendationSummary"])
        self.assertIsNone(res["currentStageRecommendation"])
        self.assertEqual(len(res["fullCropSchedule"]), 0)

    def test_case_5_harvested(self):
        """5. HARVESTED -> 'Crop harvested. Fertilizer planning paused.' No calculation."""
        payload = {
            "crop": "Tomato",
            "cropStatus": "HARVESTED",
            "areaAcres": 4.2,
        }
        res = calculate_fertilizer_recommendation(payload)
        self.assertEqual(res["status"], "HARVESTED")
        self.assertIn("Crop harvested. Fertilizer planning paused.", res["recommendationSummary"])
        self.assertIsNone(res["currentStageRecommendation"])
        self.assertEqual(len(res["fullCropSchedule"]), 0)

    def test_case_6_missing_soil_npk(self):
        """6. Missing soil NPK -> Baseline rule-based recommendation clearly labeled."""
        payload = {
            "crop": "Maize",
            "cropStatus": "PLANTED",
            "soilTest": None,
        }
        res = calculate_fertilizer_recommendation(payload)
        self.assertEqual(res["status"], "SUCCESS")
        self.assertFalse(res["isSoilTestAdjusted"])
        self.assertIn("Baseline rule-based recommendation", res["soilTestSummary"])
        self.assertEqual(res["confidence"], "MEDIUM")

    def test_case_7_soil_npk_provided(self):
        """7. Soil NPK provided -> Calibrates doses based on soil test classes."""
        payload = {
            "crop": "Tomato",
            "cropStatus": "PLANTED",
            "cropStage": "Basal / Land Prep",
            "soilTest": {
                "nitrogenKgHa": 210.0,  # Low -> +25% N
                "phosphorusKgHa": 9.5,  # Low -> +25% P
                "potassiumKgHa": 350.0, # High -> -25% K
                "soilPh": 6.8,
            },
        }
        res = calculate_fertilizer_recommendation(payload)
        self.assertEqual(res["status"], "SUCCESS")
        self.assertTrue(res["isSoilTestAdjusted"])
        self.assertEqual(res["confidence"], "HIGH")
        # 60 * 1.25 = 75.0 N, 50 * 1.25 = 62.5 P, 50 * 0.75 = 37.5 K
        self.assertAlmostEqual(res["totalSeasonNutrientsKgAcre"]["N"], 75.0, places=1)
        self.assertAlmostEqual(res["totalSeasonNutrientsKgAcre"]["P2O5"], 62.5, places=1)
        self.assertAlmostEqual(res["totalSeasonNutrientsKgAcre"]["K2O"], 37.5, places=1)

    def test_case_8_different_soil_types(self):
        """8. Different soil types -> Sandy loam alerts on leaching risk; Clay loam notes CEC."""
        payload_sandy = {
            "crop": "Tomato",
            "cropStatus": "PLANTED",
            "soilType": "Sandy Loam",
        }
        res_sandy = calculate_fertilizer_recommendation(payload_sandy)
        self.assertTrue(any("sandy" in w.lower() or "leaching" in w.lower() for w in res_sandy["warnings"]))

        payload_clay = {
            "crop": "Tomato",
            "cropStatus": "PLANTED",
            "soilType": "Clay Loam",
        }
        res_clay = calculate_fertilizer_recommendation(payload_clay)
        self.assertTrue(any("clay" in r.lower() or "cation" in r.lower() for r in res_clay["reasons"]))

    def test_case_9_different_crop_stages(self):
        """9. Different crop stages -> Stage-specific nutrient fractions."""
        payload_basal = {
            "crop": "Rice",
            "cropStatus": "PLANTED",
            "cropStage": "Basal / Puddling",
        }
        res_basal = calculate_fertilizer_recommendation(payload_basal)
        self.assertIn("Basal", res_basal["currentStageRecommendation"]["stage"])
        # In basal, full phosphorus is applied
        self.assertAlmostEqual(res_basal["currentStageRecommendation"]["targetNutrients"]["P2O5"], 20.0, places=1)

        payload_tillering = {
            "crop": "Rice",
            "cropStatus": "PLANTED",
            "cropStage": "Active Tillering (Top Dress 1)",
        }
        res_tillering = calculate_fertilizer_recommendation(payload_tillering)
        self.assertIn("Tillering", res_tillering["currentStageRecommendation"]["stage"])
        # Tillering has 0 P2O5 and 50% N (24 kg)
        self.assertAlmostEqual(res_tillering["currentStageRecommendation"]["targetNutrients"]["P2O5"], 0.0, places=1)
        self.assertAlmostEqual(res_tillering["currentStageRecommendation"]["targetNutrients"]["N"], 24.0, places=1)

    def test_case_10_invalid_farm_area(self):
        """10. Invalid farm area (<= 0) -> Handled safely without crash, defaulted in defaultsUsed."""
        payload = {
            "crop": "Tomato",
            "cropStatus": "PLANTED",
            "areaAcres": -2.5,
        }
        res = calculate_fertilizer_recommendation(payload)
        self.assertEqual(res["status"], "SUCCESS")
        self.assertGreater(res["areaAcres"], 0)
        self.assertTrue(any("Invalid farm area" in d for d in res["defaultsUsed"]))

    def test_case_11_previous_fertilizer_application(self):
        """11. Previous fertilizer application -> Adds safety warnings against over-application."""
        payload = {
            "crop": "Tomato",
            "cropStatus": "PLANTED",
            "previousFertilizer": {
                "appliedRecently": True,
                "fertilizerName": "19:19:19",
                "appliedDate": "7 days ago",
                "approxQuantityKg": 25.0,
            },
        }
        res = calculate_fertilizer_recommendation(payload)
        self.assertEqual(res["status"], "SUCCESS")
        self.assertTrue(any("Previous application" in w for w in res["warnings"]))

    def test_case_12_fertigation_mode(self):
        """12. Fertigation mode -> Uses water-soluble fertilizers (19:19:19, Potassium Nitrate, Soluble Urea)."""
        payload = {
            "crop": "Tomato",
            "cropStatus": "PLANTED",
            "cropStage": "Flowering & Fruit Setting",
            "areaAcres": 4.2,
            "irrigationMethod": "Drip Irrigation",
            "isFertigation": True,
        }
        res = calculate_fertilizer_recommendation(payload)
        self.assertEqual(res["status"], "SUCCESS")
        self.assertTrue(res["isFertigation"])
        self.assertIn("Drip Fertigation", res["applicationMethod"])
        fert_names = [f["fertilizerName"] for f in res["currentStageRecommendation"]["fertilizers"]]
        self.assertTrue(any("19:19:19" in fn or "Potassium Nitrate" in fn or "Soluble Urea" in fn for fn in fert_names))


if __name__ == "__main__":
    unittest.main()
