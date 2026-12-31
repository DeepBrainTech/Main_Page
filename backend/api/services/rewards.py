"""rewards business logic."""

from datetime import date, datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy.orm import Session

from config.rewards import (
    CHECK_IN_COINS,
    DAILY_TASK_COINS,
    MEMBERSHIP_REWARDS,
    WEEKLY_TASK_DAYS,
    WEEKLY_TASK_REWARD,
    STREAK_DAYS,
    STREAK_DIAMONDS,
    STREAK_TOTAL_COINS,
)
from lib.dates import DEFAULT_TZ
from lib.dates import timezone_for
from lib.dates import today_in_tz as _today_in_tz
from models import User, UserCheckIn, UserGamePlayed, UserNotification, UserTaskClaim
from utils.notification_events import schedule_notification_event
from schemas import APIResponse
from services.assets import balances as _balances_dict
from services.assets import credit_assets, lock_account
from services.assets import get_or_create_rewards as _get_or_create_rewards


def _check_in_dates_this_month(db: Session, user_id: int, today_iso: str) -> list[str]:
    """Check in dates this month."""
    d = date.fromisoformat(today_iso)
    start = d.replace(day=1).isoformat()
    end = today_iso
    rows = (
        db.query(UserCheckIn.check_in_date)
        .filter(
            UserCheckIn.user_id == user_id,
            UserCheckIn.check_in_date >= start,
            UserCheckIn.check_in_date <= end,
        )
        .order_by(UserCheckIn.check_in_date)
        .all()
    )
    return [r[0] for r in rows]


def _current_streak(
    db: Session, user_id: int, sorted_dates: list[str], today_iso: str
) -> int:
    if not sorted_dates:
        return 0
    if today_iso not in sorted_dates:
        return 0
    streak = 0
    d = date.fromisoformat(today_iso)
    while True:
        key = d.isoformat()
        if key not in sorted_dates:
            break
        streak += 1
        d -= timedelta(days=1)
    return streak


def _active_membership_bonus_plan(user: User) -> str | None:
    plan = getattr(user, "membership_plan", None) or "free"
    if plan not in MEMBERSHIP_REWARDS:
        return None
    expires_at = getattr(user, "membership_expires_at", None)
    if expires_at is not None and expires_at <= datetime.utcnow():
        return None
    return plan


def earned_coin_bonus(plan: str | None, coins: int) -> int:
    rule = MEMBERSHIP_REWARDS.get(plan)
    return coins * rule.bonus_percent // 100 if rule else 0


def earned_coins(user: User, coins: int) -> int:
    """Only activity rewards qualify. Shop and subscription credits bypass this helper."""
    return coins + earned_coin_bonus(_active_membership_bonus_plan(user), coins)


def _daily_progress(user: User, today: str, tz: str) -> dict[str, int]:
    zone = timezone_for(tz)

    def completed(at: datetime | None) -> int:
        if at is None:
            return 0
        local_day = at.replace(tzinfo=timezone.utc).astimezone(zone).date()
        return int(local_day.isoformat() == today)

    progress = {
        "daily-1": completed(user.last_game_completed_at),
        "daily-learning": completed(user.last_learning_activity_at),
        "daily-test": completed(user.last_quest_completed_at),
    }
    progress["daily-bonus"] = int(all(progress.values()))
    return progress


# Automatic task receipts use the existing unique (user, task, local day) ledger.
_DAILY_COMPLETE = "daily-complete"
_WEEKLY_COMPLETE = "weekly-complete"


def _weekly_progress(db: Session, user_id: int, today: date) -> tuple[int, bool]:
    rows = db.query(UserTaskClaim.claimed_date, UserTaskClaim.task_id).filter(
        UserTaskClaim.user_id == user_id,
        UserTaskClaim.task_id.in_((_DAILY_COMPLETE, _WEEKLY_COMPLETE)),
        UserTaskClaim.claimed_date.between(
            (today - timedelta(days=WEEKLY_TASK_DAYS - 1)).isoformat(), today.isoformat()
        ),
    ).all()
    receipts = {day: task for day, task in rows}
    done = today.isoformat() in receipts
    count = 0
    for offset in range(0 if done else 1, WEEKLY_TASK_DAYS):
        task = receipts.get((today - timedelta(days=offset)).isoformat())
        if task == _WEEKLY_COMPLETE:
            return (WEEKLY_TASK_DAYS if offset == 0 else count), done
        if task is None:
            break
        count += 1
    return count, done


def record_daily_activity(db: Session, user: User, field: str, now: datetime):
    """Record the last qualifying action and settle the week under the account lock."""
    lock_account(db, user.id)
    db.refresh(user, ["last_game_completed_at", "last_learning_activity_at", "last_quest_completed_at"])
    setattr(user, field, now)
    tz = db.info.get("user_timezone") or DEFAULT_TZ
    today = now.replace(tzinfo=timezone.utc).astimezone(timezone_for(tz)).date()
    if not _daily_progress(user, today.isoformat(), tz)["daily-bonus"]:
        return
    prior, done = _weekly_progress(db, user.id, today)
    if done:
        return
    milestone = prior + 1 == WEEKLY_TASK_DAYS
    db.add(UserTaskClaim(user_id=user.id, claimed_date=today.isoformat(),
                         task_id=_WEEKLY_COMPLETE if milestone else _DAILY_COMPLETE))
    db.flush()
    if not milestone:
        return
    credit_assets(db, user.id, WEEKLY_TASK_REWARD, source="task:weekly", request_id=today.isoformat())
    db.add(UserNotification(
        user_id=user.id, type="weekly_task_reward", icon="achievement",
        title="Weekly bonus received", message="You completed all daily goals 7 days in a row.",
        source="task:weekly", source_event_id=f"weekly-tasks:{user.id}:{today}",
        notification_metadata={**WEEKLY_TASK_REWARD, "completed_date": today.isoformat()},
    ))
    schedule_notification_event(db, user.id)


def _task_claimed_today(db: Session, user_id: int, today_iso: str) -> list[str]:
    rows = (
        db.query(UserTaskClaim.task_id)
        .filter(
            UserTaskClaim.user_id == user_id, UserTaskClaim.claimed_date == today_iso,
            UserTaskClaim.task_id.notin_((_DAILY_COMPLETE, _WEEKLY_COMPLETE)),
        )
        .all()
    )
    return [r[0] for r in rows]


async def get_rewards(current_user: User, db: Session, x_user_timezone: str | None):
    """Get rewards."""
    tz = (x_user_timezone or "").strip() or DEFAULT_TZ
    today_iso = _today_in_tz(tz)

    rewards = _get_or_create_rewards(db, current_user.id)
    check_in_dates = _check_in_dates_this_month(db, current_user.id, today_iso)
    all_dates = (
        db.query(UserCheckIn.check_in_date)
        .filter(UserCheckIn.user_id == current_user.id)
        .order_by(UserCheckIn.check_in_date)
        .all()
    )
    sorted_dates = [r[0] for r in all_dates]
    streak = _current_streak(db, current_user.id, sorted_dates, today_iso)
    daily_progress = _daily_progress(current_user, today_iso, tz)
    weekly_completed, _ = _weekly_progress(db, current_user.id, date.fromisoformat(today_iso))
    task_claimed = _task_claimed_today(db, current_user.id, today_iso)

    played_game_count = (
        db.query(UserGamePlayed)
        .filter(UserGamePlayed.user_id == current_user.id)
        .count()
    )

    return APIResponse(
        success=True,
        message="ok",
        data={
            "coins": rewards.coins,
            "diamonds": rewards.diamonds,
            "flowers": rewards.flowers,
            "check_in_dates": check_in_dates,
            "total_check_in_days": len(sorted_dates),
            "has_checked_in_today": today_iso in sorted_dates,
            "current_streak": streak,
            "weekly_completed": weekly_completed,
            "daily_progress": daily_progress,
            # Retain the legacy response shape for cached clients.
            "monthly_progress": 0,
            "monthly_target": 20,
            "task_claimed_today": task_claimed,
            "monthly_claimed": False,
            "played_game_count": played_game_count,
        },
    )


async def do_check_in(current_user: User, db: Session, x_user_timezone: str | None):
    """Grant daily or milestone check-in rewards plus any active membership bonus."""
    lock_account(db, current_user.id)
    tz = (x_user_timezone or "").strip() or DEFAULT_TZ
    today = _today_in_tz(tz)

    existing = (
        db.query(UserCheckIn)
        .filter(
            UserCheckIn.user_id == current_user.id, UserCheckIn.check_in_date == today
        )
        .first()
    )
    if existing:
        return APIResponse(
            success=True,
            message="already_checked_in",
            data={
                "coins": 0,
                "membership_bonus_plan": None,
                "membership_bonus_coins": 0,
                "membership_bonus_diamonds": 0,
                "diamonds": 0,
                "flowers": 0,
            },
        )

    db.add(UserCheckIn(user_id=current_user.id, check_in_date=today))
    rewards = _get_or_create_rewards(db, current_user.id)
    coins_awarded = CHECK_IN_COINS
    diamonds_awarded = 0
    membership_bonus_plan = _active_membership_bonus_plan(current_user)
    rule = MEMBERSHIP_REWARDS.get(membership_bonus_plan)
    membership_bonus_diamonds = rule.diamonds if rule else 0
    # Session is configured with autoflush=False, so persist pending check-in
    # before querying streak dates; otherwise "today" is missing from all_dates.
    db.flush()

    all_dates = [
        r[0]
        for r in db.query(UserCheckIn.check_in_date)
        .filter(UserCheckIn.user_id == current_user.id)
        .order_by(UserCheckIn.check_in_date)
        .all()
    ]
    streak = _current_streak(db, current_user.id, all_dates, today)
    if streak >= STREAK_DAYS and streak % STREAK_DAYS == 0:
        streak_start = date.fromisoformat(today) - timedelta(days=STREAK_DAYS - 1)
        streak_start_str = streak_start.isoformat()
        if rewards.last_streak_award_start != streak_start_str:
            # Membership bonuses remain separate from the milestone reward.
            coins_awarded = STREAK_TOTAL_COINS
            rewards.last_streak_award_start = streak_start_str
            diamonds_awarded = STREAK_DIAMONDS
    membership_bonus_coins = earned_coin_bonus(membership_bonus_plan, coins_awarded)
    rewards = credit_assets(
        db,
        current_user.id,
        {
            "coins": coins_awarded + membership_bonus_coins,
            "diamonds": diamonds_awarded + membership_bonus_diamonds,
        },
        source="check-in",
        request_id=today,
    )
    db.commit()
    db.refresh(rewards)
    return APIResponse(
        success=True,
        message="ok",
        data={
            "coins": coins_awarded,
            "membership_bonus_plan": membership_bonus_plan,
            "membership_bonus_coins": membership_bonus_coins,
            "membership_bonus_diamonds": membership_bonus_diamonds,
            "diamonds": diamonds_awarded,
            "flowers": 0,
        },
    )


async def claim_task(
    task_id: str, current_user: User, db: Session, x_user_timezone: str | None
):
    """Claim task."""
    lock_account(db, current_user.id)
    tz = (x_user_timezone or "").strip() or DEFAULT_TZ
    today = _today_in_tz(tz)
    if task_id not in DAILY_TASK_COINS:
        raise HTTPException(status_code=400, detail="invalid_task_id")
    if task_id in _task_claimed_today(db, current_user.id, today):
        raise HTTPException(status_code=400, detail="already_claimed")
    if not _daily_progress(current_user, today, tz)[task_id]:
        raise HTTPException(status_code=400, detail="task_not_completed")

    rewards = credit_assets(
        db,
        current_user.id,
        {"coins": earned_coins(current_user, DAILY_TASK_COINS[task_id])},
        source="task:" + task_id,
        request_id=today,
    )
    db.add(UserTaskClaim(user_id=current_user.id, task_id=task_id, claimed_date=today))
    db.commit()
    db.refresh(rewards)
    return APIResponse(success=True, message="ok", data=_balances_dict(rewards))
