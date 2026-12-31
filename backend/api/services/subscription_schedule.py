import logging
from datetime import datetime, timezone
import stripe
from fastapi import HTTPException
from sqlalchemy.orm import Session
from config.stripe_billing import PAID_PLANS, is_stripe_billing_configured, price_id_index
from models import User
from schemas import APIResponse
from services.stripe_common import _stripe_configure, _stripe_obj_get


logger = logging.getLogger(__name__)


def _subscription_item(sub: stripe.Subscription):
    try:
        items = sub["items"].data
        if not items:
            return None
        return items[0]
    except (KeyError, IndexError, AttributeError) as e:
        logger.warning("subscription item parse failed: %s", e)
        return None


def _change_timing(
    current_plan: str,
    current_interval: str,
    target_plan: str,
    target_interval: str,
) -> str:
    if (current_plan, current_interval) == (target_plan, target_interval):
        return "no_change"

    plan_rank = {plan: rank for rank, plan in enumerate(PAID_PLANS, 1)}
    is_plan_downgrade = plan_rank.get(target_plan, 0) < plan_rank.get(current_plan, 0)
    is_interval_downgrade = (
        current_interval == "annual" and target_interval == "monthly"
    )
    if is_plan_downgrade or is_interval_downgrade:
        return "scheduled"

    is_plan_upgrade = plan_rank.get(target_plan, 0) > plan_rank.get(current_plan, 0)
    is_interval_upgrade = current_interval == "monthly" and target_interval == "annual"
    if is_plan_upgrade or is_interval_upgrade:
        return "immediate"

    return "scheduled"


def _release_existing_schedule(user: User) -> None:
    schedule_id = getattr(user, "stripe_subscription_schedule_id", None)
    if not schedule_id:
        return
    try:
        stripe.SubscriptionSchedule.release(schedule_id)
    except stripe.error.InvalidRequestError as e:
        logger.warning("release existing subscription schedule failed: %s", e)
    user.stripe_subscription_schedule_id = None
    user.membership_pending_plan = None
    user.membership_pending_billing_interval = None
    user.membership_pending_effective_at = None


def _clear_pending_membership(user: User) -> None:
    user.membership_pending_plan = None
    user.membership_pending_billing_interval = None
    user.membership_pending_effective_at = None
    user.stripe_subscription_schedule_id = None


def _phase_price_id(phase) -> str | None:
    raw_items = _stripe_obj_get(phase, "items") or []
    items = getattr(raw_items, "data", raw_items)
    try:
        first = items[0]
    except (IndexError, TypeError):
        return None
    price = _stripe_obj_get(first, "price")
    if isinstance(price, str):
        return price
    return _stripe_obj_get(price, "id")


def _sync_pending_from_subscription_schedule(
    db: Session, user: User, sub: stripe.Subscription
) -> None:
    schedule_ref = getattr(sub, "schedule", None)
    schedule_id = (
        schedule_ref
        if isinstance(schedule_ref, str)
        else getattr(schedule_ref, "id", None)
    )
    if not schedule_id:
        if getattr(user, "membership_pending_plan", None) or getattr(
            user, "stripe_subscription_schedule_id", None
        ):
            _clear_pending_membership(user)
            db.add(user)
            db.commit()
        return

    try:
        schedule = stripe.SubscriptionSchedule.retrieve(schedule_id)
    except stripe.error.InvalidRequestError as e:
        logger.warning("subscription schedule retrieve failed: %s", e)
        _clear_pending_membership(user)
        db.add(user)
        db.commit()
        return

    status = _stripe_obj_get(schedule, "status")
    if status in ("released", "canceled", "completed"):
        _clear_pending_membership(user)
        db.add(user)
        db.commit()
        return

    current_end = int(getattr(sub, "current_period_end", 0) or 0)
    raw_phases = _stripe_obj_get(schedule, "phases") or []
    phases = list(getattr(raw_phases, "data", raw_phases))
    target_phase = None
    for phase in phases:
        phase_start = int(_stripe_obj_get(phase, "start_date", 0) or 0)
        if current_end and phase_start >= current_end:
            target_phase = phase
            break
    if not target_phase and len(phases) > 1:
        target_phase = phases[-1]

    target_price_id = _phase_price_id(target_phase)
    resolved = price_id_index().get(target_price_id or "")
    if not target_phase or not resolved:
        _clear_pending_membership(user)
        db.add(user)
        db.commit()
        return

    plan, interval = resolved
    effective_at = datetime.utcfromtimestamp(
        int(_stripe_obj_get(target_phase, "start_date"))
    )
    user.membership_pending_plan = plan
    user.membership_pending_billing_interval = interval
    user.membership_pending_effective_at = effective_at
    user.stripe_subscription_schedule_id = schedule_id
    db.add(user)
    db.commit()


def _schedule_change_at_period_end(
    db: Session,
    user: User,
    sub: stripe.Subscription,
    target_price_id: str,
    target_plan: str,
    target_interval: str,
) -> datetime:
    item = _subscription_item(sub)
    if not item:
        raise HTTPException(status_code=400, detail="subscription_item_missing")
    if not sub.current_period_end:
        raise HTTPException(status_code=400, detail="subscription_period_missing")

    try:
        _release_existing_schedule(user)
        db.add(user)
        db.commit()

        sub = stripe.Subscription.retrieve(sub.id)
        item = _subscription_item(sub)
        if not item:
            raise HTTPException(status_code=400, detail="subscription_item_missing")
        schedule = stripe.SubscriptionSchedule.create(from_subscription=sub.id)
        current_phase = None
        phases = getattr(schedule, "phases", None)
        if phases:
            try:
                current_phase = phases[0]
            except (IndexError, TypeError):
                current_phase = None

        current_start = int(
            getattr(current_phase, "start_date", None)
            or getattr(sub, "current_period_start", 0)
            or datetime.now(timezone.utc).timestamp()
        )
        current_end = int(
            getattr(current_phase, "end_date", None) or sub.current_period_end
        )
        current_price_id = item.price.id
        quantity = getattr(item, "quantity", None) or 1

        updated_schedule = stripe.SubscriptionSchedule.modify(
            schedule.id,
            end_behavior="release",
            phases=[
                {
                    "start_date": current_start,
                    "end_date": current_end,
                    "items": [{"price": current_price_id, "quantity": quantity}],
                },
                {
                    "start_date": current_end,
                    "items": [{"price": target_price_id, "quantity": quantity}],
                },
            ],
        )
    except stripe.error.StripeError as e:
        logger.warning(
            "schedule subscription change failed for user %s: %s", user.id, e
        )
        raise HTTPException(status_code=400, detail="stripe_change_failed")

    effective_at = datetime.utcfromtimestamp(current_end)
    user.membership_pending_plan = target_plan
    user.membership_pending_billing_interval = target_interval
    user.membership_pending_effective_at = effective_at
    user.stripe_subscription_schedule_id = updated_schedule.id
    db.add(user)
    db.commit()
    return effective_at


async def cancel_scheduled_change(current_user: User, db: Session):
    if not is_stripe_billing_configured():
        raise HTTPException(status_code=503, detail="stripe_not_configured")
    if not getattr(current_user, "stripe_subscription_id", None):
        raise HTTPException(status_code=400, detail="subscription_missing")
    _stripe_configure()

    try:
        sub = stripe.Subscription.retrieve(current_user.stripe_subscription_id)
        if sub.status in ("active", "trialing", "past_due"):
            _sync_pending_from_subscription_schedule(db, current_user, sub)
    except stripe.error.InvalidRequestError:
        current_user.stripe_subscription_id = None
        db.add(current_user)
        db.commit()
        raise HTTPException(status_code=400, detail="subscription_missing")
    except stripe.error.StripeError as e:
        logger.warning("subscription retrieve before schedule cancel failed: %s", e)
        raise HTTPException(status_code=400, detail="stripe_change_failed")

    _release_existing_schedule(current_user)
    _clear_pending_membership(current_user)
    db.add(current_user)
    db.commit()

    return APIResponse(success=True, message="scheduled_change_canceled", data={})
