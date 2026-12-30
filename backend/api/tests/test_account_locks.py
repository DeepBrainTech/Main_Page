from types import SimpleNamespace
from unittest.mock import patch

from sqlalchemy import event

from portal_case import PortalCase
from models import (
    User, UserGamePlayed, UserGamePlayByDay, UserGameReward,
    UserHomeSystemInventory, UserHomeSystemLoadout, UserRewards,
)
from services.assets import lock_account
from services.stripe_common import get_or_create_stripe_customer


class AccountLockTests(PortalCase):
    tables = (UserHomeSystemInventory, UserHomeSystemLoadout, UserGamePlayed,
              UserGamePlayByDay, UserGameReward, UserRewards)

    def setUp(self):
        super().setUp()
        self.user = self.sign_in()
        self.db.add(User(id=2, username="other", email="other@example.com"))
        self.db.commit()
        self.locks = []

        @event.listens_for(self.db.get_bind(), "before_execute")
        def capture_lock(conn, clauseelement, multiparams, params, execution_options):
            if str(clauseelement).endswith("FOR UPDATE"):
                self.locks.append(clauseelement)

    def test_once_per_account_per_transaction(self):
        for finish in (self.db.commit, self.db.rollback, self.db.close):
            with self.subTest(finish=finish.__name__):
                self.locks.clear()
                lock_account(self.db, 1)
                lock_account(self.db, 1)
                lock_account(self.db, 2)
                self.assertEqual(len(self.locks), 2)
                finish()
                lock_account(self.db, 1)
                self.assertEqual(len(self.locks), 3)
                self.db.rollback()

    def test_rollback_to_savepoint_reacquires_lock(self):
        nested = self.db.begin_nested()
        lock_account(self.db, 1)
        nested.rollback()
        lock_account(self.db, 1)
        self.assertEqual(len(self.locks), 2)

    @patch("services.game_sessions.validate_game_signing")
    @patch("services.game_sessions.create_game_token", return_value=("test-game-session", 300))
    def test_game_launch_takes_one_lock_per_request(self, create, validate):
        for count in (1, 2):
            self.request("POST", "games/chessmater/token")
            self.assertEqual(len(self.locks), count)
        self.assertEqual(self.db.query(UserGameReward).one().click_count, 2)

    @patch("services.assets.monotonic", side_effect=[0, 0.6, 2])
    def test_wait_and_transaction_duration_are_logged_separately(self, clock):
        self.db.info["route"] = "/api/test"
        with self.assertLogs("services.assets", "WARNING") as logs:
            lock_account(self.db, 1)
            self.db.rollback()
        self.assertIn("route=/api/test", logs.output[0])
        self.assertIn("wait_ms=600", logs.output[0])
        self.assertIn("elapsed_ms=1400", logs.output[1])

    def test_home_read_only_locks_to_repair_invalid_loadout(self):
        self.request("GET", "user/home-system")
        self.assertEqual(len(self.locks), 0)
        self.db.add(UserHomeSystemLoadout(user_id=1, head_item_id="head-glasses"))
        self.db.commit()
        data = self.request("GET", "user/home-system")["data"]
        self.assertIsNone(data["loadout"]["head"])
        self.assertIsNone(self.db.query(UserHomeSystemLoadout).one().head_item_id)
        self.assertEqual(len(self.locks), 1)

    @patch("services.stripe_common.stripe.Customer.create")
    def test_stripe_call_precedes_lock_and_repeat_skips_it(self, create):
        def remote(**kwargs):
            self.assertEqual(len(self.locks), 0)
            self.assertEqual(kwargs["idempotency_key"], "portal-customer-1")
            return SimpleNamespace(id="cus_mock")

        create.side_effect = remote
        for _ in range(2):
            self.assertEqual(get_or_create_stripe_customer(self.db, self.user), "cus_mock")
        create.assert_called_once()
        self.assertEqual(len(self.locks), 1)

    @patch("services.stripe_common.stripe.Customer.create")
    def test_concurrent_stripe_binding_wins(self, create):
        def remote(**kwargs):
            self.db.query(User).filter_by(id=1).update(
                {"stripe_customer_id": "cus_existing"}, synchronize_session=False
            )
            return SimpleNamespace(id="cus_late")

        create.side_effect = remote
        self.assertEqual(get_or_create_stripe_customer(self.db, self.user), "cus_existing")
        self.assertFalse(self.db.info.get("locked_accounts"))
