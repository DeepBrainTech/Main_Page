import logging
from datetime import datetime, timezone
import stripe
from fastapi import HTTPException
from sqlalchemy.orm import Session
from config.stripe_billing import get_price_id, is_stripe_billing_configured
from models import User
from schemas import APIResponse, BillingChangeSubscriptionBody
from services.stripe_common import _format_amount, _stripe_configure, _stripe_obj_get
from services.subscription_state import (
    _resolve_plan_from_subscription,
    sync_user_from_stripe_subscription,
)
from services.subscription_schedule import (
    _subscription_item,
    _change_timing,
    _release_existing_schedule,
    _sync_pending_from_subscription_schedule,
    _schedule_change_at_period_end,
)
from services.subscription_payment import _subscription_payment_method_display


logger = logging.getLogger(__name__)


def _invoice_preview_lines(invoice) -> list[dict]:
    raw_lines = _stripe_obj_get(_stripe_obj_get(invoice, "lines"), "data") or []
    lines = []
    for line in raw_lines:
        amount = int(_stripe_obj_get(line, "amount", 0) or 0)
        currency = _stripe_obj_get(line, "currency", "usd")
        lines.append(
            {
                "description": _stripe_obj_get(line, "description", "") or "",
                "amount": amount,
                "currency": currency,
                "amount_display": _format_amount(amount, currency),
            }
        )
    return lines


def _create_subscription_change_preview(
    sub: stripe.Subscription,
    item,
    target_price_id: str,
    proration_date: int,
):
    params = {
        "customer": sub.customer
        if isinstance(sub.customer, str)
        else getattr(sub.customer, "id", None),
        "subscription": sub.id,
        "subscription_details": {
            "items": [{"id": item.id, "price": target_price_id}],
            "proration_behavior": "always_invoice",
            "proration_date": proration_date,
        },
    }
    try:
        create_preview = getattr(stripe.Invoice, "create_preview", None)
        if create_preview:
            return create_preview(**params)
        return stripe.Invoice.upcoming(
            customer=params["customer"],
            subscription=sub.id,
            subscription_items=[{"id": item.id, "price": target_price_id}],
            subscription_proration_behavior="always_invoice",
            subscription_proration_date=proration_date,
        )
    except stripe.error.StripeError as e:
        logger.warning("subscription change preview failed: %s", e)
        raise HTTPException(status_code=400, detail="stripe_change_failed")


async def preview_subscription_change(
    body: BillingChangeSubscriptionBody, current_user: User, db: Session
):
    if not is_stripe_billing_configured():
        raise HTTPException(status_code=503, detail="stripe_not_configured")
    if not getattr(current_user, "stripe_subscription_id", None):
        raise HTTPException(status_code=400, detail="subscription_missing")
    _stripe_configure()

    target_price_id = get_price_id(body.plan, body.billing_interval)
    if not target_price_id:
        raise HTTPException(status_code=503, detail="stripe_price_not_configured")

    try:
        sub = stripe.Subscription.retrieve(
            current_user.stripe_subscription_id,
            expand=[
                "default_payment_method",
                "customer.invoice_settings.default_payment_method",
            ],
        )
    except stripe.error.InvalidRequestError:
        current_user.stripe_subscription_id = None
        db.add(current_user)
        db.commit()
        raise HTTPException(status_code=400, detail="subscription_missing")

    if sub.status not in ("active", "trialing", "past_due"):
        raise HTTPException(status_code=400, detail="subscription_not_active")
    _sync_pending_from_subscription_schedule(db, current_user, sub)

    resolved = _resolve_plan_from_subscription(sub)
    if not resolved:
        raise HTTPException(status_code=400, detail="subscription_price_unknown")
    current_plan, current_interval = resolved
    timing = _change_timing(
        current_plan, current_interval, body.plan, body.billing_interval
    )
    if timing == "no_change":
        raise HTTPException(status_code=400, detail="subscription_no_change")

    if timing == "scheduled":
        effective_at = (
            datetime.utcfromtimestamp(int(sub.current_period_end))
            if sub.current_period_end
            else None
        )
        return APIResponse(
            success=True,
            message="scheduled_preview",
            data={
                "action": "scheduled",
                "plan": body.plan,
                "billing_interval": body.billing_interval,
                "effective_at": effective_at.isoformat() if effective_at else None,
                "amount_due": 0,
                "currency": "usd",
                "amount_due_display": _format_amount(0, "usd"),
                "payment_method_display": _subscription_payment_method_display(sub),
                "proration_date": int(datetime.now(timezone.utc).timestamp()),
                "lines": [],
            },
        )

    item = _subscription_item(sub)
    if not item:
        raise HTTPException(status_code=400, detail="subscription_item_missing")

    proration_date = int(body.proration_date or datetime.now(timezone.utc).timestamp())
    invoice = _create_subscription_change_preview(
        sub, item, target_price_id, proration_date
    )
    amount_due = int(_stripe_obj_get(invoice, "amount_due", 0) or 0)
    currency = _stripe_obj_get(invoice, "currency", "usd")
    return APIResponse(
        success=True,
        message="immediate_preview",
        data={
            "action": "immediate",
            "plan": body.plan,
            "billing_interval": body.billing_interval,
            "amount_due": amount_due,
            "currency": currency,
            "amount_due_display": _format_amount(amount_due, currency),
            "payment_method_display": _subscription_payment_method_display(sub),
            "proration_date": proration_date,
            "lines": _invoice_preview_lines(invoice),
        },
    )


async def change_subscription(
    body: BillingChangeSubscriptionBody, current_user: User, db: Session
):
    """Change an existing paid subscription using app rules.

    Immediate upgrades are applied now and invoiced by Stripe. Downgrades and
    shorter-cycle changes are scheduled for the current period end.
    """
    if not is_stripe_billing_configured():
        raise HTTPException(status_code=503, detail="stripe_not_configured")
    if not getattr(current_user, "stripe_subscription_id", None):
        raise HTTPException(status_code=400, detail="subscription_missing")
    _stripe_configure()

    target_price_id = get_price_id(body.plan, body.billing_interval)
    if not target_price_id:
        raise HTTPException(status_code=503, detail="stripe_price_not_configured")

    try:
        sub = stripe.Subscription.retrieve(current_user.stripe_subscription_id)
    except stripe.error.InvalidRequestError:
        current_user.stripe_subscription_id = None
        db.add(current_user)
        db.commit()
        raise HTTPException(status_code=400, detail="subscription_missing")

    if sub.status not in ("active", "trialing", "past_due"):
        raise HTTPException(status_code=400, detail="subscription_not_active")
    if bool(getattr(sub, "cancel_at_period_end", False)):
        try:
            sub = stripe.Subscription.modify(sub.id, cancel_at_period_end=False)
        except stripe.error.StripeError as e:
            logger.warning("subscription resume before change failed: %s", e)
            raise HTTPException(status_code=400, detail="stripe_change_failed")
        sync_user_from_stripe_subscription(db, current_user, sub)
    _sync_pending_from_subscription_schedule(db, current_user, sub)

    resolved = _resolve_plan_from_subscription(sub)
    if not resolved:
        raise HTTPException(status_code=400, detail="subscription_price_unknown")
    current_plan, current_interval = resolved
    timing = _change_timing(
        current_plan, current_interval, body.plan, body.billing_interval
    )
    if timing == "no_change":
        raise HTTPException(status_code=400, detail="subscription_no_change")

    if timing == "scheduled":
        effective_at = _schedule_change_at_period_end(
            db,
            current_user,
            sub,
            target_price_id,
            body.plan,
            body.billing_interval,
        )
        return APIResponse(
            success=True,
            message="scheduled",
            data={
                "action": "scheduled",
                "plan": body.plan,
                "billing_interval": body.billing_interval,
                "effective_at": effective_at.isoformat(),
            },
        )

    item = _subscription_item(sub)
    if not item:
        raise HTTPException(status_code=400, detail="subscription_item_missing")

    _release_existing_schedule(current_user)
    db.add(current_user)
    db.commit()
    try:
        sub = stripe.Subscription.retrieve(sub.id)
    except stripe.error.StripeError as e:
        logger.warning("subscription retrieve before immediate change failed: %s", e)
        raise HTTPException(status_code=400, detail="stripe_change_failed")
    item = _subscription_item(sub)
    if not item:
        raise HTTPException(status_code=400, detail="subscription_item_missing")

    try:
        update_params = {
            "items": [{"id": item.id, "price": target_price_id}],
            "proration_behavior": "always_invoice",
            "payment_behavior": "pending_if_incomplete",
            "expand": ["latest_invoice.payment_intent"],
        }
        if body.proration_date:
            update_params["proration_date"] = body.proration_date
        updated = stripe.Subscription.modify(sub.id, **update_params)
    except stripe.error.StripeError as e:
        logger.warning("subscription change failed: %s", e)
        raise HTTPException(status_code=400, detail="stripe_change_failed")

    if getattr(updated, "pending_update", None):
        invoice = getattr(updated, "latest_invoice", None)
        hosted_invoice_url = (
            getattr(invoice, "hosted_invoice_url", None) if invoice else None
        )
        return APIResponse(
            success=True,
            message="payment_pending",
            data={
                "action": "payment_pending",
                "hosted_invoice_url": hosted_invoice_url,
            },
        )

    sync_user_from_stripe_subscription(db, current_user, updated)
    return APIResponse(
        success=True,
        message="updated",
        data={
            "action": "updated",
            "plan": body.plan,
            "billing_interval": body.billing_interval,
        },
    )
