"""Store bounded, first-party play snapshots and print a local aggregate report."""
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
import re
import sqlite3
import time

DAY = 86400
RETENTION = 90 * DAY
ID = re.compile(r"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}")


def snapshot_valid(entry, games):
    return (
        isinstance(entry, dict)
        and set(entry) == {"id", "game", "stage", "result", "left", "scoreSaved", "seconds"}
        and isinstance(entry["id"], str) and ID.fullmatch(entry["id"])
        and isinstance(entry["game"], str) and entry["game"] in games
        and type(entry["stage"]) is int and 0 <= entry["stage"] <= 100
        and type(entry["seconds"]) is int and 0 <= entry["seconds"] <= DAY
        and all(type(entry[key]) is bool for key in ("result", "left", "scoreSaved"))
    )


def connect(data_dir):
    Path(data_dir).mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(Path(data_dir) / "play-metrics.sqlite3", timeout=1)
    db.execute("""CREATE TABLE IF NOT EXISTS plays (
        id TEXT PRIMARY KEY, game TEXT NOT NULL, started INTEGER NOT NULL,
        seen INTEGER NOT NULL, seconds INTEGER NOT NULL, stage INTEGER NOT NULL,
        result INTEGER NOT NULL, departed INTEGER NOT NULL, score_saved INTEGER NOT NULL
    )""")
    db.execute("CREATE INDEX IF NOT EXISTS plays_started ON plays(started)")
    return db


def save_snapshot(data_dir, entry, now=None):
    now = int(time.time()) if now is None else now
    with closing(connect(data_dir)) as db, db:
        db.execute("DELETE FROM plays WHERE started < ?", (now - RETENTION,))
        db.execute("""INSERT INTO plays VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              seen=MAX(seen,excluded.seen), seconds=MAX(seconds,excluded.seconds),
              stage=MAX(stage,excluded.stage), result=MAX(result,excluded.result),
              departed=MAX(departed,excluded.departed), score_saved=MAX(score_saved,excluded.score_saved)
            WHERE plays.game=excluded.game""", (
                entry["id"], entry["game"], now, now, entry["seconds"],
                entry["stage"], entry["result"], entry["left"], entry["scoreSaved"],
            ))


def report(data_dir, cards, days, now=None):
    now = int(time.time()) if now is None else now
    with closing(connect(data_dir)) as db:
        since = now - days * DAY
        idle = now - 1800
        first = db.execute("SELECT MIN(started) FROM plays WHERE started >= ?", (since,)).fetchone()[0]
        rows = db.execute("""SELECT game, COUNT(*) AS starts, SUM(result),
                SUM(NOT result AND (departed OR seen < :idle)),
                SUM(NOT result AND (departed OR seen < :idle) AND seconds < 30),
                AVG(CASE WHEN result OR departed OR seen < :idle THEN seconds END),
                SUM(score_saved)
            FROM plays WHERE started >= :since
            GROUP BY game ORDER BY starts DESC, game""", {"idle": idle, "since": since}).fetchall()
        stages = db.execute("""SELECT game, stage, COUNT(*),
                SUM(NOT result AND (departed OR seen < :idle))
            FROM plays WHERE started >= :since AND stage > 0
            GROUP BY game, stage ORDER BY game, stage""", {"idle": idle, "since": since}).fetchall()
    lines = [f"Arcade play report · last {days} days"]
    if first is None:
        return "\n".join([*lines, "No play sessions recorded in this window."])
    lines.extend([f"Recorded since {datetime.fromtimestamp(first, timezone.utc):%Y-%m-%d %H:%M UTC}", "",
        "| Game | Starts | Results | Left before result | Under 30s exits | Avg active time (closed) | Scores saved |",
        "|---|---:|---:|---:|---:|---:|---:|"])
    for game, starts, results, left, quick, seconds, saved in rows:
        duration = f"{seconds:.0f}s" if seconds is not None else "—"
        lines.append(f"| {cards.get(game, [game])[0]} | {starts} | {results} | {left} | {quick} | {duration} | {saved} |")
    if stages:
        lines.extend(["", "Highest stage observed per visit (includes resumed runs)", "",
                      "| Game | Stage | Visits | Left before result |", "|---|---:|---:|---:|"])
        lines.extend(f"| {cards.get(game, [game])[0]} | {stage} | {visits} | {left} |"
                     for game, stage, visits, left in stages)
    lines.extend(["", "A start counts one game-page visit. Results include game overs.",
                  "Leaving or 30 minutes without an update closes a visit for this report."])
    return "\n".join(lines)
