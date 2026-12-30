"""Opt-in integration check. Requires all three sibling game checkouts with Node dependencies installed."""
import argparse
from contextlib import contextmanager, closing, ExitStack
import os
import secrets
import socket
import subprocess
import time

import httpx
import psycopg2

from portal_stack import ROOT, portal_stack

WORKSPACE = ROOT.parents[2]
NUMBER_BLAST = WORKSPACE / "number-blast"
FREEFALL = WORKSPACE / "ChessMater"
KNIGHTOURS = WORKSPACE / "Chess-Tourmaster" / "chess-tourmaster"
FRONTEND = ROOT.parents[1] / "frontend/main_page"


def port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


@contextmanager
def worker(script, env, probe):
    with subprocess.Popen(["node", script], env=env, cwd=NUMBER_BLAST if NUMBER_BLAST in script.parents else ROOT / "tests",
                          stdout=subprocess.DEVNULL) as process:
        try:
            with httpx.Client(trust_env=False, timeout=1) as client:
                for _ in range(200):
                    if process.poll() is not None:
                        raise RuntimeError(f"{script.name} exited early")
                    try:
                        ready = client.get(probe).status_code == 200
                    except httpx.TransportError:
                        ready = False
                    if ready:
                        yield
                        return
                    time.sleep(0.1)
            raise RuntimeError(f"{script.name} did not become ready")
        finally:
            process.terminate()


def check_offline_retry(database_url, uid, slug):
    """Simulate a lost acknowledgement after a real credit. No browser or game request triggers recovery."""
    table = "number_blast_pending_level_rewards" if slug == "number-blast" else "pending_level_rewards"
    with closing(psycopg2.connect(database_url)) as conn:
        conn.autocommit = True
        with conn.cursor() as cur:
            cur.execute(f"SELECT count(*) FROM {table}")
            assert cur.fetchone()[0] == 0
            if slug == "chessmater":
                cur.execute("INSERT INTO pending_level_rewards (portal_user_id, level_index) VALUES (%s, 1)",
                            (str(uid),))
            else:
                mode = "campaign" if slug == "number-blast" else "classic"
                cur.execute(f"INSERT INTO {table} (portal_user_id, mode, level_id) VALUES (%s, %s, 1)",
                            (uid, mode))
            for _ in range(80):
                time.sleep(0.25)
                cur.execute(f"SELECT count(*) FROM {table}")
                if cur.fetchone()[0] == 0:
                    print(slug, "offline retry acknowledged", flush=True)
                    return
            raise AssertionError(f"{slug} background retry did not recover the receipt")


def check_portal(client, uid, slug, expected, coins, player, database_url):
    from database import SessionLocal
    from models import AssetTransaction, UserNotification

    def badges():
        with SessionLocal() as db:
            rows = db.query(UserNotification).filter_by(
                user_id=uid, type="game_achievement", source=slug).all()
            return sorted((r.notification_metadata["group"], r.notification_metadata["target"]) for r in rows)

    check_offline_retry(database_url, uid, slug)
    notifications = client.get("notifications?limit=100").raise_for_status().json()["data"]["notifications"]
    payouts = [row["metadata"] for row in notifications if row["type"] == "game_level_reward"]
    modes = {"chessmater": [None], "chess-tourmaster": ["classic", "math_tour"],
             "number-blast": ["campaign", "word-hunt"]}[slug]
    assert len(payouts) == len(modes) * 10
    with SessionLocal() as db:
        ledger = db.query(AssetTransaction).filter_by(user_id=uid).all()
        assert len(ledger) == len(payouts)
        for entry in ledger:
            assert {key: amount for key, amount in entry.changes.items() if amount} == {"coins": 200}
    assert {(row["game_key"], row.get("mode"), row["level"], row["coins"]) for row in payouts} == {
        (slug, mode, level, 200) for mode in modes for level in range(1, 11)}
    path = f"games/{slug}/achievements"
    if slug == "number-blast":
        # Number Blast achievements are pulled when opening the portal game page.
        client.post(path + "/sync").raise_for_status()
    # Check push delivery before sync can repair missing notifications.
    for _ in range(50):
        actual = badges()
        if len(actual) >= len(expected):
            break
        time.sleep(0.1)
    print(slug, "achievement notifications", actual, flush=True)
    assert actual == sorted(expected)
    assert client.get("user/assets").raise_for_status().json()["data"]["coins"] == coins
    data = client.get(path).raise_for_status().json()["data"]
    print(slug, "progress", data["values"], "coins", coins, flush=True)
    if slug == "chessmater":
        assert data["values"] == dict(levels=10, records=10, noHints=10, moves=80)
    elif slug == "number-blast":
        assert data["values"] == dict(campaignClears=10, wordHuntClears=10, timeAttackScore=20, independentClears=20)
    else:
        assert data["values"] == dict(classicClears=10, classicStars=10, mathClears=10, mathStars=10)
    assert client.post(path + "/sync").raise_for_status().json()["data"] == data
    assert badges() == actual
    if player:
        subprocess.run(["node", FRONTEND / "stack/game-rewards.mjs"], check=True, timeout=75,
                       env=dict(os.environ, TEST_PLAYER=player, TEST_SLUG=slug))
        assert badges() == actual


def run_game(base, slug, game_port, browser):
    from stack_checks import register

    freefall = slug == "chessmater"
    name = {"chessmater": "freefall_test", "chess-tourmaster": "knightours_test",
            "number-blast": "numberblast_test"}[slug]
    with closing(psycopg2.connect(base + "/postgres")) as conn:
        conn.autocommit = True
        with conn.cursor() as cur:
            cur.execute("CREATE DATABASE " + name)

    username = "player" + secrets.token_hex(4)
    uid, cookies = register(username)
    player = username if browser else None
    url = os.environ["PORTAL_TEST_API"]
    with httpx.Client(base_url=url + "/api/", cookies=cookies, trust_env=False) as client:
        token = client.post(f"games/{slug}/token").raise_for_status().json()["data"]["game_token"]
        env = {k: os.environ[k] for k in ("PATH", "SystemRoot", "TEMP", "TMP", "USERPROFILE", "HOME",
                                          "LOCALAPPDATA", "APPDATA") if k in os.environ}
        env.update(NODE_ENV="test", PORT=str(game_port), DATABASE_URL=base + "/" + name,
                   DATABASE_SSL="false", PORTAL_API_URL=url, PORTAL_INTERNAL_API_URL=url,
                   DOTENV_CONFIG_PATH=os.devnull)
        game = f"http://127.0.0.1:{game_port}"
        expected = [("levels", 10), ("records", 10), ("noHints", 10)]
        if freefall:
            env["CHESSMATER_JWT_SECRET"] = os.environ["CHESSMATER_JWT_SECRET"]
            with worker(FREEFALL / "backend/server.js", env, game + "/health"):
                subprocess.run(["node", FREEFALL / "tests/portal-rewards.integration.mjs"], check=True,
                               env=dict(env, TEST_GAME_TOKEN=token, CHESSMATER_API_URL=game), timeout=60)
                check_portal(client, uid, slug, expected + [("moves", 50)], 2000, player, env["DATABASE_URL"])
        elif slug == "number-blast":
            subprocess.run(["node", "node_modules/prisma/build/index.js", "migrate", "deploy"],
                           cwd=NUMBER_BLAST, env=env, check=True, timeout=60, stdout=subprocess.DEVNULL)
            env.update(TEST_GAME_TOKEN=token, NUMBER_BLAST_JWT_SECRET=os.environ["NUMBER_BLAST_JWT_SECRET"])
            with worker(NUMBER_BLAST / "tests/portal-rewards.integration.mjs", env, game + "/ready"):
                check_portal(client, uid, slug, [
                    ("levels", 1), ("levels", 10), ("records", 20), ("moves", 1), ("moves", 10),
                    ("noHints", 1), ("noHints", 5), ("noHints", 15)], 4000, player, env["DATABASE_URL"])
        else:
            subprocess.run(["node", "node_modules/prisma/build/index.js", "db", "push", "--skip-generate"],
                           cwd=KNIGHTOURS, env=env, check=True, timeout=60, stdout=subprocess.DEVNULL)
            env.update(TEST_GAME_TOKEN=token, TOURMASTER_JWT_SECRET=os.environ["TOURMASTER_JWT_SECRET"])
            with worker(KNIGHTOURS / "tests/portal-rewards.integration.cjs", env, game + "/ready"):
                check_portal(client, uid, slug, expected + [("moves", 10), ("moves", 5), ("noHints", 5)], 4000, player, env["DATABASE_URL"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--browser", action="store_true")
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()
    freefall_port, knightours_port, number_port = port(), port(), port()
    os.environ.update(NUMBER_BLAST_API_URL=f"http://127.0.0.1:{number_port}",
                      NUMBER_BLAST_JWT_SECRET=secrets.token_hex(32),
                      CHESSMATER_API_URL=f"http://127.0.0.1:{freefall_port}",
                      TOURMASTER_API_URL=f"http://127.0.0.1:{knightours_port}",
                      CHESSMATER_JWT_SECRET=secrets.token_hex(32), TOURMASTER_JWT_SECRET=secrets.token_hex(32))
    with ExitStack() as stack:
        database = stack.enter_context(portal_stack(args.port if args.browser else port()))
        if args.browser:
            stack.enter_context(worker(FRONTEND / ".next/standalone/server.js",
                                       dict(os.environ, HOSTNAME="127.0.0.1", PORT="3100", NODE_ENV="production"),
                                       "http://127.0.0.1:3100/en/login"))
        run_game(database, "number-blast", number_port, args.browser)
        run_game(database, "chessmater", freefall_port, args.browser)
        run_game(database, "chess-tourmaster", knightours_port, args.browser)
