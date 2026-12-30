from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, UniqueConstraint
from datetime import datetime
from database import Base


class UserRewards(Base):
    """用户金币/钻石/鲜花与签到、任务领取状态"""
    __tablename__ = "user_rewards"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, unique=True, index=True)
    coins = Column(Integer, default=0)
    diamonds = Column(Integer, default=0)
    flowers = Column(Integer, default=0)
    last_streak_award_start = Column(String(10), nullable=True)  # Start date of the last rewarded seven-day streak (YYYY-MM-DD)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class UserCheckIn(Base):
    """用户签到记录（按日）"""
    __tablename__ = "user_check_ins"
    __table_args__ = (UniqueConstraint("user_id", "check_in_date", name="uq_user_check_in_date"),)

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    check_in_date = Column(String(10), nullable=False, index=True)  # YYYY-MM-DD
    created_at = Column(DateTime, default=datetime.utcnow)


class UserTaskClaim(Base):
    """用户任务领取记录（防止重复领取）"""
    __tablename__ = "user_task_claims"
    __table_args__ = (UniqueConstraint("user_id", "task_id", "claimed_date", name="uq_user_task_claimed"),)

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    task_id = Column(String(50), nullable=False, index=True)
    claimed_date = Column(String(10), nullable=False, index=True)  # YYYY-MM-DD for daily tasks or YYYY-MM for monthly tasks
    created_at = Column(DateTime, default=datetime.utcnow)
