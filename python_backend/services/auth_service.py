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
)
from python_backend.services.admin_service import (
    verify_admin_credentials,
    create_admin_session,
    get_admin_username,
)

logger = logging.getLogger("farmgen.auth")

# In-memory backup session cache
_IN_MEMORY_USER_SESSIONS: Dict[str, Dict[str, Any]] = {}


def login_user(username: Optional[str], password: Optional[str]) -> Tuple[bool, Dict[str, Any]]:
    """
    Unified authentication handler:
    1. Checks if Admin credentials (adminfarmgen / admin@farm).
    2. If not, checks if Farmer credentials in PostgreSQL database.
    """
    if not username or not password:
        return False, {"detail": "Username and password are required"}

    u_clean = str(username).strip()
    p_clean = str(password)

    # 1. Admin authentication check
    if verify_admin_credentials(u_clean, p_clean):
        token = create_admin_session(u_clean)
        # Also register in user_sessions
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

    # 2. Farmer authentication check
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
        return sess

    # 2. Check admin_sessions table
    admin_user = db_verify_admin_session(token)
    if admin_user:
        return {"user_id": admin_user, "role": "ADMIN"}

    # 3. Check memory cache fallback
    mem = _IN_MEMORY_USER_SESSIONS.get(token)
    if mem:
        if mem["expires_at"] > datetime.now(timezone.utc):
            return {"user_id": mem["user_id"], "role": mem["role"]}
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
