"""Portal check-in and task reward rules."""

from typing import NamedTuple


class MembershipReward(NamedTuple):
    diamonds: int
    coins: int
    flowers: int
    bonus_percent: int


MEMBERSHIP_REWARDS = {
    "plus": MembershipReward(10, 5000, 10, 10),
    "pro": MembershipReward(15, 7500, 20, 10),
    "premium": MembershipReward(20, 10000, 35, 15),
    "elite": MembershipReward(30, 15000, 50, 25),
}

CHECK_IN_COINS = 200
STREAK_TOTAL_COINS = 1000
STREAK_DIAMONDS = 20
STREAK_DAYS = 7
MEMBERSHIP_CHESS_PASSES = {"plus": 2, "pro": 3, "premium": 5, "elite": 10}
DAILY_TASK_COINS = 200
MONTHLY_TASK_DIAMONDS = 10
GAME_MODE_DAILY_1 = "chessmater"
GAME_MODE_DAILY_2 = "chess-tourmaster"
GAME_MODE_MONTHLY = "chess-tourmaster"
MONTHLY_TARGET = 20
