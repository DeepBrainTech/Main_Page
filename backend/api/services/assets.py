"""Shared account balances and transaction-safe asset mutations.

Callers own commit/rollback. Every balance writer locks the same user row.
"""

import logging
from time import monotonic

from fastapi import HTTPException
from sqlalchemy import event, func, update
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from models import AssetTransaction, User, UserNotification, UserRewards
from utils.notification_events import schedule_notification_event

ASSET_KEYS = ("coins", "diamonds", "flowers")
logger = logging.getLogger(__name__)


@event.listens_for(Session, "after_transaction_end")
def _clear_account_locks(db, transaction):
    if transaction.parent is not None:
        return
    db.info.pop("locked_accounts", None)
    started = db.info.pop("account_lock_started", None)
    pid = db.info.pop("account_lock_pid", None)
    if started is not None and (elapsed := monotonic() - started) >= 1:
        logger.warning("Slow account transaction route=%s pg_pid=%s elapsed_ms=%.0f",
                       db.info.get("route"), pid, elapsed * 1000)


def lock_account(db: Session, user_id: int) -> None:
    # A savepoint rollback releases locks acquired inside it. Only remember
    # successful acquisitions in the outer transaction.
    if user_id in db.info.get("locked_accounts", ()):
        return
    if db.get_bind().dialect.name == "postgresql" and "account_lock_pid" not in db.info:
        # Transaction-local, including subsequent writes. Preserve stricter limits.
        pid, _ = db.connection().exec_driver_sql(
            "SELECT pg_backend_pid(), CASE WHEN current_setting('lock_timeout') = '0' "
            "OR current_setting('lock_timeout')::interval > interval '3 seconds' "
            "THEN set_config('lock_timeout', '3s', true) END"
        ).one()
        if not db.in_nested_transaction():
            db.info["account_lock_pid"] = pid
    started = monotonic()
    try:
        db.query(User.id).filter(User.id == user_id).with_for_update().one()
    except OperationalError as exc:
        if getattr(exc.orig, "pgcode", None) != "55P03":
            raise
        logger.warning("Account lock timeout route=%s pg_pid=%s wait_ms=%.0f",
                       db.info.get("route"), db.info.get("account_lock_pid"),
                       (monotonic() - started) * 1000)
        db.rollback()
        raise HTTPException(status_code=503, detail="account_busy") from None
    acquired = monotonic()
    if acquired - started >= 0.5:
        logger.warning("Slow account lock route=%s pg_pid=%s wait_ms=%.0f",
                       db.info.get("route"), db.info.get("account_lock_pid"),
                       (acquired - started) * 1000)
    if not db.in_nested_transaction():
        db.info.setdefault("locked_accounts", set()).add(user_id)
        db.info.setdefault("account_lock_started", acquired)


def balances(rewards: UserRewards | None) -> dict:
    return {key: int(getattr(rewards, key, 0) or 0) for key in ASSET_KEYS}


def get_or_create_rewards(db: Session, user_id: int) -> UserRewards:
    rewards = db.query(UserRewards).filter(UserRewards.user_id == user_id).first()
    if rewards is None:
        lock_account(db, user_id)
        rewards = db.query(UserRewards).filter(UserRewards.user_id == user_id).first()
        if rewards is None:
            rewards = UserRewards(user_id=user_id, coins=0, diamonds=0, flowers=0)
            db.add(rewards)
            db.flush()
    return rewards


def get_asset_balances(db: Session, user_id: int) -> dict:
    return balances(
        db.query(UserRewards).filter(UserRewards.user_id == user_id).first()
    )


def _validate_amounts(amounts: dict) -> dict:
    if set(amounts) - set(ASSET_KEYS):
        raise ValueError("unknown_asset")
    if any(type(value) is not int or value < 0 for value in amounts.values()):
        raise ValueError("invalid_asset_amount")
    return {key: amounts.get(key, 0) for key in ASSET_KEYS}


def _mutate(
    db: Session,
    user_id: int,
    amounts: dict,
    *,
    debit: bool,
    source: str,
    request_id: str | None = None,
    insufficient_detail: str = "insufficient_assets",
    receipt: UserNotification | None = None,
) -> UserRewards:
    amounts = _validate_amounts(amounts)
    lock_account(db, user_id)
    rewards = get_or_create_rewards(db, user_id)
    db.flush()
    statement = update(UserRewards).where(UserRewards.user_id == user_id)
    if debit:
        for key, amount in amounts.items():
            if amount:
                statement = statement.where(
                    func.coalesce(getattr(UserRewards, key), 0) >= amount
                )
    deltas = {key: (-amount if debit else amount) for key, amount in amounts.items()}
    statement = statement.values(
        **{
            key: func.coalesce(getattr(UserRewards, key), 0) + delta
            for key, delta in deltas.items()
            if delta
        }
    )
    if any(deltas.values()):
        result = db.execute(statement.execution_options(synchronize_session=False))
        if result.rowcount != 1:
            raise HTTPException(status_code=400, detail=insufficient_detail)
        db.refresh(rewards)
        transaction = AssetTransaction(
            user_id=user_id,
            source=source,
            request_id=request_id,
            changes=deltas,
            balances=balances(rewards),
        )
        db.add(transaction)
        db.flush()
        if debit:
            notice = receipt or UserNotification(
                type="asset_spent", title="Assets Spent", message="", icon="purchase",
                source="asset_transaction",
                notification_metadata={"changes": deltas, "source": source},
            )
            notice.user_id = user_id
            notice.source_event_id = f"asset-transaction:{transaction.id}"
            db.add(notice)
            schedule_notification_event(db, user_id)
    return rewards


def debit_assets(
    db: Session,
    user_id: int,
    amounts: dict,
    *,
    source: str,
    request_id: str | None = None,
    insufficient_detail: str = "insufficient_assets",
    receipt: UserNotification | None = None,
) -> UserRewards:
    return _mutate(
        db,
        user_id,
        amounts,
        debit=True,
        source=source,
        request_id=request_id,
        insufficient_detail=insufficient_detail,
        receipt=receipt,
    )


def credit_assets(
    db: Session,
    user_id: int,
    amounts: dict,
    *,
    source: str,
    request_id: str | None = None,
) -> UserRewards:
    return _mutate(
        db, user_id, amounts, debit=False, source=source, request_id=request_id
    )


async def get_assets(current_user: User, db: Session):
    from schemas import APIResponse

    return APIResponse(
        success=True, message="ok", data=get_asset_balances(db, current_user.id)
    )
