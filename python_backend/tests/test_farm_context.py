"""
Unit tests for FarmGen Unified Farm Context and State Integration
python_backend/tests/test_farm_context.py
"""

import unittest
from python_backend.models.farm_state import CropLifecycleStatus, FarmState
from python_backend.services.farm_state import (
    get_farm_state,
    update_farm_state,
    list_all_farms,
    get_active_farm_id,
    set_active_farm_id,
    reset_demo_farm,
    validate_crop_variety_consistency,
    can_use_irrigation,
    can_use_fertilizer,
    can_use_crop_health,
    can_use_market,
)
from python_backend.services.farm_context import (
    get_unified_farm_context,
    fetch_open_meteo_weather,
)


class TestFarmContext(unittest.TestCase):

    def setUp(self):
        # Reset to known demo farm
        reset_demo_farm()
        set_active_farm_id("farm-karur-01")

    def test_default_farm_context_planted(self):
        """Verify unified context for an actively planted crop."""
        ctx = get_unified_farm_context("farm-karur-01")

        self.assertEqual(ctx["status"], "success")
        self.assertIn("farm", ctx)
        self.assertIn("crop", ctx)
        self.assertEqual(ctx["crop_status"], CropLifecycleStatus.PLANTED.value)
        self.assertTrue(ctx["capabilities"]["irrigation_enabled"])
        self.assertTrue(ctx["capabilities"]["fertilizer_enabled"])
        self.assertTrue(ctx["capabilities"]["crop_health_enabled"])
        self.assertTrue(ctx["capabilities"]["market_enabled"])

        # Check sub-services
        self.assertTrue(ctx["irrigation"].get("available"))
        self.assertTrue(ctx["fertilizer"].get("available"))
        self.assertTrue(ctx["market"].get("available"))
        self.assertIn("summary", ctx["ai"])

    def test_farm_context_not_planted_lifecycle(self):
        """Verify that NOT_PLANTED state disables recommendations and flags available=False."""
        ctx = get_unified_farm_context("farm-karur-01", client_payload={"crop_status": "NOT_PLANTED"})

        self.assertEqual(ctx["crop_status"], CropLifecycleStatus.NOT_PLANTED.value)
        self.assertFalse(ctx["capabilities"]["irrigation_enabled"])
        self.assertFalse(ctx["capabilities"]["fertilizer_enabled"])
        self.assertFalse(ctx["capabilities"]["crop_health_enabled"])
        self.assertFalse(ctx["capabilities"]["market_enabled"])

        # Engines MUST return available=False with exact reason
        self.assertFalse(ctx["irrigation"]["available"])
        self.assertEqual(ctx["irrigation"]["reason"], "NO_ACTIVE_CROP")

        self.assertFalse(ctx["fertilizer"]["available"])
        self.assertEqual(ctx["fertilizer"]["reason"], "NO_ACTIVE_CROP")

        self.assertFalse(ctx["market"]["available"])
        self.assertEqual(ctx["market"]["reason"], "NO_ACTIVE_CROP")

        # AI summary reflects fallow/pre-planting state
        self.assertIn("FALLOW", ctx["ai"]["summary"])

    def test_farm_context_harvested_lifecycle(self):
        """Verify that HARVESTED state preserves history but disables active in-season engines."""
        ctx = get_unified_farm_context("farm-karur-01", client_payload={"crop_status": "HARVESTED"})

        self.assertEqual(ctx["crop_status"], CropLifecycleStatus.HARVESTED.value)
        self.assertFalse(ctx["capabilities"]["irrigation_enabled"])
        self.assertFalse(ctx["capabilities"]["fertilizer_enabled"])
        self.assertFalse(ctx["capabilities"]["crop_health_enabled"])
        self.assertFalse(ctx["capabilities"]["market_enabled"])

        self.assertFalse(ctx["irrigation"]["available"])
        self.assertEqual(ctx["irrigation"]["reason"], "CROP_HARVESTED")

        self.assertFalse(ctx["fertilizer"]["available"])
        self.assertEqual(ctx["fertilizer"]["reason"], "CROP_HARVESTED")

        self.assertFalse(ctx["market"]["available"])
        self.assertEqual(ctx["market"]["reason"], "CROP_HARVESTED")

        self.assertIn("POST-HARVEST", ctx["ai"]["summary"])

    def test_crop_variety_consistency_validation(self):
        """Verify variety checking flags true mismatches but allows matching varieties."""
        # Tomato with Arka Rakshak -> Valid
        valid, msg = validate_crop_variety_consistency("Tomato", "Arka Rakshak")
        self.assertTrue(valid)
        self.assertIsNone(msg)

        # Sugarcane with CO 86032 -> Valid
        valid, msg = validate_crop_variety_consistency("Sugarcane", "CO 86032")
        self.assertTrue(valid)
        self.assertIsNone(msg)

        # Rice variety (BPT 5204) falsely attributed to Cotton -> Flags diagnostic warning
        valid, msg = validate_crop_variety_consistency("Cotton", "BPT 5204 (Samba Mahsuri)")
        self.assertFalse(valid)
        self.assertIn("Crop/variety mismatch", msg)

    def test_farm_switching_and_isolation(self):
        """Verify switching farms updates active state and returns distinct farm profiles."""
        farms = list_all_farms()
        self.assertGreaterEqual(len(farms), 3)

        # Switch to Cauvery River Farm
        success = set_active_farm_id("farm-karur-02")
        self.assertTrue(success)
        self.assertEqual(get_active_farm_id(), "farm-karur-02")

        state = get_farm_state()
        self.assertEqual(state.farm_id, "farm-karur-02")
        self.assertEqual(state.crop_name, "Sugarcane")
        self.assertEqual(state.variety, "CO 86032")

        # Switch to Drylands Plot (NOT_PLANTED)
        set_active_farm_id("farm-namakkal-03")
        state_dry = get_farm_state()
        self.assertEqual(state_dry.farm_id, "farm-namakkal-03")
        self.assertEqual(state_dry.crop_status, CropLifecycleStatus.NOT_PLANTED.value)
        self.assertFalse(state_dry.irrigation_enabled)

    def test_update_farm_state_persistence(self):
        """Verify update_farm_state updates fields and normalizes state."""
        update_farm_state({
            "farm_id": "farm-karur-01",
            "area_acres": 5.5,
            "soil_type": "Clay Loam",
        })

        state = get_farm_state("farm-karur-01")
        self.assertEqual(state.area_acres, 5.5)
        self.assertEqual(state.soil_type, "Clay Loam")

        # Restore
        update_farm_state({
            "farm_id": "farm-karur-01",
            "area_acres": 4.21,
            "soil_type": "Red Loam",
        })


if __name__ == "__main__":
    unittest.main()
