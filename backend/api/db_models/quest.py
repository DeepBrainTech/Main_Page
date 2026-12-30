from sqlalchemy import CheckConstraint, Column, Integer, DateTime, ForeignKey
from datetime import datetime
from database import Base


class UserQuestProgress(Base):
    """Highest star rating per completed Quest level."""

    __tablename__ = "user_quest_progress"
    __table_args__ = (
        CheckConstraint("level BETWEEN 1 AND 84", name="ck_quest_level"),
        CheckConstraint("stars BETWEEN 0 AND 3", name="ck_quest_stars"),
    )
    user_id = Column(Integer, ForeignKey("users.id"), primary_key=True)
    level = Column(Integer, primary_key=True)
    stars = Column(Integer, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)


class UserQuestRank(Base):
    """Previous overall rank for the leaderboard trend."""

    __tablename__ = "user_quest_ranks"
    user_id = Column(Integer, ForeignKey("users.id"), primary_key=True)
    previous_total_rank = Column(Integer, nullable=False)
