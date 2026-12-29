"""Quest rankings use exact star totals before rounding the displayed results."""

from sqlalchemy.orm import Session

from config.cognitive import DIMENSION_COLUMNS, SCORE_SCALE, display_score
from models import User, UserQuestRank
from schemas import APIResponse
from services.avatars import avatar_url
from services.quest import leaderboard_scores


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
    result = []
    for rank, row in enumerate(rows, 1):
        user = row[0]
        previous = row.previous_total_rank
        trend = "stable"
        if previous is not None and previous != rank:
            trend = "up" if previous > rank else "down"
        maximum = SCORE_SCALE * (len(DIMENSION_COLUMNS) if dimension == "total" else 1)
        result.append({
            "rank": rank,
            "user_id": user.id,
            "username": user.username,
            "country": user.country,
            "score": display_score(getattr(row, dimension), maximum),
            "trend": trend,
            "avatar_url": avatar_url(user.avatar_object_key, user.google_avatar_url),
            **{
                key: display_score(getattr(row, key), SCORE_SCALE) if dimension == "total" else None
                for key in DIMENSION_COLUMNS
            },
        })
    return APIResponse(success=True, message="ok", data={"list": result})


def snapshot_quest_ranks(db: Session) -> None:
    scores = leaderboard_scores(db)
    ranked = db.query(scores.c.user_id).order_by(scores.c.total.desc(), scores.c.user_id).all()
    existing = {item.user_id: item for item in db.query(UserQuestRank)}
    for rank, row in enumerate(ranked, 1):
        snapshot = existing.get(row.user_id)
        if snapshot is None:
            db.add(UserQuestRank(user_id=row.user_id, previous_total_rank=rank))
        else:
            snapshot.previous_total_rank = rank
