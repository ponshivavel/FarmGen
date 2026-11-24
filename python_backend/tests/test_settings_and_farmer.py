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
from unittest.mock import patch
from python_backend.services.irrigation import calculate_smart_irrigation_plan
from python_backend.services.fertilizer import calculate_fertilizer_recommendation
from python_backend.models.farm_state import CropLifecycleStatus

class TestSettingsAndFarmerIntegration(unittest.TestCase):
    def setUp(self):
        # Always reset to demo state before each test
        reset_demo_farm()
        update_farmer_profile({"farmer_id": "FARM001", "farmer_name": "Murugan", "language": "en", "unit_preference": "metric"})
        self.weather_patcher = patch("python_backend.services.farm_context.fetch_open_meteo_weather", return_value={"available": False, "sourceStatus": "UNAVAILABLE", "forecast": []})
        self.weather_patcher.start()
        self.ee_patcher = patch("python_backend.services.earth_engine.initialize_earth_engine", return_value=(False, "Offline test"))
        self.ee_patcher.start()
        self.ee_wz_patcher = patch("python_backend.services.water_zone.initialize_earth_engine", return_value=(False, "Offline test"))
        self.ee_wz_patcher.start()

    def tearDown(self):
        self.weather_patcher.stop()
        self.ee_patcher.stop()
        self.ee_wz_patcher.stop()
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

    def test_09_complete_farmer_and_farm_persistence_workflow(self):
        from python_backend.services.farm_state import _load_store_from_disk
        from python_backend.services.water_zone import get_water_zones
        from python_backend.services.satellite import analyze_sentinel2_field

        # STEP 1 & 2: Enter and save Farmer Name: Farmer Murugan, Farmer ID: FMR001
        saved_farmer = update_farmer_profile({
            "farmer_id": "FMR001",
            "farmer_name": "Farmer Murugan",
            "language": "en",
            "unit_preference": "metric",
        })
        self.assertEqual(saved_farmer["farmer_id"], "FMR001")
        self.assertEqual(saved_farmer["farmer_name"], "Farmer Murugan")

        # STEP 3, 4 & 5: Save Farm Name: Green Valley Farm, Crop: Tomato, Boundary polygon
        test_polygon = [
            [10.95786, 78.08122],
            [10.95801, 78.08244],
            [10.95746, 78.08258],
            [10.95686, 78.08249],
            [10.95674, 78.08136],
        ]
        saved_farm = update_farm_state({
            "farm_name": "Green Valley Farm",
            "crop_name": "Tomato",
            "farmer_id": "FMR001",
            "boundary_polygon": test_polygon,
            "irrigation_method": "Drip Irrigation",
        })
        self.assertEqual(saved_farm.farm_name, "Green Valley Farm")
        self.assertEqual(saved_farm.crop_name, "Tomato")
        self.assertEqual(saved_farm.farmer_id, "FMR001")
        self.assertGreater(saved_farm.area_acres, 3.0)

        # STEP 6: Simulate Reloading the Application from Disk
        _load_store_from_disk()
        reloaded_farmer = get_farmer_profile()
        self.assertEqual(reloaded_farmer["farmer_id"], "FMR001")
        self.assertEqual(reloaded_farmer["farmer_name"], "Farmer Murugan")

        reloaded_farm = get_farm_state()
        self.assertEqual(reloaded_farm.farm_name, "Green Valley Farm")
        self.assertEqual(reloaded_farm.crop_name, "Tomato")
        self.assertEqual(reloaded_farm.farmer_id, "FMR001")
        self.assertEqual(len(reloaded_farm.boundary_polygon), len(test_polygon))
        self.assertEqual(reloaded_farm.area_acres, saved_farm.area_acres)

        # STEP 7: Dashboard unified context verification
        ctx = get_unified_farm_context()
        self.assertEqual(ctx["farmer"]["farmer_name"], "Farmer Murugan")
        self.assertEqual(ctx["farmer"]["farmer_id"], "FMR001")
        self.assertEqual(ctx["farm"]["farm_name"], "Green Valley Farm")
        self.assertEqual(ctx["farm"]["crop_name"], "Tomato")
        self.assertEqual(ctx["crop"]["name"], "Tomato")

        # STEP 8 & 9: Water Zones generated within saved farm boundary
        wz = get_water_zones(farm_id=reloaded_farm.farm_id, demo=True)
        self.assertGreater(len(wz.features), 0)
        first_prop = wz.features[0].properties
        self.assertIn(first_prop.irrigation_priority.value, ["HIGH", "MEDIUM", "MONITOR", "LOW"])
        # Scientific claim integrity: NDWI is canopy moisture indicator, not soil moisture percentage
        self.assertIn("canopy water-status indicator", first_prop.soil_moisture_claim.lower())

        # STEP 10: Satellite / Crop Health Sentinel-2 NDVI & NDWI pipeline working
        sat = analyze_sentinel2_field(coordinates=reloaded_farm.boundary_geojson["coordinates"], demo=True)
        self.assertIn("ndvi", sat)
        self.assertIn("ndwi", sat)
        self.assertIn("mean", sat["ndvi"])
        self.assertIn("mean", sat["ndwi"])

if __name__ == "__main__":
    unittest.main()
