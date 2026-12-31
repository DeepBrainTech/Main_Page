from datetime import datetime
from unittest.mock import patch

from portal_case import PortalCase
from config.cognitive import LEVEL_DIMENSIONS, quest_scores
from models import (
    AssetTransaction, CommerceOperation, User, UserAssessmentAnswer, UserAssessmentSession,
    UserAssessmentTopicStat, UserCheckIn, UserGamePlayByDay, UserGameReward, UserGamePlayed, UserNotification,
    UserQuestProgress, UserRewards, UserTaskClaim, UserLearningPracticeReport, UserLearningPracticeReportAnswer,
)
from services import rewards, quest


class QuestTests(PortalCase):
    tables = (UserRewards, AssetTransaction, CommerceOperation, UserNotification,
              UserQuestProgress)

    def setUp(self):
        super().setUp()
        self.publisher = self.enterContext(patch("utils.notification_events._publisher"))
        self.sign_in()

    def complete(self, level, stars, status=200):
        return self.request("POST", f"user/quest/levels/{level}/complete", status, json={"stars": stars})

    def progress(self):
        return self.request("GET", "user/quest/progress")["data"]["progress"]

    def test_locked_and_invalid_levels_do_not_credit(self):
        self.complete(2, 3, 409)
        for level in (0, 85):
            self.complete(level, 1, 422)
        for stars in (-1, 4, 1.5, True, "2"):
            self.complete(1, stars, 422)
        self.assertEqual(self.progress(), [])
        self.assertEqual(self.db.query(AssetTransaction).count(), 0)

    def test_quest_replay_counts_without_completing_the_game_task(self):
        self.complete(1, 3)
        user = self.db.get(User, 1)
        self.assertIsNotNone(user.last_quest_completed_at)
        user.last_quest_completed_at = None
        self.db.commit()
        self.complete(1, 0)
        self.db.refresh(user)
        self.assertIsNotNone(user.last_quest_completed_at)
        self.assertIsNone(user.last_game_completed_at)

    def test_first_clear_uses_member_rate_once(self):
        base = self.complete(1, 1)["data"]["coins"]
        member = self.sign_in(2)
        member.membership_plan = "elite"
        self.db.commit()
        self.assertEqual(self.complete(1, 2)["data"]["coins"], base + base // 4)
        self.assertEqual(self.complete(1, 3)["data"]["coins"], 0)

    def test_replay_keeps_best_stars_and_credits_once(self):
        coins = self.complete(1, 1)["data"]["coins"]
        self.assertGreater(coins, 0)
        for stars in (1, 3, 2):
            self.assertEqual(self.complete(1, stars)["data"]["coins"], 0)
        self.assertEqual(self.progress(), [3])
        self.assertEqual(self.db.query(UserRewards).one().coins, coins)
        self.assertEqual(self.db.query(AssetTransaction).count(), 1)
        self.sign_in(2)
        self.assertEqual(self.progress(), [])
        self.complete(2, 3, 409)
        self.assertEqual(self.complete(1, 0)["data"]["progress"], [0])

    def test_only_new_players_or_best_score_changes_publish(self):
        from utils.notification_events import LEADERBOARD_CHANNEL

        self.complete(1, 0)
        self.complete(2, 0)
        self.complete(1, 3)
        self.complete(1, 2)
        self.complete(1, 3)
        events = [call.args for call in self.publisher.publish.call_args_list
                  if call.args[0] == LEADERBOARD_CHANNEL]
        self.assertEqual(events, [(LEADERBOARD_CHANNEL, "changed")] * 2)

    def test_rank_event_requires_outer_commit_and_redis_failure_preserves_progress(self):
        from utils.notification_events import schedule_leaderboard_event

        with self.db.begin_nested():
            schedule_leaderboard_event(self.db)
        self.publisher.publish.assert_not_called()
        self.db.rollback()
        self.db.commit()
        self.publisher.publish.assert_not_called()
        self.publisher.publish.side_effect = ConnectionError("offline")
        self.complete(1, 2)
        self.assertEqual(self.progress(), [2])

    def test_failed_reward_rolls_back_and_allows_retry(self):
        with patch.object(quest, "credit_first_clear", side_effect=RuntimeError("offline")):
            with self.assertRaises(RuntimeError):
                self.complete(1, 3)
        self.assertEqual(self.progress(), [])
        self.publisher.publish.assert_not_called()
        self.assertGreater(self.complete(1, 3)["data"]["coins"], 0)

    def test_all_worlds_and_finales_contribute_to_ranking(self):
        self.assertEqual(len(LEVEL_DIMENSIONS), 84)
        self.assertEqual(set(quest_scores([]).values()), {0})
        for i in range(1, 85):
            self.db.add(UserQuestProgress(user_id=1, level=i, stars=3))
            if i % 7 == 0:
                self.assertEqual(len(LEVEL_DIMENSIONS[i - 1]), 6)
        self.db.commit()
        scores = self.request("GET", "user/quest/progress")["data"]["scores"]
        self.assertEqual(len(scores), 6)
        self.assertEqual(set(scores.values()), {100})
        row = self.db.query(quest.leaderboard_scores(self.db)).one()
        self.assertEqual(row.total, 6 * quest.SCORE_SCALE)


class RewardTests(PortalCase):
    tables = (UserRewards, UserCheckIn, UserGamePlayByDay, UserTaskClaim, UserGameReward, UserGamePlayed,
              AssetTransaction, UserNotification, UserLearningPracticeReport, UserLearningPracticeReportAnswer)

    def setUp(self):
        super().setUp()
        self.sign_in()
        self.today = self.enterContext(patch.object(rewards, "_today_in_tz", return_value="2026-12-31"))

    def complete_daily_goals(self, now):
        user = self.db.get(User, 1)
        for field in ("last_game_completed_at", "last_learning_activity_at", "last_quest_completed_at"):
            rewards.record_daily_activity(self.db, user, field, now)
            self.db.commit()

    def test_two_weeks_without_check_in_or_coin_claims(self):
        from datetime import timedelta

        for day in range(1, 15):
            now = datetime(2026, 12, 26, 12) + timedelta(days=day)
            self.today.return_value = now.date().isoformat()
            self.complete_daily_goals(now)
            self.complete_daily_goals(now)
            data = self.request("GET", "user/rewards")["data"]
            self.assertEqual(data["weekly_completed"], (day - 1) % 7 + 1)
            self.assertEqual(data["task_claimed_today"], [])
            self.assertEqual((data["diamonds"], data["flowers"]), (30 * (day // 7), 3 * (day // 7)))
        self.assertEqual(self.db.query(UserCheckIn).count(), 0)
        notices = self.db.query(UserNotification).filter_by(type="weekly_task_reward").all()
        self.assertEqual(len(notices), 2)
        self.assertFalse(notices[0].is_read)
        self.assertEqual(notices[0].notification_metadata["diamonds"], 30)
        self.assertEqual(notices[0].notification_metadata["flowers"], 3)
        self.request("POST", "user/tasks/claim?task_id=daily-bonus")
        self.assertEqual(self.db.query(AssetTransaction).filter_by(source="task:weekly").count(), 2)

    def test_missed_task_resets_progress_even_with_check_ins(self):
        for day in range(1, 8):
            now = datetime(2026, 12, day, 12)
            self.today.return_value = now.date().isoformat()
            if day != 3:
                self.complete_daily_goals(now)
            self.request("POST", "user/check-in")
        data = self.request("GET", "user/rewards")["data"]
        self.assertEqual((data["weekly_completed"], data["diamonds"]), (4, 20))
        self.assertEqual(self.db.query(UserNotification).filter_by(type="weekly_task_reward").count(), 0)
        self.today.return_value = "2026-12-09"
        self.assertEqual(self.request("GET", "user/rewards")["data"]["weekly_completed"], 0)

    def test_weekly_progress_uses_local_dates(self):
        self.db.info["user_timezone"] = "America/New_York"
        self.complete_daily_goals(datetime(2027, 1, 1, 1))
        self.complete_daily_goals(datetime(2027, 1, 1, 4))
        self.assertEqual(self.db.query(UserTaskClaim).one().claimed_date, "2026-12-31")
        self.complete_daily_goals(datetime(2027, 1, 1, 6))
        self.today.return_value = "2027-01-01"
        self.assertEqual(self.request("GET", "user/rewards")["data"]["weekly_completed"], 2)

    def test_calendar_rollover_and_duplicate_check_in(self):
        for day in ("2026-12-31", "2026-12-31", "2027-01-01"):
            self.today.return_value = day
            self.request("POST", "user/check-in")
        self.assertEqual(self.db.query(UserCheckIn).count(), 2)
        self.assertEqual(self.db.query(UserRewards).one().coins, 400)

    def test_task_bonus_uses_eligible_coins_only(self):
        self.db.get(User, 1).membership_plan = "premium"
        self.db.get(User, 1).last_game_completed_at = datetime(2026, 12, 31)
        self.db.commit()
        self.request("POST", "user/tasks/claim?task_id=daily-1")
        self.assertEqual(self.db.query(UserRewards).one().coins, 230)

    def test_daily_claims_require_progress_and_pay_once(self):
        tasks = ("daily-bonus", "daily-1", "daily-learning", "daily-test")
        self.db.add(UserGamePlayByDay(user_id=1, game_mode="chessmater", play_date="2026-12-31", count=20))
        self.db.commit()
        for task in tasks:
            result = self.request("POST", "user/tasks/claim?task_id=" + task, 400)
            self.assertEqual(result["detail"], "task_not_completed")
        for retired in ("monthly-1", "daily-2"):
            result = self.request("POST", "user/tasks/claim?task_id=" + retired, 400)
            self.assertEqual(result["detail"], "invalid_task_id")
        user = self.db.get(User, 1)
        user.last_game_completed_at = user.last_learning_activity_at = datetime(2026, 12, 31)
        self.db.commit()
        self.request("POST", "user/tasks/claim?task_id=daily-bonus", 400)
        user.last_quest_completed_at = datetime(2026, 12, 31)
        self.db.commit()
        for task, balance in zip(tasks, (100, 300, 600, 800)):
            url = "user/tasks/claim?task_id=" + task
            self.assertEqual(self.request("POST", url)["data"]["coins"], balance)
            self.assertEqual(self.request("POST", url, 400)["detail"], "already_claimed")
        self.assertEqual(self.db.query(UserTaskClaim).count(), 4)
        self.sign_in(2)
        self.request("POST", "user/tasks/claim?task_id=daily-1", 400)
        self.sign_in()
        self.today.return_value = "2027-01-01"
        self.assertFalse(any(self.request("GET", "user/rewards")["data"]["daily_progress"].values()))

    def test_practice_report_does_not_complete_course_lesson(self):
        self.today.return_value = datetime.utcnow().date().isoformat()
        for count in (1, 12):
            answers = [dict(topic_key="secret1", question_text=str(i), user_answer="1") for i in range(count)]
            self.request("POST", "user/learning/progress/practice-report", json={
                "subject_key": "sample", "module_key": "lesson1", "topic_key": "secret1",
                "total_questions": count, "answers": answers,
            })
            progress = self.request("GET", "user/rewards")["data"]["daily_progress"]
            self.assertEqual(progress["daily-learning"], 0)

    def test_local_day_boundary(self):
        self.db.get(User, 1).last_game_completed_at = datetime(2027, 1, 1, 1)
        self.db.commit()
        for zone, expected in (("America/New_York", 1), ("UTC", 0)):
            result = self.request("GET", "user/rewards", headers={"X-User-Timezone": zone})
            self.assertEqual(result["data"]["daily_progress"]["daily-1"], expected)

    def test_only_launch_counts_and_claims_are_daily(self):
        self.today.return_value = datetime.utcnow().date().isoformat()
        path = "user/tasks/claim?task_id=daily-1"
        self.request("POST", "user/learning/hint", 404, json={})
        self.request("POST", "user/tasks/claim?task_id=daily-learning", 400)
        self.request("POST", "games/play-record", json={"game_key": "unknown"})
        self.request("POST", path, 400)
        for key in ("sudoku", "mathchess", "sudoku"):
            self.request("POST", "games/play-record", json={"game_key": key})
        self.assertEqual(self.request("POST", path)["data"]["coins"], 200)
        self.assertEqual(self.request("POST", path, 400)["detail"], "already_claimed")
        self.assertEqual(self.db.query(UserRewards).one().coins, 200)

    @patch("services.game_sessions.validate_game_signing")
    @patch("services.game_sessions.create_game_token", return_value=("test-game-session", 300))
    def test_token_launch_but_not_refresh_or_tutor_completes_game(self, create, validate):
        self.today.return_value = datetime.utcnow().date().isoformat()
        self.request("GET", "games/chessmater/session")
        self.request("GET", "games/drchenai/session")
        self.assertFalse(self.request("GET", "user/rewards")["data"]["daily_progress"]["daily-1"])
        self.request("POST", "games/quantumgo/token")
        self.assertEqual(self.request("POST", "user/tasks/claim?task_id=daily-1")["data"]["coins"], 200)


class AssessmentTests(PortalCase):
    tables = (UserAssessmentSession, UserAssessmentAnswer, UserAssessmentTopicStat)
    path = "user/assessments"

    def setUp(self):
        super().setUp()
        self.sign_in()

    def save(self, day, correct=False, subject="memory"):
        date = f"2026-12-{day:02d}T12:00:"
        result = self.request("POST", self.path, json={
            "subject": subject, "started_at": date + "00", "finished_at": date + "10",
            "duration_seconds": 10, "total_questions": 1, "correct_count": int(correct),
            "accuracy": 100 if correct else 0,
            "topic_stats": [{"topic_key": "grid", "total": 1, "correct": int(correct),
                             "accuracy": 100 if correct else 0}],
            "answers": [{"topic_key": "grid", "question_text": "Match?", "is_correct": correct,
                         "is_timeout": not correct, "time_spent_ms": 10000}],
        })
        return result["data"]["session_id"]

    def get(self, suffix="", status=200):
        return self.request("GET", self.path + suffix, status).get("data")

    def test_history_detail_and_pagination(self):
        self.assertEqual(self.get("?subject=memory")["total"], 0)
        first = self.save(1)
        second = self.save(2, True)
        self.save(3, subject="focus")
        self.assertEqual(self.get(f"/{first}")["answers"][0]["is_timeout"], True)
        self.assertEqual(self.get(f"/{second}")["topic_stats"][0]["accuracy"], 100)
        page = self.get("?subject=memory&limit=1&offset=1")
        self.assertEqual(page["total"], 2)
        self.assertEqual([row["id"] for row in page["list"]], [first])
        self.get("?limit=101", 422)
        self.get("?offset=-1", 422)

    def test_compare_and_chronological_trend(self):
        first = self.save(1)
        self.get(f"/{first}/compare", 404)
        second = self.save(2, True)
        self.assertEqual(self.get(f"/{second}/compare")["target_session_id"], first)
        diff = self.get(f"/{first}/compare?target_session_id={second}")
        self.assertEqual((diff["accuracy_delta"], diff["correct_count_delta"]), (100, 1))
        third = self.save(3)
        points = self.get("/history/trend?subject=memory&limit=2")["points"]
        self.assertEqual([p["session_id"] for p in points], [second, third])

    def test_subject_and_account_isolation(self):
        other = self.save(1)
        focus = self.save(2, subject="focus")
        self.get(f"/{other}/compare?target_session_id={focus}", 404)
        self.sign_in(2)
        self.get(f"/{other}", 404)
        self.assertEqual(self.get("/history/trend?subject=memory")["points"], [])
        own = self.save(3)
        self.get(f"/{own}/compare?target_session_id={other}", 404)
        self.get(f"/{other}/compare?target_session_id={own}", 404)
