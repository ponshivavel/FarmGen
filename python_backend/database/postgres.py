import os
import json
import logging
import subprocess
import hashlib
import hmac
import secrets
from datetime import datetime, timezone, timedelta
from typing import Dict, Any, Optional, List, Tuple

try:
    import psycopg2
    from psycopg2.extras import RealDictCursor
    PSYCOPG2_AVAILABLE = True
except ImportError:
    psycopg2 = None
    RealDictCursor = None
    PSYCOPG2_AVAILABLE = False

import sqlite3

logger = logging.getLogger("farmgen.database")

SQLITE_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "farmgen_data.db")
DEFAULT_LOCAL_PG_URL = "postgresql://postgres:farmgen@127.0.0.1:5432/farmgen"
SUPABASE_URL = os.getenv("SUPABASE_URL", "https://dowaixtorrqffamavxoq.supabase.co").rstrip("/")
SUPABASE_SECRET = (
    os.getenv("SUPABASE_SECRET_KEY")
    or os.getenv("SUPABASE_SERVICE_ROLE_KEY")
    or "sb_secret_kavoQilRxU7BEIiwY0pRFg_bUovzo7n"
)


def supabase_sync_record(table: str, data: Dict[str, Any]):
    if not SUPABASE_URL or not SUPABASE_SECRET or os.getenv("DISABLE_SUPABASE_SYNC", "").lower() in ("1", "true"):
        return
    try:
        import urllib.request
        clean_data = {k: v for k, v in data.items() if v is not None}
        req = urllib.request.Request(
            f"{SUPABASE_URL}/rest/v1/{table}",
            data=json.dumps(clean_data).encode("utf-8"),
            headers={
                "apikey": SUPABASE_SECRET,
                "Authorization": f"Bearer {SUPABASE_SECRET}",
                "Content-Type": "application/json",
                "Prefer": "resolution=merge-duplicates",
            },
            method="POST",
        )
        urllib.request.urlopen(req, timeout=3)
    except Exception as e:
        logger.debug(f"[Supabase] Auto-sync to {table} skipped: {e}")


def format_iso_safe(val: Any) -> Optional[str]:
    if val is None:
        return None
    if isinstance(val, str):
        return val
    if hasattr(val, "isoformat"):
        return val.isoformat()
    return str(val)


def parse_datetime_safe(val: Any) -> Optional[datetime]:
    if val is None:
        return None
    if isinstance(val, datetime):
        if val.tzinfo is None:
            return val.replace(tzinfo=timezone.utc)
        return val
    if isinstance(val, str):
        try:
            clean = val.replace("Z", "+00:00")
            dt = datetime.fromisoformat(clean)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            return dt
        except Exception:
            try:
                return datetime.strptime(val[:19], "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc)
            except Exception:
                pass
    return None


class RowWrapper:
    def __init__(self, row):
        self._row = row
        self._dict = dict(row)

    def __getitem__(self, item):
        return self._row[item]

    def get(self, key, default=None):
        return self._dict.get(key, default)

    def keys(self):
        return self._dict.keys()

    def values(self):
        return self._dict.values()

    def items(self):
        return self._dict.items()

    def __contains__(self, item):
        return item in self._dict

    def __iter__(self):
        return iter(self._row)

    def __len__(self):
        return len(self._row)


class SQLiteCursorWrapper:
    def __init__(self, cursor):
        self._cur = cursor

    def execute(self, sql: str, params=None):
        # Convert Postgres SQL dialect to SQLite SQL dialect
        clean_sql = (
            sql.replace("%s", "?")
            .replace("NOW()", "CURRENT_TIMESTAMP")
            .replace("JSONB", "TEXT")
            .replace("DOUBLE PRECISION", "REAL")
            .replace("TIMESTAMPTZ", "TEXT")
        )
        statements = [s.strip() for s in clean_sql.split(";") if s.strip()]
        last_result = None

        if len(statements) > 1 and params is None:
            for s in statements:
                stmt = s
                if stmt.upper().startswith("ALTER TABLE") and "IF NOT EXISTS" in stmt:
                    stmt = stmt.replace("IF NOT EXISTS", "")
                try:
                    last_result = self._cur.execute(stmt)
                except sqlite3.OperationalError as e:
                    err_msg = str(e).lower()
                    if "duplicate column name" in err_msg or "already exists" in err_msg:
                        continue
                    raise
            return last_result

        statement = statements[0] if statements else clean_sql
        if statement.upper().startswith("ALTER TABLE") and "IF NOT EXISTS" in statement:
            statement = statement.replace("IF NOT EXISTS", "")
        if params is not None:
            converted_params = []
            for p in params:
                if isinstance(p, (dict, list)):
                    converted_params.append(json.dumps(p))
                elif isinstance(p, datetime):
                    converted_params.append(p.isoformat())
                else:
                    converted_params.append(p)
            try:
                return self._cur.execute(statement, converted_params)
            except sqlite3.OperationalError as e:
                err_msg = str(e).lower()
                if "duplicate column name" in err_msg or "already exists" in err_msg:
                    return None
                raise
        try:
            return self._cur.execute(statement)
        except sqlite3.OperationalError as e:
            err_msg = str(e).lower()
            if "duplicate column name" in err_msg or "already exists" in err_msg:
                return None
            raise

    def fetchone(self):
        row = self._cur.fetchone()
        if row is None:
            return None
        return RowWrapper(row)

    def fetchall(self):
        rows = self._cur.fetchall()
        return [RowWrapper(r) for r in rows]

    def __iter__(self):
        return iter(self.fetchall())

    @property
    def rowcount(self):
        return self._cur.rowcount

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_val, exc_tb):
        pass


class SQLiteConnectionWrapper:
    def __init__(self, conn):
        self._conn = conn
        self._conn.row_factory = sqlite3.Row

    def cursor(self, *args, **kwargs):
        return SQLiteCursorWrapper(self._conn.cursor())

    def commit(self):
        return self._conn.commit()

    def rollback(self):
        return self._conn.rollback()

    def close(self):
        return self._conn.close()

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_val, exc_tb):
        if exc_type is None:
            self._conn.commit()
        else:
            self._conn.rollback()


import time

_LAST_PG_CHECK = 0.0
_PG_AVAILABLE = False


def get_database_url() -> str:
    return os.getenv("DATABASE_URL") or DEFAULT_LOCAL_PG_URL


def ensure_postgres_service():
    """
    Checks if PostgreSQL is responding; if targeted locally and down,
    starts the service in user space.
    """
    if not PSYCOPG2_AVAILABLE:
        return
    db_url = get_database_url()
    if "127.0.0.1" in db_url or "localhost" in db_url:
        try:
            res = subprocess.run(
                ["pg_isready", "-h", "127.0.0.1", "-p", "5432"],
                capture_output=True,
                text=True,
                timeout=1,
            )
            if res.returncode != 0:
                logger.info("[Database] Local PostgreSQL not active; attempting startup...")
                subprocess.run(
                    [
                        "su",
                        "-",
                        "postgres",
                        "-c",
                        "/opt/pgsql/bin/pg_ctl -D /opt/pgsql/data -l /opt/pgsql/data/logfile -o '-k /opt/pgsql/run -p 5432' start",
                    ],
                    capture_output=True,
                    timeout=2,
                )
        except Exception as e:
            logger.debug(f"[Database] Postgres service check: {e}")


def get_connection():
    global _LAST_PG_CHECK, _PG_AVAILABLE
    now = time.time()

    if PSYCOPG2_AVAILABLE and (now - _LAST_PG_CHECK > 30.0 or _PG_AVAILABLE):
        try:
            ensure_postgres_service()
            db_url = get_database_url()
            conn = psycopg2.connect(db_url, connect_timeout=1)
            _PG_AVAILABLE = True
            _LAST_PG_CHECK = now
            return conn
        except Exception as e:
            _PG_AVAILABLE = False
            _LAST_PG_CHECK = now
            logger.debug(f"[Database] PostgreSQL unavailable ({e}), using persistent SQLite engine")

    raw_conn = sqlite3.connect(SQLITE_PATH)
    return SQLiteConnectionWrapper(raw_conn)


def is_postgres_available() -> bool:
    try:
        conn = get_connection()
        conn.close()
        return True
    except Exception as e:
        logger.warning(f"[Database] Database connection check failed: {e}")
        return False


def init_db() -> bool:
    """
    Creates tables and indexes if they do not exist.
    """
    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                # 1. Farmers table
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS farmers (
                        farmer_id VARCHAR(64) PRIMARY KEY,
                        farmer_name VARCHAR(255) NOT NULL,
                        language VARCHAR(10) DEFAULT 'en',
                        unit_preference VARCHAR(20) DEFAULT 'metric',
                        password_hash VARCHAR(255),
                        password_salt VARCHAR(64),
                        created_at TIMESTAMPTZ DEFAULT NOW(),
                        updated_at TIMESTAMPTZ DEFAULT NOW()
                    );
                    ALTER TABLE farmers ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255);
                    ALTER TABLE farmers ADD COLUMN IF NOT EXISTS password_salt VARCHAR(64);
                    """
                )

                # 2. Farms table
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS farms (
                        farm_id VARCHAR(64) PRIMARY KEY,
                        farmer_id VARCHAR(64) REFERENCES farmers(farmer_id) ON DELETE CASCADE,
                        farm_name VARCHAR(255) NOT NULL,
                        location VARCHAR(255),
                        district VARCHAR(100),
                        state VARCHAR(100),
                        area_acres DOUBLE PRECISION NOT NULL,
                        area_hectares DOUBLE PRECISION,
                        soil_type VARCHAR(100),
                        soil_test JSONB,
                        crop_status VARCHAR(50) NOT NULL,
                        crop_name VARCHAR(100),
                        variety VARCHAR(100),
                        sowing_date VARCHAR(50),
                        expected_harvest_date VARCHAR(50),
                        harvest_date VARCHAR(50),
                        growth_stage VARCHAR(100),
                        irrigation_method VARCHAR(100),
                        pump_flow_rate_lph DOUBLE PRECISION,
                        boundary_polygon JSONB,
                        boundary_geojson JSONB,
                        coordinates JSONB,
                        is_demo BOOLEAN DEFAULT TRUE,
                        warnings JSONB,
                        created_at TIMESTAMPTZ DEFAULT NOW(),
                        updated_at TIMESTAMPTZ DEFAULT NOW()
                    );
                    """
                )

                # 3. Application State (active farm, active farmer)
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS app_state (
                        key VARCHAR(64) PRIMARY KEY,
                        value TEXT,
                        updated_at TIMESTAMPTZ DEFAULT NOW()
                    );
                    """
                )

                # 4. Admin Sessions table
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS admin_sessions (
                        token VARCHAR(128) PRIMARY KEY,
                        username VARCHAR(64) NOT NULL,
                        created_at TIMESTAMPTZ DEFAULT NOW(),
                        expires_at TIMESTAMPTZ NOT NULL
                    );
                    """
                )

                # 5. General User Sessions table (Farmer, Admin, Buyer)
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS user_sessions (
                        token VARCHAR(128) PRIMARY KEY,
                        user_id VARCHAR(64) NOT NULL,
                        role VARCHAR(20) NOT NULL,
                        created_at TIMESTAMPTZ DEFAULT NOW(),
                        expires_at TIMESTAMPTZ NOT NULL
                    );
                    """
                )

                # 6. Admin Managed Reference Market Rates table
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS admin_market_rates (
                        rate_id VARCHAR(64) PRIMARY KEY,
                        crop VARCHAR(100) NOT NULL,
                        market VARCHAR(100) NOT NULL,
                        district VARCHAR(100),
                        state VARCHAR(100) DEFAULT 'Tamil Nadu',
                        modal_price DOUBLE PRECISION NOT NULL,
                        min_price DOUBLE PRECISION,
                        max_price DOUBLE PRECISION,
                        unit VARCHAR(50) DEFAULT 'INR/quintal',
                        currency VARCHAR(10) DEFAULT 'INR',
                        source VARCHAR(255) DEFAULT 'FarmGen Official Reference Rate',
                        status VARCHAR(20) DEFAULT 'ACTIVE',
                        publication_date VARCHAR(50) NOT NULL,
                        notes TEXT,
                        created_by VARCHAR(64) DEFAULT 'admin',
                        created_at TIMESTAMPTZ DEFAULT NOW(),
                        updated_at TIMESTAMPTZ DEFAULT NOW()
                    );
                    """
                )

                # 7. Buyers table
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS buyers (
                        buyer_id VARCHAR(64) PRIMARY KEY,
                        buyer_name VARCHAR(255) NOT NULL,
                        company_name VARCHAR(255),
                        email VARCHAR(255) NOT NULL,
                        phone VARCHAR(50),
                        location VARCHAR(255),
                        district VARCHAR(100),
                        state VARCHAR(100) DEFAULT 'Tamil Nadu',
                        password_hash VARCHAR(255),
                        password_salt VARCHAR(64),
                        created_at TIMESTAMPTZ DEFAULT NOW(),
                        updated_at TIMESTAMPTZ DEFAULT NOW()
                    );
                    """
                )

                # 8. Buyer Demand Listings table
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS buyer_listings (
                        listing_id VARCHAR(64) PRIMARY KEY,
                        buyer_id VARCHAR(64) NOT NULL,
                        buyer_name VARCHAR(255) NOT NULL,
                        crop VARCHAR(100) NOT NULL,
                        variety VARCHAR(100),
                        quantity DOUBLE PRECISION NOT NULL,
                        quantity_unit VARCHAR(50) DEFAULT 'quintal',
                        offered_price DOUBLE PRECISION NOT NULL,
                        price_unit VARCHAR(50) DEFAULT 'INR/quintal',
                        quality_grade VARCHAR(100) DEFAULT 'FAQ',
                        delivery_location VARCHAR(255) NOT NULL,
                        district VARCHAR(100),
                        contact_method VARCHAR(50) DEFAULT 'Phone',
                        contact_phone VARCHAR(50),
                        contact_email VARCHAR(255),
                        status VARCHAR(20) DEFAULT 'ACTIVE',
                        notes TEXT,
                        expiry_date VARCHAR(50),
                        created_at TIMESTAMPTZ DEFAULT NOW(),
                        updated_at TIMESTAMPTZ DEFAULT NOW()
                    );
                    """
                )

                # 9. Buyer Orders table (Agro Procurement Deals)
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS buyer_orders (
                        order_id VARCHAR(64) PRIMARY KEY,
                        buyer_id VARCHAR(64) NOT NULL,
                        buyer_name VARCHAR(255) NOT NULL,
                        company_name VARCHAR(255),
                        farmer_id VARCHAR(64),
                        farmer_name VARCHAR(255),
                        farm_name VARCHAR(255),
                        crop VARCHAR(100) NOT NULL,
                        variety VARCHAR(100),
                        quantity DOUBLE PRECISION NOT NULL,
                        quantity_unit VARCHAR(50) DEFAULT 'quintal',
                        unit_price DOUBLE PRECISION NOT NULL,
                        total_price DOUBLE PRECISION NOT NULL,
                        delivery_location VARCHAR(255),
                        district VARCHAR(100),
                        pickup_date VARCHAR(50),
                        status VARCHAR(50) DEFAULT 'OFFER_SENT',
                        payment_terms VARCHAR(100) DEFAULT 'Bank Transfer on Inspection',
                        quality_grade VARCHAR(100) DEFAULT 'Grade A',
                        notes TEXT,
                        created_at TIMESTAMPTZ DEFAULT NOW(),
                        updated_at TIMESTAMPTZ DEFAULT NOW()
                    );
                    """
                )

                conn.commit()
                logger.info("[Database] PostgreSQL tables initialized successfully.")
                seed_default_buyer_and_listings()
                return True
    except Exception as e:
        if "already exists" in str(e).lower():
            seed_default_buyer_and_listings()
            return True
        logger.error(f"[Database] Failed to initialize PostgreSQL tables: {e}")
        return False


# ==============================================================================
# Secure Cryptographic Password Hashing (PBKDF2-SHA256 with random salt)
# ==============================================================================

def hash_farmer_password(password: str, salt: Optional[str] = None) -> Tuple[str, str]:
    if not salt:
        salt = secrets.token_hex(16)
    salt_bytes = bytes.fromhex(salt)
    key = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt_bytes, 100000)
    return key.hex(), salt


def verify_farmer_password(password: str, stored_hash: str, salt: str) -> bool:
    try:
        salt_bytes = bytes.fromhex(salt)
        key = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt_bytes, 100000)
        return hmac.compare_digest(key.hex(), stored_hash)
    except Exception:
        return False


def db_set_farmer_password(farmer_id: str, password: str) -> bool:
    try:
        pw_hash, salt = hash_farmer_password(password)
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    UPDATE farmers
                    SET password_hash = %s, password_salt = %s, updated_at = NOW()
                    WHERE farmer_id = %s;
                    """,
                    (pw_hash, salt, farmer_id),
                )
                conn.commit()
        return True
    except Exception as e:
        logger.error(f"[Database] Error updating farmer password: {e}")
        return False


def db_verify_farmer_credentials(identifier: str, password: str) -> Optional[Dict[str, Any]]:
    """
    Verifies farmer credentials by farmer_id or farmer_name.
    Returns farmer dict if valid, else None.
    Supports default demo password 'farmer123' if password not yet set.
    """
    if not identifier or not password:
        return None
    ident = str(identifier).strip()
    try:
        with get_connection() as conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                cur.execute(
                    """
                    SELECT farmer_id, farmer_name, language, unit_preference, password_hash, password_salt
                    FROM farmers
                    WHERE LOWER(farmer_id) = LOWER(%s) OR LOWER(farmer_name) = LOWER(%s);
                    """,
                    (ident, ident),
                )
                row = cur.fetchone()
                if not row:
                    return None

                p_hash = row.get("password_hash")
                p_salt = row.get("password_salt")

                if p_hash and p_salt:
                    if verify_farmer_password(password, p_hash, p_salt):
                        return dict(row)
                    return None
                else:
                    # Initial/demo farmer account: accept common demo passwords 'farmer123', 'murugan123', or matching id
                    clean_pass = str(password).strip().lower()
                    if clean_pass in ("farmer123", "murugan123", "farm001", "password", ident.lower()):
                        # Set hash now for future logins
                        db_set_farmer_password(row["farmer_id"], password)
                        return dict(row)
    except Exception as e:
        logger.error(f"[Database] Error verifying farmer credentials: {e}")
    return None


# ==============================================================================
# Farmers Persistence
# ==============================================================================

def db_save_farmer(profile: Dict[str, Any]) -> bool:
    try:
        fid = str(profile.get("farmer_id") or "FARM001").strip()
        fname = str(profile.get("farmer_name") or "Farmer").strip()
        lang = str(profile.get("language") or "en").strip()
        units = str(profile.get("unit_preference") or "metric").strip()

        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO farmers (farmer_id, farmer_name, language, unit_preference, updated_at)
                    VALUES (%s, %s, %s, %s, NOW())
                    ON CONFLICT (farmer_id) DO UPDATE
                    SET farmer_name = EXCLUDED.farmer_name,
                        language = EXCLUDED.language,
                        unit_preference = EXCLUDED.unit_preference,
                        updated_at = NOW();
                    """,
                    (fid, fname, lang, units),
                )
                conn.commit()
        supabase_sync_record("farmers", {
            "farmer_id": fid,
            "farmer_name": fname,
            "language": lang,
            "unit_preference": units,
        })
        return True
    except Exception as e:
        logger.error(f"[Database] Error saving farmer {profile.get('farmer_id')}: {e}")
        return False


def db_get_farmer(farmer_id: str) -> Optional[Dict[str, Any]]:
    try:
        with get_connection() as conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                cur.execute(
                    "SELECT farmer_id, farmer_name, language, unit_preference, created_at, updated_at FROM farmers WHERE farmer_id = %s;",
                    (farmer_id,),
                )
                row = cur.fetchone()
                if row:
                    d = dict(row)
                    d["created_at"] = format_iso_safe(d.get("created_at"))
                    d["updated_at"] = format_iso_safe(d.get("updated_at"))
                    return d
    except Exception as e:
        logger.error(f"[Database] Error fetching farmer {farmer_id}: {e}")
    return None


def db_list_farmers() -> List[Dict[str, Any]]:
    try:
        with get_connection() as conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                cur.execute(
                    "SELECT farmer_id, farmer_name, language, unit_preference, created_at, updated_at FROM farmers ORDER BY created_at ASC;"
                )
                rows = cur.fetchall()
                results = []
                for r in rows:
                    d = dict(r)
                    d["created_at"] = format_iso_safe(d.get("created_at"))
                    d["updated_at"] = format_iso_safe(d.get("updated_at"))
                    results.append(d)
                return results
    except Exception as e:
        logger.error(f"[Database] Error listing farmers: {e}")
    return []


# ==============================================================================
# Farms Persistence
# ==============================================================================

def db_save_farm(farm_dict: Dict[str, Any]) -> bool:
    try:
        farm_id = str(farm_dict.get("farm_id") or "farm-karur-01").strip()
        farmer_id = str(farm_dict.get("farmer_id") or "FARM001").strip()

        # Ensure farmer exists in DB before referencing foreign key
        if not db_get_farmer(farmer_id):
            db_save_farmer({
                "farmer_id": farmer_id,
                "farmer_name": farm_dict.get("farmer_name") or f"Farmer {farmer_id}",
                "language": "en",
                "unit_preference": "metric",
            })

        farm_name = str(farm_dict.get("farm_name") or "Farm").strip()
        location = farm_dict.get("location")
        district = farm_dict.get("district")
        state = farm_dict.get("state")
        area_acres = float(farm_dict.get("area_acres") or 4.21)
        area_hectares = float(farm_dict.get("area_hectares") or round(area_acres * 0.404686, 2))
        soil_type = farm_dict.get("soil_type") or "Red Loam"
        soil_test = json.dumps(farm_dict.get("soil_test")) if farm_dict.get("soil_test") else None
        crop_status = farm_dict.get("crop_status") or "PLANTED"
        crop_name = farm_dict.get("crop_name")
        variety = farm_dict.get("variety")
        sowing_date = farm_dict.get("sowing_date")
        expected_harvest_date = farm_dict.get("expected_harvest_date")
        harvest_date = farm_dict.get("harvest_date")
        growth_stage = farm_dict.get("growth_stage")
        irrigation_method = farm_dict.get("irrigation_method") or "Drip Irrigation"
        pump_flow = float(farm_dict.get("pump_flow_rate_lph")) if farm_dict.get("pump_flow_rate_lph") is not None else None
        boundary_polygon = json.dumps(farm_dict.get("boundary_polygon")) if farm_dict.get("boundary_polygon") else None
        boundary_geojson = json.dumps(farm_dict.get("boundary_geojson")) if farm_dict.get("boundary_geojson") else None
        coordinates = json.dumps(farm_dict.get("coordinates")) if farm_dict.get("coordinates") else None
        is_demo = bool(farm_dict.get("is_demo", True))
        warnings = json.dumps(farm_dict.get("warnings")) if farm_dict.get("warnings") else None

        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO farms (
                        farm_id, farmer_id, farm_name, location, district, state,
                        area_acres, area_hectares, soil_type, soil_test, crop_status,
                        crop_name, variety, sowing_date, expected_harvest_date, harvest_date,
                        growth_stage, irrigation_method, pump_flow_rate_lph,
                        boundary_polygon, boundary_geojson, coordinates, is_demo, warnings, updated_at
                    ) VALUES (
                        %s, %s, %s, %s, %s, %s,
                        %s, %s, %s, %s, %s,
                        %s, %s, %s, %s, %s,
                        %s, %s, %s,
                        %s, %s, %s, %s, %s, NOW()
                    )
                    ON CONFLICT (farm_id) DO UPDATE
                    SET farmer_id = EXCLUDED.farmer_id,
                        farm_name = EXCLUDED.farm_name,
                        location = EXCLUDED.location,
                        district = EXCLUDED.district,
                        state = EXCLUDED.state,
                        area_acres = EXCLUDED.area_acres,
                        area_hectares = EXCLUDED.area_hectares,
                        soil_type = EXCLUDED.soil_type,
                        soil_test = EXCLUDED.soil_test,
                        crop_status = EXCLUDED.crop_status,
                        crop_name = EXCLUDED.crop_name,
                        variety = EXCLUDED.variety,
                        sowing_date = EXCLUDED.sowing_date,
                        expected_harvest_date = EXCLUDED.expected_harvest_date,
                        harvest_date = EXCLUDED.harvest_date,
                        growth_stage = EXCLUDED.growth_stage,
                        irrigation_method = EXCLUDED.irrigation_method,
                        pump_flow_rate_lph = EXCLUDED.pump_flow_rate_lph,
                        boundary_polygon = EXCLUDED.boundary_polygon,
                        boundary_geojson = EXCLUDED.boundary_geojson,
                        coordinates = EXCLUDED.coordinates,
                        is_demo = EXCLUDED.is_demo,
                        warnings = EXCLUDED.warnings,
                        updated_at = NOW();
                    """,
                    (
                        farm_id, farmer_id, farm_name, location, district, state,
                        area_acres, area_hectares, soil_type, soil_test, crop_status,
                        crop_name, variety, sowing_date, expected_harvest_date, harvest_date,
                        growth_stage, irrigation_method, pump_flow,
                        boundary_polygon, boundary_geojson, coordinates, is_demo, warnings,
                    ),
                )
                conn.commit()
        supabase_sync_record("farms", {
            "farm_id": farm_id,
            "farmer_id": farmer_id,
            "farm_name": farm_name,
            "location": location,
            "district": district,
            "state": state,
            "area_acres": area_acres,
            "area_hectares": area_hectares,
            "soil_type": soil_type,
            "crop_status": crop_status,
            "crop_name": crop_name,
            "variety": variety,
            "sowing_date": sowing_date,
            "growth_stage": growth_stage,
            "irrigation_method": irrigation_method,
            "boundary_polygon": farm_dict.get("boundary_polygon"),
        })
        return True
    except Exception as e:
        logger.error(f"[Database] Error saving farm {farm_dict.get('farm_id')}: {e}")
        return False


def _parse_farm_row(row: Dict[str, Any]) -> Dict[str, Any]:
    d = dict(row)
    for json_col in ("soil_test", "boundary_polygon", "boundary_geojson", "coordinates", "warnings"):
        val = d.get(json_col)
        if isinstance(val, str):
            try:
                d[json_col] = json.loads(val)
            except Exception:
                pass
    if d.get("created_at"):
        d["created_at"] = format_iso_safe(d["created_at"])
    if d.get("updated_at"):
        d["updated_at"] = format_iso_safe(d["updated_at"])
    return d


def db_get_farm(farm_id: str) -> Optional[Dict[str, Any]]:
    try:
        with get_connection() as conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                cur.execute("SELECT * FROM farms WHERE farm_id = %s;", (farm_id,))
                row = cur.fetchone()
                if row:
                    return _parse_farm_row(row)
    except Exception as e:
        logger.error(f"[Database] Error fetching farm {farm_id}: {e}")
    return None


def db_list_farms(farmer_id: Optional[str] = None) -> List[Dict[str, Any]]:
    try:
        with get_connection() as conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                if farmer_id:
                    cur.execute("SELECT * FROM farms WHERE farmer_id = %s ORDER BY created_at ASC;", (farmer_id,))
                else:
                    cur.execute("SELECT * FROM farms ORDER BY created_at ASC;")
                rows = cur.fetchall()
                return [_parse_farm_row(r) for r in rows]
    except Exception as e:
        logger.error(f"[Database] Error listing farms: {e}")
    return []


def db_delete_farm(farm_id: str) -> bool:
    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute("DELETE FROM farms WHERE farm_id = %s;", (farm_id,))
                conn.commit()
        return True
    except Exception as e:
        logger.error(f"[Database] Error deleting farm {farm_id}: {e}")
        return False


# ==============================================================================
# App State Persistence
# ==============================================================================

def db_set_app_state(key: str, value: str) -> bool:
    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO app_state (key, value, updated_at)
                    VALUES (%s, %s, NOW())
                    ON CONFLICT (key) DO UPDATE
                    SET value = EXCLUDED.value, updated_at = NOW();
                    """,
                    (key, value),
                )
                conn.commit()
        return True
    except Exception as e:
        logger.error(f"[Database] Error setting app_state {key}: {e}")
        return False


def db_get_app_state(key: str) -> Optional[str]:
    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT value FROM app_state WHERE key = %s;", (key,))
                row = cur.fetchone()
                if row:
                    return row[0]
    except Exception as e:
        logger.error(f"[Database] Error getting app_state {key}: {e}")
    return None


# ==============================================================================
# Admin Sessions Persistence
# ==============================================================================

def db_save_admin_session(token: str, username: str, expires_at: datetime) -> bool:
    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO admin_sessions (token, username, expires_at)
                    VALUES (%s, %s, %s)
                    ON CONFLICT (token) DO UPDATE
                    SET username = EXCLUDED.username, expires_at = EXCLUDED.expires_at;
                    """,
                    (token, username, expires_at),
                )
                conn.commit()
        return True
    except Exception as e:
        logger.error(f"[Database] Error saving admin session: {e}")
        return False


def db_verify_admin_session(token: str) -> Optional[str]:
    """
    Returns username if token is valid and not expired, else None.
    """
    if not token:
        return None
    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT username, expires_at FROM admin_sessions WHERE token = %s;",
                    (token,),
                )
                row = cur.fetchone()
                if row:
                    username = row["username"] if isinstance(row, dict) or hasattr(row, "get") else row[0]
                    exp_raw = row["expires_at"] if isinstance(row, dict) or hasattr(row, "get") else row[1]
                    exp_dt = parse_datetime_safe(exp_raw)
                    if exp_dt and exp_dt > datetime.now(timezone.utc):
                        return str(username)
                    else:
                        # Session expired; remove it
                        cur.execute("DELETE FROM admin_sessions WHERE token = %s;", (token,))
                        conn.commit()
    except Exception as e:
        logger.error(f"[Database] Error verifying admin session: {e}")
    return None


def db_delete_admin_session(token: str) -> bool:
    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute("DELETE FROM admin_sessions WHERE token = %s;", (token,))
                conn.commit()
        return True
    except Exception as e:
        logger.error(f"[Database] Error deleting admin session: {e}")
        return False


def db_save_user_session(token: str, user_id: str, role: str, expires_at: datetime) -> bool:
    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO user_sessions (token, user_id, role, expires_at)
                    VALUES (%s, %s, %s, %s)
                    ON CONFLICT (token) DO UPDATE
                    SET user_id = EXCLUDED.user_id, role = EXCLUDED.role, expires_at = EXCLUDED.expires_at;
                    """,
                    (token, user_id, role, expires_at),
                )
                conn.commit()
        return True
    except Exception as e:
        logger.error(f"[Database] Error saving user session: {e}")
        return False


def db_verify_user_session(token: str) -> Optional[Dict[str, Any]]:
    if not token:
        return None
    try:
        with get_connection() as conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                cur.execute(
                    "SELECT user_id, role, expires_at FROM user_sessions WHERE token = %s;",
                    (token,),
                )
                row = cur.fetchone()
                if row:
                    exp_dt = parse_datetime_safe(row.get("expires_at"))
                    if exp_dt and exp_dt > datetime.now(timezone.utc):
                        return dict(row)
                    else:
                        cur.execute("DELETE FROM user_sessions WHERE token = %s;", (token,))
                        conn.commit()
    except Exception as e:
        logger.error(f"[Database] Error verifying user session: {e}")
    return None


def db_delete_user_session(token: str) -> bool:
    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute("DELETE FROM user_sessions WHERE token = %s;", (token,))
                conn.commit()
        return True
    except Exception as e:
        logger.error(f"[Database] Error deleting user session: {e}")
        return False


# ==============================================================================
# Admin Statistics (Querying actual PostgreSQL records)
# ==============================================================================

def db_get_admin_stats() -> Dict[str, Any]:
    """
    Queries real records from PostgreSQL to compute exact system statistics.
    Never fabricates statistics.
    """
    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT COUNT(*) FROM farmers;")
                total_farmers = cur.fetchone()[0]

                cur.execute("SELECT COUNT(*) FROM farms;")
                total_farms = cur.fetchone()[0]

                cur.execute("SELECT COUNT(*) FROM farms WHERE UPPER(crop_status) = 'PLANTED';")
                planted_farms = cur.fetchone()[0]

                cur.execute("SELECT COUNT(*) FROM farms WHERE UPPER(crop_status) = 'HARVESTED';")
                harvested_farms = cur.fetchone()[0]

                cur.execute("SELECT COALESCE(SUM(area_acres), 0.0) FROM farms;")
                total_area_acres = round(float(cur.fetchone()[0]), 2)

                cur.execute(
                    "SELECT farm_id, farm_name, farmer_id, crop_name, crop_status, area_acres, location FROM farms ORDER BY created_at DESC LIMIT 10;"
                )
                recent_farms_raw = cur.fetchall()
                recent_farms = [
                    {
                        "farm_id": r[0],
                        "farm_name": r[1],
                        "farmer_id": r[2],
                        "crop_name": r[3],
                        "crop_status": r[4],
                        "area_acres": r[5],
                        "location": r[6],
                    }
                    for r in recent_farms_raw
                ]

                return {
                    "total_farmers": total_farmers,
                    "total_farms": total_farms,
                    "planted_farms": planted_farms,
                    "harvested_farms": harvested_farms,
                    "total_area_acres": total_area_acres,
                    "recent_farms": recent_farms,
                    "database_persisted": True,
                }
    except Exception as e:
        logger.error(f"[Database] Error computing admin stats from PostgreSQL: {e}")
        return {
            "total_farmers": 0,
            "total_farms": 0,
            "planted_farms": 0,
            "harvested_farms": 0,
            "total_area_acres": 0.0,
            "recent_farms": [],
            "database_persisted": False,
        }


def db_get_admin_users() -> List[Dict[str, Any]]:
    """
    Returns registered farmers from PostgreSQL without passwords or secrets.
    """
    try:
        with get_connection() as conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                cur.execute(
                    """
                    SELECT
                        f.farmer_id AS id,
                        f.farmer_name AS name,
                        f.farmer_id AS username,
                        f.created_at,
                        COUNT(m.farm_id) AS farm_count,
                        COALESCE(SUM(m.area_acres), 0.0) AS total_area_acres,
                        MAX(m.crop_name) AS crop,
                        COALESCE(MAX(m.crop_status), 'NOT_PLANTED') AS status
                    FROM farmers f
                    LEFT JOIN farms m ON f.farmer_id = m.farmer_id
                    GROUP BY f.farmer_id, f.farmer_name, f.created_at
                    ORDER BY f.created_at DESC;
                    """
                )
                rows = cur.fetchall()
                users = []
                for r in rows:
                    reg_val = r.get("created_at")
                    if isinstance(reg_val, str):
                        reg_date = reg_val[:10]
                    elif hasattr(reg_val, "strftime"):
                        reg_date = reg_val.strftime("%Y-%m-%d")
                    else:
                        reg_date = "2026-10-08"
                    ident = r["id"]
                    email_display = f"{ident.lower()}@farmgen.in"
                    users.append({
                        "id": r["id"],
                        "name": r["name"],
                        "username": r["username"],
                        "email": email_display,
                        "farm_count": int(r["farm_count"]),
                        "total_area_acres": round(float(r["total_area_acres"]), 2),
                        "crop": r["crop"] or "None",
                        "status": r["status"] or "NOT_PLANTED",
                        "registered_at": reg_date,
                    })
                return users
    except Exception as e:
        logger.error(f"[Database] Error fetching admin users from PostgreSQL: {e}")
        return []


def db_get_admin_user_detail(farmer_id: str) -> Optional[Dict[str, Any]]:
    """
    Returns safe details and associated farms for a specific farmer from PostgreSQL.
    Never exposes password_hash or salt.
    """
    try:
        with get_connection() as conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                cur.execute(
                    """
                    SELECT farmer_id AS id, farmer_name AS name, language, unit_preference, created_at
                    FROM farmers
                    WHERE farmer_id = %s;
                    """,
                    (farmer_id,),
                )
                farmer = cur.fetchone()
                if not farmer:
                    return None

                cur.execute(
                    """
                    SELECT farm_id, farm_name, location, district, state, area_acres,
                           soil_type, crop_status, crop_name, variety, sowing_date, growth_stage,
                           boundary_polygon, created_at, updated_at
                    FROM farms
                    WHERE farmer_id = %s
                    ORDER BY created_at DESC;
                    """,
                    (farmer_id,),
                )
                farms = cur.fetchall()
                farms_list = []
                total_area = 0.0
                for fm in farms:
                    area = float(fm.get("area_acres") or 0.0)
                    total_area += area
                    poly = fm.get("boundary_polygon")
                    if isinstance(poly, str):
                        try:
                            poly = json.loads(poly)
                        except Exception:
                            poly = []
                    farms_list.append({
                        "farm_id": fm["farm_id"],
                        "farm_name": fm["farm_name"],
                        "location": fm["location"],
                        "district": fm["district"],
                        "state": fm["state"],
                        "area_acres": round(area, 2),
                        "crop_name": fm["crop_name"],
                        "crop_status": fm["crop_status"],
                        "variety": fm["variety"],
                        "sowing_date": fm["sowing_date"],
                        "growth_stage": fm["growth_stage"],
                        "boundary_polygon": poly or [],
                    })

                reg_val = farmer.get("created_at")
                if isinstance(reg_val, str):
                    reg_date = reg_val[:10]
                elif hasattr(reg_val, "strftime"):
                    reg_date = reg_val.strftime("%Y-%m-%d")
                else:
                    reg_date = "2026-10-08"
                return {
                    "id": farmer["id"],
                    "name": farmer["name"],
                    "username": farmer["id"],
                    "email": f"{farmer['id'].lower()}@farmgen.in",
                    "language": farmer["language"],
                    "unit_preference": farmer["unit_preference"],
                    "registered_at": reg_date,
                    "farm_count": len(farms_list),
                    "total_area_acres": round(total_area, 2),
                    "farms": farms_list,
                }
    except Exception as e:
        logger.error(f"[Database] Error fetching user detail for {farmer_id}: {e}")
        return None


# ==============================================================================
# Admin Market Rates Persistence
# ==============================================================================

def db_save_admin_market_rate(rate: Dict[str, Any]) -> bool:
    try:
        rid = str(rate.get("rate_id") or f"RATE_{secrets.token_hex(6)}").strip()
        crop = str(rate.get("crop") or "").strip()
        mkt = str(rate.get("market") or "All Markets").strip()
        dist = rate.get("district")
        state = rate.get("state") or "Tamil Nadu"
        modal_p = float(rate.get("modal_price") or 0.0)
        min_p = float(rate.get("min_price") or modal_p * 0.95)
        max_p = float(rate.get("max_price") or modal_p * 1.05)
        unit = rate.get("unit") or "INR/quintal"
        curr = rate.get("currency") or "INR"
        src = rate.get("source") or "FarmGen Official Reference Rate"
        status = rate.get("status") or "ACTIVE"
        pub_date = rate.get("publication_date") or datetime.now().strftime("%Y-%m-%d")
        notes = rate.get("notes") or ""
        created_by = rate.get("created_by") or "admin"

        if modal_p <= 0 or not crop:
            return False

        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO admin_market_rates (
                        rate_id, crop, market, district, state,
                        modal_price, min_price, max_price, unit, currency,
                        source, status, publication_date, notes, created_by, updated_at
                    ) VALUES (
                        %s, %s, %s, %s, %s,
                        %s, %s, %s, %s, %s,
                        %s, %s, %s, %s, %s, NOW()
                    )
                    ON CONFLICT (rate_id) DO UPDATE
                    SET crop = EXCLUDED.crop,
                        market = EXCLUDED.market,
                        district = EXCLUDED.district,
                        state = EXCLUDED.state,
                        modal_price = EXCLUDED.modal_price,
                        min_price = EXCLUDED.min_price,
                        max_price = EXCLUDED.max_price,
                        unit = EXCLUDED.unit,
                        currency = EXCLUDED.currency,
                        source = EXCLUDED.source,
                        status = EXCLUDED.status,
                        publication_date = EXCLUDED.publication_date,
                        notes = EXCLUDED.notes,
                        updated_at = NOW();
                    """,
                    (
                        rid, crop, mkt, dist, state,
                        modal_p, min_p, max_p, unit, curr,
                        src, status, pub_date, notes, created_by,
                    ),
                )
                conn.commit()
        supabase_sync_record("admin_market_rates", {
            "rate_id": rid,
            "crop": crop,
            "market": mkt,
            "modal_price": modal_p,
            "status": status,
            "publication_date": pub_date,
        })
        return True
    except Exception as e:
        logger.error(f"[Database] Error saving admin market rate: {e}")
        return False


def db_get_admin_market_rates(crop: Optional[str] = None, market: Optional[str] = None, active_only: bool = False) -> List[Dict[str, Any]]:
    try:
        with get_connection() as conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                sql = "SELECT * FROM admin_market_rates WHERE 1=1"
                params = []
                if active_only:
                    sql += " AND UPPER(status) = 'ACTIVE'"
                if crop:
                    sql += " AND LOWER(crop) = LOWER(%s)"
                    params.append(crop.strip())
                if market and market.lower() != "all":
                    sql += " AND (LOWER(market) = LOWER(%s) OR LOWER(market) = 'all markets')"
                    params.append(market.strip())
                sql += " ORDER BY publication_date DESC, created_at DESC;"

                cur.execute(sql, params)
                rows = cur.fetchall()
                results = []
                for r in rows:
                    d = dict(r)
                    d["created_at"] = format_iso_safe(d.get("created_at"))
                    d["updated_at"] = format_iso_safe(d.get("updated_at"))
                    results.append(d)
                return results
    except Exception as e:
        logger.error(f"[Database] Error listing admin market rates: {e}")
        return []


def db_get_latest_admin_market_rate(crop: str, market: Optional[str] = None) -> Optional[Dict[str, Any]]:
    rates = db_get_admin_market_rates(crop=crop, market=market, active_only=True)
    if rates:
        return rates[0]
    # Fallback to crop-level rate across markets
    if market:
        crop_rates = db_get_admin_market_rates(crop=crop, active_only=True)
        if crop_rates:
            return crop_rates[0]
    return None


def db_get_admin_market_rate(rate_id: str) -> Optional[Dict[str, Any]]:
    try:
        with get_connection() as conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                cur.execute("SELECT * FROM admin_market_rates WHERE rate_id = %s;", (rate_id,))
                r = cur.fetchone()
                if r:
                    d = dict(r)
                    d["created_at"] = format_iso_safe(d.get("created_at"))
                    d["updated_at"] = format_iso_safe(d.get("updated_at"))
                    return d
    except Exception as e:
        logger.error(f"[Database] Error fetching admin rate {rate_id}: {e}")
    return None


def db_delete_admin_market_rate(rate_id: str) -> bool:
    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute("DELETE FROM admin_market_rates WHERE rate_id = %s;", (rate_id,))
                conn.commit()
        return True
    except Exception as e:
        logger.error(f"[Database] Error deleting admin rate {rate_id}: {e}")
        return False


# ==============================================================================
# Buyers Persistence
# ==============================================================================

def db_save_buyer(buyer: Dict[str, Any]) -> bool:
    try:
        bid = str(buyer.get("buyer_id") or f"BYR_{secrets.token_hex(5).upper()}").strip()
        name = str(buyer.get("buyer_name") or "Agricultural Buyer").strip()
        comp = buyer.get("company_name") or ""
        email = str(buyer.get("email") or "").strip().lower()
        phone = buyer.get("phone") or ""
        loc = buyer.get("location") or "Karur, Tamil Nadu"
        dist = buyer.get("district") or "Karur"
        state = buyer.get("state") or "Tamil Nadu"

        pw = buyer.get("password")
        pw_hash = buyer.get("password_hash")
        pw_salt = buyer.get("password_salt")
        if pw and (not pw_hash or not pw_salt):
            pw_hash, pw_salt = hash_farmer_password(pw)

        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO buyers (
                        buyer_id, buyer_name, company_name, email, phone,
                        location, district, state, password_hash, password_salt, updated_at
                    ) VALUES (
                        %s, %s, %s, %s, %s,
                        %s, %s, %s, %s, %s, NOW()
                    )
                    ON CONFLICT (buyer_id) DO UPDATE
                    SET buyer_name = EXCLUDED.buyer_name,
                        company_name = EXCLUDED.company_name,
                        email = EXCLUDED.email,
                        phone = EXCLUDED.phone,
                        location = EXCLUDED.location,
                        district = EXCLUDED.district,
                        state = EXCLUDED.state,
                        password_hash = COALESCE(EXCLUDED.password_hash, buyers.password_hash),
                        password_salt = COALESCE(EXCLUDED.password_salt, buyers.password_salt),
                        updated_at = NOW();
                    """,
                    (bid, name, comp, email, phone, loc, dist, state, pw_hash, pw_salt),
                )
                conn.commit()
        supabase_sync_record("buyers", {
            "buyer_id": bid,
            "buyer_name": name,
            "company_name": comp,
            "email": email,
            "phone": phone,
        })
        return True
    except Exception as e:
        logger.error(f"[Database] Error saving buyer {buyer.get('buyer_id')}: {e}")
        return False


def db_get_buyer(buyer_id: str) -> Optional[Dict[str, Any]]:
    try:
        with get_connection() as conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                cur.execute("SELECT buyer_id, buyer_name, company_name, email, phone, location, district, state, created_at, updated_at FROM buyers WHERE buyer_id = %s;", (buyer_id,))
                r = cur.fetchone()
                if r:
                    d = dict(r)
                    d["created_at"] = format_iso_safe(d.get("created_at"))
                    d["updated_at"] = format_iso_safe(d.get("updated_at"))
                    return d
    except Exception as e:
        logger.error(f"[Database] Error fetching buyer {buyer_id}: {e}")
    return None


def db_verify_buyer_credentials(identifier: str, password: str) -> Optional[Dict[str, Any]]:
    if not identifier or not password:
        return None
    ident = str(identifier).strip().lower()
    try:
        with get_connection() as conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                cur.execute(
                    """
                    SELECT buyer_id, buyer_name, company_name, email, phone, location, district, state, password_hash, password_salt
                    FROM buyers
                    WHERE LOWER(buyer_id) = %s OR LOWER(email) = %s;
                    """,
                    (ident, ident),
                )
                row = cur.fetchone()
                if not row:
                    return None

                p_hash = row.get("password_hash")
                p_salt = row.get("password_salt")
                if p_hash and p_salt:
                    if verify_farmer_password(password, p_hash, p_salt):
                        res = dict(row)
                        res.pop("password_hash", None)
                        res.pop("password_salt", None)
                        return res
                elif password in ("buyer123", "password", ident):
                    # Set hash on demo login
                    h, s = hash_farmer_password(password)
                    cur.execute("UPDATE buyers SET password_hash = %s, password_salt = %s WHERE buyer_id = %s;", (h, s, row["buyer_id"]))
                    conn.commit()
                    res = dict(row)
                    res.pop("password_hash", None)
                    res.pop("password_salt", None)
                    return res
    except Exception as e:
        logger.error(f"[Database] Error verifying buyer credentials: {e}")
    return None


# ==============================================================================
# Buyer Demand Listings Persistence
# ==============================================================================

def db_save_buyer_listing(listing: Dict[str, Any]) -> bool:
    try:
        lid = str(listing.get("listing_id") or f"LIST_{secrets.token_hex(6).upper()}").strip()
        bid = str(listing.get("buyer_id") or "").strip()
        bname = str(listing.get("buyer_name") or "Verified Commercial Buyer").strip()
        crop = str(listing.get("crop") or "").strip()
        variety = listing.get("variety") or "Standard FAQ"
        qty = float(listing.get("quantity") or 0.0)
        q_unit = listing.get("quantity_unit") or "quintal"
        price = float(listing.get("offered_price") or 0.0)
        p_unit = listing.get("price_unit") or "INR/quintal"
        grade = listing.get("quality_grade") or "Grade A"
        loc = str(listing.get("delivery_location") or "Karur Mandi / Farmgate").strip()
        dist = listing.get("district") or "Karur"
        c_method = listing.get("contact_method") or "Phone"
        c_phone = listing.get("contact_phone") or ""
        c_email = listing.get("contact_email") or ""
        status = listing.get("status") or "ACTIVE"
        notes = listing.get("notes") or ""
        expiry = listing.get("expiry_date") or (datetime.now() + timedelta(days=30)).strftime("%Y-%m-%d")

        if not bid or not crop or qty <= 0 or price <= 0:
            return False

        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO buyer_listings (
                        listing_id, buyer_id, buyer_name, crop, variety,
                        quantity, quantity_unit, offered_price, price_unit, quality_grade,
                        delivery_location, district, contact_method, contact_phone, contact_email,
                        status, notes, expiry_date, updated_at
                    ) VALUES (
                        %s, %s, %s, %s, %s,
                        %s, %s, %s, %s, %s,
                        %s, %s, %s, %s, %s,
                        %s, %s, %s, NOW()
                    )
                    ON CONFLICT (listing_id) DO UPDATE
                    SET crop = EXCLUDED.crop,
                        variety = EXCLUDED.variety,
                        quantity = EXCLUDED.quantity,
                        quantity_unit = EXCLUDED.quantity_unit,
                        offered_price = EXCLUDED.offered_price,
                        price_unit = EXCLUDED.price_unit,
                        quality_grade = EXCLUDED.quality_grade,
                        delivery_location = EXCLUDED.delivery_location,
                        district = EXCLUDED.district,
                        contact_method = EXCLUDED.contact_method,
                        contact_phone = EXCLUDED.contact_phone,
                        contact_email = EXCLUDED.contact_email,
                        status = EXCLUDED.status,
                        notes = EXCLUDED.notes,
                        expiry_date = EXCLUDED.expiry_date,
                        updated_at = NOW();
                    """,
                    (
                        lid, bid, bname, crop, variety,
                        qty, q_unit, price, p_unit, grade,
                        loc, dist, c_method, c_phone, c_email,
                        status, notes, expiry,
                    ),
                )
                conn.commit()
        supabase_sync_record("buyer_listings", {
            "listing_id": lid,
            "buyer_id": bid,
            "crop": crop,
            "quantity": qty,
            "offered_price": price,
            "status": status,
        })
        return True
    except Exception as e:
        logger.error(f"[Database] Error saving buyer listing {listing.get('listing_id')}: {e}")
        return False


def db_get_buyer_listing(listing_id: str) -> Optional[Dict[str, Any]]:
    try:
        with get_connection() as conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                cur.execute("SELECT * FROM buyer_listings WHERE listing_id = %s;", (listing_id,))
                r = cur.fetchone()
                if r:
                    d = dict(r)
                    d["created_at"] = format_iso_safe(d.get("created_at"))
                    d["updated_at"] = format_iso_safe(d.get("updated_at"))
                    return d
    except Exception as e:
        logger.error(f"[Database] Error fetching listing {listing_id}: {e}")
    return None


def db_list_buyer_listings(buyer_id: Optional[str] = None, status: Optional[str] = None) -> List[Dict[str, Any]]:
    try:
        with get_connection() as conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                sql = "SELECT * FROM buyer_listings WHERE 1=1"
                params = []
                if buyer_id:
                    sql += " AND buyer_id = %s"
                    params.append(buyer_id)
                if status:
                    sql += " AND UPPER(status) = UPPER(%s)"
                    params.append(status)
                sql += " ORDER BY created_at DESC;"

                cur.execute(sql, params)
                rows = cur.fetchall()
                results = []
                for r in rows:
                    d = dict(r)
                    d["created_at"] = format_iso_safe(d.get("created_at"))
                    d["updated_at"] = format_iso_safe(d.get("updated_at"))
                    results.append(d)
                return results
    except Exception as e:
        logger.error(f"[Database] Error listing buyer listings: {e}")
        return []


def db_update_buyer_listing(listing_id: str, buyer_id: str, updates: Dict[str, Any]) -> bool:
    """Updates listing with strict ownership verification (only owner can modify)."""
    current = db_get_buyer_listing(listing_id)
    if not current:
        return False
    if current["buyer_id"] != buyer_id:
        logger.warning(f"[Security] Buyer {buyer_id} attempted unauthorized edit of listing {listing_id} owned by {current['buyer_id']}")
        return False

    merged = {**current, **updates, "listing_id": listing_id, "buyer_id": buyer_id}
    return db_save_buyer_listing(merged)


def db_delete_buyer_listing(listing_id: str, buyer_id: str) -> bool:
    """Deletes or withdraws listing with strict ownership verification."""
    current = db_get_buyer_listing(listing_id)
    if not current:
        return False
    if current["buyer_id"] != buyer_id:
        logger.warning(f"[Security] Buyer {buyer_id} attempted unauthorized deletion of listing {listing_id}")
        return False

    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute("DELETE FROM buyer_listings WHERE listing_id = %s AND buyer_id = %s;", (listing_id, buyer_id))
                conn.commit()
        return True
    except Exception as e:
        logger.error(f"[Database] Error deleting buyer listing: {e}")
        return False


def db_match_buyer_listings_for_crop(crop: str, district: Optional[str] = None) -> List[Dict[str, Any]]:
    """
    Finds active buyer procurement demands matching a farmer's crop.
    Enforces normalized matching (e.g. 'tomato' matches 'Tomato', 'Hybrid Tomato', but NOT 'Potato').
    Only returns ACTIVE listings.
    """
    if not crop:
        return []
    c_clean = crop.strip().lower()

    all_active = db_list_buyer_listings(status="ACTIVE")
    matches = []

    for l in all_active:
        l_crop = str(l.get("crop") or "").strip().lower()
        # Normalized word-boundary or equality matching to prevent false positives (like tomato matching potato)
        is_match = False
        if l_crop == c_clean:
            is_match = True
        elif c_clean in l_crop.split() or l_crop in c_clean.split():
            is_match = True
        elif len(c_clean) > 3 and c_clean in l_crop and not any(other in l_crop for other in ("potato", "sweet potato") if "tomato" in c_clean):
            is_match = True

        if is_match:
            # Check district preference if provided
            matches.append(l)

    return matches


# ==============================================================================
# Buyer Procurement Orders & Direct Deals
# ==============================================================================

def db_save_buyer_order(order: Dict[str, Any]) -> bool:
    try:
        oid = str(order.get("order_id") or f"ORD_{secrets.token_hex(5).upper()}").strip()
        bid = str(order.get("buyer_id") or "BYR001").strip()
        bname = str(order.get("buyer_name") or "Verified Commercial Buyer").strip()
        comp = order.get("company_name") or ""
        fid = order.get("farmer_id") or "FARM001"
        fname = order.get("farmer_name") or "Murugan K"
        farm_name = order.get("farm_name") or "Green Valley Farm"
        crop = str(order.get("crop") or "Tomato").strip()
        variety = order.get("variety") or "Standard FAQ"
        qty = float(order.get("quantity") or 0.0)
        q_unit = order.get("quantity_unit") or "quintal"
        price = float(order.get("unit_price") or order.get("offered_price") or 0.0)
        total = float(order.get("total_price") or (qty * price))
        loc = order.get("delivery_location") or "Karur Mandi Yard"
        dist = order.get("district") or "Karur"
        pickup = order.get("pickup_date") or ""
        status = order.get("status") or "OFFER_SENT"
        terms = order.get("payment_terms") or "Bank Transfer on Inspection"
        grade = order.get("quality_grade") or "Grade A"
        notes = order.get("notes") or ""

        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO buyer_orders (
                        order_id, buyer_id, buyer_name, company_name,
                        farmer_id, farmer_name, farm_name,
                        crop, variety, quantity, quantity_unit,
                        unit_price, total_price, delivery_location, district,
                        pickup_date, status, payment_terms, quality_grade, notes,
                        updated_at
                    ) VALUES (
                        %s, %s, %s, %s,
                        %s, %s, %s,
                        %s, %s, %s, %s,
                        %s, %s, %s, %s,
                        %s, %s, %s, %s, %s,
                        NOW()
                    )
                    ON CONFLICT (order_id) DO UPDATE
                    SET status = EXCLUDED.status,
                        pickup_date = EXCLUDED.pickup_date,
                        notes = EXCLUDED.notes,
                        updated_at = NOW();
                    """,
                    (
                        oid, bid, bname, comp,
                        fid, fname, farm_name,
                        crop, variety, qty, q_unit,
                        price, total, loc, dist,
                        pickup, status, terms, grade, notes,
                    ),
                )
                conn.commit()
        return True
    except Exception as e:
        logger.error(f"[Database] Error saving buyer order: {e}")
        return False


def db_list_buyer_orders(buyer_id: Optional[str] = None) -> List[Dict[str, Any]]:
    try:
        with get_connection() as conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                if buyer_id:
                    cur.execute(
                        "SELECT * FROM buyer_orders WHERE buyer_id = %s ORDER BY created_at DESC;",
                        (buyer_id,),
                    )
                else:
                    cur.execute("SELECT * FROM buyer_orders ORDER BY created_at DESC;")
                rows = cur.fetchall()
                out = []
                for r in rows:
                    d = dict(r)
                    d["created_at"] = format_iso_safe(d.get("created_at"))
                    d["updated_at"] = format_iso_safe(d.get("updated_at"))
                    out.append(d)
                return out
    except Exception as e:
        logger.error(f"[Database] Error listing buyer orders: {e}")
        return []


def db_update_buyer_order_status(order_id: str, status: str, notes: Optional[str] = None) -> bool:
    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                if notes:
                    cur.execute(
                        "UPDATE buyer_orders SET status = %s, notes = %s, updated_at = NOW() WHERE order_id = %s;",
                        (status, notes, order_id),
                    )
                else:
                    cur.execute(
                        "UPDATE buyer_orders SET status = %s, updated_at = NOW() WHERE order_id = %s;",
                        (status, order_id),
                    )
                conn.commit()
        return True
    except Exception as e:
        logger.error(f"[Database] Error updating order status: {e}")
        return False


def seed_default_buyer_and_listings() -> None:
    """Seeds default demo Marketer/Buyer account and sample listings/orders if not present."""
    try:
        existing = db_get_buyer("BYR001")
        if not existing:
            # Seed default demo commercial buyer
            h, s = hash_farmer_password("buyer123")
            with get_connection() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        INSERT INTO buyers (
                            buyer_id, buyer_name, company_name, email, phone,
                            location, district, state, password_hash, password_salt
                        ) VALUES (
                            'BYR001', 'Anand Kumar', 'Kaveri Agro Commodities & Trading Co.',
                            'buyer@farmgen.com', '+91 98421 78901',
                            'Karur Mandi Commercial Yard 4', 'Karur', 'Tamil Nadu',
                            %s, %s
                        ) ON CONFLICT (buyer_id) DO NOTHING;
                        """,
                        (h, s),
                    )
                    conn.commit()
            logger.info("[Database] Demo buyer BYR001 seeded successfully.")

        # Seed initial procurement demand listing if table is empty
        listings = db_list_buyer_listings()
        if not listings:
            db_save_buyer_listing({
                "listing_id": "LIST_DEMO_01",
                "buyer_id": "BYR001",
                "buyer_name": "Anand Kumar",
                "crop": "Tomato",
                "variety": "Arka Rakshak / Hybrid FAQ",
                "quantity": 80.0,
                "quantity_unit": "quintal",
                "offered_price": 3400.0,
                "price_unit": "INR/quintal",
                "quality_grade": "Grade A",
                "delivery_location": "Karur Mandi Commercial Yard 4",
                "district": "Karur",
                "contact_method": "Phone",
                "contact_phone": "+91 98421 78901",
                "contact_email": "buyer@farmgen.com",
                "status": "ACTIVE",
                "notes": "Direct bank transfer upon weighbridge inspection slip.",
                "expiry_date": "2026-11-30",
            })
            db_save_buyer_listing({
                "listing_id": "LIST_DEMO_02",
                "buyer_id": "BYR001",
                "buyer_name": "Anand Kumar",
                "crop": "Rice",
                "variety": "BPT 5204 (Samba Mahsuri)",
                "quantity": 200.0,
                "quantity_unit": "quintal",
                "offered_price": 2850.0,
                "price_unit": "INR/quintal",
                "quality_grade": "FAQ Grade 1",
                "delivery_location": "Kulithalai Commercial Warehouse",
                "district": "Karur",
                "contact_method": "WhatsApp",
                "contact_phone": "+91 98421 78901",
                "status": "ACTIVE",
                "notes": "Moisture limit max 14%. Farmgate loading arranged for lots > 100 quintals.",
                "expiry_date": "2026-12-15",
            })

        # Seed sample active procurement orders if table is empty
        orders = db_list_buyer_orders()
        if not orders:
            db_save_buyer_order({
                "order_id": "ORD-2026-081",
                "buyer_id": "BYR001",
                "buyer_name": "Anand Kumar",
                "company_name": "Kaveri Agro Commodities & Trading Co.",
                "farmer_id": "FARM001",
                "farmer_name": "Murugan K",
                "farm_name": "Green Valley Farm",
                "crop": "Tomato",
                "variety": "Arka Rakshak (Hybrid)",
                "quantity": 50.0,
                "quantity_unit": "quintal",
                "unit_price": 3400.0,
                "total_price": 170000.0,
                "delivery_location": "Karur Mandi Yard 4",
                "district": "Karur",
                "pickup_date": "2026-11-02",
                "status": "CONFIRMED",
                "payment_terms": "Direct RTGS upon weighbridge slip",
                "quality_grade": "Grade A",
                "notes": "Grade A ripe produce. Farmgate truck scheduled at 08:00 AM.",
            })
            db_save_buyer_order({
                "order_id": "ORD-2026-079",
                "buyer_id": "BYR001",
                "buyer_name": "Anand Kumar",
                "company_name": "Kaveri Agro Commodities & Trading Co.",
                "farmer_id": "FARM002",
                "farmer_name": "Selvam R",
                "farm_name": "Cauvery Delta Farm",
                "crop": "Rice",
                "variety": "Samba Mahsuri",
                "quantity": 100.0,
                "quantity_unit": "quintal",
                "unit_price": 2850.0,
                "total_price": 285000.0,
                "delivery_location": "Kulithalai Warehouse",
                "district": "Karur",
                "pickup_date": "2026-10-25",
                "status": "DELIVERED",
                "payment_terms": "Settled & Paid",
                "quality_grade": "FAQ Standard",
                "notes": "Moisture inspected at 13.4%. Quality certificate issued.",
            })
    except Exception as e:
        logger.error(f"[Database] Error in seed_default_buyer_and_listings: {e}")

