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
WEEKLY_TASK_DAYS = 7
WEEKLY_TASK_REWARD = {"diamonds": 30, "flowers": 3}
MEMBERSHIP_CHESS_PASSES = {"plus": 2, "pro": 3, "premium": 5, "elite": 10}
DAILY_TASK_COINS = {
    "daily-1": 200,
    "daily-learning": 300,
    "daily-test": 200,
    "daily-bonus": 100,
}
