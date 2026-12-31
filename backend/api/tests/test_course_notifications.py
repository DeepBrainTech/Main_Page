import asyncio
from config.learning_commerce import LEARNING_BUNDLE_COMMERCE
from schemas import CourseUnlockDiamondsBody
from services.learning_commerce import unlock_course_with_diamonds
from datetime import datetime, timedelta
from unittest.mock import patch
from uuid import uuid4

from portal_case import PortalCase
from models import AssetTransaction, CommerceOperation, UserCourseEntitlement, UserNotification, UserRewards
from services.course_notifications import send_reminders


class CourseNotificationTests(PortalCase):
    tables = (UserCourseEntitlement, UserRewards, UserNotification, AssetTransaction, CommerceOperation)

    def setUp(self):
        super().setUp()
        self.user = self.sign_in()
        self.db.add(UserRewards(user_id=1, diamonds=600))
        self.db.commit()
        self.publish = self.enterContext(patch("utils.notification_events._publisher"))

    def buy(self, course="english-reading-writing", tier="three_month", key=None, status=200):
        return self.request("POST", f"user/learning/{course}/unlock-with-diamonds", status,
                            params={"request_id": str(key or uuid4())}, json={"tier": tier})

    def notices(self):
        self.db.expire_all()
        return self.db.query(UserNotification).order_by(UserNotification.id).all()

    def test_one_receipt_per_debit_and_replay(self):
        key = uuid4()
        self.buy(key=key)
        self.buy(key=key)
        self.buy()
        notice, = self.notices()
        self.assertEqual(notice.type, "course_unlocked")
        self.assertEqual(notice.notification_metadata["course_key"], "english_reading_writing")
        self.assertEqual(notice.notification_metadata["diamonds"], 100)
        self.assertEqual(notice.notification_metadata["duration_days"], 90)
        ent = self.db.query(UserCourseEntitlement).one()
        self.assertEqual(notice.notification_metadata["expires_at"], ent.expires_at.isoformat() + "Z")
        self.assertEqual(notice.source_event_id, f"asset-transaction:{self.db.query(AssetTransaction).one().id}")
        self.publish.publish.assert_called_once()
        feed = self.request("GET", "notifications")["data"]
        self.assertEqual(feed["unread_count"], 1)
        self.assertEqual(feed["notifications"][0]["metadata"], notice.notification_metadata)

    def test_failed_or_free_access_does_not_notify(self):
        self.db.query(UserRewards).one().diamonds = 0
        self.db.commit()
        self.buy(status=400)
        self.user.membership_plan = "premium"
        self.db.commit()
        self.buy()
        self.assertEqual(self.notices(), [])
        self.publish.publish.assert_not_called()

    def test_renewal_resets_reminders_and_lifetime_stops_them(self):
        self.enterContext(patch.dict(LEARNING_BUNDLE_COMMERCE, {
            "renewable": LEARNING_BUNDLE_COMMERCE["english_reading_writing"],
        }))

        def renew(tier="three_month"):
            asyncio.run(unlock_course_with_diamonds(
                "renewable", CourseUnlockDiamondsBody(tier=tier), self.user, self.db, uuid4()
            ))

        renew()
        end = self.db.query(UserCourseEntitlement).one().expires_at
        self.assertEqual(send_reminders(self.db, end - timedelta(days=6)), 1)
        renew()
        first, warning, renewal = self.notices()
        self.assertEqual(first.type, "course_unlocked")
        self.assertEqual(warning.notification_metadata["stage"], "7d")
        self.assertEqual(renewal.type, "course_renewed")
        new_end = self.db.query(UserCourseEntitlement).one().expires_at
        self.assertGreater(new_end, end)
        self.assertEqual(renewal.notification_metadata["expires_at"], new_end.isoformat() + "Z")
        self.assertEqual(send_reminders(self.db, end), 0)
        self.assertEqual(send_reminders(self.db, new_end - timedelta(days=6)), 1)
        renew("lifetime")
        receipt = self.notices()[-1]
        self.assertEqual(receipt.type, "course_unlocked")
        self.assertIsNone(receipt.notification_metadata["expires_at"])
        self.assertEqual(receipt.notification_metadata["diamonds"], 200)
        self.assertEqual(send_reminders(self.db, new_end), 0)

    def test_deadlines_are_exclusive_retry_safe_and_account_scoped(self):
        self.buy()
        end = self.db.query(UserCourseEntitlement).one().expires_at
        self.assertEqual(send_reminders(self.db, end - timedelta(days=8)), 0)
        for days in (7, 1, 0):
            now = end - timedelta(days=days)
            self.assertEqual(send_reminders(self.db, now), 1)
            self.assertEqual(send_reminders(self.db, now), 0)
        rows = self.notices()[1:]
        self.assertEqual([r.type for r in rows], ["course_expiring", "course_expiring", "course_expired"])
        self.assertEqual([r.notification_metadata["stage"] for r in rows], ["7d", "1d", "expired"])
        self.assertEqual(self.publish.publish.call_count, 4)
        self.sign_in(2)
        self.assertEqual(self.request("GET", "notifications")["data"]["unread_count"], 0)

    def test_skip_obsolete_reminders_and_respect_premium_coverage(self):
        now = datetime.utcnow()
        self.db.add(UserCourseEntitlement(user_id=1, course_key="english_reading_writing",
                                          diamond_tier="three_month", expires_at=now + timedelta(hours=3)))
        self.user.membership_plan = "premium"
        self.user.membership_expires_at = now + timedelta(days=2)
        self.db.commit()
        self.assertEqual(send_reminders(self.db, now), 0)
        self.assertEqual(send_reminders(self.db, now + timedelta(days=1)), 0)
        self.user.membership_expires_at = None
        self.db.commit()
        self.assertEqual(send_reminders(self.db, now), 0)
        self.user.membership_expires_at = now - timedelta(days=1)
        self.db.commit()
        self.assertEqual(send_reminders(self.db, now), 1)
        self.assertEqual(self.notices()[0].notification_metadata["stage"], "1d")
