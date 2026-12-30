"""HTTP endpoints for user."""

from uuid import UUID

from fastapi import APIRouter, Depends, Header, Query, HTTPException
from sqlalchemy.orm import Session

from auth import get_current_active_user
from database import get_db
from models import User
from schemas import (
    APIResponse,
    AssessmentSessionCreate,
    HomeSystemLoadoutBody,
    LearningPracticeReportUpsert,
    LearningQuestionAttemptCreate,
    LearningStudyTimeCreate,
    LearningTopicProgressReset,
    MentalMathUnlockDiamondsBody,
    QuestLevelCompletion,
)
from services import chessmater_inventory, tourmaster_inventory, game_purchases
from services import quest
from config.game_catalog import SUPPORTED_GAME_KEYS
from config.game_commerce import get_game_inventory_delivery_for_item
from services import (
    assessments,
    assets,
    cosmetics,
    inventory,
    learning_commerce,
    learning_progress,
    rewards,
)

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
    return await learning_commerce.unlock_mental_math_with_diamonds(
        body=body, current_user=current_user, db=db, request_id=request_id
    )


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
    subject: str = Query("mental-math"),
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
    subject: str = Query("mental-math"),
    limit: int = Query(20, ge=2, le=100),
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return await assessments.get_assessment_trend(
        subject=subject, limit=limit, current_user=current_user, db=db
    )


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


@router.get("/shop/items", response_model=APIResponse)
async def get_shop_items(
    game_mode: str | None = Query(None, description="可选：按游戏模式过滤道具"),
    current_user: User = Depends(get_current_active_user),
):
    return await inventory.get_shop_items(
        game_mode=game_mode, current_user=current_user
    )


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


@router.get("/cognitive-scores", response_model=APIResponse)
async def get_cognitive_scores(
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    state = quest.get_quest_progress(current_user.id, db)
    return APIResponse(success=True, message="ok", data=state.data["scores"])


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


@router.post("/tasks/claim", response_model=APIResponse)
async def claim_task(
    task_id: str = Query(..., description="daily-1, daily-2, monthly-1"),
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
