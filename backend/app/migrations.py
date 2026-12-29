"""Small, data-preserving startup migrations.

The project has no Alembic history yet, so additive schema changes are applied
idempotently at startup. Existing rows are never dropped or rewritten.
"""
import logging
import sqlite3
from datetime import datetime
from pathlib import Path

from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine

logger = logging.getLogger(__name__)

# Arbitrary but stable application-wide key; all uvicorn workers take this lock
# before touching the schema so concurrent startups cannot race each other.
PG_ADVISORY_LOCK_KEY = 721031337

# Additive recipe columns introduced by the Hearth UI work.
# (column_name, SQL type used by both SQLite and PostgreSQL)
RECIPE_ADDITIVE_COLUMNS = [
    ("difficulty", "VARCHAR(20)"),
    ("calories", "INTEGER"),
]


def _backup_sqlite_database(engine: Engine, reason: str) -> None:
    """Take a consistent timestamped SQLite snapshot before altering a table."""
    database = engine.url.database
    if not database or database == ":memory:" or database.startswith("file:"):
        return
    db_path = Path(database)
    if not db_path.exists():
        return
    stamp = datetime.utcnow().strftime("%Y%m%dT%H%M%SZ")
    backup_path = db_path.with_name(f"{db_path.stem}.backup-{stamp}.db")
    source = sqlite3.connect(str(db_path))
    try:
        dest = sqlite3.connect(str(backup_path))
        try:
            source.backup(dest)
        finally:
            dest.close()
    finally:
        source.close()
    logger.warning("SQLite snapshot saved before %s: %s", reason, backup_path)


def _apply_additive_columns(engine: Engine) -> None:
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())
    if "recipes" not in tables:
        return

    existing_columns = {col["name"] for col in inspector.get_columns("recipes")}
    missing = [(name, ddl) for name, ddl in RECIPE_ADDITIVE_COLUMNS if name not in existing_columns]
    if not missing:
        return

    if engine.dialect.name == "sqlite":
        _backup_sqlite_database(engine, "recipe column migration")
    elif engine.dialect.name == "postgresql":
        logger.warning(
            "Applying additive recipe-column migration to PostgreSQL. "
            "Ensure a pg_dump snapshot exists before deploying if you need a rollback point."
        )

    with engine.begin() as connection:
        for name, ddl in missing:
            connection.execute(text(f"ALTER TABLE recipes ADD COLUMN {name} {ddl}"))
            logger.info("Added recipes.%s (%s)", name, ddl)


def _acquire_pg_lock(connection) -> None:
    connection.execute(text("SELECT pg_advisory_lock(:key)"), {"key": PG_ADVISORY_LOCK_KEY})
    connection.commit()


def _release_pg_lock(connection) -> None:
    connection.execute(text("SELECT pg_advisory_unlock(:key)"), {"key": PG_ADVISORY_LOCK_KEY})
    connection.commit()


def run_startup_migrations(engine: Engine) -> None:
    """Apply additive migrations that ``create_all`` cannot handle on existing DBs."""
    if engine.dialect.name != "postgresql":
        _apply_additive_columns(engine)
        return

    with engine.connect() as lock_connection:
        _acquire_pg_lock(lock_connection)
        try:
            _apply_additive_columns(engine)
        finally:
            _release_pg_lock(lock_connection)


def _seed_categories_if_new(engine: Engine, had_categories_table: bool) -> None:
    """Seed starter categories only on the migration that creates the table.

    After that admins own the list, so deleting every category will not bring
    the defaults back on the next restart.
    """
    if had_categories_table:
        return
    from app.services.category_service import seed_default_categories

    with engine.begin() as connection:
        count = seed_default_categories(connection)
    if count:
        logger.warning("Seeded %s starter recipe categories", count)


def initialize_database(engine: Engine, metadata) -> None:
    """Serialize migrations + table creation across workers, then create tables."""
    if engine.dialect.name != "postgresql":
        had_categories_table = inspect(engine).has_table("categories")
        _apply_additive_columns(engine)
        metadata.create_all(bind=engine)
        _seed_categories_if_new(engine, had_categories_table)
        return

    # Locks held on a dedicated connection; ALTER/CREATE run on their own
    # connections while the lock is held so all workers wait for one migrator.
    with engine.connect() as lock_connection:
        _acquire_pg_lock(lock_connection)
        try:
            had_categories_table = inspect(engine).has_table("categories")
            _apply_additive_columns(engine)
            metadata.create_all(bind=engine)
            _seed_categories_if_new(engine, had_categories_table)
        finally:
            _release_pg_lock(lock_connection)
