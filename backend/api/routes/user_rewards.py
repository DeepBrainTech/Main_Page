from fastapi import APIRouter, Depends, Header, Query
from sqlalchemy.orm import Session
from auth import get_current_active_user
from database import get_db
from models import User
from schemas import APIResponse
from services import assets, rewards


router = APIRouter()


@router.get("/rewards", response_model=APIResponse)
async def get_rewards(
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
    x_user_timezone: str | None = Header(None, alias="X-User-Timezone"),
):
    return await rewards.get_rewards(
        current_user=current_user, db=db, x_user_timezone=x_user_timezone
    )


@router.get("/assets", response_model=APIResponse)
async def get_assets(
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return await assets.get_assets(current_user=current_user, db=db)


@router.post("/check-in", response_model=APIResponse)
async def do_check_in(
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
    x_user_timezone: str | None = Header(None, alias="X-User-Timezone"),
):
    # Duplicate check-ins skip the commit and still hold the account lock.
    with db:
        return await rewards.do_check_in(
            current_user=current_user, db=db, x_user_timezone=x_user_timezone
        )


@router.post("/tasks/claim", response_model=APIResponse)
async def claim_task(
    task_id: str = Query(..., description="daily-1, daily-learning, daily-test, daily-bonus"),
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
    x_user_timezone: str | None = Header(None, alias="X-User-Timezone"),
):
    # A rejected claim must release the account lock before the next request.
    with db:
        return await rewards.claim_task(
            task_id=task_id,
            current_user=current_user,
            db=db,
            x_user_timezone=x_user_timezone,
        )
