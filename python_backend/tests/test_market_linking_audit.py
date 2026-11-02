import unittest
import os
import json
from datetime import datetime, timezone, timedelta

from python_backend.database.postgres import (
    init_db,
    db_save_admin_market_rate,
    db_get_admin_market_rates,
    db_get_latest_admin_market_rate,
    db_delete_admin_market_rate,
    db_save_buyer,
    db_get_buyer,
    db_save_buyer_listing,
    db_get_buyer_listing,
    db_list_buyer_listings,
    db_update_buyer_listing,
    db_delete_buyer_listing,
    db_match_buyer_listings_for_crop,
)
from python_backend.services.admin_service import (
    verify_admin_credentials,
    create_admin_session,
    verify_admin_session,
    get_admin_dashboard_metrics,
)
from python_backend.services.auth_service import (
    register_user,
    login_user,
    verify_session_token,
    logout_session_token,
)
from python_backend.services.market import (
    get_market_intelligence,
    get_matching_buyer_demands,
    _MARKET_CACHE,
)


class TestMarketLinkingAudit(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        init_db()

    # ==========================================================================
    # 1. Admin Reference Market Prices
    # ==========================================================================

    def test_01_admin_reference_rate_lifecycle_and_persistence(self):
        """Admin creates, updates, queries, and deactivates reference market rates."""
        rate_id = "RATE_AUDIT_TOMATO_01"
        rate_data = {
            "rate_id": rate_id,
            "crop": "Tomato",
            "market": "Karur",
            "district": "Karur",
            "state": "Tamil Nadu",
            "modal_price": 3300.0,
            "min_price": 3100.0,
            "max_price": 3500.0,
            "unit": "INR/quintal",
            "currency": "INR",
            "source": "TNAU Agricultural Marketing Board",
            "status": "ACTIVE",
            "publication_date": "2026-10-10",
            "notes": "Verified post-harvest auction benchmark",
            "created_by": "admin",
        }

        # 1. Save and persist
        saved = db_save_admin_market_rate(rate_data)
        self.assertTrue(saved)

        # 2. Query back from DB
        rates = db_get_admin_market_rates(crop="Tomato", market="Karur", active_only=True)
        self.assertGreaterEqual(len(rates), 1)
        found = next((r for r in rates if r["rate_id"] == rate_id), None)
        self.assertIsNotNone(found)
        self.assertEqual(found["modal_price"], 3300.0)
        self.assertEqual(found["source"], "TNAU Agricultural Marketing Board")
        self.assertEqual(found["publication_date"], "2026-10-10")

        # 3. Update status to INACTIVE
        rate_data["status"] = "INACTIVE"
        db_save_admin_market_rate(rate_data)

        # 4. Verify inactive rate is NOT returned in active_only queries
        active_rates = db_get_admin_market_rates(crop="Tomato", market="Karur", active_only=True)
        inactive_found = next((r for r in active_rates if r["rate_id"] == rate_id), None)
        self.assertIsNone(inactive_found)

        # 5. Reactivate for fallback test
        rate_data["status"] = "ACTIVE"
        db_save_admin_market_rate(rate_data)
        latest = db_get_latest_admin_market_rate("Tomato", "Karur")
        self.assertIsNotNone(latest)
        self.assertEqual(latest["rate_id"], rate_id)

    def test_02_admin_rate_validation(self):
        """Invalid prices or empty crop are rejected by the persistence layer."""
        # Negative price rejected
        res = db_save_admin_market_rate({
            "rate_id": "RATE_INVALID_01",
            "crop": "Tomato",
            "market": "Karur",
            "modal_price": -50.0,
        })
        self.assertFalse(res)

        # Zero price rejected
        res2 = db_save_admin_market_rate({
            "rate_id": "RATE_INVALID_02",
            "crop": "Tomato",
            "market": "Karur",
            "modal_price": 0.0,
        })
        self.assertFalse(res2)

        # Empty crop rejected
        res3 = db_save_admin_market_rate({
            "rate_id": "RATE_INVALID_03",
            "crop": "",
            "market": "Karur",
            "modal_price": 3000.0,
        })
        self.assertFalse(res3)

    # ==========================================================================
    # 2. Buyer Registration, Role Validation & Authentication
    # ==========================================================================

    def test_03_buyer_registration_and_authentication(self):
        """User registers as BUYER and cannot self-register as ADMIN."""
        buyer_email = "kongu.traders.audit@farmgen.in"
        buyer_pass = "buyersecure123"

        # 1. Attempt to register as ADMIN -> FORBIDDEN
        admin_hack_ok, admin_hack_res = register_user({
            "role": "ADMIN",
            "name": "Hacker",
            "email": "hacker@test.com",
            "password": "password123",
        })
        self.assertFalse(admin_hack_ok)
        self.assertEqual(admin_hack_res.get("error"), "FORBIDDEN")

        # 2. Register legitimate BUYER
        buyer_ok, buyer_res = register_user({
            "role": "BUYER",
            "name": "Kongu Agro Exports",
            "company_name": "Kongu Agricultural Exports Ltd",
            "email": buyer_email,
            "password": buyer_pass,
            "phone": "+91 94431 88888",
            "location": "Karur Mandi Commercial Yard",
            "district": "Karur",
        })
        self.assertTrue(buyer_ok)
        self.assertEqual(buyer_res["role"], "BUYER")
        self.assertEqual(buyer_res["redirect"], "/buyer")
        token = buyer_res["token"]

        # 3. Session token verification
        sess = verify_session_token(token)
        self.assertIsNotNone(sess)
        self.assertEqual(sess["role"], "BUYER")
        self.assertIn("buyer", sess)
        self.assertEqual(sess["buyer"]["company_name"], "Kongu Agricultural Exports Ltd")

        # 4. Login with registered buyer credentials
        login_ok, login_res = login_user(buyer_email, buyer_pass)
        self.assertTrue(login_ok)
        self.assertEqual(login_res["role"], "BUYER")

        # 5. Login with wrong password -> fails
        wrong_ok, _ = login_user(buyer_email, "wrongpassword")
        self.assertFalse(wrong_ok)

    # ==========================================================================
    # 3. Buyer Demand Listings Lifecycle & Ownership
    # ==========================================================================

    def test_04_buyer_listing_lifecycle_and_ownership_protection(self):
        """Buyer creates, updates, and withdraws procurement listings; other buyers blocked."""
        buyer1_id = "BYR_TEST_OWNER_1"
        buyer2_id = "BYR_TEST_OWNER_2"

        db_save_buyer({"buyer_id": buyer1_id, "buyer_name": "Buyer One", "email": "b1@test.com"})
        db_save_buyer({"buyer_id": buyer2_id, "buyer_name": "Buyer Two", "email": "b2@test.com"})

        listing_id = "LIST_AUDIT_TOMATO_DEMAND_01"
        listing_data = {
            "listing_id": listing_id,
            "buyer_id": buyer1_id,
            "buyer_name": "Buyer One",
            "crop": "Tomato",
            "variety": "Hybrid Shivam / S-22",
            "quantity": 100.0,
            "quantity_unit": "quintal",
            "offered_price": 3500.0,
            "price_unit": "INR/quintal",
            "quality_grade": "Grade A Export Quality",
            "delivery_location": "Karur Mandi Yard 2",
            "district": "Karur",
            "contact_method": "Phone",
            "contact_phone": "+91 94431 11111",
            "contact_email": "b1@test.com",
            "status": "ACTIVE",
            "expiry_date": (datetime.now() + timedelta(days=15)).strftime("%Y-%m-%d"),
        }

        # 1. Buyer 1 creates listing
        created = db_save_buyer_listing(listing_data)
        self.assertTrue(created)

        # 2. Retrieve listing
        retrieved = db_get_buyer_listing(listing_id)
        self.assertIsNotNone(retrieved)
        self.assertEqual(retrieved["offered_price"], 3500.0)
        self.assertEqual(retrieved["status"], "ACTIVE")

        # 3. Buyer 2 attempts to modify Buyer 1's listing -> REJECTED
        hack_edit = db_update_buyer_listing(listing_id, buyer2_id, {"offered_price": 2000.0})
        self.assertFalse(hack_edit)

        # 4. Buyer 2 attempts to delete Buyer 1's listing -> REJECTED
        hack_del = db_delete_buyer_listing(listing_id, buyer2_id)
        self.assertFalse(hack_del)

        # Verify listing was not tampered with
        untampered = db_get_buyer_listing(listing_id)
        self.assertEqual(untampered["offered_price"], 3500.0)

        # 5. Legitimate owner Buyer 1 updates status to CLOSED
        owner_edit = db_update_buyer_listing(listing_id, buyer1_id, {"status": "CLOSED"})
        self.assertTrue(owner_edit)
        closed_listing = db_get_buyer_listing(listing_id)
        self.assertEqual(closed_listing["status"], "CLOSED")

        # 6. Verify CLOSED listing does not appear in active matches for farmers
        active_matches = db_match_buyer_listings_for_crop("Tomato", "Karur")
        self.assertNotIn(listing_id, [m["listing_id"] for m in active_matches])

        # 7. Re-open and verify it reappears
        db_update_buyer_listing(listing_id, buyer1_id, {"status": "ACTIVE"})
        active_matches2 = db_match_buyer_listings_for_crop("Tomato", "Karur")
        self.assertIn(listing_id, [m["listing_id"] for m in active_matches2])

        # 8. Delete listing by owner
        owner_del = db_delete_buyer_listing(listing_id, buyer1_id)
        self.assertTrue(owner_del)
        self.assertIsNone(db_get_buyer_listing(listing_id))

    def test_05_buyer_listing_validation(self):
        """Invalid quantity or price is rejected."""
        # Zero quantity rejected
        res = db_save_buyer_listing({
            "listing_id": "LIST_INV_01",
            "buyer_id": "BYR_01",
            "crop": "Tomato",
            "quantity": 0.0,
            "offered_price": 3000.0,
        })
        self.assertFalse(res)

        # Negative price rejected
        res2 = db_save_buyer_listing({
            "listing_id": "LIST_INV_02",
            "buyer_id": "BYR_01",
            "crop": "Tomato",
            "quantity": 50.0,
            "offered_price": -100.0,
        })
        self.assertFalse(res2)

    # ==========================================================================
    # 4. Farmer Discovery of Buyer Demands & Privacy Protection
    # ==========================================================================

    def test_06_farmer_buyer_demands_discovery_and_privacy(self):
        """Farmers can discover active buyer demands; unauthenticated viewers have masked contacts."""
        # Seed an active listing
        db_save_buyer_listing({
            "listing_id": "LIST_AUDIT_DISCOVERY_01",
            "buyer_id": "BYR_DISC_01",
            "buyer_name": "Salem Agrotech",
            "crop": "Tomato",
            "variety": "Hybrid Shivam",
            "quantity": 80.0,
            "quantity_unit": "quintal",
            "offered_price": 3600.0,
            "price_unit": "INR/quintal",
            "delivery_location": "Salem APMC Cold Storage",
            "district": "Salem",
            "contact_phone": "+91 98765 43210",
            "contact_email": "salem.agro@test.com",
            "status": "ACTIVE",
        })

        # 1. Unauthenticated viewer -> contact details masked
        unauth_demands = get_matching_buyer_demands("Tomato", district="Salem", user_token=None)
        self.assertEqual(unauth_demands["status"], "ok")
        self.assertGreaterEqual(unauth_demands["totalDemands"], 1)
        found_unauth = next((d for d in unauth_demands["demands"] if d["listing_id"] == "LIST_AUDIT_DISCOVERY_01"), None)
        self.assertIsNotNone(found_unauth)
        self.assertTrue(found_unauth["contact_masked"])
        self.assertIn("••••", found_unauth["contact_phone"])

        # 2. Authenticated farmer viewer -> contact details visible
        _, farmer_auth = register_user({
            "role": "FARMER",
            "name": "Audit Farmer Murugan",
            "email": "murugan.audit@farmgen.in",
            "password": "farmerpassword123",
        })
        farmer_token = farmer_auth["token"]

        auth_demands = get_matching_buyer_demands("Tomato", district="Salem", user_token=farmer_token)
        found_auth = next((d for d in auth_demands["demands"] if d["listing_id"] == "LIST_AUDIT_DISCOVERY_01"), None)
        self.assertIsNotNone(found_auth)
        self.assertFalse(found_auth["contact_masked"])
        self.assertEqual(found_auth["contact_phone"], "+91 98765 43210")

    # ==========================================================================
    # 5. Cross-Role Privilege Escalation Prevention
    # ==========================================================================

    def test_07_privilege_escalation_prevention(self):
        """Cross-role access barriers strictly enforced between Farmer, Buyer, Admin."""
        # 1. Farmer token cannot access Admin Dashboard metrics
        _, farmer_sess = register_user({
            "role": "FARMER",
            "name": "Escalation Test Farmer",
            "email": "farmer.esc@test.com",
            "password": "pass123456",
        })
        farmer_token = farmer_sess["token"]
        admin_ok, _ = get_admin_dashboard_metrics(farmer_token)
        self.assertFalse(admin_ok)

        # 2. Buyer token cannot access Admin Dashboard metrics
        _, buyer_sess = register_user({
            "role": "BUYER",
            "name": "Escalation Test Buyer",
            "email": "buyer.esc@test.com",
            "password": "pass123456",
        })
        buyer_token = buyer_sess["token"]
        admin_ok2, _ = get_admin_dashboard_metrics(buyer_token)
        self.assertFalse(admin_ok2)

        # 3. Legitimate Admin token accesses Admin Dashboard
        admin_token = create_admin_session("admin01")
        admin_ok3, admin_data = get_admin_dashboard_metrics(admin_token)
        self.assertTrue(admin_ok3)
        self.assertIsNotNone(admin_data)


if __name__ == "__main__":
    unittest.main()
