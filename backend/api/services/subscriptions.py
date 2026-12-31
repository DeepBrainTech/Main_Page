import logging
from datetime import datetime
import stripe
from fastapi import HTTPException
from sqlalchemy.orm import Session
from config.stripe_billing import (
    get_membership_trial_days,
    get_price_id,
    get_public_app_url,
    is_stripe_billing_configured,
)
from models import User
from schemas import APIResponse, BillingCheckoutBody
from services.stripe_common import (
    _allowed_locale,
    _membership_path,
    _stripe_configure,
    _stripe_obj_get,
    _stripe_ui_locale,
    get_or_create_stripe_customer,
)
from services.subscription_state import (
    _sync_trial_used_from_stripe_history,
    _user_eligible_for_membership_trial,
    sync_user_from_stripe_subscription,
    _resolve_user_for_invoice,
)
from services.subscription_schedule import (
    _change_timing,
    _sync_pending_from_subscription_schedule,
    cancel_scheduled_change,
)
from services.subscription_changes import preview_subscription_change, change_subscription
from services.subscription_payment import (
    create_payment_method_setup,
    update_subscription_payment_method,
    create_portal_session,
)


logger = logging.getLogger(__name__)


async def billing_status(current_user: User, db: Session):
    checkout = is_stripe_billing_configured()
    portal = bool(checkout and getattr(current_user, "stripe_customer_id", None))
    has_sub = bool(getattr(current_user, "stripe_subscription_id", None))
    cancel_at_period_end: bool | None = None
    subscription_status: str | None = None
    trial_end_at: str | None = None
    trial_eligible = False
    if checkout:
        _stripe_configure()
        # Recover Checkout activation when its webhook has not arrived yet.
        customer_id = getattr(current_user, "stripe_customer_id", None)
        if not has_sub and customer_id:
            try:
                subscriptions = stripe.Subscription.list(customer=customer_id, status="all", limit=100)
                candidates = [
                    sub for sub in subscriptions.auto_paging_iter()
                    if sub.status in ("active", "trialing", "past_due")
                    and str((_stripe_obj_get(sub, "metadata") or {}).get("user_id", "")) == str(current_user.id)
                ]
                # Multiple subscriptions require reconciliation, not an arbitrary choice.
                if len(candidates) == 1:
                    sync_user_from_stripe_subscription(db, current_user, candidates[0])
                    has_sub = bool(current_user.stripe_subscription_id)
                    portal = bool(current_user.stripe_customer_id)
            except stripe.error.StripeError as e:
                logger.warning("billing status subscription recovery failed: %s", e)
        if not getattr(current_user, "membership_trial_used", False) and getattr(
            current_user, "stripe_customer_id", None
        ):
            _sync_trial_used_from_stripe_history(db, current_user)
        trial_eligible = _user_eligible_for_membership_trial(db, current_user)
    if checkout and has_sub:
        try:
            sub = stripe.Subscription.retrieve(current_user.stripe_subscription_id)
            if sub.status in ("canceled", "unpaid", "incomplete_expired"):
                sync_user_from_stripe_subscription(db, current_user, sub)
                has_sub = False
            elif sub.status in ("active", "trialing", "past_due"):
                subscription_status = sub.status
                cancel_at_period_end = bool(getattr(sub, "cancel_at_period_end", False))
                if sub.status == "trialing" and getattr(sub, "trial_end", None):
                    trial_end_at = datetime.utcfromtimestamp(
                        int(sub.trial_end)
                    ).isoformat()
                sync_user_from_stripe_subscription(db, current_user, sub)
                _sync_pending_from_subscription_schedule(db, current_user, sub)
        except stripe.error.StripeError as e:
            logger.warning("billing status subscription retrieve failed: %s", e)
            cancel_at_period_end = None

    return APIResponse(
        success=True,
        message="ok",
        data={
            "checkout_enabled": checkout,
            "portal_enabled": portal,
            "has_stripe_subscription": has_sub,
            "subscription_cancel_at_period_end": cancel_at_period_end,
            "subscription_status": subscription_status,
            "trial_eligible": trial_eligible,
            "trial_end_at": trial_end_at,
            "pending_plan": getattr(current_user, "membership_pending_plan", None),
            "pending_billing_interval": getattr(
                current_user, "membership_pending_billing_interval", None
            ),
            "pending_effective_at": (
                current_user.membership_pending_effective_at.isoformat()
                if getattr(current_user, "membership_pending_effective_at", None)
                else None
            ),
        },
    )


async def create_checkout_session(
    body: BillingCheckoutBody, current_user: User, db: Session
):
    """New subscription via Stripe Checkout (users without an active paid subscription)."""
    if not is_stripe_billing_configured():
        raise HTTPException(status_code=503, detail="stripe_not_configured")
    _stripe_configure()

    price_id = get_price_id(body.plan, body.billing_interval)
    if not price_id:
        raise HTTPException(status_code=503, detail="stripe_price_not_configured")

    if getattr(current_user, "stripe_subscription_id", None):
        try:
            existing = stripe.Subscription.retrieve(current_user.stripe_subscription_id)
            if existing.status in ("active", "trialing", "past_due"):
                raise HTTPException(
                    status_code=400, detail="already_has_active_subscription"
                )
        except stripe.error.InvalidRequestError:
            current_user.stripe_subscription_id = None
            db.add(current_user)
            db.commit()

    lo = _allowed_locale(body.locale)
    base = get_public_app_url()
    success_url = f"{base}{_membership_path(lo)}?checkout=success"
    cancel_url = f"{base}{_membership_path(lo)}?checkout=canceled"

    get_or_create_stripe_customer(db, current_user)

    meta = {
        "user_id": str(current_user.id),
        "plan": body.plan,
        "billing_interval": body.billing_interval,
    }
    subscription_data: dict = {"metadata": meta}
    trial_days = get_membership_trial_days()
    if trial_days > 0 and _user_eligible_for_membership_trial(db, current_user):
        subscription_data["trial_period_days"] = trial_days

    session = stripe.checkout.Session.create(
        mode="subscription",
        customer=current_user.stripe_customer_id,
        client_reference_id=str(current_user.id),
        line_items=[{"price": price_id, "quantity": 1}],
        success_url=success_url,
        cancel_url=cancel_url,
        metadata=meta,
        subscription_data=subscription_data,
        locale=_stripe_ui_locale(lo),
    )

    return APIResponse(success=True, message="ok", data={"url": session.url})
