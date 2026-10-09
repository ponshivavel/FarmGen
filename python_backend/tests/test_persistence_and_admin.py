import unittest
import os
import json
import urllib.request
import urllib.error
from datetime import datetime, timezone

from python_backend.database.postgres import (
    init_db,
    is_postgres_available,
    db_save_farmer,
    db_get_farmer,
    db_list_farmers,
    db_save_farm,
    db_get_farm,
    db_list_farms,
    db_delete_farm,
    db_get_admin_stats,
)
from python_backend.services.admin_service import (
    verify_admin_credentials,
    create_admin_session,
    verify_admin_session,
    invalidate_admin_session,
    get_admin_dashboard_metrics,
    get_admin_username,
)
from python_backend.services.farm_state import (
    get_farm_state,
    update_farm_state,
    farmer_login,
    get_farmer_profile,
    _FARM_STORE,
    _FARMER_STORE,
    _load_store_from_disk,
)


class TestAdminAndPersistence(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        init_db()

    def test_01_admin_credential_verification(self):
        # Case 1: Correct credentials
        self.assertTrue(verify_admin_credentials("adminfarmgen", "admin@farm"))

        # Case 2: Wrong password
        self.assertFalse(verify_admin_credentials("adminfarmgen", "wrongpass"))

        # Case 3: Wrong username
        self.assertFalse(verify_admin_credentials("wrongadmin", "admin@farm"))

        # Case 4: Empty credentials
        self.assertFalse(verify_admin_credentials("", ""))
        self.assertFalse(verify_admin_credentials(None, None))

    def test_02_admin_session_lifecycle(self):
        username = get_admin_username()
        token = create_admin_session(username)
        self.assertIsNotNone(token)
        self.assertEqual(len(token), 64)

        # Verification with token
        verified_user = verify_admin_session(token)
        self.assertEqual(verified_user, username)

        # Verification with Bearer prefix
        verified_user_bearer = verify_admin_session(f"Bearer {token}")
        self.assertEqual(verified_user_bearer, username)

        # Verification with invalid token
        self.assertIsNone(verify_admin_session("invalid_token_12345"))
        self.assertIsNone(verify_admin_session(None))

        # Invalidation
        invalidate_admin_session(token)
        self.assertIsNone(verify_admin_session(token))

    def test_03_admin_dashboard_metrics_and_isolation(self):
        # 1. Without token -> Denied
        authorized, data = get_admin_dashboard_metrics(None)
        self.assertFalse(authorized)
        self.assertIsNone(data)

        # 2. With invalid token -> Denied
        authorized, data = get_admin_dashboard_metrics("fake_token")
        self.assertFalse(authorized)
        self.assertIsNone(data)

        # 3. With valid token -> Success
        token = create_admin_session("adminfarmgen")
        authorized, data = get_admin_dashboard_metrics(token)
        self.assertTrue(authorized)
        self.assertIsNotNone(data)

        # Check required fields
        self.assertIn("total_farmers", data)
        self.assertIn("total_farms", data)
        self.assertIn("planted_farms", data)
        self.assertIn("harvested_farms", data)
        self.assertIn("total_area_acres", data)
        self.assertIn("services", data)
        self.assertEqual(data["sourceStatus"], "REAL_DATA")
        self.assertFalse(data["isDemo"])

        services = data["services"]
        self.assertIn("earth_engine", services)
        self.assertIn("weather", services)
        self.assertIn("market", services)
        self.assertIn("ai_advisor", services)
        self.assertIn("database", services)

    def test_04_postgresql_persistence_direct(self):
        fid = "FMR_DIRECT_PG"
        db_save_farmer({
            "farmer_id": fid,
            "farmer_name": "Direct PG Farmer",
            "language": "en",
            "unit_preference": "metric",
        })

        farmer_row = db_get_farmer(fid)
        self.assertIsNotNone(farmer_row)
        self.assertEqual(farmer_row["farmer_name"], "Direct PG Farmer")

        farm_id = "farm-direct-pg-01"
        db_save_farm({
            "farm_id": farm_id,
            "farmer_id": fid,
            "farm_name": "Direct PG Farm",
            "location": "Karur, Tamil Nadu",
            "district": "Karur",
            "state": "Tamil Nadu",
            "area_acres": 6.2,
            "soil_type": "Red Loam",
            "crop_status": "PLANTED",
            "crop_name": "Tomato",
            "sowing_date": "2026-08-01",
            "boundary_polygon": [[10.957, 78.081], [10.958, 78.082], [10.956, 78.082]],
        })

        farm_row = db_get_farm(farm_id)
        self.assertIsNotNone(farm_row)
        self.assertEqual(farm_row["farm_name"], "Direct PG Farm")
        self.assertEqual(farm_row["area_acres"], 6.2)
        self.assertEqual(farm_row["crop_name"], "Tomato")
        self.assertEqual(len(farm_row["boundary_polygon"]), 3)

        # Verify admin stats reflect this farm
        stats = db_get_admin_stats()
        self.assertGreaterEqual(stats["total_farms"], 1)
        self.assertGreaterEqual(stats["total_farmers"], 1)

    def test_05_in_memory_reset_restores_from_postgresql(self):
        # Create new farm via update_farm_state
        test_farm_id = "farm-pg-reload-test"
        update_farm_state({
            "farm_id": test_farm_id,
            "farmer_id": "FARM001",
            "farm_name": "Reload Test Farm",
            "area_acres": 4.5,
            "crop_status": "PLANTED",
            "crop_name": "Tomato",
            "sowing_date": "2026-07-20",
            "boundary_polygon": [
                [10.9578, 78.0812],
                [10.9580, 78.0824],
                [10.9574, 78.0825],
                [10.9568, 78.0824],
            ],
        })

        # Verify it is in PostgreSQL
        pg_record = db_get_farm(test_farm_id)
        self.assertIsNotNone(pg_record)
        self.assertEqual(pg_record["farm_name"], "Reload Test Farm")

        # Simulate fresh process start: wipe in-memory stores and reload from PostgreSQL
        _FARM_STORE.clear()
        _FARMER_STORE.clear()
        _load_store_from_disk()

        # Check that the farm was restored from PostgreSQL into memory
        self.assertIn(test_farm_id, _FARM_STORE)
        restored_state = get_farm_state(test_farm_id)
        self.assertEqual(restored_state.farm_name, "Reload Test Farm")
        self.assertEqual(round(restored_state.area_acres, 2), 2.33)
        self.assertEqual(restored_state.crop_name, "Tomato")
        self.assertEqual(len(restored_state.boundary_polygon), 4)

    def test_06_farmer_login_persists_to_postgresql(self):
        fid = "FMR_TEST_AUTH"
        profile = farmer_login(fid, "Auth Test Farmer")
        self.assertEqual(profile["farmer_id"], fid)
        self.assertEqual(profile["farmer_name"], "Auth Test Farmer")

        # Verify saved in PostgreSQL
        pg_farmer = db_get_farmer(fid)
        self.assertIsNotNone(pg_farmer)
        self.assertEqual(pg_farmer["farmer_name"], "Auth Test Farmer")

    def test_07_unified_auth_farmer_and_admin(self):
        from python_backend.services.auth_service import login_user, verify_session_token, logout_session_token

        # 1. Admin login with correct credentials
        ok, res = login_user("adminfarmgen", "admin@farm")
        self.assertTrue(ok)
        self.assertEqual(res["role"], "ADMIN")
        admin_token = res["token"]

        # 2. Admin login with wrong password
        bad_ok, bad_res = login_user("adminfarmgen", "badpass")
        self.assertFalse(bad_ok)

        # 3. Farmer login
        farmer_ok, farmer_res = login_user("FARM001", "farmer123")
        self.assertTrue(farmer_ok)
        self.assertEqual(farmer_res["role"], "FARMER")
        farmer_token = farmer_res["token"]

        # 4. Token verification
        admin_sess = verify_session_token(admin_token)
        self.assertIsNotNone(admin_sess)
        self.assertEqual(admin_sess["role"], "ADMIN")

        farmer_sess = verify_session_token(farmer_token)
        self.assertIsNotNone(farmer_sess)
        self.assertEqual(farmer_sess["role"], "FARMER")

        # 5. Farmer blocked from Admin Dashboard
        admin_allowed, _ = get_admin_dashboard_metrics(farmer_token)
        self.assertFalse(admin_allowed)

        # 6. Admin allowed on Admin Dashboard
        admin_allowed, data = get_admin_dashboard_metrics(admin_token)
        self.assertTrue(admin_allowed)
        self.assertIsNotNone(data)

        # 7. Logout
        logout_session_token(admin_token)
        self.assertIsNone(verify_session_token(admin_token))

    def test_08_admin_user_management_and_authorization(self):
        from python_backend.services.admin_service import (
            verify_admin_credentials,
            create_admin_session,
            get_admin_users_list,
            get_admin_user_details,
        )

        # 1. Verify admin01 / admin@1234 credentials
        self.assertTrue(verify_admin_credentials("admin01", "admin@1234"))
        self.assertFalse(verify_admin_credentials("admin01", "wrong@1234"))
        self.assertFalse(verify_admin_credentials("wrongadmin", "admin@1234"))

        admin_token = create_admin_session("admin01")

        # 2. Farmer authentication token
        farmer_token = "farmer_fake_or_real_token_123"

        # 3. Farmer attempts /api/admin/users -> DENIED
        farmer_allowed, _ = get_admin_users_list(farmer_token)
        self.assertFalse(farmer_allowed)

        # 4. Unauthenticated attempts -> DENIED
        unauth_allowed, _ = get_admin_users_list(None)
        self.assertFalse(unauth_allowed)

        # 5. Admin calls /api/admin/users -> ALLOWED
        admin_allowed, users = get_admin_users_list(admin_token)
        self.assertTrue(admin_allowed)
        self.assertIsInstance(users, list)
        self.assertGreater(len(users), 0)

        # 6. Verify safe fields & NO secrets returned
        for u in users:
            self.assertIn("id", u)
            self.assertIn("name", u)
            self.assertIn("farm_count", u)
            self.assertIn("total_area_acres", u)
            self.assertIn("crop", u)
            self.assertIn("status", u)
            self.assertNotIn("password", u)
            self.assertNotIn("password_hash", u)
            self.assertNotIn("password_salt", u)
            self.assertNotIn("token", u)

        # 7. Fetch user details for the first farmer
        first_id = users[0]["id"]
        detail_allowed, detail = get_admin_user_details(admin_token, first_id)
        self.assertTrue(detail_allowed)
        self.assertIsNotNone(detail)
        self.assertEqual(detail["id"], first_id)
        self.assertIn("farms", detail)
        self.assertNotIn("password", detail)
        self.assertNotIn("password_hash", detail)
        self.assertNotIn("password_salt", detail)


if __name__ == "__main__":
    unittest.main()
