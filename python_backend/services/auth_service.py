import os
import hmac
import secrets
import logging
from datetime import datetime, timezone, timedelta
from typing import Dict, Any, Optional, Tuple

from python_backend.database.postgres import (
    db_save_user_session,
    db_verify_user_session,
    db_delete_user_session,
    db_verify_farmer_credentials,
    db_save_admin_session,
    db_verify_admin_session,
    db_delete_admin_session,
    db_get_farmer,
    db_save_farmer,
    db_set_farmer_password,
    db_save_buyer,
    db_get_buyer,
    db_verify_buyer_credentials,
)
from python_backend.services.admin_service import (
    verify_admin_credentials,
    create_admin_session,
    get_admin_username,
)

logger = logging.getLogger("farmgen.auth")

# In-memory backup session cache
_IN_MEMORY_USER_SESSIONS: Dict[str, Dict[str, Any]] = {}


def register_user(payload: Dict[str, Any]) -> Tuple[bool, Dict[str, Any]]:
    """
    Registers a new user as either FARMER or BUYER.
    Strictly forbids self-registration as ADMIN (HTTP 403 / False).
    """
    raw_role = str(payload.get("role") or "FARMER").strip().upper()
    if raw_role == "ADMIN":
        logger.warning("[Security] Unauthorized attempt to register as ADMIN blocked.")
        return False, {"detail": "Admin accounts cannot be self-registered.", "error": "FORBIDDEN"}

    if raw_role not in ("FARMER", "BUYER"):
        return False, {"detail": "Role must be either FARMER or BUYER.", "error": "INVALID_ROLE"}

    name = str(payload.get("name") or payload.get("farmer_name") or payload.get("buyer_name") or "").strip()
    email = str(payload.get("email") or "").strip().lower()
    password = str(payload.get("password") or "")

    if not name or not email or not password:
        return False, {"detail": "Name, email, and password are required."}

    if len(password) < 6:
        return False, {"detail": "Password must be at least 6 characters long."}

    token = secrets.token_hex(32)
    expires_at = datetime.now(timezone.utc) + timedelta(days=7)

    if raw_role == "BUYER":
        buyer_id = str(payload.get("buyer_id") or f"BYR_{secrets.token_hex(5).upper()}").strip()
        comp = str(payload.get("company_name") or "").strip()
        phone = str(payload.get("phone") or "").strip()
        loc = str(payload.get("location") or "Karur, Tamil Nadu").strip()
        dist = str(payload.get("district") or "Karur").strip()

        saved = db_save_buyer({
            "buyer_id": buyer_id,
            "buyer_name": name,
            "company_name": comp,
            "email": email,
            "phone": phone,
            "location": loc,
            "district": dist,
            "state": "Tamil Nadu",
            "password": password,
        })
        if not saved:
            return False, {"detail": "Failed to create buyer account in database."}

        db_save_user_session(token, buyer_id, "BUYER", expires_at)
        _IN_MEMORY_USER_SESSIONS[token] = {
            "user_id": buyer_id,
            "role": "BUYER",
            "expires_at": expires_at,
        }

        return True, {
            "success": True,
            "token": token,
            "role": "BUYER",
            "username": buyer_id,
            "buyer": {
                "buyer_id": buyer_id,
                "buyer_name": name,
                "company_name": comp,
                "email": email,
                "phone": phone,
                "location": loc,
                "district": dist,
            },
            "redirect": "/buyer",
        }

    # Otherwise raw_role == "FARMER"
    farmer_id = str(payload.get("farmer_id") or f"FMR{secrets.token_hex(3).upper()}").strip()
    saved = db_save_farmer({
        "farmer_id": farmer_id,
        "farmer_name": name,
        "email": email,
        "phone": payload.get("phone") or "",
        "language": payload.get("language") or "en",
        "unit_preference": payload.get("unit_preference") or "metric",
    })
    db_set_farmer_password(farmer_id, password)

    db_save_user_session(token, farmer_id, "FARMER", expires_at)
    _IN_MEMORY_USER_SESSIONS[token] = {
        "user_id": farmer_id,
        "role": "FARMER",
        "expires_at": expires_at,
    }

    return True, {
        "success": True,
        "token": token,
        "role": "FARMER",
        "username": farmer_id,
        "farmer": {
            "farmer_id": farmer_id,
            "farmer_name": name,
            "language": payload.get("language") or "en",
            "unit_preference": payload.get("unit_preference") or "metric",
        },
        "redirect": "/dashboard",
    }


def login_user(username: Optional[str], password: Optional[str]) -> Tuple[bool, Dict[str, Any]]:
    """
    Unified authentication handler:
    1. Checks if Admin credentials (adminfarmgen / admin@farm).
    2. Checks if Buyer credentials in database.
    3. Checks if Farmer credentials in database.
    """
    if not username or not password:
        return False, {"detail": "Username and password are required"}

    u_clean = str(username).strip()
    p_clean = str(password)

    # 1. Admin authentication check
    if verify_admin_credentials(u_clean, p_clean):
        token = create_admin_session(u_clean)
        expires_at = datetime.now(timezone.utc) + timedelta(hours=24)
        db_save_user_session(token, u_clean, "ADMIN", expires_at)
        _IN_MEMORY_USER_SESSIONS[token] = {
            "user_id": u_clean,
            "role": "ADMIN",
            "expires_at": expires_at,
        }
        return True, {
            "success": True,
            "token": token,
            "role": "ADMIN",
            "username": u_clean,
            "redirect": "/admin",
        }

    # 2. Buyer authentication check
    buyer = db_verify_buyer_credentials(u_clean, p_clean)
    if buyer:
        token = secrets.token_hex(32)
        expires_at = datetime.now(timezone.utc) + timedelta(days=7)
        db_save_user_session(token, buyer["buyer_id"], "BUYER", expires_at)
        _IN_MEMORY_USER_SESSIONS[token] = {
            "user_id": buyer["buyer_id"],
            "role": "BUYER",
            "expires_at": expires_at,
        }
        return True, {
            "success": True,
            "token": token,
            "role": "BUYER",
            "username": buyer["buyer_id"],
            "buyer": buyer,
            "redirect": "/buyer",
        }

    # 3. Farmer authentication check
    farmer = db_verify_farmer_credentials(u_clean, p_clean)
    if farmer:
        token = secrets.token_hex(32)
        expires_at = datetime.now(timezone.utc) + timedelta(days=7)
        db_save_user_session(token, farmer["farmer_id"], "FARMER", expires_at)
        _IN_MEMORY_USER_SESSIONS[token] = {
            "user_id": farmer["farmer_id"],
            "role": "FARMER",
            "expires_at": expires_at,
        }
        return True, {
            "success": True,
            "token": token,
            "role": "FARMER",
            "username": farmer["farmer_id"],
            "farmer": {
                "farmer_id": farmer["farmer_id"],
                "farmer_name": farmer["farmer_name"],
                "language": farmer.get("language", "en"),
                "unit_preference": farmer.get("unit_preference", "metric"),
            },
            "redirect": "/dashboard",
        }

    return False, {"detail": "Invalid username or password"}


def verify_session_token(token: Optional[str]) -> Optional[Dict[str, Any]]:
    if not token:
        return None

    if token.startswith("Bearer ") or token.startswith("bearer "):
        token = token[7:].strip()

    # 1. Check user_sessions table
    sess = db_verify_user_session(token)
    if sess:
        u_id = sess["user_id"]
        role = sess["role"]
        res = {"authenticated": True, "user_id": u_id, "role": role}
        if role == "BUYER":
            b = db_get_buyer(u_id)
            if b:
                res["buyer"] = b
        elif role == "FARMER":
            f = db_get_farmer(u_id)
            if f:
                res["farmer"] = f
        return res

    # 2. Check admin_sessions table
    admin_user = db_verify_admin_session(token)
    if admin_user:
        return {"authenticated": True, "user_id": admin_user, "role": "ADMIN", "username": admin_user}

    # 3. Check memory cache fallback
    mem = _IN_MEMORY_USER_SESSIONS.get(token)
    if mem:
        if mem["expires_at"] > datetime.now(timezone.utc):
            return {"authenticated": True, "user_id": mem["user_id"], "role": mem["role"]}
        else:
            del _IN_MEMORY_USER_SESSIONS[token]

    return None


def logout_session_token(token: Optional[str]) -> bool:
    if not token:
        return True

    if token.startswith("Bearer ") or token.startswith("bearer "):
        token = token[7:].strip()

    db_delete_user_session(token)
    db_delete_admin_session(token)
    if token in _IN_MEMORY_USER_SESSIONS:
        del _IN_MEMORY_USER_SESSIONS[token]
    return True
