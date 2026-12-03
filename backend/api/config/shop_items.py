"""
商店道具配置。

Mental Math bundle diamond unlock is in learning_commerce.py (not this catalog).

约定：
- `games` 为可使用该道具的游戏模式列表；
- 包含 `"all"` 表示全游戏可用；
- 价格统一由后端配置并校验，游戏端只负责展示。
"""

from __future__ import annotations

from typing import Any



_NUMBER_BLAST_POWER_UPS = {
    "hint": ("Hint", 300, 1300),
    "shuffle": ("Refresh", 400, 1700),
    "freeze": ("Freeze", 600, 2500),
    "erase": ("Undo", 400, 1700),
}
_NUMBER_BLAST_MODES = {
    "time-attack": ("Time Attack", 1900, {"hint": 3, "shuffle": 2, "freeze": 1}),
    "campaign": ("Number Campaign", 1400, {"hint": 3, "shuffle": 2}),
    "word-hunt": ("Word Hunt", 1400, {"hint": 3, "erase": 2}),
}


def _number_blast_shop_items() -> dict[str, dict[str, Any]]:
    def item(name: str, price: int, mode: str, quantities: dict[str, int]) -> dict[str, Any]:
        return {
            "name": name,
            "games": ["number-blast"],
            "cost": {"coins": price, "diamonds": 0, "flowers": 0},
            "grants": {f"{mode}:{key}": count for key, count in quantities.items()},
        }

    catalog = {}
    for mode, (label, utility_price, quantities) in _NUMBER_BLAST_MODES.items():
        prefix = f"number-blast_{mode}_"
        for key in quantities:
            name, single, pack = _NUMBER_BLAST_POWER_UPS[key]
            catalog[prefix + key] = item(name, single, mode, {key: 1})
            catalog[prefix + key + "_pack5"] = item(f"{name} Pack", pack, mode, {key: 5})
        catalog[prefix + "utility_pack"] = item(f"{label} Utility Pack", utility_price, mode, quantities)
    return catalog


NUMBER_BLAST_SHOP_ITEMS = _number_blast_shop_items()


SHOP_ITEMS: dict[str, dict[str, Any]] = {
    **NUMBER_BLAST_SHOP_ITEMS,
    "online_chess_analysis_access": {
        "name": "Online Chess Advanced Analysis Access",
        "games": ["online-chess"],
        "cost": {"coins": 0, "diamonds": 10, "flowers": 0},
    },
    "online_chess_analysis_access_pack25": {
        "name": "Online Chess Advanced Analysis Access Pack of 25",
        "games": ["online-chess"],
        "cost": {"coins": 0, "diamonds": 199, "flowers": 0},
        "grants": {"online_chess_analysis_access": 25},
    },
    "chess_tourmaster_hint": {
        "name": "Knightours Chess Hint",
        "games": ["chess-tourmaster"],
        "cost": {"coins": 300, "diamonds": 0, "flowers": 0},
    },
    "chess_tourmaster_undo": {
        "name": "Knightours Chess Undo",
        "games": ["chess-tourmaster"],
        "cost": {"coins": 400, "diamonds": 0, "flowers": 0},
    },

    "chess_tourmaster_hint_pack5": {
        "name": "Knightours Chess Hint Pack",
        "games": ["chess-tourmaster"],
        "cost": {"coins": 1300, "diamonds": 0, "flowers": 0},
        "grants": {"chess_tourmaster_hint": 5},
    },
    "chess_tourmaster_undo_pack5": {
        "name": "Knightours Chess Undo Pack",
        "games": ["chess-tourmaster"],
        "cost": {"coins": 1700, "diamonds": 0, "flowers": 0},
        "grants": {"chess_tourmaster_undo": 5},
    },
    "chess_tourmaster_utility_pack": {
        "name": "Knightours Chess Utility Pack",
        "games": ["chess-tourmaster"],
        "cost": {"coins": 1400, "diamonds": 0, "flowers": 0},
        "grants": {"chess_tourmaster_hint": 3, "chess_tourmaster_undo": 5},
    },

    # Freefall Chess is the display name; keep chess_mater_* SKUs and chessmater mode IDs
    # stable for existing purchases, inventory receipts and game clients.
    "chess_mater_reply": {
        "name": "Freefall Chess Hint Unlock Ticket",
        "games": ["chessmater"],
        "cost": {"coins": 300, "diamonds": 0, "flowers": 0},
    },
    "chess_mater_undo": {
        "name": "Freefall Chess Undo",
        "games": ["chessmater"],
        "cost": {"coins": 400, "diamonds": 0, "flowers": 0},
    },
    "chess_mater_antigravity": {
        "name": "Freefall Chess Antigravity",
        "games": ["chessmater"],
        "cost": {"coins": 600, "diamonds": 0, "flowers": 0},
    },
    "chess_mater_reply_pack5": {
        "name": "Freefall Chess Hint Pack of 5",
        "games": ["chessmater"],
        "cost": {"coins": 1300, "diamonds": 0, "flowers": 0},
        "grants": {"chess_mater_reply": 5},
    },
    "chess_mater_undo_pack5": {
        "name": "Freefall Chess Undo Pack of 5",
        "games": ["chessmater"],
        "cost": {"coins": 1700, "diamonds": 0, "flowers": 0},
        "grants": {"chess_mater_undo": 5},
    },
    "chess_mater_antigravity_pack5": {
        "name": "Freefall Chess AntiGravity Pack of 5",
        "games": ["chessmater"],
        "cost": {"coins": 2500, "diamonds": 0, "flowers": 0},
        "grants": {"chess_mater_antigravity": 5},
    },
    "chess_mater_utility_pack": {
        "name": "Freefall Chess Utility Pack",
        "games": ["chessmater"],
        "cost": {"coins": 1900, "diamonds": 0, "flowers": 0},
        "grants": {"chess_mater_reply": 3, "chess_mater_undo": 2, "chess_mater_antigravity": 1},
    },
    "learning_mental_math_making_whole": {
        "name": "learning_mental_math_making_whole",
        "games": ["learning-mental-math"],
        "cost": {"coins": 20, "diamonds": 0, "flowers": 0},
    },
    "learning_mental_math_break_into_parts": {
        "name": "learning_mental_math_break_into_parts",
        "games": ["learning-mental-math"],
        "cost": {"coins": 20, "diamonds": 0, "flowers": 0},
    },
    "learning_mental_math_rearrange": {
        "name": "learning_mental_math_rearrange",
        "games": ["learning-mental-math"],
        "cost": {"coins": 20, "diamonds": 0, "flowers": 0},
    },
    "learning_mental_math_round_and_adjust": {
        "name": "learning_mental_math_round_and_adjust",
        "games": ["learning-mental-math"],
        "cost": {"coins": 20, "diamonds": 0, "flowers": 0},
    },
    "learning_mental_math_left_to_right_flow": {
        "name": "learning_mental_math_left_to_right_flow",
        "games": ["learning-mental-math"],
        "cost": {"coins": 20, "diamonds": 0, "flowers": 0},
    },
}


def is_item_available_for_game(item: dict[str, Any], game_mode: str | None) -> bool:
    """判断道具是否可用于指定游戏。"""
    if not game_mode:
        return True
    games = item.get("games", [])
    return "all" in games or game_mode in games


def get_shop_items_by_game(game_mode: str | None) -> dict[str, dict[str, Any]]:
    """按游戏模式过滤可展示的道具列表。"""
    return {
        item_id: item
        for item_id, item in SHOP_ITEMS.items()
        if is_item_available_for_game(item, game_mode)
    }
