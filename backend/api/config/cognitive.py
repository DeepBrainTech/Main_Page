"""Quest scoring rules in roadmap order. Speed uses the existing reaction API key."""

from math import lcm

DIMENSION_COLUMNS = ("memory", "logic", "focus", "reaction", "strategy", "spatial")

# The first six levels of each world score one dimension each.
WORLD_DIMENSIONS = (
    ("focus", "memory", "spatial", "reaction", "logic", "strategy"),
    ("strategy", "focus", "logic", "spatial", "memory", "reaction"),
    ("spatial", "spatial", "memory", "strategy", "focus", "logic"),
    ("logic", "strategy", "reaction", "memory", "spatial", "focus"),
    ("memory", "strategy", "focus", "spatial", "logic", "reaction"),
    ("spatial", "logic", "focus", "memory", "spatial", "strategy"),
    ("focus", "spatial", "strategy", "logic", "memory", "spatial"),
    ("logic", "spatial", "memory", "strategy", "focus", "spatial"),
    ("strategy", "logic", "memory", "spatial", "reaction", "focus"),
    ("focus", "spatial", "strategy", "memory", "spatial", "logic"),
    ("logic", "spatial", "memory", "strategy", "focus", "spatial"),
    ("focus", "spatial", "memory", "logic", "strategy", "reaction"),
)

LEVEL_DIMENSIONS = tuple(
    dimensions
    for world in WORLD_DIMENSIONS
    for dimensions in (*((dimension,) for dimension in world), DIMENSION_COLUMNS)
)
SCORING_LEVELS = {
    dimension: tuple(
        number for number, dimensions in enumerate(LEVEL_DIMENSIONS, 1)
        if dimension in dimensions
    )
    for dimension in DIMENSION_COLUMNS
}
MAX_STARS = {key: 3 * len(levels) for key, levels in SCORING_LEVELS.items()}
SCORE_SCALE = lcm(*MAX_STARS.values())


def display_score(stars: int, maximum: int) -> int:
    """Round once for display, keeping the stored star counts exact."""
    return (100 * stars + maximum // 2) // maximum


def quest_scores(progress: list[int]) -> dict[str, int]:
    return {
        key: display_score(sum(progress[level - 1] for level in levels if level <= len(progress)), MAX_STARS[key])
        for key, levels in SCORING_LEVELS.items()
    }
