from uuid import UUID
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from auth import get_current_active_user
from database import get_db
from models import User
from schemas import APIResponse, HomeSystemLoadoutBody
from services import cosmetics


router = APIRouter()


@router.get("/home-system", response_model=APIResponse)
async def get_home_system(
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return await cosmetics.get_home_system(current_user=current_user, db=db)


@router.post("/home-system/redeem", response_model=APIResponse)
async def redeem_home_system_item(
    item_id: str = Query(..., min_length=1, max_length=100),
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
    equip: bool = Query(False),
    request_id: UUID | None = Query(
        None, description="Reuse this UUID when retrying the same operation"
    ),
):
    # Release the account lock on replay and errors before the event loop runs another query.
    with db:
        return await cosmetics.redeem_home_system_item(
            item_id=item_id,
            current_user=current_user,
            db=db,
            equip=equip,
            request_id=request_id,
        )


@router.put("/home-system/loadout", response_model=APIResponse)
async def update_home_system_loadout(
    body: HomeSystemLoadoutBody,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return await cosmetics.update_home_system_loadout(
        body=body, current_user=current_user, db=db
    )
