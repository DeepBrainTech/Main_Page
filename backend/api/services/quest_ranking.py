"""Quest rankings use exact star totals before rounding the displayed results."""

from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from config.cognitive import DIMENSION_COLUMNS, SCORE_SCALE, display_score
from models import User
from schemas import APIResponse
from services.avatars import avatar_url
from services.quest import leaderboard_scores


def _entry(row, dimension: str, rank: int) -> dict:
    user = row[0]
    maximum = SCORE_SCALE * (len(DIMENSION_COLUMNS) if dimension == "total" else 1)
    return {
        "rank": rank,
        "user_id": user.id,
        "username": user.username,
        "country": user.country,
        "score": display_score(getattr(row, dimension), maximum),
        "avatar_url": avatar_url(user.avatar_object_key, user.google_avatar_url),
        **{
            key: display_score(getattr(row, key), SCORE_SCALE) if dimension == "total" else None
            for key in DIMENSION_COLUMNS
        },
    }


def get_quest_ranking(dimension: str, limit: int, db: Session) -> APIResponse:
    if dimension not in ("total", *DIMENSION_COLUMNS):
        return APIResponse(success=False, message="invalid type", data=None)
    scores = leaderboard_scores(db)
    rows = (
        db.query(User, scores)
        .join(scores, scores.c.user_id == User.id)
        .order_by(scores.c[dimension].desc(), User.id)
        .limit(limit)
        .all()
    )
    result = [_entry(row, dimension, rank) for rank, row in enumerate(rows, 1)]
    return APIResponse(success=True, message="ok", data={"list": result})


def get_quest_boards(viewer_id: int, limit: int, db: Session) -> APIResponse:
    """Read every board from one consistent aggregation, including dimension-only leaders."""
    scores = leaderboard_scores(db)
    limits = {"total": limit, **{key: min(limit, 5) for key in DIMENSION_COLUMNS}}
    ranked = db.query(scores, *(
        func.row_number().over(order_by=(scores.c[key].desc(), scores.c.user_id)).label(f"{key}_rank")
        for key in limits
    )).subquery()
    rows = (
        db.query(User, ranked)
        .join(ranked, ranked.c.user_id == User.id)
        .filter(or_(*(ranked.c[f"{key}_rank"] <= size for key, size in limits.items())))
        .all()
    )
    boards = {}
    for key, size in limits.items():
        entries = [
            _entry(row, key, rank) for row in rows
            if (rank := getattr(row, f"{key}_rank")) <= size
        ]
        boards[key] = sorted(entries, key=lambda entry: entry["rank"])
    return APIResponse(success=True, message="ok", data={"viewer_id": viewer_id, "boards": boards})
