from uuid import UUID
from fastapi import APIRouter, Depends, Query, HTTPException
from sqlalchemy.orm import Session
from auth import get_current_active_user
from database import get_db
from models import User
from schemas import APIResponse
from services import chessmater_inventory, tourmaster_inventory, game_purchases
from config.game_catalog import SUPPORTED_GAME_KEYS
from config.game_commerce import get_game_inventory_delivery_for_item
from services import assets, inventory


router = APIRouter()


@router.get("/shop/items", response_model=APIResponse)
async def get_shop_items(
    game_mode: str | None = Query(None, description="可选：按游戏模式过滤道具"),
    current_user: User = Depends(get_current_active_user),
):
    return await inventory.get_shop_items(
        game_mode=game_mode, current_user=current_user
    )


@router.get("/shop/inventory", response_model=APIResponse)
async def get_inventory(
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return await inventory.get_inventory(current_user=current_user, db=db)


@router.post("/shop/redeem", response_model=APIResponse)
async def redeem_item(
    expected_user_id: int | None = Query(None),
    item_id: str = Query(..., description="道具 ID，如 avatar_hat_crown"),
    game_mode: str | None = Query(
        None, description="可选：当前游戏模式，用于校验道具可用范围"
    ),
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
    request_id: UUID | None = Query(
        None, description="Reuse this UUID when retrying the same operation"
    ),
):
    if get_game_inventory_delivery_for_item(item_id) is not None and expected_user_id != current_user.id:
        raise HTTPException(status_code=409, detail="payment_account_mismatch")
    return await inventory.redeem_item(
        item_id=item_id,
        game_mode=game_mode,
        current_user=current_user,
        db=db,
        request_id=request_id,
    )


@router.post("/shop/chessmater/migrate", response_model=APIResponse)
async def migrate_chessmater_inventory(
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return APIResponse(success=True, message="ok", data=chessmater_inventory.migrate_inventory(db, current_user.id))


@router.get("/shop/chessmater/deliveries", response_model=APIResponse)
async def pending_chessmater_deliveries(
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return APIResponse(success=True, message="ok", data=chessmater_inventory.pending_deliveries(db, current_user.id))


@router.post("/shop/chessmater/deliveries/{purchase_id}/ack", response_model=APIResponse)
async def acknowledge_chessmater_delivery(
    purchase_id: UUID,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return APIResponse(success=True, message="ok", data=chessmater_inventory.acknowledge_delivery(db, current_user.id, purchase_id))


@router.post("/shop/chess-tourmaster/migrate", response_model=APIResponse)
async def migrate_tourmaster_inventory(
    current_user: User = Depends(get_current_active_user), db: Session = Depends(get_db),
):
    return APIResponse(success=True, message="ok", data=tourmaster_inventory.migrate_inventory(db, current_user.id))


@router.get("/shop/chess-tourmaster/deliveries", response_model=APIResponse)
async def pending_tourmaster_deliveries(
    current_user: User = Depends(get_current_active_user), db: Session = Depends(get_db),
):
    return APIResponse(success=True, message="ok", data=tourmaster_inventory.pending_deliveries(db, current_user.id))


@router.post("/shop/chess-tourmaster/deliveries/{purchase_id}/ack", response_model=APIResponse)
async def acknowledge_tourmaster_delivery(
    purchase_id: UUID, current_user: User = Depends(get_current_active_user), db: Session = Depends(get_db),
):
    return APIResponse(success=True, message="ok", data=tourmaster_inventory.acknowledge_delivery(db, current_user.id, purchase_id))


@router.post("/shop/consume", response_model=APIResponse)
async def consume_item(
    item_id: str = Query(..., description="道具 ID，如 chess_tourmaster_hint"),
    count: int = Query(1, ge=1, le=99, description="消耗数量，默认 1"),
    game_mode: str | None = Query(
        None, description="可选：当前游戏模式，用于校验道具可用范围"
    ),
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
    request_id: UUID | None = Query(
        None, description="Reuse this UUID when retrying the same operation"
    ),
):
    return await inventory.consume_item(
        item_id=item_id,
        count=count,
        game_mode=game_mode,
        current_user=current_user,
        db=db,
        request_id=request_id,
    )


@router.get("/shop/{game_key}/quote", response_model=APIResponse)
async def game_inventory_quote(game_key: str, current_user: User = Depends(get_current_active_user), db: Session = Depends(get_db)):
    if game_key not in SUPPORTED_GAME_KEYS:
        raise HTTPException(status_code=404, detail="unknown_game_inventory_delivery")
    return APIResponse(success=True, message="ok", data={"user_id": current_user.id, "assets": assets.get_asset_balances(db, current_user.id)})


@router.get("/shop/{game_key}/deliveries", response_model=APIResponse)
async def game_inventory_deliveries(game_key: str, current_user: User = Depends(get_current_active_user), db: Session = Depends(get_db)):
    return APIResponse(success=True, message="ok", data={"user_id": current_user.id, **game_purchases.pending_inventory_deliveries(db, current_user.id, game_key)})


@router.post("/shop/{game_key}/deliveries/{purchase_id}/ack", response_model=APIResponse)
async def game_inventory_delivery_ack(game_key: str, purchase_id: UUID, expected_user_id: int = Query(...), current_user: User = Depends(get_current_active_user), db: Session = Depends(get_db)):
    if expected_user_id != current_user.id:
        raise HTTPException(status_code=409, detail="payment_account_mismatch")
    return APIResponse(success=True, message="ok", data=game_purchases.acknowledge_inventory_delivery(db, current_user.id, purchase_id, game_key))
