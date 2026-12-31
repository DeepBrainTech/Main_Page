import json
import os
from unittest.mock import patch

import requests

from portal_case import PortalCase
from db_models.reading import ReadingProgress
from config.english_reading_writing import COURSE_UNITS
from config.english_short_answers import FOLLOW_UP, REASONING
from models import UserCourseEntitlement
from services import english_reading_writing as writing


class ShortAnswerTests(PortalCase):
    tables = (UserCourseEntitlement, ReadingProgress)
    url = "user/learning/english-reading-writing/check-short-answer"

    def setUp(self):
        super().setUp()
        self.sign_in()
        self.enterContext(patch.dict(os.environ, {
            "LEARNING_OPENAI_API_KEY": "test-only", "LEARNING_OPENAI_MODEL": "mock",
        }))
        self.store = self.enterContext(patch.object(writing, "_session_store")).return_value
        self.store.get.return_value = None
        self.post = self.enterContext(patch.object(writing.requests, "post"))
        self.body = {
            "lesson": "1.1", "question": "interpretation",
            "answer": "Van der Waals proposed a prediction. Testing it could prove the new theory wrong.",
        }

    def grade(self, **changes):
        return self.request("POST", self.url, json={**self.body, **changes})

    def provider(self, **fields):
        result = {"original": True, "hint": "", **fields}
        self.post.return_value.json.return_value = {
            "status": "completed", "output": [{"type": "message", "content": [
                {"type": "output_text", "text": json.dumps(result)},
            ]}],
        }

    def test_all_lessons_get_their_own_passage_and_criteria(self):
        self.request("POST", self.url, 403, json={**self.body, "lesson": "1.2"})
        self.post.assert_not_called()
        for unit in COURSE_UNITS:
            for lesson in unit["lessons"]:
                self.db.add(ReadingProgress(user_id=1, lesson=lesson["number"], preferred="A", completed=["A"]))
        self.db.commit()
        self.enterContext(patch("routes.english_reading_writing.course_unlocked", return_value=True))
        for unit in COURSE_UNITS:
            for lesson in unit["lessons"]:
                number = lesson["number"]
                for question, keys in [("interpretation", REASONING[number]), ("connect.0", FOLLOW_UP)]:
                    with self.subTest(lesson=number, question=question):
                        self.provider(**dict.fromkeys(keys, True))
                        feedback = self.grade(lesson=number, question=question)
                        self.assertTrue(feedback["passed"])
                        self.assertEqual(list(feedback["criteria"]), list(keys))
                        payload = self.post.call_args.kwargs["json"]
                        self.assertFalse(payload["store"])
                        context = json.loads(payload["input"][0]["content"].split("\n", 1)[1])
                        self.assertEqual(context["passage"], " ".join(lesson["passage"]))
                        self.assertEqual(list(context["criteria"]), list(keys))
                        if question == "connect.0":
                            self.assertEqual(context["matching"], lesson["evidenceMatching"]["terms"])

    def test_reassigned_lesson_number_does_not_reuse_feedback(self):
        self.provider(prediction=True, risk=True, detail=True)
        self.grade()
        original_key = self.store.get.call_args.args[0]
        with patch.dict(COURSE_UNITS[0]["lessons"][0], passage=["A different reading."]):
            self.grade()
        self.assertNotEqual(original_key, self.store.get.call_args.args[0])

    def test_local_checks_do_not_call_provider(self):
        lesson = COURSE_UNITS[0]["lessons"][0]
        for text, issue in [
            ("asdfghjkl", "empty"), ("This is my answer. This is my answer.", "empty"),
            ("I have only one sentence.", "length"),
            ("One sentence. Then another one. Here is more. Another. Finally done.", "length"),
            (lesson["passage"][0].upper(), "copy"),
            (lesson["interpretation"]["example"], "copy"),
            (lesson["evidenceFollowUp"]["sentenceStarter"], "copy"),
        ]:
            self.assertEqual(self.grade(answer=text), {"passed": False, "issue": issue})
        self.post.assert_not_called()

    def test_missing_criterion_copy_and_cache(self):
        self.provider(prediction=True, risk=False, detail=True, hint="What might a test reveal?")
        result = self.grade(locale="zh")
        self.assertFalse(result["passed"])
        self.assertFalse(result["criteria"]["risk"])
        self.assertIn("Simplified Chinese", self.post.call_args.kwargs["json"]["input"][0]["content"])
        self.store.get.return_value = self.store.set.call_args.args[1]
        self.assertEqual(self.grade(locale="zh"), result)
        self.post.assert_called_once()
        self.store.get.return_value = None
        self.provider(prediction=True, risk=True, detail=True, original=False)
        self.assertEqual(self.grade(), {"passed": False, "issue": "copy"})

    def test_provider_failure_closed_and_retryable(self):
        self.provider(prediction="false", risk=True, detail=True)
        self.request("POST", self.url, 503, json=self.body)
        self.post.side_effect = requests.Timeout()
        self.request("POST", self.url, 503, json=self.body)
        self.store.set.assert_not_called()

    def test_access_and_unknown_question(self):
        self.request("POST", self.url, 403, json={**self.body, "lesson": "2.1"})
        self.request("POST", self.url, 422, json={**self.body, "lesson": "1.99"})
        self.request("POST", self.url, 422, json={**self.body, "question": "centralIdea"})
        self.client.cookies.clear()
        self.request("POST", self.url, 401, json=self.body)
        self.post.assert_not_called()
