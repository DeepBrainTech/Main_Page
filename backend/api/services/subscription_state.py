import logging
from datetime import datetime
import stripe
from sqlalchemy.orm import Session
from config.stripe_billing import price_id_index
from models import User
from services.assets import lock_account
from services.membership_rewards import cancel_future_grants, grant_trial_rewards, sync_reward_upgrade
from services.stripe_common import _stripe_obj_get


logger = logging.getLogger(__name__)


def _clear_paid_membership(db: Session, user: User, ended_at=None, subscription_id=None) -> None:
    lock_account(db, user.id)
    db.refresh(user, ["pro_course_key", "pro_course_subscription_id", "stripe_subscription_id"])
    cancel_future_grants(db, user.id, subscription_id or user.stripe_subscription_id,
                         datetime.utcfromtimestamp(ended_at) if ended_at else None)
    if subscription_id and user.stripe_subscription_id and subscription_id != user.stripe_subscription_id:
        return
    user.pro_course_key = None
    user.pro_course_subscription_id = None
    user.membership_plan = "free"
    user.membership_expires_at = None
    user.membership_billing_interval = None
    user.membership_pending_plan = None
    user.membership_pending_billing_interval = None
    user.membership_pending_effective_at = None
    user.stripe_subscription_id = None
    user.stripe_subscription_schedule_id = None


def _mark_membership_trial_consumed(user: User) -> None:
    if not getattr(user, "membership_trial_used", False):
        user.membership_trial_used = True


def _sync_trial_used_from_stripe_history(db: Session, user: User) -> None:
    """Mark trial consumed if this Stripe customer ever had a subscription."""
    if getattr(user, "membership_trial_used", False):
        return
    customer_id = getattr(user, "stripe_customer_id", None)
    if not customer_id:
        return
    try:
        subs = stripe.Subscription.list(customer=customer_id, status="all", limit=1)
        if subs.data:
            _mark_membership_trial_consumed(user)
            db.add(user)
            db.commit()
    except stripe.error.StripeError as e:
        logger.warning(
            "stripe subscription history lookup failed for user %s: %s", user.id, e
        )


def _user_eligible_for_membership_trial(db: Session, user: User) -> bool:
    if getattr(user, "membership_trial_used", False):
        return False
    if getattr(user, "stripe_subscription_id", None):
        try:
            existing = stripe.Subscription.retrieve(user.stripe_subscription_id)
            if existing.status in ("active", "trialing", "past_due"):
                return False
        except stripe.error.InvalidRequestError:
            user.stripe_subscription_id = None
            db.add(user)
            db.commit()
        except stripe.error.StripeError as e:
            logger.warning("trial eligibility subscription retrieve failed: %s", e)
            return False
    if getattr(user, "stripe_customer_id", None):
        _sync_trial_used_from_stripe_history(db, user)
        if getattr(user, "membership_trial_used", False):
            return False
    return True


def _first_subscription_price_id(sub: stripe.Subscription) -> str | None:
    try:
        items = sub["items"].data
        if not items:
            return None
        return items[0].price.id
    except (KeyError, IndexError, AttributeError) as e:
        logger.warning("subscription price parse failed: %s", e)
        return None


def _resolve_plan_from_subscription(sub: stripe.Subscription) -> tuple[str, str] | None:
    pid = _first_subscription_price_id(sub)
    if not pid:
        return None
    return price_id_index().get(pid)


def sync_user_from_stripe_subscription(
    db: Session, user: User, sub: stripe.Subscription
) -> None:
    st = sub.status
    if st in ("canceled", "unpaid", "incomplete_expired"):
        _clear_paid_membership(db, user, _stripe_obj_get(sub, "ended_at"), sub.id)
        db.add(user)
        db.commit()
        return

    if st not in ("active", "trialing", "past_due"):
        return

    _mark_membership_trial_consumed(user)

    resolved = _resolve_plan_from_subscription(sub)
    if not resolved:
        return
    lock_account(db, user.id)
    db.refresh(user, ["pro_course_key", "pro_course_subscription_id"])
    plan, billing_interval = resolved
    items = _stripe_obj_get(_stripe_obj_get(sub, "items"), "data") or []
    item = items[0] if items else None
    start = _stripe_obj_get(sub, "current_period_start") or _stripe_obj_get(item, "current_period_start")
    end = _stripe_obj_get(sub, "current_period_end") or _stripe_obj_get(item, "current_period_end")
    if st == "trialing":
        end = _stripe_obj_get(sub, "trial_end") or end
        grant_trial_rewards(db, user.id, plan, sub.id, datetime.utcfromtimestamp(end) if end else None)
    elif st == "active" and start and end and not _stripe_obj_get(sub, "pending_update") and (
        plan != user.membership_plan or billing_interval != user.membership_billing_interval
    ):
        sync_reward_upgrade(db, user.id, sub.id, plan, billing_interval == "annual",
                            datetime.utcfromtimestamp(start), datetime.utcfromtimestamp(end), datetime.utcnow())
    if plan == "plus" or user.pro_course_subscription_id != sub.id:
        user.pro_course_key = None
        user.pro_course_subscription_id = None
    user.membership_plan = plan
    user.membership_billing_interval = billing_interval
    user.stripe_subscription_id = sub.id
    schedule_id = getattr(sub, "schedule", None)
    user.stripe_subscription_schedule_id = (
        schedule_id if isinstance(schedule_id, str) else None
    )

    cust = sub.customer
    if isinstance(cust, str):
        user.stripe_customer_id = cust
    elif cust is not None and getattr(cust, "id", None):
        user.stripe_customer_id = cust.id

    if end:
        user.membership_expires_at = datetime.utcfromtimestamp(int(end))
    else:
        user.membership_expires_at = None

    if (
        user.membership_pending_plan == plan
        and user.membership_pending_billing_interval == billing_interval
    ):
        user.membership_pending_plan = None
        user.membership_pending_billing_interval = None
        user.membership_pending_effective_at = None
        user.stripe_subscription_schedule_id = None

    db.add(user)
    db.commit()


def _user_by_stripe_customer(db: Session, customer_id: str) -> User | None:
    return db.query(User).filter(User.stripe_customer_id == customer_id).first()


def _user_by_subscription_id(db: Session, sub_id: str) -> User | None:
    return db.query(User).filter(User.stripe_subscription_id == sub_id).first()


def _resolve_user_for_subscription(
    db: Session, sub: stripe.Subscription
) -> User | None:
    user = _user_by_subscription_id(db, sub.id)
    if user:
        return user
    meta = dict(sub.metadata or {})
    uid = meta.get("user_id")
    if uid:
        return db.query(User).filter(User.id == int(uid)).first()
    cust = sub.customer
    cid = cust if isinstance(cust, str) else getattr(cust, "id", None)
    if cid:
        return _user_by_stripe_customer(db, str(cid))
    return None


def _resolve_user_for_invoice(db: Session, invoice) -> User | None:
    parent = _stripe_obj_get(invoice, "parent")
    details = _stripe_obj_get(parent, "subscription_details")
    subscription = _stripe_obj_get(invoice, "subscription") or _stripe_obj_get(
        details, "subscription"
    )
    sub_id = subscription if isinstance(subscription, str) else _stripe_obj_get(subscription, "id")
    if sub_id:
        user = _user_by_subscription_id(db, str(sub_id))
        if user:
            return user
        try:
            sub = stripe.Subscription.retrieve(str(sub_id))
            user = _resolve_user_for_subscription(db, sub)
            if user:
                return user
        except stripe.error.StripeError as e:
            logger.warning("invoice subscription retrieve failed: %s", e)

    cust_id = _stripe_obj_get(invoice, "customer")
    if cust_id:
        return _user_by_stripe_customer(db, str(cust_id))
    return None
