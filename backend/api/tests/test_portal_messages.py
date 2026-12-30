import os
from unittest.mock import AsyncMock, patch

from sqlalchemy.orm import Session

from portal_case import PortalCase
from models import UserNotification
from utils.notification_events import notification_channel, schedule_notification_event


class NotificationTests(PortalCase):
    tables = (UserNotification,)

    def setUp(self):
        super().setUp()
        self.publisher = self.enterContext(patch("utils.notification_events._publisher"))
        self.sign_in(2)
        self.sign_in(1)
        self.db.add_all([UserNotification(id=i, user_id=uid, type="purchase", icon="purchase",
                                          title="Receipt", message=str(i))
                         for i, uid in enumerate([1, 2, 1], start=1)])
        self.db.commit()

    def feed(self, query=""):
        return self.request("GET", "notifications" + query)["data"]

    def test_cursor_pagination_keeps_full_unread_count(self):
        first = self.feed("?limit=1")
        self.assertEqual([n["id"] for n in first["notifications"]], [3])
        second = self.feed("?before_id=3")
        self.assertEqual([n["id"] for n in second["notifications"]], [1])
        self.assertEqual(second["unread_count"], 2)

    def test_read_one_and_read_all_are_account_scoped(self):
        self.request("PATCH", "notifications/2/read")
        self.publisher.publish.assert_not_called()
        self.request("PATCH", "notifications/3/read")
        self.publisher.publish.assert_called_once_with(notification_channel(1), "notification_changed")
        self.assertEqual(self.feed()["unread_count"], 1)
        self.request("PATCH", "notifications/mark-all-read")
        self.assertEqual(self.feed()["unread_count"], 0)
        self.sign_in(2)
        self.assertEqual(self.feed()["unread_count"], 1)

    def test_rollback_discards_event_and_commit_coalesces_updates(self):
        self.db.get(UserNotification, 1).is_read = True
        schedule_notification_event(self.db, 1)
        self.db.rollback()
        self.db.commit()
        self.publisher.publish.assert_not_called()
        self.assertEqual(self.feed()["unread_count"], 2)
        for _ in range(2):
            schedule_notification_event(self.db, 1)
        self.db.commit()
        self.publisher.publish.assert_called_once()

    def test_redis_outage_does_not_lose_read_state(self):
        self.publisher.publish.side_effect = ConnectionError("offline")
        self.request("PATCH", "notifications/mark-all-read")
        self.assertEqual(self.feed()["unread_count"], 0)

    def test_stream_rejects_anonymous_and_closes_failed_redis_connection(self):
        self.client.cookies.clear()
        self.request("GET", "notifications/events", 401)
        self.sign_in()
        redis = AsyncMock()
        redis.ping.side_effect = ConnectionError("offline")
        with patch("routes.notifications.SessionLocal", side_effect=lambda: Session(self.db.get_bind())), \
                patch("routes.notifications.create_async_redis_client", return_value=redis):
            self.request("GET", "notifications/events", 503)
        redis.aclose.assert_awaited_once()


class DashboardChatTests(PortalCase):
    def setUp(self):
        super().setUp()
        self.sign_in()
        self.enterContext(patch.dict(os.environ, {"OPENAI_API_KEY": "test-only"}))
        self.post = self.enterContext(patch("services.monkey_chat.requests.post"))
        self.knowledge = self.enterContext(patch("services.monkey_chat.get_platform_knowledge", return_value="Help"))

    def chat(self, message="Where is my dashboard?", locale="en", status=200):
        return self.request("POST", "monkey-chat", status, json={"message": message, "locale": locale})

    def test_validation_and_missing_dependencies(self):
        self.chat("", status=422)
        self.chat("a" * 1201, status=422)
        self.chat(locale="fr", status=422)
        with patch.dict(os.environ, {"OPENAI_API_KEY": ""}):
            self.assertEqual(self.chat()["message"], "openai_not_configured")
        self.knowledge.side_effect = RuntimeError("unavailable")
        self.assertEqual(self.chat()["message"], "knowledge_unavailable")
        self.post.assert_not_called()

    def test_timeout_and_malformed_output_use_localized_fallback(self):
        self.post.side_effect = TimeoutError("offline")
        en = self.chat()
        self.post.side_effect = None
        self.post.return_value.json.return_value = {"output_text": "invalid"}
        zh = self.chat(locale="zh")
        for result in (en, zh):
            self.assertFalse(result["success"])
            self.assertFalse(result["data"]["in_scope"])
            self.assertTrue(result["data"]["answer"])
        self.assertNotEqual(en["data"]["answer"], zh["data"]["answer"])

    def test_structured_response(self):
        self.post.return_value.json.return_value = {
            "output": [{"content": [{"text": '{"in_scope":true,"answer":"Open Dashboard"}'}]}]}
        self.assertEqual(self.chat()["data"], {"answer": "Open Dashboard", "in_scope": True})
