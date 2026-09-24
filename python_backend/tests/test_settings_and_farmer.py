import unittest
from python_backend.services.farm_state import (
    get_farmer_profile,
    update_farmer_profile,
    list_all_farmers,
    farmer_login,
    farmer_logout,
    get_farm_state,
    update_farm_state,
    list_all_farms,
    set_active_farm_id,
    reset_demo_farm,
)
from python_backend.services.farm_context import get_unified_farm_context
from python_backend.services.irrigation import calculate_smart_irrigation_plan
from python_backend.services.fertilizer import calculate_fertilizer_recommendation
from python_backend.models.farm_state import CropLifecycleStatus

class TestSettingsAndFarmerIntegration(unittest.TestCase):
    def setUp(self):
        # Always reset to demo state before each test
        reset_demo_farm()
        update_farmer_profile({"farmer_id": "FARM001", "farmer_name": "Murugan", "language": "en", "unit_preference": "metric"})

    def tearDown(self):
        # Ensure clean demo state after each test
        reset_demo_farm()
        update_farmer_profile({"farmer_id": "FARM001", "farmer_name": "Murugan", "language": "en", "unit_preference": "metric"})

    def test_01_farmer_profile_defaults(self):
        profile = get_farmer_profile("FARM001")
        self.assertEqual(profile["farmer_id"], "FARM001")
        self.assertEqual(profile["farmer_name"], "Murugan")
        self.assertEqual(profile["language"], "en")
        self.assertEqual(profile["unit_preference"], "metric")

    def test_02_update_farmer_name(self):
        updated = update_farmer_profile({"farmer_id": "FARM001", "farmer_name": "Murugan Selvam", "language": "ta"})
        self.assertEqual(updated["farmer_name"], "Murugan Selvam")
        self.assertEqual(updated["language"], "ta")

        # Verify persisted read
        profile = get_farmer_profile("FARM001")
        self.assertEqual(profile["farmer_name"], "Murugan Selvam")
        self.assertEqual(profile["language"], "ta")

    def test_03_switch_or_create_new_farmer(self):
        # Switch to new farmer via farmer_login
        new_f = farmer_login("FARM002", "Selvam")
        self.assertEqual(new_f["farmer_id"], "FARM002")
        self.assertEqual(new_f["farmer_name"], "Selvam")

        # Active farmer should now be FARM002
        active_p = get_farmer_profile()
        self.assertEqual(active_p["farmer_id"], "FARM002")

        # Switch back to FARM001
        orig_f = farmer_login("FARM001")
        self.assertEqual(orig_f["farmer_id"], "FARM001")
        self.assertEqual(orig_f["farmer_name"], "Murugan")

    def test_04_get_all_farmers(self):
        farmers = list_all_farmers()
        self.assertGreaterEqual(len(farmers), 1)
        farmer_ids = [f["farmer_id"] for f in farmers]
        self.assertIn("FARM001", farmer_ids)

    def test_05_update_farm_physical_params(self):
        updated = update_farm_state({
            "farm_name": "Riverview Organic Farm",
            "area_acres": 6.5,
            "soil_type": "Black Clay",
            "pump_flow_rate_lph": 5500,
            "irrigation_method": "Drip Irrigation",
        })
        self.assertEqual(updated.farm_name, "Riverview Organic Farm")
        self.assertEqual(updated.area_acres, 6.5)
        self.assertEqual(updated.soil_type, "Black Clay")
        self.assertEqual(updated.pump_flow_rate_lph, 5500)

        # Verify unified context reflects this
        ctx = get_unified_farm_context("farm-karur-01")
        self.assertEqual(ctx["farm"]["farm_name"], "Riverview Organic Farm")
        self.assertEqual(ctx["farm"]["area_acres"], 6.5)
        self.assertEqual(ctx["farm"]["soil_type"], "Black Clay")

    def test_06_not_planted_lifecycle_guard(self):
        # Set to NOT_PLANTED
        update_farm_state({
            "crop_status": CropLifecycleStatus.NOT_PLANTED.value,
            "crop_name": None,
        })
        state = get_farm_state()
        self.assertEqual(state.crop_status, "NOT_PLANTED")

        # Irrigation plan must return available=False
        irrig = calculate_smart_irrigation_plan({
            "cropStatus": "NOT_PLANTED",
            "crop": None,
            "areaAcres": 4.21,
        })
        self.assertFalse(irrig["available"])
        self.assertEqual(irrig["status"], "NOT_PLANTED")
        self.assertEqual(irrig["reason"], "NO_ACTIVE_CROP")

        # Fertilizer recommendation must pause
        fert = calculate_fertilizer_recommendation({
            "crop": None,
            "cropStatus": "NOT_PLANTED",
            "areaAcres": 4.21,
        })
        self.assertEqual(fert["status"], "NOT_PLANTED")
        self.assertIn("no active crop", fert["headline"].lower())

    def test_07_planted_sugarcane_switch(self):
        update_farm_state({
            "crop_status": CropLifecycleStatus.PLANTED.value,
            "crop_name": "Sugarcane",
            "variety": "CO 86032",
            "growth_stage": "Vegetative Growth",
            "sowing_date": "2026-03-01",
        })
        state = get_farm_state()
        self.assertEqual(state.crop_name, "Sugarcane")
        self.assertEqual(state.variety, "CO 86032")
        self.assertEqual(state.crop_status, "PLANTED")

        # Fertilizer should recommend Sugarcane baselines
        fert = calculate_fertilizer_recommendation({
            "crop": "Sugarcane",
            "variety": "CO 86032",
            "cropStatus": "PLANTED",
            "cropStage": "Vegetative Growth",
            "areaAcres": 4.21,
            "soilType": "Red Loam",
        })
        self.assertEqual(fert["crop"], "Sugarcane")
        self.assertEqual(fert["status"], "SUCCESS")

    def test_08_reset_to_demo_farm(self):
        # Make changes
        update_farm_state({
            "farm_name": "Custom Farm 123",
            "crop_name": "Cotton",
        })
        # Reset
        res = reset_demo_farm()
        self.assertEqual(res["farm_name"], "Green Valley Farm")
        self.assertEqual(res["crop_name"], "Tomato")
        self.assertEqual(res["variety"], "Arka Rakshak (Hybrid)")
        self.assertEqual(res["area_acres"], 4.21)

if __name__ == "__main__":
    unittest.main()
