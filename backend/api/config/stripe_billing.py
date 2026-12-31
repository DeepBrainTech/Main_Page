"""
Stripe price IDs and public site URL for Checkout / Billing Portal.
Set env vars in production; unset = billing endpoints return stripe_not_configured.
"""
import os
from typing import Literal, Optional, get_args

MembershipPaidPlan = Literal["plus", "pro", "premium", "elite"]
PAID_PLANS = get_args(MembershipPaidPlan)
BillingInterval = Literal["monthly", "annual"]
DiamondBundleId = Literal["diamonds100", "diamonds210", "diamonds550", "diamonds1150", "diamonds2400"]
CoinBundleId = Literal["coins7000", "coins15000", "coins40000", "coins85000", "coins180000"]

# Key each price and bonus explicitly so reordering the catalog cannot change a grant.
DIAMOND_BUNDLES = {key: int(key.removeprefix("diamonds")) for key in get_args(DiamondBundleId)}
COIN_BUNDLES = {key: int(key.removeprefix("coins")) for key in get_args(CoinBundleId)}
BUNDLE_CENTS = {
    "diamonds100": 99, "coins7000": 99,
    "diamonds210": 199, "coins15000": 199,
    "diamonds550": 499, "coins40000": 499,
    "diamonds1150": 999, "coins85000": 999,
    "diamonds2400": 1999, "coins180000": 1999,
}
DIAMOND_BONUSES = {
    "diamonds100": 20, "diamonds210": 40, "diamonds550": 110,
    "diamonds1150": 230, "diamonds2400": 480,
}

# Only outstanding sessions may use the retired catalog.
LEGACY_BUNDLES = {
    "diamonds": {f"diamonds{n}": n for n in (10, 25, 70, 200, 300)},
    "coins": {f"coins{n}": n for n in (100, 250, 800, 1500, 2500)},
}


def get_stripe_secret_key() -> Optional[str]:
    return (os.getenv("STRIPE_SECRET_KEY") or "").strip() or None


def get_stripe_webhook_secret() -> Optional[str]:
    return (os.getenv("STRIPE_WEBHOOK_SECRET") or "").strip() or None


def get_public_app_url() -> str:
    base = (os.getenv("PUBLIC_APP_URL") or "http://localhost:3000").strip().rstrip("/")
    return base


def get_membership_trial_days() -> int:
    raw = (os.getenv("MEMBERSHIP_TRIAL_DAYS") or "7").strip()
    try:
        days = int(raw)
    except ValueError:
        days = 7
    return max(0, days)


def get_price_id(plan: MembershipPaidPlan, interval: BillingInterval) -> Optional[str]:
    if plan not in PAID_PLANS or interval not in get_args(BillingInterval):
        return None
    return os.getenv(f"STRIPE_PRICE_{plan.upper()}_{interval.upper()}", "").strip() or None


def get_diamond_bundle_price_id(bundle_id: DiamondBundleId) -> Optional[str]:
    return os.getenv(f"STRIPE_PRICE_DIAMONDS_{DIAMOND_BUNDLES[bundle_id]}", "").strip() or None


def get_coin_bundle_price_id(bundle_id: CoinBundleId) -> Optional[str]:
    return os.getenv(f"STRIPE_PRICE_COINS_{COIN_BUNDLES[bundle_id]}", "").strip() or None


def price_id_index() -> dict[str, tuple[MembershipPaidPlan, BillingInterval]]:
    """Reverse lookup for webhook: price_id -> (plan, interval)."""
    out: dict[str, tuple[MembershipPaidPlan, BillingInterval]] = {}
    for plan in PAID_PLANS:
        for interval in ("monthly", "annual"):
            pid = get_price_id(plan, interval)
            if pid:
                out[pid] = (plan, interval)
    return out


def is_stripe_billing_configured() -> bool:
    if not get_stripe_secret_key():
        return False
    for plan in PAID_PLANS:
        for interval in ("monthly", "annual"):
            if get_price_id(plan, interval):
                return True
    return False


def is_stripe_shop_configured() -> bool:
    if not get_stripe_secret_key():
        return False
    diamond_ready = any(get_diamond_bundle_price_id(bundle_id) for bundle_id in DIAMOND_BUNDLES)
    coin_ready = any(get_coin_bundle_price_id(bundle_id) for bundle_id in COIN_BUNDLES)
    return diamond_ready or coin_ready
