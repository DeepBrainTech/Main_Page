from uuid import UUID
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from auth import get_current_active_user
from config.learning_commerce import MENTAL_MATH_COURSE_KEY
from database import get_db
from models import User
from schemas import (
    APIResponse,
    LearningPracticeReportUpsert,
    LearningQuestionAttemptCreate,
    LearningStudyTimeCreate,
    LearningTopicProgressReset,
    MentalMathUnlockDiamondsBody,
)
from services import learning_commerce, learning_progress
from routes import user_assessments, user_rewards, user_home, user_shop, user_quest
from routes.user_shop import game_inventory_quote, redeem_item

__all__ = ["router", "game_inventory_quote", "redeem_item"]


router = APIRouter(prefix="/api/user", tags=["用户"])


@router.post("/learning/progress/question-attempt", response_model=APIResponse)
async def record_learning_question_attempt(
    body: LearningQuestionAttemptCreate,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return await learning_progress.record_learning_question_attempt(
        body=body, current_user=current_user, db=db
    )


@router.post("/learning/progress/topic-reset", response_model=APIResponse)
async def reset_learning_topic_progress(
    body: LearningTopicProgressReset,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return await learning_progress.reset_learning_topic_progress(
        body=body, current_user=current_user, db=db
    )


@router.get("/learning/progress/module", response_model=APIResponse)
async def get_learning_module_progress(
    subject_key: str = Query(..., min_length=1, max_length=64),
    module_key: str = Query(..., min_length=1, max_length=64),
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return await learning_progress.get_learning_module_progress(
        subject_key=subject_key, module_key=module_key, current_user=current_user, db=db
    )


@router.post("/learning/progress/practice-report", response_model=APIResponse)
async def upsert_learning_practice_report(
    body: LearningPracticeReportUpsert,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return await learning_progress.upsert_learning_practice_report(
        body=body, current_user=current_user, db=db
    )


@router.get("/learning/progress/practice-report/history", response_model=APIResponse)
async def list_learning_practice_report_history(
    subject_key: str = Query(..., min_length=1, max_length=64),
    module_key: str = Query(..., min_length=1, max_length=64),
    topic_key: str = Query(..., min_length=1, max_length=64),
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return await learning_progress.list_learning_practice_report_history(
        subject_key=subject_key,
        module_key=module_key,
        topic_key=topic_key,
        limit=limit,
        offset=offset,
        current_user=current_user,
        db=db,
    )


@router.get(
    "/learning/progress/practice-report/by-id/{report_id}", response_model=APIResponse
)
async def get_learning_practice_report_by_id(
    report_id: int,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return await learning_progress.get_learning_practice_report_by_id(
        report_id=report_id, current_user=current_user, db=db
    )


@router.get("/learning/progress/practice-report", response_model=APIResponse)
async def get_learning_practice_report(
    subject_key: str = Query(..., min_length=1, max_length=64),
    module_key: str = Query(..., min_length=1, max_length=64),
    topic_key: str = Query(..., min_length=1, max_length=64),
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return await learning_progress.get_learning_practice_report(
        subject_key=subject_key,
        module_key=module_key,
        topic_key=topic_key,
        current_user=current_user,
        db=db,
    )


@router.get("/learning/progress/subject", response_model=APIResponse)
async def get_learning_subject_progress(
    subject_key: str = Query(..., min_length=1, max_length=64),
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return await learning_progress.get_learning_subject_progress(
        subject_key=subject_key, current_user=current_user, db=db
    )


@router.get("/learning/study-time", response_model=APIResponse)
async def get_learning_study_time(
    subject_key: str = Query(..., min_length=1, max_length=64),
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return await learning_progress.get_learning_study_time(
        subject_key=subject_key, current_user=current_user, db=db
    )


@router.post("/learning/study-time/session", response_model=APIResponse)
async def record_learning_study_time(
    body: LearningStudyTimeCreate,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return await learning_progress.record_learning_study_time(
        body=body, current_user=current_user, db=db
    )


@router.get(
    "/learning/mental-math/making-whole/question-video", response_model=APIResponse
)
async def get_making_whole_question_video(
    lesson_key: str = Query(..., description="lesson1 ... lesson5"),
    secret_key: str = Query(..., description="secret1 ... secret20"),
    question_number: int = Query(..., ge=1, description="1 ... 20"),
    current_user: User = Depends(get_current_active_user),
):
    return await learning_progress.get_making_whole_question_video(
        lesson_key=lesson_key,
        secret_key=secret_key,
        question_number=question_number,
        current_user=current_user,
    )


@router.get("/learning/pro-course/{course_key}", response_model=APIResponse)
def pro_course_status(course_key: str, current_user: User = Depends(get_current_active_user),
                      db: Session = Depends(get_db)):
    return APIResponse(success=True, message="ok",
                       data=learning_commerce.pro_course_status(db, current_user, course_key))


@router.post("/learning/pro-course/{course_key}", response_model=APIResponse)
def choose_pro_course(course_key: str, current_user: User = Depends(get_current_active_user),
                     db: Session = Depends(get_db)):
    return APIResponse(success=True, message="ok",
                       data=learning_commerce.choose_pro_course(db, current_user, course_key))


@router.get("/learning/mental-math/bundle-access", response_model=APIResponse)
async def get_mental_math_bundle_access(
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return await learning_commerce.get_mental_math_bundle_access(
        current_user=current_user, db=db
    )


@router.post("/learning/mental-math/unlock-with-diamonds", response_model=APIResponse)
async def unlock_mental_math_with_diamonds(
    body: MentalMathUnlockDiamondsBody,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
    request_id: UUID | None = Query(
        None, description="Reuse this UUID when retrying the same operation"
    ),
):
    return await learning_commerce.unlock_course_with_diamonds(
        course_key=MENTAL_MATH_COURSE_KEY,
        body=body, current_user=current_user, db=db, request_id=request_id
    )


router.include_router(user_assessments.router)
router.include_router(user_rewards.router)
router.include_router(user_home.router)
router.include_router(user_shop.router)
router.include_router(user_quest.router)
