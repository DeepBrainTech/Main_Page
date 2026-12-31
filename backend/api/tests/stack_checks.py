"""HTTP, database locking and event delivery checks for portal_stack.py."""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from pathlib import Path
import os
from threading import Barrier
import unittest
from uuid import uuid4

import httpx
from fastapi import HTTPException
from sqlalchemy import text
from database import SessionLocal
from models import UserTaskClaim, UserNotification, AssetTransaction, MembershipRewardGrant, UserRewards, StripeCheckoutFulfillment, User
from services import rewards
from services.assets import lock_account
from services.membership_rewards import grant_trial_rewards, release_due_rewards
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

    def test_retired_course_cleanup_is_scoped_and_repeatable(self):
        from models import UserLearningStudyTime, UserCourseEntitlement

        path = Path(__file__).resolve().parents[1] / "maintenance" / "retire_legacy_mental_math.sql"
        sql = path.read_text(encoding="utf-8").split("BEGIN;", 1)[1].split("COMMIT;", 1)[0]
        with SessionLocal() as db:
            self.assertEqual(db.get_bind().url.database, "portal_test")
            for course in ("english_reading_writing", "mental_math"):
                db.add(UserLearningStudyTime(user_id=self.uid, subject_key=course, total_seconds=45))
                db.add(UserCourseEntitlement(user_id=self.uid, course_key=course, diamond_tier="lifetime"))
            db.get(User, self.uid).pro_course_key = "mental_math"
            db.flush()
            for _ in range(2):
                db.connection().exec_driver_sql(sql)
            db.expire_all()
            self.assertIsNone(db.get(User, self.uid).pro_course_key)
            remaining = db.query(UserLearningStudyTime).filter_by(user_id=self.uid).one()
            self.assertEqual((remaining.subject_key, remaining.total_seconds), ("english_reading_writing", 45))
            access = db.query(UserCourseEntitlement).filter_by(user_id=self.uid).one()
            self.assertEqual(access.course_key, "english_reading_writing")

    def test_concurrent_pro_courses_share_one_slot(self):
        from config.learning_commerce import LEARNING_BUNDLE_COMMERCE
        from unittest.mock import patch
        self.enterContext(patch.dict(LEARNING_BUNDLE_COMMERCE, {
            "other": LEARNING_BUNDLE_COMMERCE["english_reading_writing"],
        }))
        with SessionLocal() as db:
            db.execute(text("UPDATE users SET membership_plan='pro', stripe_subscription_id='sub_pro' WHERE id=:uid"),
                       {"uid": self.uid})
            db.commit()
        prefix = "user/learning/pro-course/"
        results = concurrent(*[lambda key=key: self.api.post(prefix + key)
                               for key in ("other", "english_reading_writing")])
        self.assertEqual(sorted(response.status_code for response in results), [200, 409])
        winner = next(response.json()["data"]["selected"] for response in results if response.status_code == 200)
        self.assertEqual(self.api.post(prefix + winner).status_code, 200)

    def test_concurrent_trial_gift_is_issued_once(self):
        def sync_trial():
            with SessionLocal() as db:
                grant_trial_rewards(db, self.uid, "premium")
                db.commit()

        concurrent(*[sync_trial] * 4)
        with SessionLocal() as db:
            count = db.scalar(text(
                "SELECT count(*) FROM game_purchases WHERE user_id=:uid AND game_key='online-chess'"
            ), {"uid": self.uid})
            self.assertEqual(count, 5)
            balance = db.query(UserRewards).filter_by(user_id=self.uid).one()
            self.assertEqual((balance.coins, balance.flowers, balance.diamonds), (10000, 35, 0))

    def test_concurrent_annual_installment_is_credited_once(self):
        with SessionLocal() as db:
            db.add(MembershipRewardGrant(user_id=self.uid, origin="annual-test", installment=1,
                                         plan="elite", due_at=datetime(2090, 2, 1), ends_at=datetime(2090, 3, 1)))
            db.commit()
        concurrent(*[lambda: release_due_rewards(datetime(2090, 2, 2))] * 4)
        with SessionLocal() as db:
            balance = db.query(UserRewards).filter_by(user_id=self.uid).one()
            self.assertEqual((balance.coins, balance.flowers, balance.diamonds), (15000, 50, 0))
            self.assertEqual(db.query(AssetTransaction).filter_by(user_id=self.uid).count(), 1)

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

    def test_weekly_bonus_concurrent_last_activity_without_check_in(self):
        now = datetime.utcnow()
        with SessionLocal() as db:
            user = db.get(User, self.uid)
            user.last_learning_activity_at = user.last_game_completed_at = now
            db.add_all([
                UserTaskClaim(user_id=self.uid, task_id="daily-complete",
                              claimed_date=(now.date() - timedelta(days=i)).isoformat())
                for i in range(1, 7)
            ])
            db.commit()
        responses = concurrent(
            lambda: self.api.post("user/quest/levels/1/complete", json={"stars": 2}),
            lambda: self.api.post("user/quest/levels/1/complete", json={"stars": 2}),
        )
        for response in responses:
            response.raise_for_status()
        state = self.api.get("user/rewards").raise_for_status().json()["data"]
        self.assertEqual(state["weekly_completed"], 7)
        self.assertEqual((state["diamonds"], state["flowers"]), (30, 3))
        with SessionLocal() as db:
            self.assertEqual(db.query(UserNotification).filter_by(user_id=self.uid, type="weekly_task_reward").count(), 1)
            self.assertEqual(db.query(AssetTransaction).filter_by(user_id=self.uid, source="task:weekly").count(), 1)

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
            db.get(User, self.uid).last_game_completed_at = datetime.utcnow()
            db.commit()
        results = concurrent(*[lambda: self.api.post("user/tasks/claim?task_id=daily-1",
                              headers={"X-User-Timezone": "UTC"})] * 4)
        self.assertEqual(sorted(r.status_code for r in results), [200, 400, 400, 400])
        self.assertEqual(self.api.get("user/assets").json()["data"]["coins"], rewards.DAILY_TASK_COINS["daily-1"])

    def test_two_paid_sessions_share_one_annual_bonus(self):
        def fulfill():
            with SessionLocal() as db:
                fulfill_asset_checkout(db, {
                    "id": "cs_" + uuid4().hex, "payment_status": "paid",
                    "amount_subtotal": 1999, "currency": "usd",
                    "metadata": {"kind": "diamond_bundle", "user_id": str(self.uid),
                                 "bundle_id": "diamonds2400"},
                }, paid_at=1798761600)

        concurrent(fulfill, fulfill)
        self.assertEqual(self.api.get("user/assets").json()["data"]["diamonds"], 5280)
        with SessionLocal() as db:
            rows = db.query(StripeCheckoutFulfillment).filter_by(user_id=self.uid).all()
            self.assertEqual(sorted(row.amount for row in rows), [2400, 2880])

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
