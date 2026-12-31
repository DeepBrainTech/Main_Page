from sqlalchemy import Column, Integer, String, Boolean, DateTime, Date, Text, ForeignKey, JSON
from sqlalchemy.orm import relationship
from datetime import datetime
from database import Base


class User(Base):
    """用户模型"""
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, index=True, nullable=False)
    email = Column(String(100), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=True)  # Nullable for Google sign-in
    google_id = Column(String(255), unique=True, index=True, nullable=True)  # Unique Google ID
    google_avatar_url = Column(String(1024), nullable=True)  # Google profile image URL
    avatar_object_key = Column(String(512), nullable=True)  # User-uploaded avatar object key
    date_of_birth = Column(Date, nullable=True)  # Birth date for age calculation
    country = Column(String(2), nullable=True)  # ISO 3166-1 alpha-2 country code
    is_active = Column(Boolean, default=True)
    is_superuser = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    # Latest qualifying activity in UTC. Claims stay in the daily ledger.
    last_game_completed_at = Column(DateTime, nullable=True)
    last_learning_activity_at = Column(DateTime, nullable=True)
    last_quest_completed_at = Column(DateTime, nullable=True)
    # Membership for portal (learning premium gate, etc.); persisted server-side.
    pro_course_key = Column(String(100), nullable=True)
    pro_course_subscription_id = Column(String(255), nullable=True)
    membership_plan = Column(String(20), default="free", nullable=False)
    membership_expires_at = Column(DateTime, nullable=True)
    # Last chosen billing cadence for paid tiers: "monthly" | "annual" (UI / renewals).
    membership_billing_interval = Column(String(10), nullable=True)
    membership_pending_plan = Column(String(20), nullable=True)
    membership_pending_billing_interval = Column(String(10), nullable=True)
    membership_pending_effective_at = Column(DateTime, nullable=True)
    stripe_customer_id = Column(String(255), nullable=True, index=True)
    stripe_subscription_id = Column(String(255), nullable=True, index=True)
    stripe_subscription_schedule_id = Column(String(255), nullable=True)
    # True after any paid subscription or trial; one lifetime trial per account.
    membership_trial_used = Column(Boolean, default=False, nullable=False)

    # Related game access records
    game_accesses = relationship("GameAccess", back_populates="user")
    game_rewards = relationship("UserGameReward", back_populates="user")
    game_likes = relationship("GameLike", back_populates="user")
    games_played = relationship("UserGamePlayed", back_populates="user")
    notifications = relationship("UserNotification", back_populates="user")


class UserNotification(Base):
    """Per-user notification feed for billing and purchase events."""

    __tablename__ = "user_notifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    type = Column(String(50), nullable=False, index=True)
    title = Column(String(120), nullable=False)
    message = Column(Text, nullable=False)
    icon = Column(String(50), nullable=False)
    is_read = Column(Boolean, default=False, nullable=False, index=True)
    source = Column(String(50), nullable=True)
    source_event_id = Column(String(255), unique=True, nullable=True, index=True)
    notification_metadata = Column(JSON, default=dict)
    read_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False, index=True)

    user = relationship("User", back_populates="notifications")
