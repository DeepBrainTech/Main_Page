"""Run against disposable Docker databases. Never use the application .env."""

import argparse
from contextlib import contextmanager, ExitStack
import os
from pathlib import Path
import secrets
import socket
import subprocess
import sys
import threading
import time
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))


@contextmanager
def container(image, port, probe, *options):
    def docker(*args):
        return subprocess.check_output(["docker", *args], text=True).strip()

    cid = docker("run", "--rm", "-d", "-p", f"127.0.0.1::{port}", *options, image)
    try:
        address = docker("port", cid, f"{port}/tcp")
        for _ in range(60):
            if subprocess.call(["docker", "exec", cid, *probe], stdout=subprocess.DEVNULL,
                               stderr=subprocess.DEVNULL) == 0:
                yield address
                return
            time.sleep(0.5)
        raise RuntimeError(f"{image} did not become ready")
    finally:
        docker("stop", "-t", "3", cid)


def migrate():
    import psycopg2
    from sqlalchemy.exc import DBAPIError
    from database import engine, init_db
    from db_migrations import CLEANUP, RETIRE_RANKS, _applied, _pending, _upgrade

    init_db()
    for command in (["db_migrations.py", "status"], ["db_migrations.py", "upgrade"], ["schema_check.py"]):
        subprocess.run([sys.executable, *command], cwd=ROOT, check=True)

    with engine.begin() as conn:
        initial = _applied(conn)
        if not initial or [row[0] for row in _pending(conn)] != [CLEANUP]:
            raise AssertionError("New installs should only defer the optional cleanup")
        _upgrade(conn)
        if _applied(conn) != initial:
            raise AssertionError("Second upgrade changed the migration ledger")
        if conn.exec_driver_sql("SELECT to_regclass('user_quest_ranks')").scalar():
            raise AssertionError("Fresh installation retained obsolete rank snapshots")
        with conn.begin_nested() as old_version:
            conn.exec_driver_sql("DELETE FROM portal_schema_migrations WHERE version = %s", (RETIRE_RANKS,))
            conn.exec_driver_sql("CREATE TABLE user_quest_ranks (previous_total_rank integer)")
            conn.exec_driver_sql("INSERT INTO user_quest_ranks VALUES (42)")
            _upgrade(conn)
            if conn.exec_driver_sql("SELECT previous_total_rank FROM user_quest_ranks").scalar() != 42:
                raise AssertionError("Pre-deploy upgrade broke the previous release")
            _upgrade(conn, remove_rank_snapshots=True)
            _upgrade(conn, remove_rank_snapshots=True)
            if conn.exec_driver_sql("SELECT to_regclass('user_quest_ranks')").scalar():
                raise AssertionError("Explicit rank retirement failed")
            old_version.rollback()
        conn.exec_driver_sql("CREATE TABLE user_cognitive_scores (user_id integer)")
        _upgrade(conn)
        if not conn.exec_driver_sql("SELECT to_regclass('user_cognitive_scores')").scalar():
            raise AssertionError("Implicit upgrade removed legacy scores")
        _upgrade(conn, cleanup=True)
        if _pending(conn) or conn.exec_driver_sql("SELECT to_regclass('user_cognitive_scores')").scalar():
            raise AssertionError("Optional cleanup failed")

        with conn.begin_nested() as rollback:
            conn.exec_driver_sql("UPDATE portal_schema_migrations SET checksum = 'changed' WHERE version = '20261229_quest_progress.sql'")
            try:
                _pending(conn)
            except RuntimeError as exc:
                if "Already applied migration changed" not in str(exc):
                    raise
            else:
                raise AssertionError("A modified migration escaped checksum validation")
            rollback.rollback()

        # Demonstrate that a failed migration rolls back its ledger row and DDL together.
        with conn.begin_nested() as trial:
            conn.exec_driver_sql("CREATE SCHEMA upgrade_failure")
            conn.exec_driver_sql("SET LOCAL search_path TO upgrade_failure")
            conn.exec_driver_sql("CREATE TABLE users (id integer PRIMARY KEY, hashed_password text)")
            try:
                with conn.begin_nested():
                    _upgrade(conn)
            except DBAPIError as exc:
                if getattr(exc.orig, "pgcode", None) != "42703":
                    raise
            else:
                raise AssertionError("A schema with missing user columns passed validation")
            if conn.exec_driver_sql("SELECT to_regclass('portal_schema_migrations')").scalar():
                raise AssertionError("Failed upgrade left a migration ledger behind")
            trial.rollback()

    connection = psycopg2.connect(os.environ["DATABASE_URL"])
    try:
        connection.autocommit = True
        with connection.cursor() as cursor:
            # Simulate an upgrade on an older schema inside the disposable database.
            cursor.execute("""
                CREATE SCHEMA old_portal;
                SET search_path TO old_portal;
                CREATE TABLE users (id integer PRIMARY KEY);
                INSERT INTO users VALUES (1);
                CREATE TABLE user_cognitive_scores (user_id integer);
                CREATE TABLE quantumgo_review_purchases (
                    user_id integer, request_id varchar(36), target text, cost integer,
                    expires_at timestamp, created_at timestamp
                );
                INSERT INTO quantumgo_review_purchases VALUES (1, 'legacy', 'board', 12, now(), now());
            """)
            for _ in range(2):
                for migration in sorted((ROOT / "migrations").glob("*.sql")):
                    cursor.execute(migration.read_text(encoding="utf-8"))
            cursor.execute("SELECT game_key, cost FROM game_purchases")
            if cursor.fetchall() != [("quantumgo", {"diamonds": 12})]:
                raise AssertionError("Legacy purchase was lost or duplicated")
            cursor.execute("SELECT to_regclass('user_cognitive_scores')")
            if cursor.fetchone()[0] is not None:
                raise AssertionError("Legacy table still exists")
            cursor.execute("INSERT INTO user_quest_progress(user_id, level, stars) VALUES (1, 1, 3)")
    finally:
        connection.close()


@contextmanager
def serve(port):
    import uvicorn
    from main import app

    with socket.socket() as sock:
        sock.bind(("127.0.0.1", port))
        server = uvicorn.Server(uvicorn.Config(app, log_level="warning"))
        thread = threading.Thread(target=server.run, kwargs={"sockets": [sock]}, daemon=True)
        thread.start()
        try:
            for _ in range(200):
                if server.started:
                    yield
                    return
                if not thread.is_alive():
                    break
                time.sleep(0.1)
            raise RuntimeError("API startup failed")
        finally:
            server.should_exit = True
            thread.join(timeout=8)


@contextmanager
def portal_stack(port):
    password = secrets.token_hex(16)
    with ExitStack() as stack:
        pg = stack.enter_context(container(
            "postgres:17-alpine", 5432, ["pg_isready", "-h", "127.0.0.1", "-U", "postgres"],
            "-e", "POSTGRES_DB=portal_test", "-e", "POSTGRES_PASSWORD=" + password))
        redis = stack.enter_context(container("redis:7-alpine", 6379, ["redis-cli", "ping"]))
        os.environ.update(
            DATABASE_URL=f"postgresql://postgres:{password}@{pg}/portal_test?options=-clock_timeout%3D3000",
            REDIS_URL=f"redis://{redis}/0", PYTHON_DOTENV_DISABLED="1", AWS_EC2_METADATA_DISABLED="true",
            SECRET_KEY=secrets.token_hex(32), ACCESS_TOKEN_COOKIE_DOMAIN="", ACCESS_TOKEN_COOKIE_SECURE="false",
            STRIPE_SECRET_KEY="", OPENAI_API_KEY="", CORS_ORIGINS="http://127.0.0.1:3100",
            PORTAL_TEST_API=f"http://127.0.0.1:{port}",
        )
        migrate()
        stack.enter_context(serve(port))
        yield f"postgresql://postgres:{password}@{pg}"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--browser", action="store_true")
    parser.add_argument("--frontend", type=Path, default=ROOT.parents[1] / "frontend" / "main_page")
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()
    with portal_stack(args.port):
        from stack_checks import StackTests, register

        result = unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(StackTests))
        if not result.wasSuccessful():
            return 1
        if args.browser:
            register("browser")
            register("challenger")
            return subprocess.call(["npm.cmd" if os.name == "nt" else "npm", "run", "test:stack"],
                                   cwd=args.frontend.resolve())
    return 0


if __name__ == "__main__":
    sys.exit(main())
