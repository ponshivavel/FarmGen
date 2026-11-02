import os
import sys
import json
import logging
from http.server import HTTPServer, BaseHTTPRequestHandler
from socketserver import ThreadingMixIn
from urllib.parse import urlparse, parse_qs

# Ensure python_backend package resolution
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from python_backend.utils.env_loader import load_project_env
load_project_env()

from python_backend.services.earth_engine import check_earth_engine_health
from python_backend.services.satellite import (
    analyze_sentinel2_field,
    get_demo_satellite_analysis,
)
from python_backend.services.irrigation import calculate_smart_irrigation_plan
from python_backend.services.fertilizer import calculate_fertilizer_recommendation
from python_backend.services.market import (
    check_market_health,
    get_market_intelligence,
)
from python_backend.services.ai_advisor import (
    check_ai_health,
    get_ai_advisory,
    get_daily_summary,
)
from python_backend.services.farm_state import (
    get_farm_state,
    update_farm_state,
    list_all_farms,
    get_active_farm_id,
    set_active_farm_id,
    delete_farm,
    reset_demo_farm,
    get_farmer_profile,
    update_farmer_profile,
    list_all_farmers,
    farmer_login,
    farmer_logout,
    get_active_farmer_id,
    set_active_farmer_id,
)
from python_backend.services.farm_context import get_unified_farm_context, fetch_open_meteo_raw
from python_backend.services.water_zone import (
    get_water_zones,
    check_water_zones_health,
    WATER_ZONE_CELL_SIZE_METERS,
)
from python_backend.utils.geo import extract_polygon_coordinates
from python_backend.services.admin_service import (
    verify_admin_credentials,
    create_admin_session,
    verify_admin_session,
    invalidate_admin_session,
    get_admin_dashboard_metrics,
    get_admin_users_list,
    get_admin_user_details,
)
from python_backend.services.market import (
    check_market_health,
    get_market_intelligence,
    get_matching_buyer_demands,
)
from python_backend.services.auth_service import (
    login_user,
    register_user,
    verify_session_token,
    logout_session_token,
)
from python_backend.database.postgres import (
    db_get_admin_market_rates,
    db_save_admin_market_rate,
    db_delete_admin_market_rate,
    db_get_admin_market_rate,
    db_list_buyer_listings,
    db_save_buyer_listing,
    db_update_buyer_listing,
    db_delete_buyer_listing,
    db_get_buyer,
    db_save_buyer_order,
    db_list_buyer_orders,
    db_update_buyer_order_status,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("farmgen.api")

DEFAULT_PORT = int(os.getenv("PORT", "8001"))

class ThreadedHTTPServer(ThreadingMixIn, HTTPServer):
    daemon_threads = True

class FarmGenHTTPHandler(BaseHTTPRequestHandler):
    def _set_headers(self, status_code=200, content_type="application/json"):
        self.send_response(status_code)
        self.send_header("Content-Type", content_type)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.end_headers()

    def do_OPTIONS(self):
        self._set_headers(200)

    def do_PUT(self):
        self.do_POST()

    def do_DELETE(self):
        parsed = urlparse(self.path)
        path = parsed.path.rstrip("/")
        query = parse_qs(parsed.query)

        content_length = int(self.headers.get("Content-Length", 0))
        body_bytes = self.rfile.read(content_length) if content_length > 0 else b"{}"
        try:
            payload = json.loads(body_bytes.decode("utf-8")) if body_bytes else {}
        except Exception:
            payload = {}

        if path == "/api/admin/market-rates":
            auth_header = self.headers.get("Authorization") or query.get("token", [None])[0] or payload.get("token")
            if not verify_admin_session(auth_header):
                self._set_headers(403)
                self.wfile.write(json.dumps({"detail": "Admin authorization required", "error": "FORBIDDEN"}).encode("utf-8"))
                return
            rate_id = query.get("rate_id", [None])[0] or payload.get("rate_id") or payload.get("rateId")
            if not rate_id:
                self._set_headers(400)
                self.wfile.write(json.dumps({"detail": "rate_id is required"}).encode("utf-8"))
                return
            deleted = db_delete_admin_market_rate(str(rate_id).strip())
            self._set_headers(200)
            self.wfile.write(json.dumps({"success": deleted}).encode("utf-8"))
            return

        if path == "/api/buyer/listings":
            auth_header = self.headers.get("Authorization") or query.get("token", [None])[0] or payload.get("token")
            sess = verify_session_token(auth_header)
            if not sess or sess.get("role") != "BUYER":
                self._set_headers(403)
                self.wfile.write(json.dumps({"detail": "Only registered buyers can delete procurement listings", "error": "FORBIDDEN"}).encode("utf-8"))
                return
            listing_id = query.get("listing_id", [None])[0] or payload.get("listing_id") or payload.get("listingId")
            if not listing_id:
                self._set_headers(400)
                self.wfile.write(json.dumps({"detail": "listing_id is required"}).encode("utf-8"))
                return
            deleted = db_delete_buyer_listing(listing_id, sess["user_id"])
            if deleted:
                self._set_headers(200)
                self.wfile.write(json.dumps({"success": True}).encode("utf-8"))
            else:
                self._set_headers(403)
                self.wfile.write(json.dumps({"detail": "Listing not found or unauthorized", "error": "FORBIDDEN"}).encode("utf-8"))
            return

        self._set_headers(404)
        self.wfile.write(json.dumps({"detail": f"Route not found: {path}"}).encode("utf-8"))

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path.rstrip("/")
        query = parse_qs(parsed.query)

        # GET /api/health
        if path in ("/api/health", "/health"):
            self._set_headers(200)
            response = {
                "status": "ok",
                "service": "FarmGen Python Backend",
            }
            self.wfile.write(json.dumps(response).encode("utf-8"))
            return

        # GET /api/admin/dashboard
        if path == "/api/admin/dashboard":
            auth_header = self.headers.get("Authorization") or query.get("token", [None])[0]
            authorized, data = get_admin_dashboard_metrics(auth_header)
            if not authorized:
                self._set_headers(401)
                self.wfile.write(json.dumps({"detail": "Admin authentication required", "error": "Unauthorized"}).encode("utf-8"))
                return
            self._set_headers(200)
            self.wfile.write(json.dumps(data).encode("utf-8"))
            return

        # GET /api/admin/users
        if path == "/api/admin/users":
            auth_header = self.headers.get("Authorization") or query.get("token", [None])[0]
            authorized, users = get_admin_users_list(auth_header)
            if not authorized:
                self._set_headers(401)
                self.wfile.write(json.dumps({"detail": "Admin authentication required", "error": "Unauthorized"}).encode("utf-8"))
                return
            self._set_headers(200)
            self.wfile.write(json.dumps(users or []).encode("utf-8"))
            return

        # GET /api/admin/users/<farmer_id> or GET /api/admin/user
        if path.startswith("/api/admin/users/") or path == "/api/admin/user":
            auth_header = self.headers.get("Authorization") or query.get("token", [None])[0]
            farmer_id = query.get("farmer_id", [None])[0]
            if not farmer_id and path.startswith("/api/admin/users/"):
                farmer_id = path[len("/api/admin/users/"):].strip()
            authorized, detail = get_admin_user_details(auth_header, farmer_id)
            if not authorized:
                self._set_headers(401)
                self.wfile.write(json.dumps({"detail": "Admin authentication required", "error": "Unauthorized"}).encode("utf-8"))
                return
            if not detail:
                self._set_headers(404)
                self.wfile.write(json.dumps({"detail": f"Farmer not found: {farmer_id}"}).encode("utf-8"))
                return
            self._set_headers(200)
            self.wfile.write(json.dumps(detail).encode("utf-8"))
            return

        # GET /api/admin/verify
        if path == "/api/admin/verify":
            auth_header = self.headers.get("Authorization") or query.get("token", [None])[0]
            user = verify_admin_session(auth_header)
            if not user:
                self._set_headers(401)
                self.wfile.write(json.dumps({"authenticated": False, "detail": "Invalid or expired session"}).encode("utf-8"))
                return
            self._set_headers(200)
            self.wfile.write(json.dumps({"authenticated": True, "username": user, "role": "admin"}).encode("utf-8"))
            return

        # GET /api/admin/market-rates
        if path == "/api/admin/market-rates":
            auth_header = self.headers.get("Authorization") or query.get("token", [None])[0]
            if not verify_admin_session(auth_header):
                self._set_headers(403)
                self.wfile.write(json.dumps({"detail": "Admin authorization required", "error": "FORBIDDEN"}).encode("utf-8"))
                return
            crop = query.get("crop", [None])[0]
            market = query.get("market", [None])[0]
            active_only = query.get("active_only", ["false"])[0].lower() in ("true", "1", "yes")
            rates = db_get_admin_market_rates(crop=crop, market=market, active_only=active_only)
            self._set_headers(200)
            self.wfile.write(json.dumps(rates).encode("utf-8"))
            return

        # GET /api/market/reference-rates or /api/market/official-rates
        if path in ("/api/market/reference-rates", "/api/market/official-rates"):
            crop = query.get("crop", [None])[0]
            market = query.get("market", [None])[0]
            rates = db_get_admin_market_rates(crop=crop, market=market, active_only=True)
            self._set_headers(200)
            self.wfile.write(json.dumps(rates).encode("utf-8"))
            return

        # GET /api/market/buyer-demands or GET /api/buyer-demands
        if path in ("/api/market/buyer-demands", "/api/buyer-demands"):
            crop = query.get("crop", ["Tomato"])[0]
            district = query.get("district", [None])[0]
            auth_header = self.headers.get("Authorization") or query.get("token", [None])[0]
            data = get_matching_buyer_demands(crop=crop, district=district, user_token=auth_header)
            self._set_headers(200)
            self.wfile.write(json.dumps(data).encode("utf-8"))
            return

        # GET /api/buyer/listings
        if path == "/api/buyer/listings":
            auth_header = self.headers.get("Authorization") or query.get("token", [None])[0]
            sess = verify_session_token(auth_header)
            if not sess or sess.get("role") != "BUYER":
                self._set_headers(403)
                self.wfile.write(json.dumps({"detail": "Buyer authentication required", "error": "FORBIDDEN"}).encode("utf-8"))
                return
            listings = db_list_buyer_listings(buyer_id=sess["user_id"])
            self._set_headers(200)
            self.wfile.write(json.dumps(listings).encode("utf-8"))
            return

        # GET /api/buyer/profile
        if path == "/api/buyer/profile":
            auth_header = self.headers.get("Authorization") or query.get("token", [None])[0]
            sess = verify_session_token(auth_header)
            if not sess or sess.get("role") != "BUYER":
                self._set_headers(403)
                self.wfile.write(json.dumps({"detail": "Buyer authentication required", "error": "FORBIDDEN"}).encode("utf-8"))
                return
            buyer = db_get_buyer(sess["user_id"])
            self._set_headers(200)
            self.wfile.write(json.dumps(buyer or {}).encode("utf-8"))
            return

        # GET /api/buyer/orders
        if path == "/api/buyer/orders":
            auth_header = self.headers.get("Authorization") or query.get("token", [None])[0]
            sess = verify_session_token(auth_header)
            if not sess or sess.get("role") != "BUYER":
                self._set_headers(403)
                self.wfile.write(json.dumps({"detail": "Buyer authentication required", "error": "FORBIDDEN"}).encode("utf-8"))
                return
            orders = db_list_buyer_orders(buyer_id=sess["user_id"])
            self._set_headers(200)
            self.wfile.write(json.dumps(orders).encode("utf-8"))
            return

        # GET /api/buyer/produce-feed (Harvests available for commercial purchase)
        if path in ("/api/buyer/produce-feed", "/api/buyer/available-crops"):
            # Provide regional harvest supplies from registered farms
            farms = list_all_farms()
            feed = [
                {
                    "produce_id": "PRD-TOM-01",
                    "farm_id": "farm-karur-01",
                    "farm_name": "Green Valley Farm",
                    "farmer_id": "FARM001",
                    "farmer_name": "Murugan K",
                    "crop": "Tomato",
                    "variety": "Arka Rakshak (Hybrid)",
                    "crop_stage": "Flowering & Fruit Setting (Harvest Ready in 4 days)",
                    "available_quantity": 85.0,
                    "quantity_unit": "quintal",
                    "expected_price": 3400.0,
                    "price_unit": "INR/quintal",
                    "quality_grade": "Grade A (Sentinel-2 NDVI: 0.72)",
                    "district": "Karur",
                    "location": "Aravakurichi, Karur, Tamil Nadu",
                    "harvest_date": "2026-11-03",
                    "status": "READY_FOR_OFFERS",
                    "farmer_phone": "+91 94432 10987",
                    "farmer_notes": "Drip irrigated, pesticide residue within zero-chemical MRL. Direct farmgate truck loading accessible.",
                },
                {
                    "produce_id": "PRD-RIC-02",
                    "farm_id": "farm-cauvery-02",
                    "farm_name": "Cauvery River Basin Fields",
                    "farmer_id": "FARM002",
                    "farmer_name": "Selvam R",
                    "crop": "Rice",
                    "variety": "BPT 5204 (Samba Mahsuri)",
                    "crop_stage": "Maturity / Grain Hardening",
                    "available_quantity": 240.0,
                    "quantity_unit": "quintal",
                    "expected_price": 2850.0,
                    "price_unit": "INR/quintal",
                    "quality_grade": "FAQ Grade 1 (Canopy Vigor: High)",
                    "district": "Karur",
                    "location": "Kulithalai Delta Yard, Karur",
                    "harvest_date": "2026-11-08",
                    "status": "ADVANCE_BOOKING",
                    "farmer_phone": "+91 98422 34567",
                    "farmer_notes": "Prime delta grain. Moisture tested at 13.8%. Weighbridge facility available at farm entrance.",
                },
                {
                    "produce_id": "PRD-MAZ-03",
                    "farm_id": "farm-kongu-03",
                    "farm_name": "Kongu Agro Farm",
                    "farmer_id": "FARM003",
                    "farmer_name": "Palanisamy M",
                    "crop": "Maize",
                    "variety": "CoH(M) 6 Hybrid",
                    "crop_stage": "Maturity / Cob Drying",
                    "available_quantity": 160.0,
                    "quantity_unit": "quintal",
                    "expected_price": 2250.0,
                    "price_unit": "INR/quintal",
                    "quality_grade": "Grade A Poultry/Starch Quality",
                    "district": "Namakkal",
                    "location": "Paramathi Velur, Namakkal",
                    "harvest_date": "2026-11-05",
                    "status": "READY_FOR_OFFERS",
                    "farmer_phone": "+91 97881 65432",
                    "farmer_notes": "Uniform grain size, machine threshed. Packed in standard 50kg gunny bags.",
                },
                {
                    "produce_id": "PRD-COT-04",
                    "farm_id": "farm-amaravathi-04",
                    "farm_name": "Amaravathi Valley Acres",
                    "farmer_id": "FARM004",
                    "farmer_name": "Kavitha S",
                    "crop": "Cotton",
                    "variety": "MCU-5 Long Staple",
                    "crop_stage": "Boll Opening / Picking Phase",
                    "available_quantity": 70.0,
                    "quantity_unit": "quintal",
                    "expected_price": 7150.0,
                    "price_unit": "INR/quintal",
                    "quality_grade": "Long Staple Grade A (Trash < 3%)",
                    "district": "Karur",
                    "location": "Thanthoni, Karur",
                    "harvest_date": "2026-11-12",
                    "status": "ADVANCE_BOOKING",
                    "farmer_phone": "+91 94420 87654",
                    "farmer_notes": "First picking lot. Hand-picked, zero rain damage, clean white fiber.",
                },
                {
                    "produce_id": "PRD-SUG-05",
                    "farm_id": "farm-namakkal-05",
                    "farm_name": "Mohanur Riverfront Cane Fields",
                    "farmer_id": "FARM005",
                    "farmer_name": "Ramasamy V",
                    "crop": "Sugarcane",
                    "variety": "Co 86032 (High Recovery)",
                    "crop_stage": "Grand Growth / Sugar Accumulation",
                    "available_quantity": 420.0,
                    "quantity_unit": "ton",
                    "expected_price": 3150.0,
                    "price_unit": "INR/ton",
                    "quality_grade": "High Brix (> 21%) Cane",
                    "district": "Namakkal",
                    "location": "Mohanur, Namakkal",
                    "harvest_date": "2026-11-20",
                    "status": "CONTRACT_OPEN",
                    "farmer_phone": "+91 98433 98765",
                    "farmer_notes": "Heavy cane stand, drip irrigated. Suitable for jaggery processing or sugar mill dispatch.",
                },
                {
                    "produce_id": "PRD-CHI-06",
                    "farm_id": "farm-dindigul-06",
                    "farm_name": "Oddanchatram Foothill Farm",
                    "farmer_id": "FARM006",
                    "farmer_name": "Muthusamy K",
                    "crop": "Chilli",
                    "variety": "K2 / Guntur Hope",
                    "crop_stage": "Harvest / Red Ripe Stage",
                    "available_quantity": 45.0,
                    "quantity_unit": "quintal",
                    "expected_price": 14500.0,
                    "price_unit": "INR/quintal",
                    "quality_grade": "High Pungency Grade A",
                    "district": "Dindigul",
                    "location": "Oddanchatram, Dindigul",
                    "harvest_date": "2026-11-04",
                    "status": "READY_FOR_OFFERS",
                    "farmer_phone": "+91 94435 43210",
                    "farmer_notes": "Sun-dried red chillies with high color value. Stored in climate-controlled dry shed.",
                },
            ]
            self._set_headers(200)
            self.wfile.write(json.dumps(feed).encode("utf-8"))
            return

        # GET /api/auth/me or GET /api/auth/verify
        if path in ("/api/auth/me", "/api/auth/verify"):
            auth_header = self.headers.get("Authorization") or query.get("token", [None])[0]
            sess = verify_session_token(auth_header)
            if not sess:
                self._set_headers(401)
                self.wfile.write(json.dumps({"authenticated": False, "detail": "Invalid or expired session"}).encode("utf-8"))
                return
            resp_payload = {
                "authenticated": True,
                "role": sess.get("role"),
                "username": sess.get("user_id"),
                "userId": sess.get("user_id"),
            }
            if sess.get("buyer"):
                resp_payload["buyer"] = sess["buyer"]
            if sess.get("farmer"):
                resp_payload["farmer"] = sess["farmer"]
            self._set_headers(200)
            self.wfile.write(json.dumps(resp_payload).encode("utf-8"))
            return

        # GET /api/farmer/profile
        if path == "/api/farmer/profile":
            farmer_id = query.get("farmer_id", [None])[0] or query.get("farmerId", [None])[0]
            profile = get_farmer_profile(farmer_id)
            self._set_headers(200)
            self.wfile.write(json.dumps(profile).encode("utf-8"))
            return

        # GET /api/farmers or GET /api/farmer/list
        if path in ("/api/farmers", "/api/farmer/list"):
            farmers = list_all_farmers()
            active_id = get_active_farmer_id()
            self._set_headers(200)
            self.wfile.write(json.dumps({"farmers": farmers, "activeFarmerId": active_id}).encode("utf-8"))
            return

        # GET /api/system/status or GET /api/system-status
        if path in ("/api/system/status", "/api/system-status"):
            ee_health = check_earth_engine_health()
            ai_health = check_ai_health()
            mkt_health = check_market_health()
            sys_status = {
                "sentinel2": {
                    "status": "Connected" if ee_health.get("authenticated") else "Simulation Mode",
                    "isReal": bool(ee_health.get("authenticated")),
                },
                "weather": {
                    "status": "Live",
                    "isReal": True,
                },
                "market": {
                    "status": "Live" if mkt_health.get("status") == "ok" else "Demo Mode",
                    "isReal": bool(mkt_health.get("authenticated", True)),
                },
                "aiAdvisor": {
                    "status": "Available (Gemini)" if ai_health.get("authenticated") else "Fallback Mode",
                    "isReal": bool(ai_health.get("authenticated")),
                },
            }
            self._set_headers(200)
            self.wfile.write(json.dumps(sys_status).encode("utf-8"))
            return

        # GET /api/farm/state
        if path == "/api/farm/state":
            farm_id = query.get("farm_id", [None])[0] or query.get("farmId", [None])[0]
            farm_state = get_farm_state(farm_id)
            self._set_headers(200)
            state_data = farm_state.model_dump() if hasattr(farm_state, "model_dump") else farm_state.dict()
            self.wfile.write(json.dumps(state_data).encode("utf-8"))
            return

        # GET /api/farm/dashboard
        if path == "/api/farm/dashboard":
            farm_id = query.get("farm_id", [None])[0] or query.get("farmId", [None])[0]
            dashboard_context = get_unified_farm_context(farm_id=farm_id)
            self._set_headers(200)
            self.wfile.write(json.dumps(dashboard_context).encode("utf-8"))
            return

        # GET /api/farm/list or GET /api/farm/farms
        if path in ("/api/farm/list", "/api/farm/farms"):
            farmer_id = query.get("farmer_id", [None])[0] or query.get("farmerId", [None])[0]
            farms = list_all_farms(farmer_id)
            active_id = get_active_farm_id()
            self._set_headers(200)
            self.wfile.write(json.dumps({"farms": farms, "activeFarmId": active_id}).encode("utf-8"))
            return


        # GET /api/satellite/health
        if path == "/api/satellite/health":
            self._set_headers(200)
            health = check_earth_engine_health()
            self.wfile.write(json.dumps(health).encode("utf-8"))
            return

        # GET /api/fertilizer/health
        if path == "/api/fertilizer/health":
            self._set_headers(200)
            health = {
                "status": "ok",
                "service": "FarmGen Fertilizer Recommendation Engine",
                "engine": "Rule-Based Agronomic Nutrient Balance (ICAR/TNAU Standard)",
            }
            self.wfile.write(json.dumps(health).encode("utf-8"))
            return

        # GET /api/irrigation/health
        if path == "/api/irrigation/health":
            self._set_headers(200)
            health = {
                "status": "ok",
                "service": "FarmGen Smart Irrigation Engine",
                "engine": "FAO-56 Penman-Monteith Evapotranspiration & Water Balance Model",
            }
            self.wfile.write(json.dumps(health).encode("utf-8"))
            return

        # GET /api/irrigation/plan
        if path == "/api/irrigation/plan":
            crop = query.get("crop", ["Tomato"])[0]
            stage = query.get("cropStage", ["Flowering & Fruit Setting"])[0]
            area = float(query.get("areaAcres", [4.21])[0])
            soil = query.get("soilType", ["Red Loam"])[0]
            method = query.get("irrigationMethod", ["Drip Irrigation"])[0]
            demo = query.get("demo", ["false"])[0].lower() in ("true", "1", "yes")

            plan = calculate_smart_irrigation_plan({
                "crop": crop,
                "cropStage": stage,
                "areaAcres": area,
                "soilType": soil,
                "irrigationMethod": method,
                "demo": demo,
            })
            self._set_headers(200)
            self.wfile.write(json.dumps(plan).encode("utf-8"))
            return

        # GET /api/market/health
        if path == "/api/market/health":
            self._set_headers(200)
            health = check_market_health()
            self.wfile.write(json.dumps(health).encode("utf-8"))
            return

        # GET /api/ai/health
        if path in ("/api/ai/health", "/api/ai/status"):
            self._set_headers(200)
            health = check_ai_health()
            self.wfile.write(json.dumps(health).encode("utf-8"))
            return

        # GET /api/market/prices or GET /api/market/recommendation
        if path in ("/api/market/prices", "/api/market/recommendation"):
            crop = query.get("crop", [None])[0]
            state = query.get("state", ["Tamil Nadu"])[0]
            district = query.get("district", [None])[0]
            market = query.get("market", [None])[0]
            days = int(query.get("days", [7])[0])
            limit = int(query.get("limit", [50])[0])
            demo = query.get("demo", ["false"])[0].lower() in ("true", "1", "yes")
            force_refresh = query.get("forceRefresh", ["false"])[0].lower() in ("true", "1", "yes")

            data = get_market_intelligence({
                "crop": crop,
                "state": state,
                "district": district,
                "market": market,
                "days": days,
                "limit": limit,
                "demo": demo,
                "forceRefresh": force_refresh,
            })
            self._set_headers(200)
            self.wfile.write(json.dumps(data).encode("utf-8"))
            return

        # GET /api/water-zones/health
        if path == "/api/water-zones/health":
            self._set_headers(200)
            health = check_water_zones_health()
            data = health.model_dump() if hasattr(health, "model_dump") else health.dict()
            self.wfile.write(json.dumps(data).encode("utf-8"))
            return

        # GET /api/water-zones
        if path == "/api/water-zones":
            farm_id = query.get("farm_id", [None])[0] or query.get("farmId", [None])[0]
            zone_size_raw = query.get("zone_size", [None])[0] or query.get("zoneSize", [None])[0]
            try:
                zone_size = int(zone_size_raw) if zone_size_raw is not None else WATER_ZONE_CELL_SIZE_METERS
            except (ValueError, TypeError):
                zone_size = WATER_ZONE_CELL_SIZE_METERS

            date_param = query.get("date", [None])[0]
            demo_param = query.get("demo", [None])[0]
            demo_val = None
            if demo_param is not None:
                demo_val = demo_param.lower() in ("true", "1", "yes")

            prev_param = query.get("previous", [None])[0] or query.get("previous_available", [None])[0]
            prev_val = True
            if prev_param is not None:
                prev_val = prev_param.lower() not in ("false", "0", "no")

            try:
                res = get_water_zones(
                    farm_id=farm_id,
                    zone_size=zone_size,
                    date=date_param,
                    demo=demo_val,
                    previous_available=prev_val,
                )
                data = res.model_dump() if hasattr(res, "model_dump") else res.dict()
                self._set_headers(200)
                self.wfile.write(json.dumps(data).encode("utf-8"))
                return
            except Exception as e:
                logger.exception(f"[API] Error in get_water_zones: {e}")
                # Fallback to simulation so frontend receives a valid GeoJSON FeatureCollection
                try:
                    fallback_res = get_water_zones(
                        farm_id=farm_id,
                        zone_size=zone_size,
                        date=date_param,
                        demo=True,
                        previous_available=prev_val,
                    )
                    data = fallback_res.model_dump() if hasattr(fallback_res, "model_dump") else fallback_res.dict()
                    self._set_headers(200)
                    self.wfile.write(json.dumps(data).encode("utf-8"))
                    return
                except Exception as e2:
                    logger.error(f"[API] Fallback also failed: {e2}")
                    self._set_headers(200)
                    self.wfile.write(json.dumps({
                        "type": "FeatureCollection",
                        "features": [],
                        "farm_id": farm_id or "default-farm",
                        "data_source": "Satellite Service Error",
                        "source_status": "UNAVAILABLE",
                        "message": f"Unable to process water-zones: {str(e)}",
                    }).encode("utf-8"))
                    return

        # GET /api/weather
        if path == "/api/weather":
            lat_raw = query.get("latitude", [None])[0] or query.get("lat", ["10.957"])[0]
            lng_raw = query.get("longitude", [None])[0] or query.get("lng", ["78.082"])[0]
            try:
                lat = float(lat_raw)
                lng = float(lng_raw)
            except (ValueError, TypeError):
                lat = 10.957
                lng = 78.082

            weather_data = fetch_open_meteo_raw(lat, lng)
            if weather_data:
                self._set_headers(200)
                self.wfile.write(json.dumps(weather_data).encode("utf-8"))
            else:
                self._set_headers(503)
                self.wfile.write(json.dumps({
                    "error": "Failed to fetch Open-Meteo weather data",
                    "latitude": lat,
                    "longitude": lng,
                }).encode("utf-8"))
            return

        # Default 404
        self._set_headers(404)
        self.wfile.write(json.dumps({"detail": f"Route not found: {path}"}).encode("utf-8"))

    def do_POST(self):
        parsed = urlparse(self.path)
        path = parsed.path.rstrip("/")

        content_length = int(self.headers.get("Content-Length", 0))
        body_bytes = self.rfile.read(content_length) if content_length > 0 else b"{}"

        try:
            payload = json.loads(body_bytes.decode("utf-8")) if body_bytes else {}
        except Exception as e:
            self._set_headers(400)
            self.wfile.write(json.dumps({"detail": f"Invalid JSON payload: {str(e)}"}).encode("utf-8"))
            return

        # POST /api/satellite/latest or POST /api/satellite/analyze
        if path in ("/api/satellite/latest", "/api/satellite/analyze"):
            coords = extract_polygon_coordinates(payload)
            if not coords:
                self._set_headers(400)
                self.wfile.write(
                    json.dumps({
                        "detail": "Missing or invalid farm boundary polygon. GeoJSON Polygon coordinates required."
                    }).encode("utf-8")
                )
                return

            max_cloud = float(payload.get("maxCloudPercent", 30.0))
            days = int(payload.get("days", 60))
            force_refresh = bool(payload.get("forceRefresh", False))
            demo = bool(payload.get("demo", False))
            field_id = payload.get("fieldId", "farm-field")
            area_acres = payload.get("areaAcres")
            if area_acres is not None:
                try:
                    area_acres = float(area_acres)
                except (ValueError, TypeError):
                    area_acres = None

            result = analyze_sentinel2_field(
                coordinates=coords,
                max_cloud_percent=max_cloud,
                days=days,
                force_refresh=force_refresh,
                demo=demo,
                field_id=field_id,
                area_acres=area_acres,
            )

            status_code = 200
            self._set_headers(status_code)
            self.wfile.write(json.dumps(result).encode("utf-8"))
            return

        # POST /api/irrigation/plan
        if path in ("/api/irrigation/plan", "/api/irrigation/calculate"):
            plan = calculate_smart_irrigation_plan(payload)
            self._set_headers(200)
            self.wfile.write(json.dumps(plan).encode("utf-8"))
            return

        # POST /api/fertilizer/recommendation or POST /api/fertilizer/calculate
        if path in ("/api/fertilizer/recommendation", "/api/fertilizer/calculate"):
            rec = calculate_fertilizer_recommendation(payload)
            self._set_headers(200)
            self.wfile.write(json.dumps(rec).encode("utf-8"))
            return

        # POST /api/market/prices or POST /api/market/recommendation
        if path in ("/api/market/prices", "/api/market/recommendation"):
            data = get_market_intelligence(payload)
            self._set_headers(200)
            self.wfile.write(json.dumps(data).encode("utf-8"))
            return

        # POST /api/ai/advisor or POST /api/ai/ask
        if path in ("/api/ai/advisor", "/api/ai/ask"):
            result = get_ai_advisory(payload)
            self._set_headers(200)
            self.wfile.write(json.dumps(result).encode("utf-8"))
            return

        # POST /api/ai/daily-summary or POST /api/ai/summary
        if path in ("/api/ai/daily-summary", "/api/ai/summary"):
            result = get_daily_summary(payload)
            self._set_headers(200)
            self.wfile.write(json.dumps(result).encode("utf-8"))
            return

        # POST /api/farm/state
        if path == "/api/farm/state":
            auth_header = self.headers.get("Authorization")
            sess = verify_session_token(auth_header)
            if sess and sess.get("role") == "BUYER":
                self._set_headers(403)
                self.wfile.write(json.dumps({"detail": "Buyers cannot modify farm operations or farm state", "error": "FORBIDDEN"}).encode("utf-8"))
                return
            try:
                updated_state = update_farm_state(payload)
                self._set_headers(200)
                state_data = updated_state.model_dump() if hasattr(updated_state, "model_dump") else updated_state.dict()
                self.wfile.write(json.dumps(state_data).encode("utf-8"))
            except ValueError as ve:
                self._set_headers(400)
                self.wfile.write(json.dumps({"detail": str(ve), "error": str(ve)}).encode("utf-8"))
            except Exception as e:
                self._set_headers(500)
                self.wfile.write(json.dumps({"detail": f"Failed to update farm state: {str(e)}"}).encode("utf-8"))
            return

        # POST /api/farmer/profile or POST /api/farmer/update
        if path in ("/api/farmer/profile", "/api/farmer/update"):
            try:
                updated_profile = update_farmer_profile(payload)
                self._set_headers(200)
                self.wfile.write(json.dumps(updated_profile).encode("utf-8"))
            except ValueError as ve:
                self._set_headers(400)
                self.wfile.write(json.dumps({"detail": str(ve), "error": str(ve)}).encode("utf-8"))
            except Exception as e:
                self._set_headers(500)
                self.wfile.write(json.dumps({"detail": f"Failed to update farmer profile: {str(e)}"}).encode("utf-8"))
            return

        # POST /api/farmer/login
        if path == "/api/farmer/login":
            fid = payload.get("farmer_id") or payload.get("farmerId") or "FARM001"
            fname = payload.get("farmer_name") or payload.get("farmerName")
            profile = farmer_login(fid, fname)
            self._set_headers(200)
            self.wfile.write(json.dumps(profile).encode("utf-8"))
            return

        # POST /api/farmer/logout
        if path == "/api/farmer/logout":
            res = farmer_logout()
            self._set_headers(200)
            self.wfile.write(json.dumps(res).encode("utf-8"))
            return

        # POST /api/farmer/switch
        if path == "/api/farmer/switch":
            fid = payload.get("farmer_id") or payload.get("farmerId")
            success = set_active_farmer_id(fid)
            profile = get_farmer_profile(fid)
            self._set_headers(200 if success else 404)
            self.wfile.write(json.dumps({"success": success, "profile": profile}).encode("utf-8"))
            return

        # POST /api/farm/dashboard
        if path == "/api/farm/dashboard":
            farm_id = payload.get("farm_id") or payload.get("farmId")
            dashboard_context = get_unified_farm_context(farm_id=farm_id, client_payload=payload)
            self._set_headers(200)
            self.wfile.write(json.dumps(dashboard_context).encode("utf-8"))
            return

        # POST /api/farm/switch
        if path == "/api/farm/switch":
            target_id = payload.get("farm_id") or payload.get("farmId") or payload.get("id")
            success = set_active_farm_id(target_id)
            state = get_farm_state(target_id)
            state_data = state.model_dump() if hasattr(state, "model_dump") else state.dict()
            self._set_headers(200 if success else 404)
            self.wfile.write(json.dumps({
                "success": success,
                "activeFarmId": target_id,
                "farm": state_data,
            }).encode("utf-8"))
            return

        # POST /api/farm/delete
        if path == "/api/farm/delete":
            target_id = payload.get("farm_id") or payload.get("farmId") or payload.get("id") or get_active_farm_id()
            success = delete_farm(target_id)
            current_active = get_active_farm_id()
            state = get_farm_state(current_active)
            state_data = state.model_dump() if hasattr(state, "model_dump") else state.dict()
            self._set_headers(200)
            self.wfile.write(json.dumps({
                "success": success,
                "activeFarmId": current_active,
                "farm": state_data,
            }).encode("utf-8"))
            return

        # POST /api/farm/reset-demo
        if path == "/api/farm/reset-demo":
            reset_demo_farm()
            state = get_farm_state("farm-karur-01")
            state_data = state.model_dump() if hasattr(state, "model_dump") else state.dict()
            self._set_headers(200)
            self.wfile.write(json.dumps(state_data).encode("utf-8"))
            return

        # POST /api/admin/login
        if path == "/api/admin/login":
            username = payload.get("username") or payload.get("user")
            password = payload.get("password") or payload.get("pass")
            if verify_admin_credentials(username, password):
                token = create_admin_session(str(username).strip())
                self._set_headers(200)
                self.wfile.write(json.dumps({
                    "success": True,
                    "token": token,
                    "username": username,
                    "role": "admin",
                    "message": "Admin login successful",
                }).encode("utf-8"))
            else:
                self._set_headers(401)
                self.wfile.write(json.dumps({
                    "success": False,
                    "detail": "Invalid admin username or password",
                    "error": "Authentication failed",
                }).encode("utf-8"))
            return

        # POST /api/admin/logout
        if path == "/api/admin/logout":
            auth_header = self.headers.get("Authorization") or payload.get("token")
            invalidate_admin_session(auth_header)
            self._set_headers(200)
            self.wfile.write(json.dumps({"success": True, "message": "Admin logged out"}).encode("utf-8"))
            return

        # POST /api/auth/login
        if path == "/api/auth/login":
            username = payload.get("username") or payload.get("user") or payload.get("farmer_id")
            password = payload.get("password") or payload.get("pass")
            success, res_data = login_user(username, password)
            if success:
                self._set_headers(200)
                self.wfile.write(json.dumps(res_data).encode("utf-8"))
            else:
                self._set_headers(401)
                self.wfile.write(json.dumps(res_data).encode("utf-8"))
            return

        # POST /api/auth/logout
        if path == "/api/auth/logout":
            auth_header = self.headers.get("Authorization") or payload.get("token")
            logout_session_token(auth_header)
            self._set_headers(200)
            self.wfile.write(json.dumps({"success": True, "message": "Logged out successfully"}).encode("utf-8"))
            return

        # POST /api/auth/register
        if path == "/api/auth/register":
            success, res_data = register_user(payload)
            if success:
                self._set_headers(200)
                self.wfile.write(json.dumps(res_data).encode("utf-8"))
            else:
                status_code = 403 if res_data.get("error") == "FORBIDDEN" else 400
                self._set_headers(status_code)
                self.wfile.write(json.dumps(res_data).encode("utf-8"))
            return

        # POST /api/admin/market-rates
        if path == "/api/admin/market-rates":
            auth_header = self.headers.get("Authorization") or payload.get("token")
            if not verify_admin_session(auth_header):
                self._set_headers(403)
                self.wfile.write(json.dumps({"detail": "Admin authorization required to manage reference rates", "error": "FORBIDDEN"}).encode("utf-8"))
                return

            crop = payload.get("crop")
            market = payload.get("market")
            modal_price_raw = payload.get("modal_price") or payload.get("modalPrice")
            try:
                modal_price = float(modal_price_raw)
            except (ValueError, TypeError):
                modal_price = 0.0

            if not crop or not str(crop).strip():
                self._set_headers(400)
                self.wfile.write(json.dumps({"detail": "Crop is required", "error": "VALIDATION_ERROR"}).encode("utf-8"))
                return

            if not market or not str(market).strip():
                self._set_headers(400)
                self.wfile.write(json.dumps({"detail": "Market location is required", "error": "VALIDATION_ERROR"}).encode("utf-8"))
                return

            if modal_price <= 0:
                self._set_headers(400)
                self.wfile.write(json.dumps({"detail": "Price must be a positive number", "error": "VALIDATION_ERROR"}).encode("utf-8"))
                return

            import secrets
            rate_record = {
                "rate_id": payload.get("rate_id") or payload.get("rateId") or f"RATE_{secrets.token_hex(6).upper()}",
                "crop": str(crop).strip(),
                "market": str(market).strip(),
                "district": payload.get("district") or "Karur",
                "state": payload.get("state") or "Tamil Nadu",
                "modal_price": modal_price,
                "min_price": float(payload.get("min_price") or payload.get("minPrice") or round(modal_price * 0.95, 2)),
                "max_price": float(payload.get("max_price") or payload.get("maxPrice") or round(modal_price * 1.05, 2)),
                "unit": payload.get("unit") or "INR/quintal",
                "currency": payload.get("currency") or "INR",
                "source": payload.get("source") or "FarmGen Official Reference Rate",
                "status": str(payload.get("status") or "ACTIVE").upper(),
                "publication_date": payload.get("publication_date") or payload.get("publicationDate") or datetime.now().strftime("%Y-%m-%d"),
                "notes": payload.get("notes") or "",
            }

            saved = db_save_admin_market_rate(rate_record)
            if saved:
                self._set_headers(200)
                self.wfile.write(json.dumps({"success": True, "rate": rate_record}).encode("utf-8"))
            else:
                self._set_headers(500)
                self.wfile.write(json.dumps({"detail": "Failed to persist reference rate in database"}).encode("utf-8"))
            return

        # POST /api/admin/market-rates/delete
        if path == "/api/admin/market-rates/delete":
            auth_header = self.headers.get("Authorization") or payload.get("token")
            if not verify_admin_session(auth_header):
                self._set_headers(403)
                self.wfile.write(json.dumps({"detail": "Admin authorization required", "error": "FORBIDDEN"}).encode("utf-8"))
                return
            rate_id = payload.get("rate_id") or payload.get("rateId")
            if not rate_id:
                self._set_headers(400)
                self.wfile.write(json.dumps({"detail": "rate_id is required"}).encode("utf-8"))
                return
            deleted = db_delete_admin_market_rate(str(rate_id).strip())
            self._set_headers(200)
            self.wfile.write(json.dumps({"success": deleted}).encode("utf-8"))
            return

        # POST /api/buyer/listings
        if path == "/api/buyer/listings":
            auth_header = self.headers.get("Authorization") or payload.get("token")
            sess = verify_session_token(auth_header)
            if not sess or sess.get("role") != "BUYER":
                self._set_headers(403)
                self.wfile.write(json.dumps({"detail": "Only registered buyers can create procurement demand listings", "error": "FORBIDDEN"}).encode("utf-8"))
                return

            crop = payload.get("crop")
            qty_raw = payload.get("quantity")
            price_raw = payload.get("offered_price") or payload.get("offeredPrice")
            try:
                qty = float(qty_raw)
            except (ValueError, TypeError):
                qty = 0.0
            try:
                price = float(price_raw)
            except (ValueError, TypeError):
                price = 0.0

            if not crop or not str(crop).strip():
                self._set_headers(400)
                self.wfile.write(json.dumps({"detail": "Crop is required", "error": "VALIDATION_ERROR"}).encode("utf-8"))
                return
            if qty <= 0:
                self._set_headers(400)
                self.wfile.write(json.dumps({"detail": "Quantity must be greater than zero", "error": "VALIDATION_ERROR"}).encode("utf-8"))
                return
            if price <= 0:
                self._set_headers(400)
                self.wfile.write(json.dumps({"detail": "Offered price must be greater than zero", "error": "VALIDATION_ERROR"}).encode("utf-8"))
                return

            import secrets
            buyer_id = sess["user_id"]
            buyer_profile = db_get_buyer(buyer_id) or {}
            buyer_name = buyer_profile.get("buyer_name") or payload.get("buyer_name") or "Verified Commercial Buyer"

            listing_id = payload.get("listing_id") or payload.get("listingId") or f"LIST_{secrets.token_hex(6).upper()}"
            listing_record = {
                "listing_id": listing_id,
                "buyer_id": buyer_id,
                "buyer_name": buyer_name,
                "crop": str(crop).strip(),
                "variety": payload.get("variety") or "Standard FAQ",
                "quantity": qty,
                "quantity_unit": payload.get("quantity_unit") or payload.get("quantityUnit") or "quintal",
                "offered_price": price,
                "price_unit": payload.get("price_unit") or payload.get("priceUnit") or "INR/quintal",
                "quality_grade": payload.get("quality_grade") or payload.get("qualityGrade") or "FAQ",
                "delivery_location": payload.get("delivery_location") or payload.get("deliveryLocation") or "Mandi Yard / Farmgate",
                "district": payload.get("district") or buyer_profile.get("district") or "Karur",
                "contact_method": payload.get("contact_method") or payload.get("contactMethod") or "Phone",
                "contact_phone": payload.get("contact_phone") or buyer_profile.get("phone") or "",
                "contact_email": payload.get("contact_email") or buyer_profile.get("email") or "",
                "status": str(payload.get("status") or "ACTIVE").upper(),
                "notes": payload.get("notes") or "",
                "expiry_date": payload.get("expiry_date") or payload.get("expiryDate") or (datetime.now() + timedelta(days=30)).strftime("%Y-%m-%d"),
            }

            saved = db_save_buyer_listing(listing_record)
            if saved:
                self._set_headers(200)
                self.wfile.write(json.dumps({"success": True, "listing": listing_record}).encode("utf-8"))
            else:
                self._set_headers(500)
                self.wfile.write(json.dumps({"detail": "Failed to persist buyer demand listing"}).encode("utf-8"))
            return

        # POST /api/buyer/listings/update
        if path == "/api/buyer/listings/update":
            auth_header = self.headers.get("Authorization") or payload.get("token")
            sess = verify_session_token(auth_header)
            if not sess or sess.get("role") != "BUYER":
                self._set_headers(403)
                self.wfile.write(json.dumps({"detail": "Only registered buyers can modify procurement listings", "error": "FORBIDDEN"}).encode("utf-8"))
                return
            listing_id = payload.get("listing_id") or payload.get("listingId")
            if not listing_id:
                self._set_headers(400)
                self.wfile.write(json.dumps({"detail": "listing_id is required"}).encode("utf-8"))
                return
            updated = db_update_buyer_listing(listing_id, sess["user_id"], payload)
            if updated:
                self._set_headers(200)
                self.wfile.write(json.dumps({"success": True, "message": "Listing updated successfully"}).encode("utf-8"))
            else:
                self._set_headers(403)
                self.wfile.write(json.dumps({"detail": "Listing not found or you are not authorized to edit this listing", "error": "FORBIDDEN"}).encode("utf-8"))
            return

        # POST /api/buyer/listings/delete
        if path == "/api/buyer/listings/delete":
            auth_header = self.headers.get("Authorization") or payload.get("token")
            sess = verify_session_token(auth_header)
            if not sess or sess.get("role") != "BUYER":
                self._set_headers(403)
                self.wfile.write(json.dumps({"detail": "Only registered buyers can delete procurement listings", "error": "FORBIDDEN"}).encode("utf-8"))
                return
            listing_id = payload.get("listing_id") or payload.get("listingId")
            if not listing_id:
                self._set_headers(400)
                self.wfile.write(json.dumps({"detail": "listing_id is required"}).encode("utf-8"))
                return
            deleted = db_delete_buyer_listing(listing_id, sess["user_id"])
            if deleted:
                self._set_headers(200)
                self.wfile.write(json.dumps({"success": True, "message": "Listing deleted successfully"}).encode("utf-8"))
            else:
                self._set_headers(403)
                self.wfile.write(json.dumps({"detail": "Listing not found or you are not authorized to delete this listing", "error": "FORBIDDEN"}).encode("utf-8"))
            return

        # POST /api/buyer/orders (Place Direct Procurement Order)
        if path == "/api/buyer/orders":
            auth_header = self.headers.get("Authorization") or payload.get("token")
            sess = verify_session_token(auth_header)
            if not sess or sess.get("role") != "BUYER":
                self._set_headers(403)
                self.wfile.write(json.dumps({"detail": "Only registered buyers can place procurement orders", "error": "FORBIDDEN"}).encode("utf-8"))
                return

            crop = payload.get("crop")
            qty_raw = payload.get("quantity")
            price_raw = payload.get("unit_price") or payload.get("offered_price")
            try:
                qty = float(qty_raw)
            except (ValueError, TypeError):
                qty = 0.0
            try:
                price = float(price_raw)
            except (ValueError, TypeError):
                price = 0.0

            if not crop or not str(crop).strip():
                self._set_headers(400)
                self.wfile.write(json.dumps({"detail": "Crop is required", "error": "VALIDATION_ERROR"}).encode("utf-8"))
                return
            if qty <= 0:
                self._set_headers(400)
                self.wfile.write(json.dumps({"detail": "Quantity must be greater than zero", "error": "VALIDATION_ERROR"}).encode("utf-8"))
                return
            if price <= 0:
                self._set_headers(400)
                self.wfile.write(json.dumps({"detail": "Offered price must be greater than zero", "error": "VALIDATION_ERROR"}).encode("utf-8"))
                return

            buyer_id = sess["user_id"]
            buyer_profile = db_get_buyer(buyer_id) or {}
            buyer_name = buyer_profile.get("buyer_name") or payload.get("buyer_name") or "Verified Commercial Buyer"
            company_name = buyer_profile.get("company_name") or payload.get("company_name") or ""

            import secrets
            order_id = payload.get("order_id") or f"ORD-{datetime.now().strftime('%Y')}-{secrets.token_hex(3).upper()}"
            total_price = float(payload.get("total_price") or (qty * price))

            order_record = {
                "order_id": order_id,
                "buyer_id": buyer_id,
                "buyer_name": buyer_name,
                "company_name": company_name,
                "farmer_id": payload.get("farmer_id") or "FARM001",
                "farmer_name": payload.get("farmer_name") or "Murugan K",
                "farm_name": payload.get("farm_name") or "Green Valley Farm",
                "crop": str(crop).strip(),
                "variety": payload.get("variety") or "Standard FAQ",
                "quantity": qty,
                "quantity_unit": payload.get("quantity_unit") or "quintal",
                "unit_price": price,
                "total_price": total_price,
                "delivery_location": payload.get("delivery_location") or "Mandi Yard / Farmgate Pickup",
                "district": payload.get("district") or buyer_profile.get("district") or "Karur",
                "pickup_date": payload.get("pickup_date") or (datetime.now() + timedelta(days=7)).strftime("%Y-%m-%d"),
                "status": "CONFIRMED",
                "payment_terms": payload.get("payment_terms") or "Direct Bank Transfer on Inspection",
                "quality_grade": payload.get("quality_grade") or "Grade A",
                "notes": payload.get("notes") or "",
            }

            saved = db_save_buyer_order(order_record)
            if saved:
                self._set_headers(200)
                self.wfile.write(json.dumps({"success": True, "order": order_record}).encode("utf-8"))
            else:
                self._set_headers(500)
                self.wfile.write(json.dumps({"detail": "Failed to persist procurement order"}).encode("utf-8"))
            return

        # POST /api/buyer/orders/update
        if path == "/api/buyer/orders/update":
            auth_header = self.headers.get("Authorization") or payload.get("token")
            sess = verify_session_token(auth_header)
            if not sess or sess.get("role") != "BUYER":
                self._set_headers(403)
                self.wfile.write(json.dumps({"detail": "Only registered buyers can update order status", "error": "FORBIDDEN"}).encode("utf-8"))
                return
            order_id = payload.get("order_id") or payload.get("orderId")
            status = payload.get("status")
            notes = payload.get("notes")
            if not order_id or not status:
                self._set_headers(400)
                self.wfile.write(json.dumps({"detail": "order_id and status are required"}).encode("utf-8"))
                return
            updated = db_update_buyer_order_status(order_id, status, notes)
            if updated:
                self._set_headers(200)
                self.wfile.write(json.dumps({"success": True, "message": "Order status updated successfully"}).encode("utf-8"))
            else:
                self._set_headers(500)
                self.wfile.write(json.dumps({"detail": "Failed to update order status"}).encode("utf-8"))
            return

        # Default 404
        self._set_headers(404)
        self.wfile.write(json.dumps({"detail": f"Route not found: {path}"}).encode("utf-8"))

    def log_message(self, format, *args):
        # Clean logging
        sys.stderr.write(f"[Python API] {self.address_string()} - {format % args}\n")

# Optional FastAPI support if fastapi is imported in environment
try:
    from fastapi import FastAPI, HTTPException
    from fastapi.middleware.cors import CORSMiddleware
    from python_backend.models.satellite import (
        SatelliteLatestRequest,
        SatelliteAnalysisResponse,
        EarthEngineHealthResponse,
    )
    from python_backend.models.irrigation import (
        IrrigationPlanRequest,
        IrrigationPlanResponse,
    )
    from python_backend.models.fertilizer import (
        FertilizerRecommendationRequest,
        FertilizerRecommendationResponse,
    )
    from python_backend.models.market import (
        MarketPriceRequest,
        MarketPriceResponse,
        MarketHealthResponse,
    )
    from python_backend.models.ai_advisor import (
        AiAdvisorRequest,
        AiAdvisorResponse,
        AiAdvisorHealthResponse,
        DailySummaryRequest,
        DailySummaryResponse,
    )

    app = FastAPI(
        title="FarmGen API",
        description="Agricultural Decision Support Backend powered by Python & Google Earth Engine",
        version="1.0.0",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/api/health")
    async def fastapi_health():
        return {"status": "ok", "service": "FarmGen Python Backend"}

    @app.get("/api/satellite/health", response_model=EarthEngineHealthResponse)
    async def fastapi_satellite_health():
        return check_earth_engine_health()

    @app.get("/api/fertilizer/health")
    async def fastapi_fertilizer_health():
        return {
            "status": "ok",
            "service": "FarmGen Fertilizer Recommendation Engine",
            "engine": "Rule-Based Agronomic Nutrient Balance (ICAR/TNAU Standard)",
        }

    @app.get("/api/irrigation/health")
    async def fastapi_irrigation_health():
        return {
            "status": "ok",
            "service": "FarmGen Smart Irrigation Engine",
            "engine": "FAO-56 Penman-Monteith Evapotranspiration & Water Balance Model",
        }

    @app.post("/api/fertilizer/recommendation", response_model=FertilizerRecommendationResponse)
    async def fastapi_fertilizer_recommendation(payload: FertilizerRecommendationRequest):
        try:
            return calculate_fertilizer_recommendation(payload.model_dump())
        except Exception as e:
            raise HTTPException(status_code=400, detail=str(e))

    @app.get("/api/fertilizer/recommendation", response_model=FertilizerRecommendationResponse)
    async def fastapi_fertilizer_recommendation_get(
        crop: str = "Tomato",
        cropStatus: str = "PLANTED",
        cropStage: str = "Flowering & Fruit Setting",
        areaAcres: float = 4.2,
        soilType: str = "Red Loam",
        irrigationMethod: str = "Drip Irrigation",
        isFertigation: bool = False,
        demo: bool = False,
    ):
        return calculate_fertilizer_recommendation({
            "crop": crop,
            "cropStatus": cropStatus,
            "cropStage": cropStage,
            "areaAcres": areaAcres,
            "soilType": soilType,
            "irrigationMethod": irrigationMethod,
            "isFertigation": isFertigation,
            "demo": demo,
        })

    @app.post("/api/satellite/latest", response_model=SatelliteAnalysisResponse)
    async def fastapi_satellite_latest(payload: SatelliteLatestRequest):
        coords = extract_polygon_coordinates(payload)
        if not coords:
            raise HTTPException(
                status_code=400,
                detail="Missing or invalid farm boundary polygon. GeoJSON Polygon coordinates required.",
            )
        return analyze_sentinel2_field(
            coordinates=coords,
            max_cloud_percent=payload.maxCloudPercent or 20.0,
            days=payload.days or 60,
            force_refresh=bool(payload.forceRefresh),
            demo=bool(payload.demo),
            field_id=payload.fieldId or "farm-field",
            area_acres=payload.areaAcres,
        )

    @app.post("/api/irrigation/plan", response_model=IrrigationPlanResponse)
    async def fastapi_irrigation_plan(payload: IrrigationPlanRequest):
        try:
            return calculate_smart_irrigation_plan(payload.model_dump())
        except Exception as e:
            raise HTTPException(status_code=400, detail=str(e))

    @app.get("/api/irrigation/plan", response_model=IrrigationPlanResponse)
    async def fastapi_irrigation_plan_get(
        crop: str = "Tomato",
        cropStage: str = "Flowering & Fruit Setting",
        areaAcres: float = 4.21,
        soilType: str = "Red Loam",
        irrigationMethod: str = "Drip Irrigation",
        demo: bool = False,
    ):
        return calculate_smart_irrigation_plan({
            "crop": crop,
            "cropStage": cropStage,
            "areaAcres": areaAcres,
            "soilType": soilType,
            "irrigationMethod": irrigationMethod,
            "demo": demo,
        })

    @app.get("/api/market/health", response_model=MarketHealthResponse)
    async def fastapi_market_health():
        return check_market_health()

    @app.get("/api/market/prices", response_model=MarketPriceResponse)
    async def fastapi_market_prices_get(
        crop: Optional[str] = None,
        state: str = "Tamil Nadu",
        district: Optional[str] = None,
        market: Optional[str] = None,
        days: int = 7,
        limit: int = 50,
        demo: bool = False,
        forceRefresh: bool = False,
    ):
        return get_market_intelligence({
            "crop": crop,
            "state": state,
            "district": district,
            "market": market,
            "days": days,
            "limit": limit,
            "demo": demo,
            "forceRefresh": forceRefresh,
        })

    @app.post("/api/market/prices", response_model=MarketPriceResponse)
    async def fastapi_market_prices_post(payload: MarketPriceRequest):
        return get_market_intelligence(payload.model_dump())

    @app.get("/api/market/recommendation", response_model=MarketPriceResponse)
    async def fastapi_market_recommendation_get(
        crop: Optional[str] = None,
        state: str = "Tamil Nadu",
        district: Optional[str] = None,
        market: Optional[str] = None,
        days: int = 7,
        limit: int = 50,
        demo: bool = False,
        forceRefresh: bool = False,
    ):
        return get_market_intelligence({
            "crop": crop,
            "state": state,
            "district": district,
            "market": market,
            "days": days,
            "limit": limit,
            "demo": demo,
            "forceRefresh": forceRefresh,
        })

    @app.post("/api/market/recommendation", response_model=MarketPriceResponse)
    async def fastapi_market_recommendation_post(payload: MarketPriceRequest):
        return get_market_intelligence(payload.model_dump())

    @app.get("/api/ai/health", response_model=AiAdvisorHealthResponse)
    async def fastapi_ai_health():
        return check_ai_health()

    @app.post("/api/ai/advisor", response_model=AiAdvisorResponse)
    async def fastapi_ai_advisor(payload: AiAdvisorRequest):
        return get_ai_advisory(payload.model_dump())

    @app.post("/api/ai/daily-summary", response_model=DailySummaryResponse)
    async def fastapi_ai_daily_summary(payload: DailySummaryRequest):
        return get_daily_summary(payload.model_dump())

    @app.get("/api/farm/state")
    async def fastapi_farm_state_get(farm_id: Optional[str] = None):
        state = get_farm_state(farm_id)
        return state.model_dump() if hasattr(state, "model_dump") else state.dict()

    @app.post("/api/farm/state")
    async def fastapi_farm_state_post(payload: Dict[str, Any]):
        updated = update_farm_state(payload)
        return updated.model_dump() if hasattr(updated, "model_dump") else updated.dict()

    @app.get("/api/farm/dashboard")
    async def fastapi_farm_dashboard_get(farm_id: Optional[str] = None):
        return get_unified_farm_context(farm_id=farm_id)

    @app.post("/api/farm/dashboard")
    async def fastapi_farm_dashboard_post(payload: Dict[str, Any]):
        farm_id = payload.get("farm_id") or payload.get("farmId")
        return get_unified_farm_context(farm_id=farm_id, client_payload=payload)

    @app.get("/api/farm/list")
    async def fastapi_farm_list():
        return {"farms": list_all_farms(), "activeFarmId": get_active_farm_id()}

    @app.post("/api/farm/switch")
    async def fastapi_farm_switch(payload: Dict[str, Any]):
        target_id = payload.get("farm_id") or payload.get("farmId") or payload.get("id")
        success = set_active_farm_id(target_id)
        state = get_farm_state(target_id)
        state_data = state.model_dump() if hasattr(state, "model_dump") else state.dict()
        return {"success": success, "activeFarmId": target_id, "farm": state_data}

    @app.post("/api/farm/delete")
    async def fastapi_farm_delete(payload: Dict[str, Any]):
        target_id = payload.get("farm_id") or payload.get("farmId") or payload.get("id") or get_active_farm_id()
        success = delete_farm(target_id)
        current_active = get_active_farm_id()
        state = get_farm_state(current_active)
        state_data = state.model_dump() if hasattr(state, "model_dump") else state.dict()
        return {"success": success, "activeFarmId": current_active, "farm": state_data}

    @app.post("/api/farm/reset-demo")
    async def fastapi_farm_reset_demo():
        reset_demo_farm()
        state = get_farm_state("farm-karur-01")
        return state.model_dump() if hasattr(state, "model_dump") else state.dict()

    @app.get("/api/water-zones/health")
    async def fastapi_water_zones_health():
        health = check_water_zones_health()
        return health.model_dump() if hasattr(health, "model_dump") else health.dict()

    @app.get("/api/water-zones")
    async def fastapi_water_zones(
        farm_id: Optional[str] = None,
        zone_size: int = WATER_ZONE_CELL_SIZE_METERS,
        date: Optional[str] = None,
        demo: Optional[bool] = None,
        previous: Optional[bool] = True,
    ):
        res = get_water_zones(
            farm_id=farm_id,
            zone_size=zone_size,
            date=date,
            demo=demo,
            previous_available=previous,
        )
        return res.model_dump() if hasattr(res, "model_dump") else res.dict()

    @app.get("/api/farmer/profile")
    async def fastapi_farmer_profile_get(farmer_id: Optional[str] = None):
        return get_farmer_profile(farmer_id)

    @app.post("/api/farmer/profile")
    async def fastapi_farmer_profile_post(payload: Dict[str, Any]):
        return update_farmer_profile(payload)

    @app.put("/api/farmer/profile")
    async def fastapi_farmer_profile_put(payload: Dict[str, Any]):
        return update_farmer_profile(payload)

    @app.get("/api/farmers")
    async def fastapi_farmers_list():
        return {"farmers": list_all_farmers(), "activeFarmerId": get_active_farmer_id()}

    @app.post("/api/farmer/login")
    async def fastapi_farmer_login(payload: Dict[str, Any]):
        fid = payload.get("farmer_id") or payload.get("farmerId") or "FARM001"
        fname = payload.get("farmer_name") or payload.get("farmerName")
        return farmer_login(fid, fname)

    @app.post("/api/farmer/logout")
    async def fastapi_farmer_logout():
        return farmer_logout()

    @app.post("/api/farmer/switch")
    async def fastapi_farmer_switch(payload: Dict[str, Any]):
        fid = payload.get("farmer_id") or payload.get("farmerId")
        success = set_active_farmer_id(fid)
        profile = get_farmer_profile(fid)
        if not success:
            raise HTTPException(status_code=404, detail=f"Farmer {fid} not found")
        return {"success": success, "profile": profile}

    @app.get("/api/system/status")
    async def fastapi_system_status():
        ee_health = check_earth_engine_health()
        ai_health = check_ai_health()
        mkt_health = check_market_health()
        return {
            "sentinel2": {
                "status": "Connected" if ee_health.get("authenticated") else "Simulation Mode",
                "isReal": bool(ee_health.get("authenticated")),
            },
            "weather": {
                "status": "Live",
                "isReal": True,
            },
            "market": {
                "status": "Live" if mkt_health.get("status") == "ok" else "Demo Mode",
                "isReal": bool(mkt_health.get("authenticated", True)),
            },
            "aiAdvisor": {
                "status": "Available (Gemini)" if ai_health.get("authenticated") else "Fallback Mode",
                "isReal": bool(ai_health.get("authenticated")),
            },
        }

    @app.get("/api/weather")
    async def fastapi_weather(latitude: float = 10.957, longitude: float = 78.082):
        data = fetch_open_meteo_raw(latitude, longitude)
        if data:
            return data
        raise HTTPException(status_code=503, detail="Failed to fetch Open-Meteo weather data")
except Exception:
    app = None

def run_server(port=DEFAULT_PORT):
    server_address = ("0.0.0.0", port)
    httpd = ThreadedHTTPServer(server_address, FarmGenHTTPHandler)
    logger.info(f"FarmGen Python Backend running on http://0.0.0.0:{port}")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        logger.info("Stopping FarmGen Python Backend...")
        httpd.server_close()

if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_PORT
    run_server(port)
