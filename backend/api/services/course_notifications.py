"""Diamond course receipts and expiring access reminders."""

import asyncio
import logging
from datetime import datetime, timedelta

from sqlalchemy.orm import Session

from config.learning_commerce import LEARNING_BUNDLE_COMMERCE
from database import SessionLocal
from models import User, UserCourseEntitlement, UserNotification
from utils.notification_events import schedule_notification_event

logger = logging.getLogger(__name__)


def receipt(ent: UserCourseEntitlement, cost: int, days: int, renewed: bool) -> UserNotification:
    return UserNotification(
        user_id=ent.user_id,
        type="course_renewed" if renewed else "course_unlocked",
        title="Course Renewed" if renewed else "Course Unlocked",
        message="", icon="course_renewed" if renewed else "course_unlocked",
        source="asset_transaction",
        notification_metadata={
            "source": "course:" + ent.course_key, "changes": {"diamonds": -cost},
            "course_key": ent.course_key, "diamonds": cost, "tier": ent.diamond_tier,
            "duration_days": days if ent.expires_at else None,
            "expires_at": ent.expires_at.isoformat() + "Z" if ent.expires_at else None,
        },
    )


def _reminder(ent, user, now):
    expires = ent.expires_at
    if user.membership_plan in ("premium", "elite") and (
        user.membership_expires_at is None or user.membership_expires_at >= expires
    ):
        return None
    remaining = expires - now
    stage = "expired" if remaining <= timedelta(0) else "1d" if remaining <= timedelta(days=1) else "7d"
    expired = stage == "expired"
    timestamp = expires.isoformat() + "Z"
    return UserNotification(
        user_id=ent.user_id, source="course",
        source_event_id=f"course:{stage}:{ent.id}:{timestamp}",
        type="course_expired" if expired else "course_expiring",
        title="Course Expired" if expired else "Course Expiring Soon",
        message="", icon="course_expire",
        notification_metadata={"course_key": ent.course_key, "expires_at": timestamp, "stage": stage},
    )


def send_reminders(db: Session, now: datetime | None = None) -> int:
    """Use a dedicated session. Lock each batch through commit so renewals cannot race alerts."""
    now = now or datetime.utcnow()
    entitlement = UserCourseEntitlement
    cursor = sent = 0
    while True:
        rows = (
            db.query(entitlement, User)
            .join(User, User.id == entitlement.user_id)
            .filter(entitlement.id > cursor, entitlement.course_key.in_(list(LEARNING_BUNDLE_COMMERCE)),
                    entitlement.diamond_tier == "three_month", entitlement.expires_at <= now + timedelta(days=7))
            .order_by(entitlement.id).limit(250)
            .with_for_update(of=entitlement, skip_locked=True)
            .all()
        )
        if not rows:
            return sent
        cursor = rows[-1][0].id
        pending = [notice for ent, user in rows if (notice := _reminder(ent, user, now))]
        ids = [notice.source_event_id for notice in pending]
        existing = {key for key, in db.query(UserNotification.source_event_id).filter(
            UserNotification.source_event_id.in_(ids)
        )}
        for notice in pending:
            if notice.source_event_id not in existing:
                db.add(notice)
                schedule_notification_event(db, notice.user_id)
                sent += 1
        db.commit()


def _run_once():
    with SessionLocal() as db:
        send_reminders(db)


async def reminder_loop():
    while True:
        try:
            await asyncio.to_thread(_run_once)
        except Exception:
            logger.exception("Could not check course expiration reminders")
        await asyncio.sleep(3600)
