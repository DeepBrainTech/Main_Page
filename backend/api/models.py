"""Public imports for models. Course definitions remain here."""

from sqlalchemy import (
    Column,
    Integer,
    String,
    Boolean,
    DateTime,
    Text,
    ForeignKey,
    UniqueConstraint,
    Index,
)
from sqlalchemy.orm import relationship
from datetime import datetime
from database import Base
from db_models.reading import ReadingProgress as ReadingProgress
from db_models.accounts import User, UserNotification
from db_models.games import (
    GameConfig,
    GameAccess,
    UserGameReward,
    UserGamePlayByDay,
    GameLike,
    UserGamePlayed,
)
from db_models.rewards import UserRewards, UserCheckIn, UserTaskClaim
from db_models.commerce import (
    StripeCheckoutFulfillment,
    DiamondPurchaseBonus,
    AssetTransaction,
    MembershipRewardGrant,
    MembershipTermination,
    CommerceOperation,
    GamePurchase,
)
from db_models.inventory import UserItemInventory, UserHomeSystemInventory, UserHomeSystemLoadout
from db_models.quest import UserQuestProgress
from db_models.assessments import (
    UserAssessmentSession,
    UserAssessmentTopicStat,
    UserAssessmentAnswer,
)


class UserCourseEntitlement(Base):
    """
    Per-user per-course paid access (diamond unlock tiers). Keys align with config/learning_commerce.py.
    Site-wide Premium for learning uses User.membership_plan instead.
    """

    __tablename__ = "user_course_entitlements"
    __table_args__ = (
        UniqueConstraint("user_id", "course_key", name="uq_user_course_entitlement"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    course_key = Column(String(64), nullable=False, index=True)
    diamond_tier = Column(String(20), nullable=True)  # three_month | lifetime
    expires_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class UserLearningTopicProgress(Base):
    """Per-user learning progress aggregate in a topic scope."""
    __tablename__ = "user_learning_topic_progresses"
    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "subject_key",
            "module_key",
            "topic_key",
            name="uq_user_learning_topic_progress_scope",
        ),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    subject_key = Column(String(64), nullable=False, index=True)
    module_key = Column(String(64), nullable=False, index=True)
    topic_key = Column(String(64), nullable=False, index=True)
    total_questions = Column(Integer, default=0, nullable=False)
    attempted_unique_questions = Column(Integer, default=0, nullable=False)
    correct_unique_questions = Column(Integer, default=0, nullable=False)
    progress_percent_attempted = Column(Integer, default=0, nullable=False)
    progress_percent_correct = Column(Integer, default=0, nullable=False)
    last_attempted_question_key = Column(String(128), nullable=True)
    last_attempted_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class UserLearningQuestionProgress(Base):
    """Per-user per-question progress in learning scopes."""
    __tablename__ = "user_learning_question_progresses"
    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "subject_key",
            "module_key",
            "topic_key",
            "question_key",
            name="uq_user_learning_question_progress_unique",
        ),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    subject_key = Column(String(64), nullable=False, index=True)
    module_key = Column(String(64), nullable=False, index=True)
    topic_key = Column(String(64), nullable=False, index=True)
    question_key = Column(String(128), nullable=False, index=True)
    attempt_count = Column(Integer, default=1, nullable=False)
    is_correct_latest = Column(Boolean, default=False, nullable=False)
    is_correct_ever = Column(Boolean, default=False, nullable=False)
    user_answer = Column(String(128), nullable=True)
    time_spent_seconds = Column(Integer, default=0, nullable=False)
    first_attempted_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    last_attempted_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class UserLearningStudyTime(Base):
    """Per-user aggregate study time in a learning subject."""
    __tablename__ = "user_learning_study_times"
    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "subject_key",
            name="uq_user_learning_study_time_subject",
        ),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    subject_key = Column(String(64), nullable=False, index=True)
    total_seconds = Column(Integer, default=0, nullable=False)
    last_recorded_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class UserLearningPracticeReport(Base):
    """Saved practice report snapshots for a learning topic (multiple per topic)."""
    __tablename__ = "user_learning_practice_reports"
    __table_args__ = (
        Index(
            "ix_user_learning_practice_report_scope_finished",
            "user_id",
            "subject_key",
            "module_key",
            "topic_key",
            "finished_at",
        ),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    subject_key = Column(String(64), nullable=False, index=True)
    module_key = Column(String(64), nullable=False, index=True)
    topic_key = Column(String(64), nullable=False, index=True)
    accuracy = Column(Integer, default=0, nullable=False)
    correct_count = Column(Integer, default=0, nullable=False)
    total_questions = Column(Integer, default=0, nullable=False)
    duration_seconds = Column(Integer, default=0, nullable=False)
    attempt_number = Column(Integer, default=1, nullable=False)
    finished_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    answers = relationship(
        "UserLearningPracticeReportAnswer",
        back_populates="report",
        cascade="all, delete-orphan",
    )


class UserLearningPracticeReportAnswer(Base):
    """Answer rows for a saved practice report."""
    __tablename__ = "user_learning_practice_report_answers"

    id = Column(Integer, primary_key=True, index=True)
    report_id = Column(Integer, ForeignKey("user_learning_practice_reports.id"), nullable=False, index=True)
    topic_key = Column(String(64), nullable=False)
    question_text = Column(Text, nullable=False)
    user_answer = Column(String(128), nullable=True)
    correct_answer = Column(String(128), nullable=True)
    is_correct = Column(Boolean, default=False, nullable=False)
    is_timeout = Column(Boolean, default=False, nullable=False)
    time_spent_ms = Column(Integer, default=0, nullable=False)
    sort_order = Column(Integer, default=0, nullable=False)
    report = relationship("UserLearningPracticeReport", back_populates="answers")


__all__ = [
    "User",
    "UserNotification",
    "GameConfig",
    "GameAccess",
    "UserGameReward",
    "UserGamePlayByDay",
    "GameLike",
    "UserGamePlayed",
    "UserRewards",
    "UserCheckIn",
    "UserTaskClaim",
    "StripeCheckoutFulfillment",
    "DiamondPurchaseBonus",
    "AssetTransaction",
    "MembershipRewardGrant",
    "MembershipTermination",
    "CommerceOperation",
    "GamePurchase",
    "UserItemInventory",
    "UserHomeSystemInventory",
    "UserHomeSystemLoadout",
    "UserQuestProgress",
    "UserAssessmentSession",
    "UserAssessmentTopicStat",
    "UserAssessmentAnswer",
    "UserCourseEntitlement",
    "UserLearningTopicProgress",
    "UserLearningQuestionProgress",
    "UserLearningStudyTime",
    "UserLearningPracticeReport",
    "UserLearningPracticeReportAnswer",
]
