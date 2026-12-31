from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from auth import get_current_active_user
from database import get_db
from models import User
from schemas import APIResponse, AssessmentSessionCreate
from services import quest
from services import assessments


router = APIRouter()


@router.post("/assessments", response_model=APIResponse)
async def create_assessment_session(
    body: AssessmentSessionCreate,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return await assessments.create_assessment_session(
        body=body, current_user=current_user, db=db
    )


@router.get("/assessments", response_model=APIResponse)
async def list_assessment_sessions(
    subject: str = Query(..., min_length=1),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return await assessments.list_assessment_sessions(
        subject=subject, limit=limit, offset=offset, current_user=current_user, db=db
    )


@router.get("/assessments/{session_id}", response_model=APIResponse)
async def get_assessment_session_detail(
    session_id: int,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return await assessments.get_assessment_session_detail(
        session_id=session_id, current_user=current_user, db=db
    )


@router.get("/assessments/{session_id}/compare", response_model=APIResponse)
async def compare_assessment_sessions(
    session_id: int,
    target_session_id: int | None = Query(None),
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return await assessments.compare_assessment_sessions(
        session_id=session_id,
        target_session_id=target_session_id,
        current_user=current_user,
        db=db,
    )


@router.get("/assessments/history/trend", response_model=APIResponse)
async def get_assessment_trend(
    subject: str = Query(..., min_length=1),
    limit: int = Query(20, ge=2, le=100),
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return await assessments.get_assessment_trend(
        subject=subject, limit=limit, current_user=current_user, db=db
    )


@router.get("/cognitive-scores", response_model=APIResponse)
async def get_cognitive_scores(
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    state = quest.get_quest_progress(current_user.id, db)
    return APIResponse(success=True, message="ok", data=state.data["scores"])
