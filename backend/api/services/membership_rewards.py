"""Membership rewards staged in the subscription or invoice transaction."""

import asyncio
import json
import logging
from calendar import monthrange
from datetime import datetime, timedelta
from uuid import NAMESPACE_URL, uuid5

import stripe
from sqlalchemy.orm import Session

from config.game_commerce import get_game_inventory_delivery
from config.rewards import MEMBERSHIP_CHESS_PASSES, MEMBERSHIP_REWARDS
from config.stripe_billing import price_id_index
from database import SessionLocal
from models import AssetTransaction, GamePurchase, MembershipRewardGrant as Grant, MembershipTermination, User
from services.assets import credit_assets, lock_account
from services.stripe_common import _stripe_obj_get

MEMBERSHIP_REWARD_SOURCE = "stripe:membership_payment_bonus"
CHESS_PASS = "online_chess_analysis_access"


def _monthly_release(start: datetime, offset: int) -> datetime:
    # Anchor every month to the original day, including after short months.
    years, month = divmod(start.month - 1 + offset, 12)
    year = start.year + years
    day = min(start.day, monthrange(year, month + 1)[1])
    return start.replace(year=year, month=month + 1, day=day)


def _pass_id(user_id: int, source: str, slot: int) -> str:
    return str(uuid5(NAMESPACE_URL, f"dbt:online-chess:membership:{user_id}:{source}:{slot}"))


def _add_passes(db: Session, user_id: int, source: str, release: datetime,
                slots: range, invoice_id: str | None = None) -> None:
    rule = get_game_inventory_delivery("online-chess")
    if not rule or CHESS_PASS not in rule.grant_items:
        raise ValueError("membership_chess_delivery_not_configured")
    for slot in slots:
        db.add(GamePurchase(
            user_id=user_id, request_id=_pass_id(user_id, source, slot), game_key=rule.game_key,
            purpose=rule.purpose, product_id=CHESS_PASS, target=json.dumps({CHESS_PASS: 1}),
            cost={"coins": 0, "diamonds": 0, "flowers": 0}, available_at=release,
            membership_invoice_id=invoice_id,
            expires_at=release + timedelta(seconds=rule.token_ttl_seconds),
        ))


def _invoice_passes(db: Session, user_id: int, invoice_id: str) -> list[GamePurchase]:
    # Older invoices used contiguous UUID slots (at most 12 months x 10 passes).
    # Match those exact IDs, never arbitrary purchases on the same date.
    query = db.query(GamePurchase).filter_by(user_id=user_id, game_key="online-chess",
                                             product_id=CHESS_PASS)
    rows = query.filter_by(membership_invoice_id=invoice_id).all()
    if rows:
        return rows
    legacy = [_pass_id(user_id, f"invoice:{invoice_id}", i) for i in range(120)]
    rows = query.filter(GamePurchase.membership_invoice_id.is_(None),
                        GamePurchase.request_id.in_(legacy)).all()
    for row in rows:
        row.membership_invoice_id = invoice_id
    return rows


def _top_up_passes(db: Session, grants: list[Grant], plan: str) -> None:
    # Count already claimed deliveries as well. Spending a pass does not restore quota.
    by_invoice = {}
    for grant in grants:
        if grant.origin not in by_invoice:
            by_invoice[grant.origin] = _invoice_passes(db, grant.user_id, grant.origin)
        existing = sum(p.available_at == grant.due_at for p in by_invoice[grant.origin])
        target = MEMBERSHIP_CHESS_PASSES[plan]
        if existing < target:
            source = f"upgrade:{grant.origin}:{grant.installment}"
            _add_passes(db, grant.user_id, source, grant.due_at, range(existing, target), grant.origin)


def _release(db: Session, row: Grant, now: datetime) -> None:
    rule = MEMBERSHIP_REWARDS[row.plan]
    source = "membership:trial" if row.origin == "trial" else MEMBERSHIP_REWARD_SOURCE
    request = row.origin if not row.installment else f"{row.origin}:{row.installment}"
    credit_assets(db, row.user_id, {"coins": rule.coins, "flowers": rule.flowers},
                  source=source, request_id=request)
    row.granted_at = now


def grant_trial_rewards(db: Session, user_id: int, plan: str, subscription_id: str | None = None,
                        ends_at: datetime | None = None) -> None:
    # One trial gift per account, even when checkout and status sync race.
    lock_account(db, user_id)
    now = datetime.utcnow()
    if plan not in MEMBERSHIP_REWARDS or (ends_at and ends_at <= now):
        return
    if db.query(Grant.id).filter_by(user_id=user_id, origin="trial").first():
        return
    if not db.query(GamePurchase.id).filter_by(user_id=user_id, request_id=_pass_id(user_id, "trial", 0)).first():
        _add_passes(db, user_id, "trial", now, range(MEMBERSHIP_CHESS_PASSES[plan]))
    row = Grant(user_id=user_id, subscription_id=subscription_id, origin="trial", installment=0,
                plan=plan, due_at=now, ends_at=ends_at or now + timedelta(days=7))
    db.add(row)
    _release(db, row, now)


def sync_reward_upgrade(db: Session, user_id: int, subscription_id: str, plan: str,
                        annual: bool, start: datetime, end: datetime, now: datetime) -> None:
    """Adjust an already funded period only, never create a grant from status alone."""
    if not start <= now < end or plan not in MEMBERSHIP_REWARDS:
        return
    lock_account(db, user_id)
    rows = db.query(Grant).filter_by(user_id=user_id, subscription_id=subscription_id,
                                    canceled_at=None).filter(
        Grant.origin != "trial", Grant.ends_at > now, Grant.due_at < end
    ).order_by(Grant.due_at).all()
    if not rows or rows[0].due_at > now:
        return
    current = rows[0]
    old, new = MEMBERSHIP_REWARDS[current.plan], MEMBERSHIP_REWARDS[plan]
    if new.coins < old.coins:
        return
    if current.granted_at and new.coins > old.coins:
        credit_assets(db, user_id, {"coins": new.coins - old.coins, "flowers": new.flowers - old.flowers},
                      source="membership:upgrade", request_id=f"{current.id}:{plan}")
    for row in rows:
        row.plan = plan
    if annual and len(rows) == 1 and current.installment == 0 and current.ends_at < end:
        # Switching from monthly to annual starts a new anniversary schedule.
        current.ends_at = min(end, _monthly_release(start, 1))
        for i in range(1, 12):
            due = _monthly_release(start, i)
            if due >= end:
                break
            row = Grant(user_id=user_id, subscription_id=subscription_id, origin=current.origin,
                        installment=i, plan=plan, due_at=due, ends_at=min(end, _monthly_release(start, i + 1)))
            db.add(row)
            rows.append(row)
    _top_up_passes(db, rows, plan)
    db.flush()


def cancel_future_grants(db: Session, user_id: int, subscription_id: str | None,
                         ended_at: datetime | None = None) -> None:
    if not subscription_id:
        return
    lock_account(db, user_id)
    end = ended_at or datetime.utcnow()
    termination = db.get(MembershipTermination, (user_id, subscription_id))
    if termination is None:
        db.add(MembershipTermination(user_id=user_id, subscription_id=subscription_id, ended_at=end))
    else:
        end = termination.ended_at = min(termination.ended_at, end)
    origins = db.query(Grant.origin).filter_by(user_id=user_id, subscription_id=subscription_id).filter(
        Grant.origin != "trial", Grant.ends_at > end
    ).distinct()
    for (origin,) in origins:
        for purchase in _invoice_passes(db, user_id, origin):
            if purchase.available_at >= end and purchase.canceled_at is None:
                purchase.canceled_at = end
    db.query(Grant).filter_by(user_id=user_id, subscription_id=subscription_id,
                              granted_at=None, canceled_at=None).filter(Grant.due_at >= end).update(
        {Grant.canceled_at: end}, synchronize_session=False)


def release_due_rewards(now: datetime | None = None) -> None:
    """Scan by ID so a failed account cannot stall other due grants."""
    now = now or datetime.utcnow()
    cursor = 0
    with SessionLocal() as db:
        while True:
            rows = db.query(Grant.id, Grant.user_id).filter(
                Grant.id > cursor, Grant.granted_at.is_(None), Grant.canceled_at.is_(None),
                Grant.due_at <= now,
            ).order_by(Grant.id).limit(200).all()
            if not rows:
                return
            for cursor, uid in rows:
                try:
                    lock_account(db, uid)
                    row = db.query(Grant).filter_by(id=cursor, granted_at=None, canceled_at=None).first()
                    if row:
                        _release(db, row, now)
                    db.commit()
                except Exception:
                    db.rollback()
                    logging.exception("Could not release membership reward %s", cursor)


async def membership_reward_loop():
    while True:
        try:
            await asyncio.to_thread(release_due_rewards)
        except Exception:
            logging.exception("Could not check membership rewards")
        await asyncio.sleep(60)


def grant_membership_payment_rewards(db: Session, user: User, invoice) -> None:
    """Grant once per paid invoice. The caller owns commit and rollback."""
    if (
        _stripe_obj_get(invoice, "billing_reason")
        not in {"subscription_create", "subscription_cycle"}
        or _stripe_obj_get(invoice, "status") != "paid"
        or (_stripe_obj_get(invoice, "amount_paid", 0) or 0) <= 0
    ):
        return
    invoice_id = _stripe_obj_get(invoice, "id")
    if not invoice_id:
        raise ValueError("membership_reward_missing_invoice_id")

    lock_account(db, user.id)
    existing = db.query(AssetTransaction.id).filter(
        AssetTransaction.user_id == user.id,
        AssetTransaction.source == MEMBERSHIP_REWARD_SOURCE,
        AssetTransaction.request_id == invoice_id,
    ).first()
    if existing:
        return

    lines = _stripe_obj_get(invoice, "lines")
    line_items = _stripe_obj_get(lines, "data", []) or []
    if _stripe_obj_get(lines, "has_more") or not line_items:
        line_items = stripe.Invoice.list_lines(invoice_id, limit=100).auto_paging_iter()
    prices = price_id_index()
    plans = {}
    for line in line_items:
        parent = _stripe_obj_get(line, "parent")
        details = _stripe_obj_get(parent, "subscription_item_details")
        if _stripe_obj_get(line, "proration") or _stripe_obj_get(details, "proration"):
            continue
        price = _stripe_obj_get(line, "price")
        pricing = _stripe_obj_get(line, "pricing")
        price_details = _stripe_obj_get(pricing, "price_details")
        price_id = (
            price if isinstance(price, str) else _stripe_obj_get(price, "id")
        ) or _stripe_obj_get(price_details, "price")
        resolved = prices.get(price_id)
        if resolved and resolved[0] in MEMBERSHIP_REWARDS:
            plans[resolved] = _stripe_obj_get(line, "period")
    if not plans:
        return
    if len(plans) != 1:
        raise ValueError("membership_reward_ambiguous_invoice_plan")
    (plan, interval), period = plans.popitem()
    period_start = _stripe_obj_get(period, "start")
    anchor = period_start or _stripe_obj_get(invoice, "created")
    start = datetime.utcfromtimestamp(anchor) if anchor else datetime.utcnow()
    months = 12 if interval == "annual" else 1
    parent = _stripe_obj_get(invoice, "parent")
    subscription = _stripe_obj_get(invoice, "subscription") or _stripe_obj_get(
        _stripe_obj_get(parent, "subscription_details"), "subscription")
    sub_id = (subscription if isinstance(subscription, str) else _stripe_obj_get(subscription, "id"))
    sub_id = sub_id or user.stripe_subscription_id
    if sub_id and period_start and db.query(Grant.id).filter_by(
        user_id=user.id, subscription_id=sub_id, due_at=start, canceled_at=None
    ).filter(Grant.origin != "trial").first():
        return
    count = MEMBERSHIP_CHESS_PASSES[plan]
    now = datetime.utcnow()
    period_end = _stripe_obj_get(period, "end")
    end = datetime.utcfromtimestamp(period_end) if period_end else _monthly_release(start, months)
    termination = db.get(MembershipTermination, (user.id, sub_id)) if sub_id else None
    if termination:
        end = min(end, termination.ended_at)
    for installment in range(months):
        due = _monthly_release(start, installment)
        if due >= end:
            break
        _add_passes(db, user.id, f"invoice:{invoice_id}", due,
                    range(installment * count, (installment + 1) * count), invoice_id)
        row = Grant(user_id=user.id, subscription_id=sub_id, origin=invoice_id, installment=installment,
                    plan=plan, due_at=due, ends_at=min(end, _monthly_release(start, installment + 1)))
        db.add(row)
        if installment == 0 or due <= now:
            _release(db, row, now)
