import unittest
from python_backend.models.water_zone import (
    WaterStatus,
    IrrigationPriority,
    SourceStatus,
    WaterZoneResponse,
    WaterZoneHealthResponse,
)
from python_backend.models.farm_state import CropLifecycleStatus
from python_backend.services.water_zone import (
    get_water_zones,
    check_water_zones_health,
    classify_water_status,
    compute_irrigation_priority,
    generate_spatial_grid_zones,
    SOIL_MOISTURE_DISCLAIMER,
    WATER_ZONE_CELL_SIZE_METERS,
)
from python_backend.services.farm_state import get_farm_state

class TestFarmWaterZoneMapping(unittest.TestCase):

    # 1. Valid boundary creates spatial zones
    def test_farm_boundary_validation_valid(self):
        res = get_water_zones(farm_id="farm-karur-01", demo=True)
        self.assertEqual(res.type, "FeatureCollection")
        self.assertGreater(len(res.features), 0)
        self.assertEqual(res.farm_id, "farm-karur-01")
        self.assertIn("Z01", [f.properties.zone_id for f in res.features])

    # 2. Missing boundary polygon handling
    def test_farm_boundary_validation_missing(self):
        # Request with a synthetic non-existent farm
        res = get_water_zones(farm_id="non-existent-farm", demo=True)
        # Default fallback to active or missing boundary
        self.assertIsInstance(res, WaterZoneResponse)
        self.assertEqual(res.type, "FeatureCollection")

    # 3. Invalid boundary with fewer than 3 points
    def test_farm_boundary_validation_invalid_few_points(self):
        invalid_ring = [[10.95, 78.08], [10.96, 78.09]]  # only 2 points
        cells = generate_spatial_grid_zones(invalid_ring, zone_size_meters=20)
        self.assertEqual(len(cells), 0)

    # 4. Farm isolation: Karur-01 returns its specific crop, boundary, and zones
    def test_farm_isolation_karur_01(self):
        res = get_water_zones(farm_id="farm-karur-01", demo=True)
        self.assertEqual(res.farm_id, "farm-karur-01")
        self.assertEqual(res.crop_name, "Tomato")
        self.assertEqual(res.variety, "Arka Rakshak (Hybrid)")
        self.assertEqual(res.crop_status, CropLifecycleStatus.PLANTED.value)

    # 5. Farm isolation: Karur-02 returns sugarcane and different coordinates without contamination
    def test_farm_isolation_karur_02(self):
        res = get_water_zones(farm_id="farm-karur-02", demo=True)
        self.assertEqual(res.farm_id, "farm-karur-02")
        self.assertEqual(res.crop_name, "Sugarcane")
        self.assertEqual(res.variety, "CO 86032")
        self.assertNotEqual(res.features[0].geometry["coordinates"], get_water_zones("farm-karur-01", demo=True).features[0].geometry["coordinates"])

    # 6. Lifecycle rule: NOT_PLANTED (Namakkal-03)
    def test_farm_lifecycle_not_planted(self):
        res = get_water_zones(farm_id="farm-namakkal-03", demo=True)
        self.assertEqual(res.crop_status, CropLifecycleStatus.NOT_PLANTED.value)
        self.assertIsNone(res.growth_stage)
        self.assertGreater(len(res.features), 0)
        for feat in res.features:
            self.assertEqual(feat.properties.irrigation_priority, IrrigationPriority.UNKNOWN)
            self.assertEqual(feat.properties.recommendation, "Plant a crop to enable crop-specific irrigation analysis.")
            self.assertNotIn("Canopy Water Stress", feat.properties.water_status_indicator)

    # 7. Lifecycle rule: PLANTED (Karur-01)
    def test_farm_lifecycle_planted(self):
        res = get_water_zones(farm_id="farm-karur-01", demo=True)
        self.assertEqual(res.crop_status, CropLifecycleStatus.PLANTED.value)
        self.assertIsNotNone(res.growth_stage)
        priorities = [f.properties.irrigation_priority for f in res.features]
        # Planted crop with dry spots should exhibit high or medium priorities
        self.assertTrue(any(p in (IrrigationPriority.HIGH, IrrigationPriority.MEDIUM, IrrigationPriority.MONITOR, IrrigationPriority.LOW) for p in priorities))

    # 8. Lifecycle rule: HARVESTED (Salem-04)
    def test_farm_lifecycle_harvested(self):
        res = get_water_zones(farm_id="farm-salem-04", demo=True)
        self.assertEqual(res.crop_status, CropLifecycleStatus.HARVESTED.value)
        self.assertGreater(len(res.features), 0)
        for feat in res.features:
            self.assertEqual(feat.properties.irrigation_priority, IrrigationPriority.UNKNOWN)
            self.assertEqual(feat.properties.recommendation, "Crop has been harvested. Active in-season irrigation recommendations are paused.")

    # 9. Earth Engine unavailable handling when demo=False (Step 14: Never fabricate fake data)
    def test_earth_engine_unavailable_handling(self):
        from unittest.mock import patch
        with patch("python_backend.services.water_zone.initialize_earth_engine", return_value=(False, "EE credentials missing")):
            res = get_water_zones(farm_id="farm-karur-01", demo=False)
            self.assertEqual(res.source_status, SourceStatus.UNAVAILABLE.value)
            self.assertEqual(len(res.features), 0)
            self.assertIn("unavailable", (res.message or "").lower())

    # 10. Scientific Rule: No volumetric soil moisture percentage claims
    def test_no_soil_moisture_claim(self):
        res = get_water_zones(farm_id="farm-karur-01", demo=True)
        for feat in res.features:
            # Check soil_moisture_claim
            self.assertIn("not volumetric soil moisture", feat.properties.soil_moisture_claim.lower())
            # Ensure no property claims soil_moisture = XX%
            feat_dict = feat.properties.model_dump() if hasattr(feat.properties, "model_dump") else feat.properties.dict()
            self.assertNotIn("soil_moisture", feat_dict)
            self.assertNotIn("soilMoisturePercent", feat_dict)

    # 11. Scientific Terminology compliance
    def test_terminology_compliance(self):
        res = get_water_zones(farm_id="farm-karur-01", demo=True)
        for feat in res.features:
            indicator = feat.properties.water_status_indicator
            self.assertTrue(
                "Canopy" in indicator or "Hydration" in indicator or "Water" in indicator or "Stress" in indicator,
                f"Unexpected indicator label: {indicator}"
            )
            self.assertIn(feat.properties.water_status, [WaterStatus.ADEQUATE, WaterStatus.MODERATE, WaterStatus.LOW, WaterStatus.UNKNOWN])
            self.assertIn(feat.properties.irrigation_priority, [IrrigationPriority.LOW, IrrigationPriority.MONITOR, IrrigationPriority.MEDIUM, IrrigationPriority.HIGH, IrrigationPriority.UNKNOWN])

    # 12. Zone size customization: 20m default
    def test_zone_size_customization_20m(self):
        res_20 = get_water_zones(farm_id="farm-karur-01", zone_size=20, demo=True)
        self.assertEqual(res_20.zone_size_meters, 20)
        self.assertGreater(len(res_20.features), 5)

    # 13. Zone size customization: 30m produces fewer, larger zones than 20m
    def test_zone_size_customization_30m(self):
        res_20 = get_water_zones(farm_id="farm-karur-01", zone_size=20, demo=True)
        res_30 = get_water_zones(farm_id="farm-karur-01", zone_size=30, demo=True)
        self.assertLess(len(res_30.features), len(res_20.features))
        self.assertEqual(res_30.zone_size_meters, 30)
        # Average area of 30m zone should exceed 20m zone
        avg_area_20 = sum(f.properties.area_sqm for f in res_20.features) / len(res_20.features)
        avg_area_30 = sum(f.properties.area_sqm for f in res_30.features) / len(res_30.features)
        self.assertGreater(avg_area_30, avg_area_20)

    # 14. Temporal comparison fields present
    def test_temporal_comparison_fields_present(self):
        res = get_water_zones(farm_id="farm-karur-01", demo=True)
        for feat in res.features:
            if feat.properties.previous_data_available:
                self.assertIsNotNone(feat.properties.ndwi_previous)
                self.assertIsNotNone(feat.properties.ndvi_previous)
                self.assertIsNotNone(feat.properties.ndwi_change)
                self.assertIsNotNone(feat.properties.ndvi_change)

    # 15. Temporal change calculation accuracy: change == current - previous
    def test_temporal_change_calculation(self):
        res = get_water_zones(farm_id="farm-karur-01", demo=True)
        for feat in res.features:
            if feat.properties.previous_data_available:
                expected_ndwi_diff = round(feat.properties.ndwi - feat.properties.ndwi_previous, 3)
                self.assertAlmostEqual(feat.properties.ndwi_change, expected_ndwi_diff, places=2)
                expected_ndvi_diff = round(feat.properties.ndvi - feat.properties.ndvi_previous, 3)
                self.assertAlmostEqual(feat.properties.ndvi_change, expected_ndvi_diff, places=2)

    # 16. Water status classification: NDWI >= 0.10 is ADEQUATE
    def test_water_status_classification_adequate(self):
        status, label = classify_water_status(0.15)
        self.assertEqual(status, WaterStatus.ADEQUATE)
        self.assertIn("Adequate", label)

    # 17. Water status classification: 0.00 <= NDWI < 0.10 is MODERATE
    def test_water_status_classification_moderate(self):
        status, label = classify_water_status(0.05)
        self.assertEqual(status, WaterStatus.MODERATE)
        self.assertIn("Moderate", label)

    # 18. Water status classification: NDWI < 0.00 is LOW
    def test_water_status_classification_low(self):
        status, label = classify_water_status(-0.04)
        self.assertEqual(status, WaterStatus.LOW)
        self.assertIn("Stress", label)

    # 19. Coordination with FAO-56 rain skip
    def test_irrigation_priority_rain_skip_coordination(self):
        irrigation_plan_rain = {
            "todayRecommendation": {
                "action": "SKIP_TODAY",
                "reason": "Rain expected (85% probability, 14.5mm)",
            }
        }
        priority, rec = compute_irrigation_priority(
            crop_status="PLANTED",
            water_status=WaterStatus.LOW,
            ndwi=-0.05,
            ndwi_change=-0.06,
            irrigation_result=irrigation_plan_rain,
        )
        self.assertEqual(priority, IrrigationPriority.LOW)
        self.assertIn("Rain expected", rec)

    # 20. GeoJSON FeatureCollection structure validation
    def test_geojson_feature_collection_structure(self):
        res = get_water_zones(farm_id="farm-karur-01", demo=True)
        dump = res.model_dump() if hasattr(res, "model_dump") else res.dict()
        self.assertEqual(dump["type"], "FeatureCollection")
        self.assertIn("features", dump)
        self.assertIn("summary", dump)
        self.assertIn("evidence", dump)
        for f in dump["features"]:
            self.assertEqual(f["type"], "Feature")
            self.assertEqual(f["geometry"]["type"], "Polygon")
            coords = f["geometry"]["coordinates"]
            self.assertIsInstance(coords, list)
            ring = coords[0]
            # Polygon ring must be closed: first pt == last pt
            self.assertEqual(ring[0], ring[-1])
            self.assertGreaterEqual(len(ring), 4)

    # 21. Health endpoint validation
    def test_health_endpoint(self):
        health = check_water_zones_health()
        self.assertIsInstance(health, WaterZoneHealthResponse)
        self.assertEqual(health.status, "ok")
        self.assertEqual(health.service, "FarmGen Water-Zone Mapping Service")
        self.assertEqual(health.dataset, "COPERNICUS/S2_SR_HARMONIZED")
        self.assertIsInstance(health.earth_engine_connected, bool)

    # 22. Temporal values safety: when previous data is unavailable, do not invent values
    def test_temporal_values_when_previous_unavailable(self):
        res = get_water_zones(farm_id="farm-karur-01", demo=True, previous_available=False)
        self.assertGreater(len(res.features), 0)
        for feat in res.features:
            self.assertFalse(feat.properties.previous_data_available)
            self.assertIsNone(feat.properties.ndwi_previous)
            self.assertIsNone(feat.properties.ndvi_previous)
            self.assertIsNone(feat.properties.ndwi_change)
            self.assertIsNone(feat.properties.ndvi_change)

    # 23. Configuration: default grid size is WATER_ZONE_CELL_SIZE_METERS (10m)
    def test_default_grid_size_10m(self):
        self.assertEqual(WATER_ZONE_CELL_SIZE_METERS, 10)
        res = get_water_zones(farm_id="farm-karur-01", demo=True)
        self.assertEqual(res.zone_size_meters, 10)
        self.assertGreater(len(res.features), 20)

    # 24. Granularity comparison: 10m grid produces more granular cells than 20m and 30m
    def test_grid_resolution_granularity_10m_vs_20m(self):
        res_10 = get_water_zones(farm_id="farm-karur-01", zone_size=10, demo=True)
        res_20 = get_water_zones(farm_id="farm-karur-01", zone_size=20, demo=True)
        res_30 = get_water_zones(farm_id="farm-karur-01", zone_size=30, demo=True)
        self.assertGreater(len(res_10.features), len(res_20.features))
        self.assertGreater(len(res_20.features), len(res_30.features))
        # Each 10m cell represents a smaller area than 20m cell
        avg_area_10 = sum(f.properties.area_sqm for f in res_10.features) / len(res_10.features)
        avg_area_20 = sum(f.properties.area_sqm for f in res_20.features) / len(res_20.features)
        self.assertLess(avg_area_10, avg_area_20)

    # 25. Realistic multi-tier priority distribution across 10m grid
    def test_multi_tier_priority_distribution_10m(self):
        res = get_water_zones(farm_id="farm-karur-01", zone_size=10, demo=True)
        priorities = set(f.properties.irrigation_priority for f in res.features)
        # Should have diverse priorities across the field
        self.assertTrue(IrrigationPriority.HIGH in priorities or IrrigationPriority.MEDIUM in priorities)
        self.assertTrue(IrrigationPriority.LOW in priorities or IrrigationPriority.MONITOR in priorities)
        # Exact summary counts match feature counts
        p_counts = res.summary.priority_counts
        for p in priorities:
            p_val = p.value if hasattr(p, "value") else str(p)
            actual_count = sum(1 for f in res.features if f.properties.irrigation_priority == p)
            self.assertEqual(p_counts.get(p_val, 0), actual_count)

if __name__ == "__main__":
    unittest.main()
