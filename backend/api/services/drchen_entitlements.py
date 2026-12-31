"""Read-only, service-authenticated membership lookup for DBT-AI."""

from datetime import datetime, timezone
import os
import time

from fastapi import HTTPException
from jose import JWTError, jwt
import stripe
from sqlalchemy.orm import Session

from config.game_auth import validate_game_signing
from config.stripe_billing import get_stripe_secret_key
from models import User
from services.subscription_state import _resolve_plan_from_subscription
from services.stripe_common import _stripe_obj_get


def _identity(authorization: str) -> int:
    try:
        validate_game_signing("drchenai")
    except ValueError:
        raise HTTPException(503, "drchenai_not_configured") from None
    try:
        scheme, token = authorization.split(" ", 1)
        claims = jwt.decode(
            token, os.environ["DRCHENAI_JWT_SECRET"].strip(), algorithms=["HS256"],
            issuer="drchenai", audience="main-portal:drchenai:entitlement",
            options={"require_exp": True, "require_iat": True},
        )
        uid = claims.get("user_id")
        if (scheme.lower() != "bearer" or claims.get("purpose") != "membership-read"
                or type(uid) is not int or not 0 < uid <= 2147483647
                or claims["iat"] > time.time() + 5 or claims["exp"] - claims["iat"] > 60):
            raise ValueError
        return uid
    except (JWTError, TypeError, ValueError):
        raise HTTPException(401, "invalid_service_token") from None


def resolve(db: Session, authorization: str) -> dict:
    uid = _identity(authorization)
    user = db.get(User, uid)
    if not user or not user.is_active:
        raise HTTPException(403, "inactive_account")
    free = {"user_id": uid, "plan": "free", "trial": False}
    if not user.stripe_subscription_id:
        if user.membership_plan not in {"plus", "pro", "premium", "elite"}:
            return free
        end = user.membership_expires_at
        if end and end <= datetime.utcnow():
            return free
        return {**free, "plan": user.membership_plan,
                "expires": int(end.replace(tzinfo=timezone.utc).timestamp()) if end else None}

    key = get_stripe_secret_key()
    if not key:
        raise HTTPException(503, "billing_unavailable")
    try:
        sub = stripe.Subscription.retrieve(user.stripe_subscription_id, api_key=key)
    except stripe.error.StripeError:
        raise HTTPException(503, "billing_unavailable") from None
    if sub.status not in {"active", "trialing"}:
        return free
    resolved = _resolve_plan_from_subscription(sub)
    items = _stripe_obj_get(_stripe_obj_get(sub, "items"), "data", [])
    item = items[0] if items else None
    trial = sub.status == "trialing"
    start = (_stripe_obj_get(sub, "trial_start") if trial else None) or _stripe_obj_get(
        sub, "current_period_start") or _stripe_obj_get(item, "current_period_start")
    end = (_stripe_obj_get(sub, "trial_end") if trial else None) or _stripe_obj_get(
        sub, "current_period_end") or _stripe_obj_get(item, "current_period_end")
    if not resolved or not start or not end or not start <= time.time() < end:
        raise HTTPException(503, "billing_period_unavailable")
    return {"user_id": uid, "plan": resolved[0], "interval": resolved[1],
            "trial": trial, "start": start, "expires": end}
