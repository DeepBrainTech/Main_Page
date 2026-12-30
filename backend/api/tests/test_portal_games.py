from unittest.mock import patch
from uuid import uuid4

from portal_case import PortalCase
from models import (
    AssetTransaction, CommerceOperation, GameLike, UserGamePlayed, UserGamePlayByDay,
    UserGameReward, UserHomeSystemInventory, UserHomeSystemLoadout, UserNotification,
    UserQuestProgress, UserRewards,
)


class GameTests(PortalCase):
    tables = (GameLike, UserGamePlayed, UserGamePlayByDay, UserGameReward, UserRewards)

    def setUp(self):
        super().setUp()
        self.sign_in()

    def test_likes_are_unique_and_personalized(self):
        def read():
            data = self.request("GET", "games/likes")["data"]
            return next(row for row in data["likes"] if row["game_key"] == "chessmater")

        path = "games/likes/chessmater"
        for _ in range(2):
            self.request("POST", path)
        self.assertTrue(read()["liked_by_me"])
        self.assertEqual(read()["like_count"], 1)
        self.sign_in(2)
        self.assertFalse(read()["liked_by_me"])
        self.request("DELETE", path)
        self.assertEqual(read()["like_count"], 1)
        self.sign_in()
        self.request("DELETE", path)
        self.assertEqual(read()["like_count"], 0)
        self.assertFalse(self.request("POST", "games/likes/missing")["success"])

    def test_distinct_plays_and_open_count_are_separate(self):
        for game, count, new in (("sudoku", 1, True), ("sudoku", 1, False), ("chessmater", 2, True)):
            data = self.request("POST", "games/play-record", json={"game_key": game})["data"]
            self.assertEqual((data["played_game_count"], data["is_new"]), (count, new))
        self.assertFalse(self.request("POST", "games/play-record", json={"game_key": "unknown"})["success"])
        for count in (1, 2):
            result = self.request("POST", "games/sudoku/play")["data"]
            self.assertEqual(result["reward_status"]["click_count"], count)
            self.assertEqual(result["flowers_awarded"], 0)
        states = self.request("GET", "games/rewards/status")["data"]["rewards"]
        self.assertEqual(next(r["click_count"] for r in states if r["game_mode"] == "sudoku"), 2)
        self.assertEqual(self.db.query(UserGamePlayed).count(), 2)

    @patch("services.game_sessions.validate_game_signing")
    @patch("services.game_sessions.create_game_token", return_value=("test-game-session", 300))
    def test_refresh_preserves_identity_and_does_not_record_another_play(self, create, validate):
        for _ in range(2):
            data = self.request("POST", "games/chessmater/token")["data"]
            self.assertEqual(data["user"]["id"], 1)
            self.assertEqual(data["expires_in"], 300)
        response = self.client.get("/api/games/chessmater/session")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers["cache-control"], "no-store")
        self.assertEqual(create.call_args.args[1]["user_id"], 1)
        self.assertEqual(self.db.query(UserGameReward).one().click_count, 2)
        self.assertEqual(self.db.query(UserGamePlayed).count(), 1)
        validate.side_effect = ValueError("unconfigured")
        self.request("POST", "games/chessmater/token", 503)
        self.request("POST", "games/unknown/token", 404)
        self.request("GET", "games/unknown/session", 404)
        self.assertEqual(create.call_count, 3)


class RankingTests(PortalCase):
    tables = (UserQuestProgress,)

    def test_tie_break_live_rank_changes_and_removed_snapshot(self):
        self.sign_in(2)
        self.sign_in(1)
        self.assertEqual(self.request("GET", "leaderboard")["data"]["list"], [])
        self.db.add_all([UserQuestProgress(user_id=uid, level=1, stars=1) for uid in (2, 1)])
        self.db.commit()
        self.assertEqual(self.request("GET", "leaderboard?limit=1")["data"]["list"][0]["user_id"], 1)
        self.request("POST", "leaderboard/snapshot", 404)
        self.db.query(UserQuestProgress).filter_by(user_id=2).one().stars = 3
        self.db.commit()
        rows = self.request("GET", "leaderboard")["data"]["list"]
        self.assertEqual([(r["user_id"], r["rank"]) for r in rows], [(2, 1), (1, 2)])
        self.assertNotIn("trend", rows[0])
        combined = self.request("GET", "leaderboard?type=all&limit=1")["data"]
        self.assertEqual(combined["viewer_id"], 1)
        self.assertEqual(combined["boards"]["total"], rows[:1])
        self.assertEqual(combined["boards"]["focus"][0]["user_id"], 2)
        self.assertEqual(combined["boards"]["memory"][0]["user_id"], 1)
        self.client.cookies.clear()
        self.request("GET", "leaderboard?type=all", 401)
        self.sign_in()
        self.assertFalse(self.request("GET", "leaderboard?type=invalid")["success"])
        self.request("GET", "leaderboard?limit=0", 422)


class CosmeticTests(PortalCase):
    tables = (UserRewards, AssetTransaction, CommerceOperation, UserHomeSystemInventory,
              UserHomeSystemLoadout, UserNotification)

    def setUp(self):
        super().setUp()
        self.sign_in()
        self.enterContext(patch("utils.notification_events._publisher"))
        self.db.add(UserRewards(user_id=1, coins=4000))
        self.db.commit()

    def test_purchase_replay_payload_mismatch_and_ownership(self):
        path = f"user/home-system/redeem?request_id={uuid4()}&item_id="
        first = self.request("POST", path + "head-glasses")
        self.assertEqual(self.request("POST", path + "head-glasses"), first)
        self.request("POST", path + "head-paper-hat", 409)
        self.request("POST", "user/home-system/redeem?item_id=head-glasses", 400)
        self.request("POST", "user/home-system/redeem?item_id=head-paper-hat", 400)
        self.assertEqual(self.db.query(AssetTransaction).count(), 1)
        self.assertEqual(self.db.query(UserRewards).one().coins, 0)
        self.assertEqual(self.db.query(UserHomeSystemInventory).one().item_id, "head-glasses")
        self.sign_in(2)
        self.assertNotIn("head-glasses", self.request("GET", "user/home-system")["data"]["owned_item_ids"])

    def test_loadout_requires_ownership_correct_slot_and_persists(self):
        path = "user/home-system/loadout"
        body = {"slot": "head", "item_id": "head-glasses"}
        self.request("PUT", path, 400, json=body)
        self.request("PUT", path, 400, json={**body, "slot": "body"})
        self.request("POST", "user/home-system/redeem?item_id=head-glasses")
        for item in ("head-glasses", None):
            self.request("PUT", path, json={**body, "item_id": item})
            state = self.request("GET", "user/home-system")["data"]
            self.assertEqual(state["loadout"]["head"], item)
