from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session

from auth import get_current_active_user
from database import get_db
from models import User
from config.learning_commerce import ENGLISH_READING_COURSE_KEY
from schemas import APIResponse, CourseUnlockDiamondsBody
from services.learning_commerce import course_unlocked, unlock_course_with_diamonds
from services import english_reading_writing as writing
from services import english_short_answers, reading_progress as progress
from db_models.reading import ReadingProgress


router = APIRouter(prefix="/api/user/learning/english-reading-writing", tags=["learning"])


@router.get("/course")
def get_course(response: Response, current_user: User = Depends(get_current_active_user), db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "private, no-store"
    return writing.course_for_access(
        course_unlocked(db, current_user, ENGLISH_READING_COURSE_KEY),
        progress.accessible_lessons(db, current_user.id),
    )


@router.post("/unlock-with-diamonds", response_model=APIResponse)
async def unlock_with_diamonds(
    body: CourseUnlockDiamondsBody,
    request_id: UUID,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return await unlock_course_with_diamonds(ENGLISH_READING_COURSE_KEY, body, current_user, db, request_id)


def _check_access(lesson: str, user: User, db: Session):
    if not lesson.startswith("1.") and not course_unlocked(db, user, ENGLISH_READING_COURSE_KEY):
        raise HTTPException(status_code=403, detail="english_reading_locked")
    if lesson in progress.LESSONS and lesson not in progress.accessible_lessons(db, user.id):
        raise HTTPException(status_code=403, detail="english_reading_prerequisite_required")


def _check_lesson(lesson, user, db):
    if lesson not in progress.LESSONS:
        raise HTTPException(404, "unknown_reading_lesson")
    _check_access(lesson, user, db)


@router.get("/progress")
def get_progress(response: Response, current_user: User = Depends(get_current_active_user), db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "private, no-store"
    return progress.overview(db, current_user.id)


@router.get("/progress/{lesson}")
def get_lesson_progress(lesson: str, response: Response, current_user: User = Depends(get_current_active_user),
                        db: Session = Depends(get_db)):
    _check_lesson(lesson, current_user, db)
    response.headers["Cache-Control"] = "private, no-store"
    row = db.get(ReadingProgress, (current_user.id, lesson))
    return {**progress.details(row), "learningSkip": progress.learning_skip_enabled()} if row else None


@router.put("/progress/{lesson}")
def update_progress(lesson: str, body: progress.Update, response: Response,
                    current_user: User = Depends(get_current_active_user), db: Session = Depends(get_db)):
    _check_lesson(lesson, current_user, db)
    response.headers["Cache-Control"] = "private, no-store"
    result = progress.change(db, current_user.id, lesson, body)
    return {**result, "learningSkip": progress.learning_skip_enabled()}


def _active_grades(db, user_id, lesson, path):
    row = db.get(ReadingProgress, (user_id, lesson))
    if not row or row.active != path:
        raise HTTPException(409, "reading_path_inactive")
    return row.grades.get(path, {})


def _submit(db, user_id, lesson, path, body, rubric):
    if body.path and body.path != path:
        raise HTTPException(409, "reading_path_inactive")
    saved = _active_grades(db, user_id, lesson, path).get("writing", {}) if body.path else {}
    db.close()
    if saved and saved["session"] != str(body.session_id):
        raise HTTPException(409, "reading_progress_conflict")
    if not body.path:
        return writing.submit_for_feedback(user_id, body, rubric)
    submissions = saved.get("submissions", {}).copy()
    result = writing.submit_for_feedback(user_id, body, rubric, previous=submissions)
    return progress.save_grade(db, user_id, lesson, path, "writing", body.answer, result,
                               session=str(body.session_id), submissions=submissions)


def _get_rubric(lesson: str, rubrics: dict[str, writing.WritingRubric]):
    rubric = rubrics.get(lesson)
    if rubric is None:
        raise HTTPException(status_code=422, detail="unknown_writing_lesson")
    return rubric


@router.post("/check-short-answer")
def check_short_answer(
    body: english_short_answers.ShortAnswer,
    response: Response,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    _check_access(body.lesson, current_user, db)
    user_id = current_user.id
    if body.path:
        _active_grades(db, user_id, body.lesson, body.path)
    db.close()
    response.headers["Cache-Control"] = "no-store"
    result = english_short_answers.check(user_id, body)
    if body.path:
        return progress.save_grade(db, user_id, body.lesson, body.path, body.question, body.answer, result)
    return result


@router.post("/interpretation-feedback")
def submit_interpretation(
    body: writing.WritingSubmissionRequest,
    response: Response,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
    lesson: str = "1.1",
):
    rubric = _get_rubric(lesson, writing.INTERPRETATION_RUBRICS)
    _check_access(lesson, current_user, db)
    user_id = current_user.id
    response.headers["Cache-Control"] = "no-store"
    return _submit(db, user_id, lesson, "A", body, rubric)


@router.post("/comparison-feedback")
def submit_comparison(
    body: writing.ComparisonSubmissionRequest,
    response: Response,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
    lesson: str = "1.1",
):
    rubric = _get_rubric(lesson, writing.COMPARISON_RUBRICS)
    _check_access(lesson, current_user, db)
    user_id = current_user.id
    response.headers["Cache-Control"] = "no-store"
    return _submit(db, user_id, lesson, "B", body, rubric)
