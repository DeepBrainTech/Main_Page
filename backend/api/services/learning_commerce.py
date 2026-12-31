"""learning commerce business logic."""

import math
from datetime import datetime, timedelta
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from config.learning_commerce import (
    ENGLISH_READING_COURSE_KEY,
    LEARNING_BUNDLE_COMMERCE,
    MENTAL_MATH_COURSE_KEY,
    get_learning_bundle_commerce,
)
from models import User, UserCourseEntitlement
from schemas import APIResponse, CourseUnlockDiamondsBody
from services.assets import debit_assets, lock_account
from services.assets import get_or_create_rewards as _get_or_create_rewards
from services.idempotency import replay_operation, save_operation
from services.course_notifications import receipt


def _get_course_entitlement(
    db: Session, user_id: int, course_key: str
) -> UserCourseEntitlement | None:
    return (
        db.query(UserCourseEntitlement)
        .filter(
            UserCourseEntitlement.user_id == user_id,
            UserCourseEntitlement.course_key == course_key,
        )
        .first()
    )


def _pro_choice(user: User) -> str | None:
    if user.pro_course_subscription_id == user.stripe_subscription_id:
        return user.pro_course_key
    return None


def _active_pro(user: User) -> bool:
    return user.membership_plan == "pro" and (
        user.membership_expires_at is None or user.membership_expires_at > datetime.utcnow()
    )


def pro_course_status(db: Session, user: User, course_key: str) -> dict:
    if course_key not in LEARNING_BUNDLE_COMMERCE:
        raise HTTPException(404, "unknown_course")
    if not _active_pro(user):
        return {"available": False, "selected": None}
    selected = _pro_choice(user)
    ent = _get_course_entitlement(db, user.id, course_key)
    return {"available": not selected and not (ent and ent.diamond_tier == "lifetime"),
            "selected": selected}


def choose_pro_course(db: Session, user: User, course_key: str) -> dict:
    # Refresh after the account lock so concurrent tabs cannot claim different courses.
    lock_account(db, user.id)
    db.refresh(user)
    state = pro_course_status(db, user, course_key)
    if not _active_pro(user):
        raise HTTPException(403, "pro_membership_required")
    if state["selected"] == course_key:
        return state
    if state["selected"]:
        raise HTTPException(409, "pro_course_already_selected")
    if not state["available"]:
        raise HTTPException(409, "already_lifetime_unlocked")
    user.pro_course_key = course_key
    user.pro_course_subscription_id = user.stripe_subscription_id
    db.commit()
    return {"available": False, "selected": course_key}


def course_unlocked(db: Session, user: User, course_key: str) -> bool:
    entitlement = _get_course_entitlement(db, user.id, course_key)
    return _compute_bundle_access(user, entitlement, course_key)["bundle_unlocked"]


def _compute_bundle_access(
    user: User, entitlement: UserCourseEntitlement | None, course_key: str
) -> dict:
    """Membership access is temporary and leaves diamond entitlements intact."""
    now = datetime.utcnow()

    plan = getattr(user, "membership_plan", None) or "free"
    if _active_pro(user) and _pro_choice(user) == course_key:
        exp = user.membership_expires_at
        return {"bundle_unlocked": True, "access_badge": "pro", "days_left": None,
                "expires_at": exp.isoformat() if exp else None}
    if plan in ("premium", "elite"):
        exp = getattr(user, "membership_expires_at", None)
        if exp is None or exp > now:
            return {
                "bundle_unlocked": True,
                "access_badge": "premium",
                "days_left": None,
                "expires_at": exp.isoformat() if exp else None,
            }

    if entitlement is not None and entitlement.diamond_tier == "lifetime":
        return {
            "bundle_unlocked": True,
            "access_badge": "full",
            "days_left": None,
            "expires_at": None,
        }

    if (
        entitlement is not None
        and entitlement.diamond_tier == "three_month"
        and entitlement.expires_at is not None
        and entitlement.expires_at > now
    ):
        sec_left = (entitlement.expires_at - now).total_seconds()
        days_left = max(0, math.ceil(sec_left / 86400.0))
        return {
            "bundle_unlocked": True,
            "access_badge": "timed",
            "days_left": days_left,
            "expires_at": entitlement.expires_at.isoformat(),
        }

    return {
        "bundle_unlocked": False,
        "access_badge": "none",
        "days_left": None,
        "expires_at": None,
    }


async def get_mental_math_bundle_access(current_user: User, db: Session):
    """Server-side Mental Math paid bundle + membership; drives learning UI."""
    ent = _get_course_entitlement(db, current_user.id, MENTAL_MATH_COURSE_KEY)
    data = _compute_bundle_access(current_user, ent, MENTAL_MATH_COURSE_KEY)
    rewards = _get_or_create_rewards(db, current_user.id)
    data["diamonds"] = rewards.diamonds
    return APIResponse(success=True, message="ok", data=data)


async def unlock_course_with_diamonds(
    course_key: str,
    body: CourseUnlockDiamondsBody,
    current_user: User,
    db: Session,
    request_id: UUID | None = None,
):
    """The route selects the course. Prices and durations come from server configuration."""
    lock_account(db, current_user.id)
    db.refresh(current_user)
    payload = {"course_key": course_key, "tier": body.tier}
    replay = replay_operation(db, current_user.id, request_id, "course.unlock", payload)
    if replay is not None:
        return APIResponse(success=True, message="ok", data=replay)
    commerce = get_learning_bundle_commerce(course_key)
    cost = (
        commerce.diamonds_three_month
        if body.tier == "three_month"
        else commerce.diamonds_lifetime
    )

    ent = _get_course_entitlement(db, current_user.id, course_key)
    # English offers initial unlock only. A stale tab must not buy another term.
    if course_key == ENGLISH_READING_COURSE_KEY or (_active_pro(current_user) and _pro_choice(current_user) == course_key):
        access = _compute_bundle_access(current_user, ent, course_key)
        if access["bundle_unlocked"]:
            access["diamonds"] = _get_or_create_rewards(db, current_user.id).diamonds
            return APIResponse(success=True, message="ok", data=access)
    if ent is None:
        ent = UserCourseEntitlement(user_id=current_user.id, course_key=course_key)

    if ent.diamond_tier == "lifetime":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="already_lifetime_unlocked"
        )

    renewed = False
    if body.tier == "lifetime":
        ent.diamond_tier = "lifetime"
        ent.expires_at = None
    else:
        now = datetime.utcnow()
        base = now
        if ent.expires_at and ent.expires_at > now:
            base = ent.expires_at
            renewed = True
        ent.diamond_tier = "three_month"
        ent.expires_at = base + timedelta(days=commerce.timed_tier_days)

    rewards = debit_assets(
        db,
        current_user.id,
        {"diamonds": cost},
        source="course:" + course_key,
        request_id=str(request_id) if request_id else None,
        insufficient_detail="insufficient_diamonds",
        receipt=receipt(ent, cost, commerce.timed_tier_days, renewed),
    )
    db.add(ent)
    db.add(rewards)
    db.flush()
    access = _compute_bundle_access(current_user, ent, course_key)
    access["diamonds"] = rewards.diamonds
    save_operation(db, current_user.id, request_id, "course.unlock", payload, access)
    db.commit()
    return APIResponse(success=True, message="ok", data=access)
