"""Read game-owned scores without recording a launch or granting rewards."""

import os
from urllib.parse import urlsplit

import requests
from fastapi import HTTPException

from config.game_auth import create_game_token
from config.game_upstreams import GAME_API_BASES
from models import User


NUMBLAST_MODES = ("time-attack", "campaign", "word-hunt")


def _parse_numblast_leaderboard(payload: dict, mode: str) -> dict:
    rows = payload.get("leaderboard")
    if not isinstance(rows, list) or len(rows) > 50:
        raise ValueError("invalid_leaderboard")

    metric = "score" if mode == "time-attack" else "completed_levels"
    entries = []
    for expected_rank, row in enumerate(rows, start=1):
        if not isinstance(row, dict):
            raise ValueError("invalid_entry")
        rank, value = row.get("rank"), row.get("value")
        username, is_me = row.get("username"), row.get("isMe")
        if (type(rank) is not int or rank != expected_rank
                or type(value) is not int or value < 0
                or not isinstance(username, str) or type(is_me) is not bool
                or (entries and value > entries[-1][metric])):
            raise ValueError("invalid_entry")
        entries.append({"rank": rank, "username": username, metric: value, "is_current_user": is_me})
    return {"metric": metric, "entries": entries}


def get_game_leaderboard(api_slug: str, user: User, mode: str | None = None) -> dict:
    numblast = api_slug == "number-blast"
    source = GAME_API_BASES.get(api_slug)
    if source is None:
        raise HTTPException(status_code=404, detail="game_leaderboard_not_configured")
    env_key, default_base = source
    tourmaster = api_slug == "chess-tourmaster"
    if tourmaster and mode not in (None, "classic", "math_tour"):
        raise HTTPException(status_code=422, detail="invalid_leaderboard_mode")
    page_size = 100
    if numblast:
        mode = "campaign" if mode is None else mode
        if mode not in NUMBLAST_MODES:
            raise HTTPException(status_code=422, detail="invalid_leaderboard_mode")
        path = "/api/leaderboard"
        params = {"mode": mode}
    elif tourmaster:
        path = "/api/leaderboard"
        params = {"mode": mode or "classic", "limit": page_size}
    else:
        path = "/leaderboard"
        params = {"mode": "completed", "includeMe": "1", "paged": "1", "startRank": 1}
    base = os.getenv(env_key, default_base).strip().rstrip("/")
    parsed = urlsplit(base)
    if parsed.scheme not in ("http", "https") or not parsed.hostname or parsed.username or parsed.password or parsed.query or parsed.fragment:
        raise HTTPException(status_code=503, detail="game_leaderboard_not_configured")
    try:
        token, _ = create_game_token(api_slug, {
            "sub": user.username, "username": user.username, "user_id": user.id,
        }, expires_seconds=60)
    except ValueError as error:
        raise HTTPException(status_code=503, detail="game_signing_not_configured") from error
    try:
        response = requests.get(
            f"{base}{path}",
            params=params,
            headers={"Authorization": f"Bearer {token}"},
            timeout=(3.05, 8), allow_redirects=False,
        )
        if response.status_code != 200:
            raise ValueError("upstream_status")
        payload = response.json()
        if not isinstance(payload, dict):
            raise ValueError("invalid_leaderboard")
        if numblast:
            return _parse_numblast_leaderboard(payload, mode)
        if tourmaster:
            rows = payload.get("data")
            if payload.get("success") is not True or not isinstance(rows, list) or len(rows) > page_size + 1:
                raise ValueError("invalid_leaderboard")
            if len(rows) > page_size:
                extra = rows[-1]
                if (not isinstance(extra, dict) or extra.get("portal_user_id") != user.id
                        or type(extra.get("rank")) is not int or extra["rank"] <= page_size):
                    raise ValueError("invalid_leaderboard")
                rows = rows[:page_size]
        else:
            rows, total, next_rank = payload.get("entries"), payload.get("total"), payload.get("next_rank")
            if (not isinstance(rows, list) or type(total) is not int or total < 0 or payload.get("start_rank") != 1
                    or len(rows) != min(page_size, total)
                    or next_rank != (1 + page_size if 1 + page_size <= total else None)):
                raise ValueError("invalid_leaderboard")
        entries = []
        seen = set()
        for expected_rank, row in enumerate(rows, start=1):
            if not isinstance(row, dict):
                raise ValueError("invalid_entry")
            rank = row.get("rank")
            completed = row.get("total_levels" if tourmaster else "completed_levels")
            user_id = str(row.get("portal_user_id" if tourmaster else "user_id", ""))
            username = row.get("username")
            if (type(rank) is not int or rank != expected_rank
                    or type(completed) is not int or completed < 1
                    or not user_id.isascii() or not user_id.isdecimal() or int(user_id) < 1
                    or user_id in seen or (username is not None and not isinstance(username, str))
                    or (entries and completed > entries[-1]["completed_levels"])):
                raise ValueError("invalid_entry")
            seen.add(user_id)
            entries.append({
                "rank": rank, "user_id": user_id, "username": username,
                "completed_levels": completed, "is_current_user": user_id == str(user.id),
            })
        return {"metric": "completed_levels", "entries": entries}
    except (requests.RequestException, ValueError, TypeError) as error:
        raise HTTPException(status_code=502, detail="game_leaderboard_unavailable") from error
