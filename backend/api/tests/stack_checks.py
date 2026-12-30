"""HTTP, database locking and event delivery checks for portal_stack.py."""

from concurrent.futures import ThreadPoolExecutor
import os
from threading import Barrier
import unittest
from uuid import uuid4

import httpx
from fastapi import HTTPException
from sqlalchemy import text
from database import SessionLocal
from models import AssetTransaction, UserRewards, StripeCheckoutFulfillment, UserGamePlayByDay
from services import rewards
from services.assets import lock_account
from services.stripe_checkout import fulfill_asset_checkout
from utils.notification_events import notification_channel
from utils.verification_service import verification_service


def register(name):
    email = name + "@example.com"
    if not verification_service.use_redis or not verification_service.save_code(email, "135790"):
        raise AssertionError("Real Redis is required")
    response = httpx.post(os.environ["PORTAL_TEST_API"] + "/api/auth/register", json={
        "username": name, "email": email, "password": "portal-test-password",
        "verification_code": "135790", "date_of_birth": "1999-01-01", "country": "US",
    }, trust_env=False)
    response.raise_for_status()
    if verification_service.verify_code(email, "135790"):
        raise AssertionError("Verification code was not consumed")
    return response.json()["data"]["user_id"], response.cookies


def concurrent(*actions):
    barrier = Barrier(len(actions), timeout=10)

    def invoke(action):
        barrier.wait()
        return action()

    with ThreadPoolExecutor(max_workers=len(actions)) as pool:
        return list(pool.map(invoke, actions))


class StackTests(unittest.TestCase):
    def setUp(self):
        self.uid, cookies = register("user" + uuid4().hex[:7])
        self.api = self.enterContext(httpx.Client(base_url=os.environ["PORTAL_TEST_API"] + "/api/",
                                                  cookies=cookies, timeout=10, trust_env=False))

    def test_account_lock_limit_and_recovery(self):
        with SessionLocal() as blocker, SessionLocal() as waiter:
            blocker.execute(text("SET LOCAL lock_timeout = 0"))
            lock_account(blocker, self.uid)
            self.assertEqual(blocker.scalar(text("SHOW lock_timeout")), "3s")
            # A normal dashboard read must not wait for an account writer.
            self.api.get("user/home-system").raise_for_status()
            waiter.execute(text("SET LOCAL lock_timeout = '80ms'"))
            with self.assertLogs("services.assets", level="WARNING") as logs:
                with self.assertRaises(HTTPException) as error:
                    lock_account(waiter, self.uid)
            self.assertEqual(error.exception.status_code, 503)
            self.assertEqual(error.exception.detail, "account_busy")
            self.assertIn("Account lock timeout", logs.output[0])
            self.assertFalse(waiter.in_transaction())
            blocker.rollback()
            waiter.execute(text("SET LOCAL lock_timeout = '80ms'"))
            lock_account(waiter, self.uid)
            self.assertEqual(waiter.scalar(text("SHOW lock_timeout")), "80ms")
            waiter.commit()
            self.assertEqual(waiter.scalar(text("SHOW lock_timeout")), "3s")

    def test_blocked_check_in_returns_busy_without_awarding_twice(self):
        with SessionLocal() as blocker:
            lock_account(blocker, self.uid)
            with self.assertLogs("services.assets", level="WARNING") as logs:
                response = self.api.post("user/check-in")
            self.assertEqual(response.status_code, 503)
            self.assertEqual(response.json()["detail"], "account_busy")
            self.assertIn("route=routes.user_rewards.do_check_in", " ".join(logs.output))
        self.api.post("user/check-in").raise_for_status()
        with SessionLocal() as db:
            self.assertEqual(db.query(AssetTransaction).filter_by(user_id=self.uid).count(), 1)

    def test_concurrent_quest_and_check_in(self):
        for path, body in (("user/check-in", {}), ("user/quest/levels/1/complete", {"stars": 2})):
            results = concurrent(*[lambda: self.api.post(path, json=body)] * 4)
            awards = [r.raise_for_status().json()["data"]["coins"] for r in results]
            self.assertEqual(sum(amount > 0 for amount in awards), 1)
        self.assertEqual(self.api.get("user/quest/progress").json()["data"]["progress"], [2])
        with SessionLocal() as db:
            self.assertEqual(db.query(AssetTransaction).filter_by(user_id=self.uid).count(), 2)

    def test_competing_purchases_cannot_overdraw(self):
        with SessionLocal() as db:
            db.add(UserRewards(user_id=self.uid, coins=4000))
            db.commit()

        def purchase(item):
            return self.api.post("user/home-system/redeem", params={
                "item_id": item, "request_id": str(uuid4()), "equip": "true"})

        responses = concurrent(lambda: purchase("head-glasses"), lambda: purchase("head-paper-hat"))
        self.assertEqual(sorted(r.status_code for r in responses), [200, 400], [r.text for r in responses])
        state = self.api.get("user/home-system").raise_for_status().json()["data"]
        purchased = set(state["owned_item_ids"]) & {"head-glasses", "head-paper-hat"}
        self.assertEqual(len(purchased), 1)
        self.assertIn(state["loadout"]["head"], purchased)
        self.assertEqual(self.api.get("user/assets").json()["data"]["coins"], 0)

    def test_purchase_retries_replay_one_receipt(self):
        with SessionLocal() as db:
            db.add(UserRewards(user_id=self.uid, coins=8000))
            db.commit()
        params = {"item_id": "head-glasses", "request_id": str(uuid4())}
        results = concurrent(*[lambda: self.api.post("user/home-system/redeem", params=params)] * 4)
        receipts = [r.raise_for_status().json()["data"] for r in results]
        self.assertEqual(receipts, [receipts[0]] * 4)
        self.assertEqual(self.api.get("user/assets").json()["data"]["coins"], 4000)

    def test_concurrent_daily_claim(self):
        with SessionLocal() as db:
            db.add(UserGamePlayByDay(user_id=self.uid, play_date=rewards._today_in_tz("UTC"),
                                     game_mode=rewards.GAME_MODE_DAILY_1, count=1))
            db.commit()
        results = concurrent(*[lambda: self.api.post("user/tasks/claim?task_id=daily-1",
                              headers={"X-User-Timezone": "UTC"})] * 4)
        self.assertEqual(sorted(r.status_code for r in results), [200, 400, 400, 400])
        self.assertEqual(self.api.get("user/assets").json()["data"]["coins"], rewards.DAILY_TASK_COINS)

    def test_duplicate_checkout_and_redis_notification(self):
        def fulfill():
            with SessionLocal() as db:
                fulfill_asset_checkout(db, {"id": "cs_parallel", "payment_status": "paid", "metadata": {
                    "kind": "diamond_bundle", "user_id": str(self.uid), "bundle_id": "diamonds25"}})

        with verification_service.redis_client.pubsub() as feed:
            feed.subscribe(notification_channel(self.uid))
            self.assertEqual(feed.get_message(timeout=2)["type"], "subscribe")
            concurrent(fulfill, fulfill, fulfill)
            message = feed.get_message(timeout=2)
            self.assertEqual(message["data"], "notification_changed")
        with SessionLocal() as db:
            self.assertEqual(db.query(StripeCheckoutFulfillment).filter_by(user_id=self.uid).count(), 1)
        self.assertEqual(self.api.get("user/assets").json()["data"]["diamonds"], 25)
        self.assertEqual(self.api.get("notifications").json()["data"]["unread_count"], 1)

    def test_other_player_updates_live_board_without_private_payload(self):
        uid, cookies = register("player" + uuid4().hex[:7])
        with self.api.stream("GET", "notifications/events") as response:
            response.raise_for_status()
            lines = response.iter_lines()
            self.assertEqual(next(line for line in lines if line.startswith("event:")), "event: ready")
            httpx.post(os.environ["PORTAL_TEST_API"] + "/api/user/quest/levels/1/complete",
                       cookies=cookies, json={"stars": 3}, trust_env=False).raise_for_status()
            self.assertEqual(next(line for line in lines if line.startswith("event:")), "event: leaderboard")
            self.assertEqual(next(lines), "data: {}")
            rows = self.api.get("leaderboard?type=all").raise_for_status().json()["data"]["boards"]["total"]
            self.assertIn(uid, [row["user_id"] for row in rows])

    def test_real_notification_stream(self):
        with self.api.stream("GET", "notifications/events") as response:
            response.raise_for_status()
            self.assertIn("text/event-stream", response.headers["content-type"])
            events = (line for line in response.iter_lines() if line.startswith("event:"))
            self.assertEqual(next(events), "event: ready")
            self.api.patch("notifications/mark-all-read").raise_for_status()
            self.assertEqual(next(events), "event: notification")

    def test_dashboard_read_burst_preserves_balance(self):
        self.api.post("user/check-in").raise_for_status()
        paths = ("user/assets", "user/rewards", "user/quest/progress", "notifications",
                 "leaderboard", "auth/me", "games/likes", "games/rewards/status")
        responses = concurrent(*(lambda path=path: self.api.get(path) for path in paths))
        for path, response in zip(paths, responses):
            self.assertEqual(response.status_code, 200, path)
        self.assertEqual(responses[0].json()["data"]["coins"], rewards.CHECK_IN_COINS)
        self.assertEqual(responses[5].json()["id"], self.uid)
