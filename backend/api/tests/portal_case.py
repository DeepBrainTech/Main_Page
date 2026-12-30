"""Exercise FastAPI routes with real sessions and isolated test storage."""

import os
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

with patch.dict(os.environ, {"DATABASE_URL": "sqlite:///unused.db", "REDIS_URL": "redis://127.0.0.1:1"}):
    from database import get_db
    from main import app
    from models import User
    from utils.verification_service import verification_service


class PortalCase(unittest.TestCase):
    tables = ()

    def setUp(self):
        engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})
        self.addCleanup(engine.dispose)
        for model in (User, *self.tables):
            model.__table__.create(engine)
        self.db = Session(engine, autoflush=False)
        self.addCleanup(self.db.close)

        def database():
            with Session(engine, autoflush=False) as db:
                yield db

        self.enterContext(patch.dict(app.dependency_overrides, {get_db: database}))
        self.enterContext(patch.object(verification_service, "use_redis", False))
        self.enterContext(patch.object(verification_service, "memory_store", {}, create=True))
        # Avoid the production startup hook. The fixture owns the schema.
        self.client = TestClient(app)
        self.addCleanup(self.client.close)

    def request(self, method, url, status=200, **kwargs):
        response = self.client.request(method, "/api/" + url, **kwargs)
        self.assertEqual(response.status_code, status, response.text)
        return response.json()

    def sign_in(self, uid=1):
        from auth import ACCESS_TOKEN_COOKIE_NAME, create_access_token

        user = self.db.get(User, uid)
        if user is None:
            user = User(id=uid, username=f"tester{uid}", email=f"user{uid}@example.com", is_active=True)
            self.db.add(user)
            self.db.commit()
        self.client.cookies.clear()
        self.client.cookies.set(ACCESS_TOKEN_COOKIE_NAME, create_access_token({"sub": user.username}))
        return user
