from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, Field


class RewardsState(BaseModel):
    """用户奖励与签到状态"""

    coins: int = 0
    diamonds: int = 0
    flowers: int = 0
    check_in_dates: list[str] = []  # Check-in dates for this month (YYYY-MM-DD)
    total_check_in_days: int = 0
    has_checked_in_today: bool = False
    current_streak: int = 0
    daily_progress: Dict[str, int] = {}  # Per-task game counts
    monthly_progress: int = 0  # Chess Tourmaster games completed this month
    task_claimed_today: List[str] = []  # Daily task IDs claimed today
    monthly_claimed: bool = False
    played_game_count: int = 0  # distinct games from user_game_played only


class HomeSystemLoadoutBody(BaseModel):
    """Set or clear one home-system equipment slot."""

    slot: Literal["head", "body", "hand", "background", "limited"]
    item_id: Optional[str] = Field(None, min_length=1, max_length=100)
