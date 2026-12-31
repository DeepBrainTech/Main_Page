from unittest.mock import patch

from portal_case import PortalCase
from config.cognitive import LEVEL_DIMENSIONS, quest_scores
from models import (
    AssetTransaction, CommerceOperation, User, UserAssessmentAnswer, UserAssessmentSession,
    UserAssessmentTopicStat, UserCheckIn, UserGamePlayByDay, UserNotification,
    UserQuestProgress, UserRewards, UserTaskClaim,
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
    tables = (UserRewards, UserCheckIn, UserGamePlayByDay, UserTaskClaim, AssetTransaction, UserNotification)

    def setUp(self):
        super().setUp()
        self.sign_in()
        self.today = self.enterContext(patch.object(rewards, "_today_in_tz", return_value="2026-12-31"))
        self.enterContext(patch.object(rewards, "_this_month_in_tz", return_value="2026-12"))

    def test_calendar_rollover_and_duplicate_check_in(self):
        for day in ("2026-12-31", "2026-12-31", "2027-01-01"):
            self.today.return_value = day
            self.request("POST", "user/check-in")
        self.assertEqual(self.db.query(UserCheckIn).count(), 2)
        self.assertEqual(self.db.query(UserRewards).one().coins, 400)

    def test_task_bonus_uses_eligible_coins_only(self):
        self.db.get(User, 1).membership_plan = "premium"
        self.db.add(UserGamePlayByDay(user_id=1, game_mode=rewards.GAME_MODE_DAILY_1,
                                      play_date="2026-12-31", count=1))
        self.db.commit()
        self.request("POST", "user/tasks/claim?task_id=daily-1")
        self.assertEqual(self.db.query(UserRewards).one().coins, 230)

    def test_daily_and_monthly_claims_require_progress_and_pay_once(self):
        for task in ("daily-1", "daily-2", "monthly-1"):
            result = self.request("POST", "user/tasks/claim?task_id=" + task, 400)
            self.assertEqual(result["detail"], "task_not_completed")
        for mode in (rewards.GAME_MODE_DAILY_1, rewards.GAME_MODE_DAILY_2):
            self.db.add(UserGamePlayByDay(user_id=1, game_mode=mode, play_date="2026-12-31",
                                          count=rewards.MONTHLY_TARGET))
        self.db.commit()
        for task in ("daily-1", "daily-2", "monthly-1"):
            url = "user/tasks/claim?task_id=" + task
            self.request("POST", url)
            self.assertEqual(self.request("POST", url, 400)["detail"], "already_claimed")
        self.assertEqual(self.db.query(UserTaskClaim).count(), 3)
        self.sign_in(2)
        self.request("POST", "user/tasks/claim?task_id=daily-1", 400)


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
