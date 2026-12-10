from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session

from auth import get_current_active_user
from database import get_db
from models import User
from config.english_reading_writing import COURSE_UNITS
from services import english_reading_writing as writing


router = APIRouter(prefix="/api/user/learning/english-reading-writing", tags=["learning"])


@router.get("/course")
def get_course(current_user: User = Depends(get_current_active_user)):
    return COURSE_UNITS


def _get_rubric(lesson: str, rubrics: dict[str, writing.WritingRubric]):
    rubric = rubrics.get(lesson)
    if rubric is None:
        raise HTTPException(status_code=422, detail="unknown_writing_lesson")
    return rubric


@router.post("/interpretation-feedback")
def submit_interpretation(
    body: writing.WritingSubmissionRequest,
    response: Response,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
    lesson: str = "1.1",
):
    rubric = _get_rubric(lesson, writing.INTERPRETATION_RUBRICS)
    user_id = current_user.id
    db.close()
    response.headers["Cache-Control"] = "no-store"
    return writing.submit_for_feedback(user_id, body, rubric)


@router.post("/comparison-feedback")
def submit_comparison(
    body: writing.ComparisonSubmissionRequest,
    response: Response,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
    lesson: str = "1.1",
):
    rubric = _get_rubric(lesson, writing.COMPARISON_RUBRICS)
    user_id = current_user.id
    db.close()
    response.headers["Cache-Control"] = "no-store"
    return writing.submit_for_feedback(user_id, body, rubric)
