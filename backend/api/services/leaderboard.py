"""leaderboard business logic."""

from sqlalchemy.orm import Session

from models import User
from schemas import APIResponse
from services.quest_ranking import get_quest_boards, get_quest_ranking


def get_leaderboard(type: str, limit: int, current_user: User, db: Session) -> APIResponse:
    """Get leaderboard."""
    if type == "all":
        return get_quest_boards(current_user.id, limit, db)
    return get_quest_ranking(type, limit, db)
