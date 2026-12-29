"""leaderboard business logic."""

from sqlalchemy.orm import Session

from models import User
from schemas import APIResponse
from services.quest_ranking import get_quest_ranking, snapshot_quest_ranks


async def get_leaderboard(type: str, limit: int, current_user: User, db: Session):
    """Get leaderboard."""
    return get_quest_ranking(type, limit, db)


async def snapshot_global_ranks(secret: str, db: Session):
    """Snapshot global ranks."""
    import os

    expected_secret = os.getenv("ADMIN_SECRET", "deepbrain2026")
    if secret != expected_secret:
        return APIResponse(success=False, message="unauthorized", data=None)

    try:
        snapshot_quest_ranks(db)
        db.commit()
        return APIResponse(
            success=True, message="Ranks snapshot updated successfully", data=None
        )
    except Exception as e:
        db.rollback()
        return APIResponse(success=False, message=str(e), data=None)
