import os
import logging

logger = logging.getLogger("farmgen.env_loader")

_env_loaded = False

def load_project_env() -> None:
    """
    Loads environment variables from .env file at the project root into os.environ.
    Does not print or leak any sensitive values.
    """
    global _env_loaded
    if _env_loaded:
        return

    # Search candidates: cwd, parent of python_backend, parent of current file
    candidate_paths = [
        os.path.join(os.getcwd(), ".env"),
        os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), ".env"),
        os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".env"),
    ]

    for env_path in candidate_paths:
        if os.path.exists(env_path) and os.path.isfile(env_path):
            try:
                with open(env_path, "r", encoding="utf-8") as f:
                    for line in f:
                        line = line.strip()
                        if not line or line.startswith("#") or "=" not in line:
                            continue
                        key, val = line.split("=", 1)
                        key = key.strip()
                        val = val.strip().strip("'\"")
                        if key and val:
                            os.environ[key] = val
                _env_loaded = True
                break
            except Exception as e:
                logger.warning(f"Could not load .env from {env_path}: {e}")

# Run automatically on import
load_project_env()
