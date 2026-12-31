import os
from unittest.mock import patch
from uuid import uuid4

from portal_case import PortalCase
from models import ReadingProgress, UserCourseEntitlement
from services.reading_progress import LESSONS, learning_skip_enabled


def snapshot(path, activity="readPassage"):
    return dict(version=1, activity=activity, furthest=activity, screen="second", cover=False, intro=0,
                answers={path + ".review.readPassage": "true"}, annotations=[dict(start=2, end=5, tool="underline")],
                essayAnnotations=[], formatting="", revising=False)


def finished(path, lesson):
    state = snapshot(path, "selfAssessment")
    answers = {"centralIdeaChoice": lesson["centralIdeaQuestion"]["correctIndex"], "centralIdea": "two words",
               "connect.0": "example", "interpretation": "reasoning"}
    if path == "A":
        goals = lesson["reflectionActivity"]["goals"]
        answers.update(beforeReadingChoice=lesson["beforeReading"]["correctIndex"], firstIdea="first",
                       interpretationWriting="essay", reflection="reflection")
    else:
        goals = lesson["pathB"]["essayComparison"]["selfAssessmentGoals"]
        answers.update(initialEssay="draft " * 310, comparisonWriting="essay", compareClaims=1,
                       compareReasoning=lesson["pathB"]["compareReasoning"]["correctAnswer"],
                       examineOwnReasoning=2, returnToOriginalPosition=3)
        answers["comparisonTable.2"] = lesson["pathB"]["authorPosition"]["correctAnswer"]
        for key in ("comparisonTable.0.mine comparisonTable.1.mine authorPosition.explanation authorPosition.evidence "
                    "compareRelationship compareSupportingEvidence.mine authorSupportingEvidence explainReasoning "
                    "explainOwnReasoning identifyImprovement explainPositionChoice").split():
            answers[key] = "student response"
        for row in ("example", "claim", "reasoning"):
            for column in ("mine", "author"):
                answers[f"compareExamples.{row}.{column}"] = "text"
    for item in goals:
        answers["selfAssessment." + item["id"]] = "almost"
    for i, q in enumerate(lesson["vocabularyQuestions"]):
        answers[f"vocabularyQuestion.{i}"] = q["correctIndex"]
    for i, q in enumerate(lesson["connectPrompts"]):
        value = q["correctAnswer"]
        answers[f"connect.{i + 1}.choice"] = ",".join(map(str, sorted(value))) if isinstance(value, list) else value
    for i, q in enumerate(lesson["evidencePrompts"]):
        answers[f"evidence.{i}"] = q["check"]["expectedAnswer"]
    for target, source in [("vocabularyMatch", "vocabularyMatching"), ("evidenceConnection", "evidenceMatching")]:
        for i, value in enumerate(lesson[source]["correctDefinitionIndices"]):
            answers[f"{target}.{i}"] = value
    state["answers"] = {path + "." + k: str(v) for k, v in answers.items()}
    return state


class ReadingProgressTest(PortalCase):
    tables = (ReadingProgress, UserCourseEntitlement)
    root = "user/learning/english-reading-writing/progress"

    def put(self, action, path, revision, state=None, status=200, lesson="1.1"):
        return self.request("PUT", self.root + "/" + lesson, status,
                            json=dict(action=action, path=path, revision=revision, snapshot=state))

    def test_path_preference_and_lock_survive_exit(self):
        self.sign_in()
        self.assertIsNone(self.put("prefer", "B", 0)["active"])
        self.assertEqual(self.put("start", "A", 1)["active"], "A")
        self.put("start", "B", 2, status=409)
        self.put("prefer", "B", 2, status=409)
        self.put("complete", "B", 2, snapshot("B"), 409)
        self.put("save", "A", 2, snapshot("A"))
        self.put("save", "A", 2, snapshot("A"), 409)
        self.put("save", "A", 3, snapshot("A", "unknown"), 422)
        self.put("start", "B", 0, status=403, lesson="1.2")
        self.request("GET", self.root + "/1.2", 403)
        saved = self.request("GET", self.root + "/1.1")
        self.assertEqual(saved["sessions"]["A"], snapshot("A"))
        self.assertEqual(saved["active"], "A")
        self.assertNotIn("sessions", self.request("GET", self.root)[0])
        self.sign_in(2)
        self.assertEqual(self.request("GET", self.root), [])
        self.assertIsNone(self.request("GET", self.root + "/1.1"))
        self.put("start", "B", 0)
        self.put("start", "B", 0, status=403, lesson="2.1")
        self.put("start", "A", 0, status=404, lesson="1.99")

    @patch.dict(os.environ, ENVIRONMENT="production", LEARNING_SKIP="true")
    def test_skip_allows_both_paths_only_from_final_screen(self):
        self.sign_in()
        for revision, path in [(0, "A"), (2, "B")]:
            self.assertTrue(self.put("start", path, revision)["learningSkip"])
            self.assertTrue(self.request("GET", self.root + "/1.1")["learningSkip"])
            self.put("complete", path, revision + 1, snapshot(path), 422)
            final = snapshot(path, "selfAssessment")
            self.put("complete", path, revision + 1, {**final, "cover": True}, 422)
            self.put("complete", path, revision + 1, {**final, "furthest": "bad"}, 422)
            self.put("complete", path, revision, final, 409)
            done = self.put("complete", path, revision + 1, final)
            self.assertIn(path, done["completed"])
            self.assertIsNone(done["active"])
        self.put("start", "A", 0, lesson="1.2")
        self.put("start", "A", 0, status=403, lesson="2.1")

    @patch.dict(os.environ, ENVIRONMENT="production", LEARNING_SKIP="false")
    def test_skip_fails_closed_and_cannot_be_requested_by_client(self):
        self.sign_in()
        self.assertFalse(self.put("start", "A", 0)["learningSkip"])
        final = snapshot("A", "selfAssessment")
        self.request("PUT", self.root + "/1.1", 422, json=dict(
            action="complete", path="A", revision=1, snapshot=final, learningSkip=True))
        self.put("complete", "A", 1, final, 422)
        del os.environ["LEARNING_SKIP"]
        self.assertFalse(self.request("GET", self.root + "/1.1")["learningSkip"])
        self.put("complete", "A", 1, final, 422)

    @patch.dict(os.environ, LEARNING_SKIP="true")
    def test_skip_only_depends_on_backend_flag(self):
        os.environ.pop("ENVIRONMENT", None)
        self.assertTrue(learning_skip_enabled())
        for environment in ("development", "production", "staging"):
            with self.subTest(environment=environment), patch.dict(os.environ, ENVIRONMENT=environment):
                self.assertTrue(learning_skip_enabled())
                for value in ("", "false", "1", "invalid"):
                    os.environ["LEARNING_SKIP"] = value
                    self.assertFalse(learning_skip_enabled())

    def test_out_of_order_history_cannot_skip_a_missing_lesson(self):
        user = self.sign_in()
        user.membership_plan = "premium"
        self.db.add(ReadingProgress(user_id=user.id, lesson="1.2", preferred="A", completed=["A"]))
        self.db.commit()
        self.request("GET", self.root + "/1.2", 403)
        self.put("prefer", "B", 0, status=403, lesson="1.3")
        self.put("start", "A", 0, status=403, lesson="2.1")
        self.db.add(ReadingProgress(user_id=user.id, lesson="1.1", preferred="A", completed=["B"], active="A"))
        self.db.commit()
        self.assertEqual(self.request("GET", self.root + "/1.2")["completed"], ["A"])
        self.assertEqual(self.put("start", "B", 0, lesson="1.3")["active"], "B")
        self.request("GET", self.root + "/2.1", 403)
        self.sign_in(2)
        self.request("GET", self.root + "/1.2", 403)

    def test_server_grading_required_and_completed_path_never_relocks(self):
        user = self.sign_in()
        user.membership_plan = "premium"
        self.db.commit()
        for position, lesson in enumerate(LESSONS):
            first, second = ("B", "A") if position % 2 else ("A", "B")
            for index, path in enumerate([first, second]):
                revision = index * 3
                self.put("start", path, revision, lesson=lesson)
                data = finished(path, LESSONS[lesson])
                self.put("complete", path, revision + 1, data, 422, lesson)
                row = self.db.get(ReadingProgress, (1, lesson), populate_existing=True)
                row.grades = {**row.grades, path: {
                    "connect.0": {"answer": "example", "result": {"passed": True}},
                    "interpretation": {"answer": "reasoning", "result": {"passed": True}},
                    "writing": {"result": {"completed": True, "latest": {"answer": "essay"}}},
                }}
                self.db.commit()
                done = self.put("complete", path, revision + 1, data, lesson=lesson)
                self.db.refresh(user)
                self.assertIsNotNone(user.last_learning_activity_at)
                self.assertIsNone(done["active"])
                self.assertEqual(done["completed"], [first, second][:index + 1])
                if lesson == "1.1":
                    self.assertIsNone(self.request("GET", self.root + "/1.2"))
                    self.request("GET", self.root + "/1.3", 403)
                self.assertIsNone(self.put("start", path, revision + 2, lesson=lesson)["active"])
            self.assertEqual(set(self.request("GET", self.root + "/" + lesson)["sessions"]), {"A", "B"})

    def test_short_feedback_belongs_to_the_active_path(self):
        self.sign_in()
        self.put("start", "B", 0)
        url = "user/learning/english-reading-writing/check-short-answer"
        body = dict(lesson="1.1", path="A", question="connect.0", answer="Example.")
        with patch("services.english_short_answers.check", return_value={"passed": True}) as check:
            self.request("POST", url, 409, json=body)
            check.assert_not_called()
            self.request("POST", url, json={**body, "path": "B"})
        saved = self.request("GET", self.root + "/1.1")
        self.assertTrue(saved["grades"]["B"]["connect.0"]["result"]["passed"])

    def test_essay_history_survives_expired_cache_without_grading_twice(self):
        self.sign_in()
        self.put("start", "A", 0)
        url = "user/learning/english-reading-writing/interpretation-feedback"
        body = dict(path="A", session_id=str(uuid4()), answer="example " * 125)
        self.enterContext(patch.dict(os.environ, {"LEARNING_OPENAI_API_KEY": "test", "LEARNING_OPENAI_MODEL": "mock"}))
        cache = self.enterContext(patch("services.english_reading_writing._session_store")).return_value
        cache.get.return_value = None
        grade = self.enterContext(patch("services.english_reading_writing._grade"))
        result = self.enterContext(patch("services.english_reading_writing._submission_result"))
        result.side_effect = lambda number, answer, *args: dict(id=number, answer=answer, mastered=False)
        first = self.request("POST", url, json=body)
        self.assertEqual(self.request("POST", url, json=body), first)
        grade.assert_called_once()
        revised = self.request("POST", url, json={**body, "answer": "revision " * 130})
        self.assertEqual(revised["latest"]["id"], 2)
        self.assertEqual(revised["original"], first["original"])
        stored = self.request("GET", self.root + "/1.1")["grades"]["A"]["writing"]
        self.assertEqual(stored["result"], revised)
        self.assertNotIn("submissions", stored)
