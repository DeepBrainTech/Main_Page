"""Public imports for schemas. Course definitions remain here."""

from typing import List, Literal, Optional
from pydantic import BaseModel, Field
from api_schemas.accounts import (
    compute_age,
    UserBase,
    UserCreate,
    UserLogin,
    UserResponse,
    CompleteProfileBody,
    GoogleTokenRequest,
    SendVerificationCode,
    ResetPassword,
)
from api_schemas.billing import (
    BillingCheckoutBody,
    BillingDiamondCheckoutBody,
    BillingCoinCheckoutBody,
    BillingPortalBody,
    BillingChangeSubscriptionBody,
    BillingUpdatePaymentMethodBody,
)
from api_schemas.games import (
    GameConfigBase,
    GameConfigResponse,
    GameAccessResponse,
    GamePlayRecordIn,
    QuestLevelCompletion,
    LeaderboardEntry,
    GamePurchaseRedeemIn,
)
from api_schemas.rewards import RewardsState, HomeSystemLoadoutBody
from api_schemas.assessments import (
    AssessmentTopicStatIn,
    AssessmentAnswerIn,
    AssessmentSessionCreate,
)
from api_schemas.common import APIResponse
from api_schemas.chat import MonkeyChatHistoryItem, MonkeyChatRequest


class CourseUnlockDiamondsBody(BaseModel):
    tier: Literal["three_month", "lifetime"]


class MentalMathUnlockDiamondsBody(CourseUnlockDiamondsBody):
    """Keep the existing Mental Math OpenAPI model name."""


class LearningQuestionAttemptCreate(BaseModel):
    subject_key: str = Field(..., min_length=1, max_length=64)
    module_key: str = Field(..., min_length=1, max_length=64)
    topic_key: str = Field(..., min_length=1, max_length=64)
    question_key: str = Field(..., min_length=1, max_length=128)
    total_questions: int = Field(0, ge=0)
    is_correct: bool = False
    user_answer: Optional[str] = Field(None, max_length=128)
    time_spent_seconds: int = Field(0, ge=0, le=86400)


class LearningTopicProgressReset(BaseModel):
    subject_key: str = Field(..., min_length=1, max_length=64)
    module_key: str = Field(..., min_length=1, max_length=64)
    topic_key: str = Field(..., min_length=1, max_length=64)
    total_questions: int = Field(0, ge=0)


class LearningStudyTimeCreate(BaseModel):
    subject_key: str = Field(..., min_length=1, max_length=64)
    duration_seconds: int = Field(..., ge=1, le=86400)


class LearningPracticeReportAnswerIn(BaseModel):
    topic_key: str = Field(..., min_length=1, max_length=64)
    question_text: str = Field(..., min_length=1, max_length=500)
    user_answer: Optional[str] = Field(None, max_length=128)
    correct_answer: Optional[str] = Field(None, max_length=128)
    is_correct: bool = False
    is_timeout: bool = False
    time_spent_ms: int = Field(0, ge=0, le=86_400_000)


class LearningPracticeReportUpsert(BaseModel):
    subject_key: str = Field(..., min_length=1, max_length=64)
    module_key: str = Field(..., min_length=1, max_length=64)
    topic_key: str = Field(..., min_length=1, max_length=64)
    accuracy: int = Field(0, ge=0, le=100)
    correct_count: int = Field(0, ge=0)
    total_questions: int = Field(0, ge=0)
    duration_seconds: int = Field(0, ge=0, le=86400)
    attempt_number: int = Field(1, ge=1)
    answers: List[LearningPracticeReportAnswerIn] = []


__all__ = [
    "compute_age",
    "UserBase",
    "UserCreate",
    "UserLogin",
    "UserResponse",
    "CompleteProfileBody",
    "GoogleTokenRequest",
    "SendVerificationCode",
    "ResetPassword",
    "MentalMathUnlockDiamondsBody",
    "CourseUnlockDiamondsBody",
    "LearningQuestionAttemptCreate",
    "LearningTopicProgressReset",
    "LearningStudyTimeCreate",
    "LearningPracticeReportAnswerIn",
    "LearningPracticeReportUpsert",
    "BillingCheckoutBody",
    "BillingDiamondCheckoutBody",
    "BillingCoinCheckoutBody",
    "BillingPortalBody",
    "BillingChangeSubscriptionBody",
    "BillingUpdatePaymentMethodBody",
    "GameConfigBase",
    "GameConfigResponse",
    "GameAccessResponse",
    "GamePlayRecordIn",
    "QuestLevelCompletion",
    "LeaderboardEntry",
    "GamePurchaseRedeemIn",
    "RewardsState",
    "HomeSystemLoadoutBody",
    "AssessmentTopicStatIn",
    "AssessmentAnswerIn",
    "AssessmentSessionCreate",
    "APIResponse",
    "MonkeyChatHistoryItem",
    "MonkeyChatRequest",
]
