from sqlalchemy import (
    Column,
    Integer,
    String,
    Boolean,
    DateTime,
    Text,
    ForeignKey,
    JSON,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship
from datetime import datetime
from database import Base


class GameConfig(Base):
    """游戏配置模型 - 存储各个游戏数据库的连接信息"""
    __tablename__ = "game_configs"

    id = Column(Integer, primary_key=True, index=True)
    game_name = Column(String(100), unique=True, index=True, nullable=False)
    game_display_name = Column(String(200), nullable=False)
    description = Column(Text)

    # Database connection settings
    db_type = Column(String(50), nullable=False)  # postgresql, mysql, mongodb, etc.
    db_host = Column(String(200), nullable=False)
    db_port = Column(Integer, nullable=False)
    db_name = Column(String(100), nullable=False)
    db_user = Column(String(100), nullable=False)
    db_password = Column(String(255), nullable=False)  # Encrypt in production

    # Game URL
    game_url = Column(String(500))

    # Activation status
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Related game access records
    game_accesses = relationship("GameAccess", back_populates="game")


class GameAccess(Base):
    """游戏访问记录 - 记录用户对游戏的访问情况"""
    __tablename__ = "game_accesses"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    game_id = Column(Integer, ForeignKey("game_configs.id"), nullable=False)

    # Access statistics
    access_count = Column(Integer, default=0)
    last_access_at = Column(DateTime)
    first_access_at = Column(DateTime, default=datetime.utcnow)

    # Permissions
    can_access = Column(Boolean, default=True)

    # Game-specific user data
    access_metadata = Column(JSON, default=dict)

    # Relationships
    user = relationship("User", back_populates="game_accesses")
    game = relationship("GameConfig", back_populates="game_accesses")


class UserGameReward(Base):
    """用户-游戏每日奖励记录（按游戏模式）"""
    __tablename__ = "user_game_rewards"
    __table_args__ = (
        UniqueConstraint("user_id", "game_mode", name="uq_user_game_mode_reward"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    game_mode = Column(String(50), nullable=False, index=True)

    click_count = Column(Integer, default=0)
    flowers_earned = Column(Integer, default=0)
    last_played_at = Column(DateTime)
    last_claimed_at = Column(DateTime)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    user = relationship("User", back_populates="game_rewards")


class UserGamePlayByDay(Base):
    """用户按日游戏打开次数（用于每日/每月任务进度：当天点开即计一次）"""
    __tablename__ = "user_game_play_by_day"
    __table_args__ = (
        UniqueConstraint("user_id", "game_mode", "play_date", name="uq_user_game_play_date"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    game_mode = Column(String(50), nullable=False, index=True)
    play_date = Column(String(10), nullable=False, index=True)  # Local play date (YYYY-MM-DD)
    count = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class GameLike(Base):
    __tablename__ = "game_likes"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    game_key = Column(String(100), nullable=False, index=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    user = relationship("User", back_populates="game_likes")


class UserGamePlayed(Base):
    """Distinct games the user ever opened from the portal (not tied to rewards)."""

    __tablename__ = "user_game_played"
    __table_args__ = (UniqueConstraint("user_id", "game_key", name="uq_user_game_played_game"),)

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    game_key = Column(String(100), nullable=False, index=True)
    first_played_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    user = relationship("User", back_populates="games_played")
