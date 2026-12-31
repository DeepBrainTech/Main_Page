import os
import time
from unittest.mock import patch

from jose import jwt
import stripe

from portal_case import PortalCase


class DrChenEntitlements(PortalCase):
    def setUp(self):
        super().setUp()
        self.user = self.sign_in()
        self.enterContext(patch.dict(os.environ, {
            "DRCHENAI_JWT_SECRET": "test-drchen-only",
            "STRIPE_SECRET_KEY": "sk_test_local",
            "STRIPE_PRICE_PLUS_MONTHLY": "price_plus",
        }))

    def fetch(self, status=200, **overrides):
        now = int(time.time())
        token = jwt.encode({
            "user_id": self.user.id, "iat": now, "exp": now + 45, "purpose": "membership-read",
            "iss": "drchenai", "aud": "main-portal:drchenai:entitlement", **overrides,
        }, "test-drchen-only", algorithm="HS256")
        return self.request("GET", "games/drchenai/entitlement", status,
                            headers={"Authorization": "Bearer " + token})

    def test_requires_dedicated_service_identity(self):
        self.request("GET", "games/drchenai/entitlement", 401)
        self.fetch(401, purpose="login")
        self.fetch(401, aud="drchenai")
        self.fetch(401, exp=1)
        self.fetch(403, user_id=42)
        self.assertEqual(self.fetch()["data"]["plan"], "free")

    @patch.object(stripe.Subscription, "retrieve")
    def test_trial_and_activation(self, retrieve):
        self.user.stripe_subscription_id = "sub_local"
        self.db.commit()
        now = int(time.time())
        for state in ("trialing", "active", "canceled"):
            retrieve.return_value = stripe.Subscription.construct_from({
                "id": "sub_local", "status": state,
                "current_period_start": now - 20, "current_period_end": now + 600,
                "trial_start": now - 10, "trial_end": now + 300,
                "items": {"data": [{"price": {"id": "price_plus"}}]},
            }, "sk_test_local")
            data = self.fetch()["data"]
            self.assertEqual(data["plan"], "free" if state == "canceled" else "plus")
            self.assertEqual(data["trial"], state == "trialing")
            if state != "canceled":
                self.assertEqual(data["expires"], now + (300 if state == "trialing" else 600))
