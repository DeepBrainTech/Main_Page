"""Account-scoped Quest progress, score calculation and first-clear rewards."""

from datetime import datetime

from fastapi import HTTPException
from sqlalchemy import case, func
from sqlalchemy.orm import Session

from config.cognitive import LEVEL_DIMENSIONS, MAX_STARS, SCORE_SCALE, SCORING_LEVELS, quest_scores
from models import User, UserQuestProgress
from utils.notification_events import schedule_leaderboard_event
from schemas import APIResponse
from services.assets import lock_account
from services.game_rewards import credit_first_clear
from services.rewards import record_daily_activity


def _progress(user_id: int, db: Session) -> list[UserQuestProgress]:
    return (
        db.query(UserQuestProgress)
        .filter_by(user_id=user_id)
        .order_by(UserQuestProgress.level)
        .all()
    )


def _state(rows: list[UserQuestProgress]) -> dict:
    stars = [row.stars for row in rows]
    return {"progress": stars, "scores": quest_scores(stars)}


def get_quest_progress(user_id: int, db: Session) -> APIResponse:
    return APIResponse(success=True, message="ok", data=_state(_progress(user_id, db)))


def leaderboard_scores(db: Session):
    """Group levels once, using a common integer scale for exact ranking."""
    columns = []
    for key, levels in SCORING_LEVELS.items():
        stars = func.sum(case((UserQuestProgress.level.in_(levels), UserQuestProgress.stars), else_=0))
        columns.append((stars * (SCORE_SCALE // MAX_STARS[key])).label(key))
    totals = db.query(UserQuestProgress.user_id, *columns).group_by(UserQuestProgress.user_id).subquery()
    overall = sum(totals.c[key] for key in SCORING_LEVELS)
    return db.query(totals, overall.label("total")).subquery()


def complete_quest_level(user_id: int, level: int, stars: int, db: Session) -> APIResponse:
    if not 1 <= level <= len(LEVEL_DIMENSIONS):
        raise HTTPException(status_code=422, detail="invalid_level")
    try:
        lock_account(db, user_id)
        rows = _progress(user_id, db)
        if level > len(rows) + 1:
            raise HTTPException(status_code=409, detail="quest_level_locked")
        coins = 0
        if level == len(rows) + 1:
            # The first completion makes a player visible even with zero stars.
            changed = not rows or stars > 0
            row = UserQuestProgress(user_id=user_id, level=level, stars=stars)
            db.add(row)
            rows.append(row)
            receipt = credit_first_clear(db, user_id, "deepbrain_quest", level)
            if not receipt["already_claimed"]:
                coins = receipt["rewards"]["coins"]
        else:
            row = rows[level - 1]
            changed = stars > row.stars
            row.stars = max(row.stars, stars)
        record_daily_activity(db, db.get(User, user_id), "last_quest_completed_at", datetime.utcnow())
        data = {**_state(rows), "coins": coins}
        if changed:
            schedule_leaderboard_event(db)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return APIResponse(success=True, message="quest_level_completed", data=data)
