"""Exercise failures without a live database."""

import os
from unittest import TestCase
from unittest.mock import patch

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.exc import OperationalError

with patch.dict(os.environ, {"DATABASE_URL": "sqlite:///unused.db", "REDIS_URL": "redis://127.0.0.1:1"}):
    from main import app
    from schema_check import missing_columns


class DatabaseReadinessTests(TestCase):
    def test_failed_initialization_blocks_startup(self):
        with patch("main.init_db", side_effect=RuntimeError("incomplete schema")):
            with self.assertRaisesRegex(RuntimeError, "incomplete schema"):
                with TestClient(app):
                    pass

    def test_unavailable_database_returns_503(self):
        with patch("main.engine.connect", side_effect=OperationalError("query", {}, Exception("private"))):
            response = TestClient(app).get("/api/health")
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json(), {"detail": "database_unavailable"})

    def test_schema_check_reports_gaps_without_altering_existing_tables(self):
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        with engine.begin() as conn:
            conn.execute(text("CREATE TABLE users (id INTEGER PRIMARY KEY)"))
            missing = missing_columns(conn)
            self.assertIn("email", missing["users"])
            self.assertIn("user_quest_progress", missing)
            self.assertEqual(list(conn.execute(text("SELECT * FROM users")).keys()), ["id"])
