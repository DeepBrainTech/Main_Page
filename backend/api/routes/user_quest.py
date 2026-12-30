from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from auth import get_current_active_user
from database import get_db
from models import User
from schemas import APIResponse, QuestLevelCompletion
from services import quest


router = APIRouter()


@router.get("/quest/progress", response_model=APIResponse)
def get_quest_progress(
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return quest.get_quest_progress(current_user.id, db)


@router.post("/quest/levels/{level}/complete", response_model=APIResponse)
def complete_quest_level(
    level: int,
    body: QuestLevelCompletion,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return quest.complete_quest_level(current_user.id, level, body.stars, db)
