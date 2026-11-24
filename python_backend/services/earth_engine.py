import os
import json
import time
import logging
from datetime import datetime
from typing import Tuple, Optional, Dict, Any

logger = logging.getLogger("farmgen.earth_engine")

PROJECT_ID = os.getenv("EARTH_ENGINE_PROJECT") or os.getenv("GOOGLE_CLOUD_PROJECT") or "farmgen-506015"
SENTINEL_DATASET = "COPERNICUS/S2_SR_HARMONIZED"

_ee_initialized = False
_ee_init_error: Optional[str] = None
_last_init_attempt = 0.0
_INIT_RETRY_INTERVAL = 30.0  # seconds

def initialize_earth_engine(force_retry: bool = False) -> Tuple[bool, Optional[str]]:
    """
    Initializes Earth Engine using earthengine-api or environment credentials.
    Caches results and backs off failed attempts for 30 seconds to prevent blocking.
    """
    global _ee_initialized, _ee_init_error, _last_init_attempt

    if _ee_initialized:
        return True, None

    now = time.time()
    if not force_retry and _ee_init_error and (now - _last_init_attempt < _INIT_RETRY_INTERVAL):
        return False, _ee_init_error

    _last_init_attempt = now

    try:
        import ee
        # 1. Try Service Account Key
        sa_key_raw = (
            os.getenv("EARTH_ENGINE_PRIVATE_KEY")
            or os.getenv("EARTH_ENGINE_SERVICE_ACCOUNT_KEY")
            or os.getenv("GOOGLE_APPLICATION_CREDENTIALS")
        )

        if sa_key_raw:
            try:
                from google.oauth2 import service_account
                if os.path.exists(sa_key_raw):
                    credentials = service_account.Credentials.from_service_account_file(
                        sa_key_raw,
                        scopes=[
                            "https://www.googleapis.com/auth/earthengine",
                            "https://www.googleapis.com/auth/cloud-platform",
                        ],
                    )
                else:
                    sa_info = json.loads(sa_key_raw)
                    credentials = service_account.Credentials.from_service_account_info(
                        sa_info,
                        scopes=[
                            "https://www.googleapis.com/auth/earthengine",
                            "https://www.googleapis.com/auth/cloud-platform",
                        ],
                    )
                ee.Initialize(credentials=credentials, project=PROJECT_ID)
                _ee_initialized = True
                _ee_init_error = None
                return True, None
            except Exception as e:
                logger.warning(f"Service account auth attempt error: {e}")

        # 2. Try Access Token (OAuth)
        token_raw = os.getenv("EARTH_ENGINE_ACCESS_TOKEN") or os.getenv("EE_ACCESS_TOKEN")
        if token_raw:
            try:
                from google.oauth2.credentials import Credentials
                credentials = Credentials(token=token_raw)
                ee.Initialize(credentials=credentials, project=PROJECT_ID)
                _ee_initialized = True
                _ee_init_error = None
                return True, None
            except Exception as e:
                logger.warning(f"Access token auth attempt error: {e}")

        # 3. Try default Initialize
        try:
            ee.Initialize(project=PROJECT_ID)
            _ee_initialized = True
            _ee_init_error = None
            return True, None
        except Exception as e:
            _ee_init_error = str(e)
            return False, _ee_init_error

    except ImportError:
        _ee_init_error = "earthengine-api package not installed in environment"
        return False, _ee_init_error
    except Exception as e:
        _ee_init_error = str(e)
        return False, _ee_init_error

def check_earth_engine_health() -> Dict[str, Any]:
    """
    Returns the operational diagnostic health status of Google Earth Engine connection.
    """
    is_ready, err = initialize_earth_engine()
    status_label = "EARTH_ENGINE_AUTHENTICATED" if is_ready else "EARTH_ENGINE_UNAVAILABLE"
    return {
        "connected": is_ready,
        "status": status_label,
        "earthEngineStatus": status_label,
        "project": PROJECT_ID,
        "dataset": SENTINEL_DATASET,
        "authMethod": "Service Account / ADC" if is_ready else "Not Connected",
        "error": None if is_ready else (err or f"Earth Engine credentials not configured for project {PROJECT_ID}"),
        "checkedAt": datetime.utcnow().isoformat() + "Z",
    }
