"""Portal-owned first-clear reward rules for registered games."""

from dataclasses import dataclass

from config.cognitive import LEVEL_DIMENSIONS


@dataclass(frozen=True)
class LevelRewardRule:
    first_level: int
    last_level: int
    rewards: dict[str, int]
    ledger_operation: str = "first-clear"
    modes: tuple[str, ...] = ()


GAME_LEVEL_REWARDS: dict[str, LevelRewardRule] = {
    "deepbrain_quest": LevelRewardRule(first_level=1, last_level=len(LEVEL_DIMENSIONS), rewards={"coins": 50}),
    "chess-tourmaster": LevelRewardRule(1, 100, {"coins": 200}, modes=("classic", "math_tour")),
    "number-blast": LevelRewardRule(1, 100, {"coins": 200}, modes=("campaign", "word-hunt")),
    "chessmater": LevelRewardRule(
        first_level=1,
        last_level=105,
        rewards={"coins": 200},
        # Preserve the persisted operation identity so existing claims cannot pay twice.
        ledger_operation="first-clear-coins",
    ),
}
