"""Versioned PostgreSQL migrations. Run from backend/api with python db_migrations.py."""

import argparse
from hashlib import sha256
from pathlib import Path
import re

from sqlalchemy import inspect, text

from database import Base, engine
from db_baseline import upgrade_legacy_schema
import models  # noqa: F401 - register all tables before bootstrapping

MIGRATIONS = Path(__file__).with_name("migrations")
OLD_CLEANUP = "20261229_remove_legacy_cognitive_scores.sql"
CLEANUP = "20261230_remove_legacy_cognitive_scores.sql"
RETIRE_RANKS = "20261230_remove_quest_ranks.sql"
OPTIONAL = {CLEANUP, RETIRE_RANKS}
HISTORICAL = {"20261007_shared_commerce.sql", "20261229_quest_progress.sql"}
BASELINE = "legacy_compatibility_v1"


def _scripts():
    for path in sorted(MIGRATIONS.glob("*.sql")):
        sql = path.read_text(encoding="utf-8")
        yield path.name, sha256(sql.encode()).hexdigest(), sql


def _applied(conn):
    if not inspect(conn).has_table("portal_schema_migrations"):
        return {}
    return dict(conn.exec_driver_sql("SELECT version, checksum FROM portal_schema_migrations").all())


def _pending(conn):
    applied = _applied(conn)
    scripts = list(_scripts())
    missing = set(applied) - {BASELINE} - {name for name, _, _ in scripts}
    if missing:
        raise RuntimeError(f"Unknown migration versions: {sorted(missing)}")
    for name, digest, _ in scripts:
        if name in applied and applied[name] != digest:
            raise RuntimeError(f"Already applied migration changed: {name}")
    # The old cleanup required the retired rank table. Keep recorded checksums verifiable.
    superseded = CLEANUP if OLD_CLEANUP in applied else OLD_CLEANUP
    return [entry for entry in scripts if entry[0] not in applied and entry[0] != superseded]


def _record(conn, name, checksum):
    conn.execute(text(
        "INSERT INTO portal_schema_migrations (version, checksum) VALUES (:name, :checksum)"
    ), {"name": name, "checksum": checksum})


def _upgrade(conn, *, cleanup=False, remove_rank_snapshots=False):
    # Reuse the outer transaction for both DDL and the corresponding ledger entry.
    pending = _pending(conn)
    # A fresh install can discard the empty table created by the historical Quest SQL.
    keep_ranks = not remove_rank_snapshots and inspect(conn).has_table("user_quest_ranks")
    conn.exec_driver_sql("""
        CREATE TABLE IF NOT EXISTS portal_schema_migrations (
            version text PRIMARY KEY, checksum text NOT NULL,
            applied_at timestamptz NOT NULL DEFAULT now()
        )
    """)
    Base.metadata.create_all(bind=conn)
    if BASELINE not in _applied(conn):
        upgrade_legacy_schema(conn)
        _record(conn, BASELINE, "v1")
    for name, digest, sql in pending:
        if name == CLEANUP and not cleanup:
            continue
        if name == RETIRE_RANKS and keep_ranks:
            continue
        # Existing scripts wrap their own transaction for standalone psql use.
        wrapper = re.fullmatch(r"(?:\s*--[^\n]*\n)*\s*BEGIN;\s*(.*?)\s*COMMIT;\s*", sql, re.S | re.I)
        if not wrapper:
            raise ValueError(f"Migration must have one BEGIN/COMMIT wrapper: {name}")
        conn.exec_driver_sql(wrapper[1], execution_options={"no_parameters": True})
        _record(conn, name, digest)
    validate_schema(conn)


def validate_schema(conn):
    # LIMIT 0 verifies the actual columns without reading any user data.
    for table in Base.metadata.sorted_tables:
        conn.execute(table.select().limit(0)).close()


def _lock(conn):
    conn.exec_driver_sql("SELECT pg_advisory_xact_lock(478201923)")


def initialize(target):
    with target.begin() as conn:
        if conn.dialect.name != "postgresql":
            Base.metadata.create_all(bind=conn)
            return
        _lock(conn)
        if not inspect(conn).get_table_names():
            _upgrade(conn)
            return
        # Existing deployments predate the ledger. Never backfill purchases on startup.
        historical = HISTORICAL if not _applied(conn) else set()
        required = [name for name, _, _ in _pending(conn) if name not in historical and name not in OPTIONAL]
        if required:
            raise RuntimeError(f"Run python db_migrations.py upgrade before startup: {required}")
        validate_schema(conn)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["status", "upgrade"])
    parser.add_argument("--remove-legacy-scores", action="store_true",
                        help="Explicitly run the separate destructive cleanup after Quest cutover")
    parser.add_argument("--remove-rank-snapshots", action="store_true",
                        help="Drop previous ranks after all API instances have switched to live rankings")
    args = parser.parse_args()
    if engine.dialect.name != "postgresql":
        parser.error("PostgreSQL is required")
    with engine.begin() as conn:
        _lock(conn)
        if args.action == "upgrade":
            _upgrade(conn, cleanup=args.remove_legacy_scores, remove_rank_snapshots=args.remove_rank_snapshots)
        applied = _applied(conn)
        pending = {name for name, _, _ in _pending(conn)}
        for name in [BASELINE, *(entry[0] for entry in _scripts())]:
            if name != BASELINE and name not in applied and name not in pending:
                continue
            state = "applied" if name in applied else "optional" if name in OPTIONAL else "pending"
            print(state, name)


if __name__ == "__main__":
    main()
