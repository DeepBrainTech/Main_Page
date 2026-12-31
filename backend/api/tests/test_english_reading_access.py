from datetime import datetime, timedelta
from unittest.mock import patch
from uuid import uuid4

from portal_case import PortalCase
from config.learning_commerce import LEARNING_BUNDLE_COMMERCE
from services.learning_commerce import course_unlocked
from db_models.reading import ReadingProgress
from models import AssetTransaction, CommerceOperation, UserCourseEntitlement, UserNotification, UserRewards


class EnglishReadingAccessTest(PortalCase):
    tables = (ReadingProgress, UserCourseEntitlement, UserRewards, UserNotification, AssetTransaction, CommerceOperation)
    prefix = "user/learning/english-reading-writing/"

    def setUp(self):
        super().setUp()
        self.enterContext(patch.dict(LEARNING_BUNDLE_COMMERCE, {
            "other": LEARNING_BUNDLE_COMMERCE["english_reading_writing"],
        }))

    def fund(self, balance):
        self.enterContext(patch("services.assets.schedule_notification_event"))
        self.sign_in()
        self.db.add(UserRewards(user_id=1, diamonds=balance))
        self.db.commit()

    def purchase(self, tier, request_id, status=200):
        return self.request("POST", self.prefix + "unlock-with-diamonds", status,
                            params={"request_id": str(request_id)}, json={"tier": tier})

    def test_pro_choice_is_free_scoped_and_bound_to_subscription(self):
        self.fund(300)
        user = self.sign_in()
        path = "user/learning/pro-course/"
        choice = path + "english_reading_writing"
        self.request("POST", choice, 403)
        user.membership_plan = "pro"
        user.stripe_subscription_id = "sub_one"
        user.membership_expires_at = datetime.utcnow() + timedelta(days=10)
        self.db.commit()
        self.request("POST", path + "unknown", 404)
        self.assertTrue(self.request("GET", choice)["data"]["available"])
        for _ in range(2):
            self.assertEqual(self.request("POST", choice)["data"]["selected"], "english_reading_writing")
        self.assertFalse(self.request("GET", self.prefix + "course")[1]["locked"])
        self.assertEqual(self.request("POST", path + "other", 409)["detail"], "pro_course_already_selected")
        self.assertFalse(course_unlocked(self.db, self.sign_in(), "other"))
        self.assertEqual(self.purchase("lifetime", uuid4())["data"]["access_badge"], "pro")
        self.assertEqual(self.db.query(AssetTransaction).count(), 0)
        self.assertEqual(self.db.query(UserCourseEntitlement).count(), 0)
        self.assertEqual(self.db.query(UserRewards).one().diamonds, 300)
        user.membership_expires_at += timedelta(days=30)
        self.db.commit()
        self.assertFalse(self.request("GET", self.prefix + "course")[1]["locked"])
        user.membership_expires_at = datetime.utcnow() - timedelta(days=1)
        self.db.commit()
        self.request("POST", path + "other", 403)
        self.assertTrue(self.request("GET", self.prefix + "course")[1]["locked"])
        user.membership_expires_at = datetime.utcnow() + timedelta(days=30)
        user.stripe_subscription_id = "sub_two"
        self.db.commit()
        self.request("POST", path + "other")
        self.assertTrue(self.request("GET", self.prefix + "course")[1]["locked"])
        self.db.refresh(user)
        self.assertTrue(course_unlocked(self.db, user, "other"))

    def test_permanent_ownership_does_not_spend_pro_choice(self):
        self.fund(300)
        self.purchase("lifetime", uuid4())
        user = self.sign_in()
        user.membership_plan = "pro"
        self.db.commit()
        path = "user/learning/pro-course/"
        self.request("POST", path + "english_reading_writing", 409)
        self.request("POST", path + "other")
        user.membership_plan = "plus"
        self.db.commit()
        self.assertFalse(course_unlocked(self.db, self.sign_in(), "other"))
        self.assertFalse(self.request("GET", self.prefix + "course")[1]["locked"])

    def test_timed_purchase_is_scoped_and_retry_safe(self):
        self.fund(300)
        key = uuid4()
        purchase = self.purchase("three_month", key)
        self.assertEqual(purchase["data"]["days_left"], 90)
        self.assertEqual(purchase["data"]["diamonds"], 200)
        self.assertEqual(self.purchase("three_month", key), purchase)
        self.purchase("lifetime", key, 409)
        self.purchase("three_month", uuid4())
        self.assertEqual(self.db.query(AssetTransaction).one().source, "course:english_reading_writing")
        self.assertFalse(self.request("GET", self.prefix + "course")[1]["locked"])
        self.assertFalse(course_unlocked(self.db, self.sign_in(), "other"))
        self.request("GET", "user/learning/mental-math/bundle-access", 404)
        self.request("POST", "user/learning/mental-math/unlock-with-diamonds", 404, json={"tier": "lifetime"})
        self.request("POST", "user/learning/pro-course/mental_math", 404)
        self.assertEqual(self.db.query(UserRewards).one().diamonds, 200)

    def test_lifetime_purchase_after_insufficient_balance(self):
        self.fund(199)
        self.assertEqual(self.purchase("lifetime", uuid4(), 400)["detail"], "insufficient_diamonds")
        self.assertEqual(self.db.query(UserCourseEntitlement).count(), 0)
        self.assertEqual(self.db.query(AssetTransaction).count(), 0)
        balance = self.db.query(UserRewards).one()
        self.assertEqual(balance.diamonds, 199)
        balance.diamonds = 200
        self.db.commit()
        purchase = self.purchase("lifetime", uuid4())["data"]
        self.assertEqual(purchase["access_badge"], "full")
        self.assertEqual(purchase["diamonds"], 0)
        self.assertFalse(self.request("GET", self.prefix + "course")[1]["locked"])

    def test_premium_account_is_not_charged(self):
        self.fund(300)
        self.sign_in().membership_plan = "premium"
        self.db.commit()
        self.assertEqual(self.purchase("lifetime", uuid4())["data"]["access_badge"], "premium")
        self.assertEqual(self.db.query(AssetTransaction).count(), 0)

    def test_elite_access_ends_at_expiry_without_charging_diamonds(self):
        self.fund(300)
        user = self.sign_in()
        user.membership_plan = "elite"
        user.membership_expires_at = datetime.utcnow() + timedelta(days=1)
        self.db.commit()
        self.assertEqual(self.purchase("lifetime", uuid4())["data"]["access_badge"], "premium")
        self.assertEqual(self.db.query(AssetTransaction).count(), 0)
        user.membership_expires_at = datetime.utcnow() - timedelta(seconds=1)
        self.db.commit()
        self.assertTrue(self.request("GET", self.prefix + "course")[1]["locked"])

    def test_invalid_purchase_requests_are_rejected(self):
        self.fund(200)
        self.purchase("unknown", uuid4(), 422)
        self.request("POST", self.prefix + "unlock-with-diamonds", 422, json={"tier": "lifetime"})
        self.assertEqual(self.db.query(AssetTransaction).count(), 0)

    def test_expired_timed_course_can_be_unlocked_again(self):
        self.fund(200)
        self.purchase("three_month", uuid4())
        self.db.query(UserCourseEntitlement).one().expires_at = datetime.utcnow() - timedelta(days=1)
        self.db.commit()
        self.assertTrue(self.request("GET", self.prefix + "course")[1]["locked"])
        self.assertEqual(self.purchase("three_month", uuid4())["data"]["days_left"], 90)
        self.assertEqual(self.db.query(UserRewards).one().diamonds, 0)

    def test_free_course_and_feedback(self):
        self.sign_in()
        first, second = self.request("GET", self.prefix + "course")
        self.assertFalse(first["locked"])
        self.assertTrue(first["lessons"][0]["passage"] and first["lessons"][0]["wordBank"])
        for lesson in first["lessons"][1:]:
            self.assertEqual(set(lesson), {"number", "titleKey", "durationA"})
        self.assertTrue(second["locked"])
        for lesson in second["lessons"]:
            self.assertEqual(set(lesson), {"number", "titleKey", "durationA"})
        for endpoint in ("interpretation", "comparison"):
            self.request("POST", self.prefix + endpoint + "-feedback?lesson=1.2", 403,
                         json={"session_id": str(uuid4()), "answer": "test", "original_essay": "test"})
            self.request("POST", self.prefix + endpoint + "-feedback?lesson=2.1", 403,
                         json={"session_id": str(uuid4()), "answer": "test", "original_essay": "test"})

    def test_unlock_is_scoped_to_the_course_and_account(self):
        user = self.sign_in()
        grant = UserCourseEntitlement(user_id=user.id, course_key="other", diamond_tier="lifetime")
        self.db.add(grant)
        self.db.commit()
        self.assertTrue(self.request("GET", self.prefix + "course")[1]["locked"])
        grant.course_key = "english_reading_writing"
        self.db.commit()
        self.assertFalse(self.request("GET", self.prefix + "course")[1]["locked"])
        self.sign_in(2)
        self.assertTrue(self.request("GET", self.prefix + "course")[1]["locked"])

    def test_membership_expiry(self):
        user = self.sign_in()
        user.membership_plan = "premium"
        self.db.commit()
        second = self.request("GET", self.prefix + "course")[1]
        self.assertFalse(second["locked"])
        self.assertNotIn("wordBank", second["lessons"][0])
        for number in ("1.1", "1.2", "1.3"):
            self.db.add(ReadingProgress(user_id=user.id, lesson=number, preferred="B", completed=["B"]))
        self.db.commit()
        first, second = self.request("GET", self.prefix + "course")
        self.assertTrue(all(lesson["passage"] and lesson["wordBank"] for lesson in first["lessons"]))
        self.assertNotIn("passage", second["lessons"][1])
        self.assertTrue(second["lessons"][0]["wordBank"])
        user.membership_expires_at = datetime.utcnow() - timedelta(days=1)
        self.db.commit()
        self.assertTrue(self.request("GET", self.prefix + "course")[1]["locked"])
