"""
Database package for FarmGen PostgreSQL persistence.
"""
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
    db_set_app_state,
    db_get_app_state,
    db_save_admin_session,
    db_verify_admin_session,
    db_delete_admin_session,
    db_get_admin_stats,
)

__all__ = [
    "init_db",
    "is_postgres_available",
    "db_save_farmer",
    "db_get_farmer",
    "db_list_farmers",
    "db_save_farm",
    "db_get_farm",
    "db_list_farms",
    "db_delete_farm",
    "db_set_app_state",
    "db_get_app_state",
    "db_save_admin_session",
    "db_verify_admin_session",
    "db_delete_admin_session",
    "db_get_admin_stats",
]
