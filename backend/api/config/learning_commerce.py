"""
Learning courses: diamond bundle pricing and timed-tier duration.

Sits next to shop_items.py — register every paid course here; routes use
get_learning_bundle_commerce(course_key). Entitlements persist in
user_course_entitlements (user_id + course_key).
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Final


@dataclass(frozen=True)
class LearningBundleCommerce:
    """Timed unlock vs lifetime unlock diamond prices; length of timed tier in days."""

    diamonds_three_month: int
    diamonds_lifetime: int
    timed_tier_days: int


ENGLISH_READING_COURSE_KEY: Final[str] = "english_reading_writing"


LEARNING_BUNDLE_COMMERCE: dict[str, LearningBundleCommerce] = {
    ENGLISH_READING_COURSE_KEY: LearningBundleCommerce(
        diamonds_three_month=100,
        diamonds_lifetime=200,
        timed_tier_days=90,
    ),
}


def get_learning_bundle_commerce(course_key: str) -> LearningBundleCommerce:
    """Return commerce for a course slug; raises KeyError if unregistered."""
    try:
        return LEARNING_BUNDLE_COMMERCE[course_key]
    except KeyError as err:
        raise KeyError(f"Unknown learning course commerce key: {course_key}") from err
