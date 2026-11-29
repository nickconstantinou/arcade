"""Arcade profiles and loyalty. The analytics database remains separate."""
from contextlib import closing, contextmanager
from datetime import datetime, timezone
from hashlib import sha256
from http.cookies import SimpleCookie, CookieError
from pathlib import Path
import re
import secrets
import sqlite3
import time
from uuid import uuid4

DAY = 86400
DAILY_TIME_CAP = 120
NAME = re.compile(r"[A-Za-z0-9][A-Za-z0-9 ._'-]{1,17}")
CODE = re.compile(r"[A-Za-z0-9_-]{32}")
COOKIE = "arcade_player"
ID = re.compile(r"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}")


@contextmanager
def database(data_dir):
    Path(data_dir).mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(Path(data_dir) / "players.sqlite3", timeout=3)) as db, db:
        db.row_factory = sqlite3.Row
        db.executescript("""
          CREATE TABLE IF NOT EXISTS profiles (
            id TEXT PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE,
            secret TEXT UNIQUE NOT NULL, listed INTEGER NOT NULL DEFAULT 0, favourite TEXT
          );
          CREATE TABLE IF NOT EXISTS profile_links (
            guest TEXT PRIMARY KEY, player TEXT NOT NULL
          );
          CREATE TABLE IF NOT EXISTS runs (
            player TEXT, id TEXT, game TEXT, seconds INTEGER NOT NULL DEFAULT 0,
            qualified INTEGER NOT NULL DEFAULT 0, seen INTEGER NOT NULL, started INTEGER NOT NULL,
            PRIMARY KEY(player,id)
          );
          CREATE TABLE IF NOT EXISTS daily (
            player TEXT, day INTEGER, game TEXT, plays INTEGER NOT NULL DEFAULT 0,
            seconds INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(player,day,game)
          );
          CREATE TABLE IF NOT EXISTS bests (
            player TEXT, game TEXT, score INTEGER NOT NULL, PRIMARY KEY(player,game)
          );
        """)
        yield db


def token_from(header):
    try:
        jar = SimpleCookie(header or "")
        value = jar[COOKIE].value if COOKIE in jar else ""
        return value if CODE.fullmatch(value) else None
    except CookieError:
        return None


def digest(code):
    return sha256(code.encode()).hexdigest()


def current(db, token):
    if not token:
        return None
    return db.execute("""SELECT p.id,p.name,p.listed,p.favourite FROM profiles session
        LEFT JOIN profile_links link ON link.guest=session.id
        JOIN profiles p ON p.id=COALESCE(link.player,session.id)
        WHERE session.secret=?""", (digest(token),)).fetchone()


def create(data_dir, name):
    if not isinstance(name, str) or not NAME.fullmatch(name.strip()):
        raise ValueError("Use 2–18 letters, numbers or simple punctuation.")
    code = secrets.token_urlsafe(24)
    with database(data_dir) as db:
        try:
            db.execute("INSERT INTO profiles(id,name,secret) VALUES(?,?,?)",
                       (str(uuid4()), name.strip(), digest(code)))
        except sqlite3.IntegrityError:
            raise ValueError("That nickname is taken.") from None
    return code


def ensure_guest(data_dir, token):
    with database(data_dir) as db:
        if current(db, token):
            return token
        code = secrets.token_urlsafe(24)
        ident = str(uuid4())
        db.execute("INSERT INTO profiles(id,name,secret) VALUES(?,?,?)",
                   (ident, "-" + ident, digest(code)))
        return code


def name_guest(data_dir, token, name, low_games=("regrummy",)):
    if not isinstance(name, str) or not NAME.fullmatch(name.strip()):
        raise ValueError("Use letters, numbers or simple punctuation.")
    name = name.strip()
    with database(data_dir) as db:
        db.execute("BEGIN IMMEDIATE")
        profile = current(db, token)
        if not profile:
            return False
        if not profile["name"].startswith("-"):
            return profile["name"].lower() == name.lower()
        guest = profile["id"]
        target = db.execute("SELECT id FROM profiles WHERE name=?", (name,)).fetchone()
        if not target:
            if len(name) > 10:
                raise ValueError("Use 2–10 characters for a new name.")
            db.execute("UPDATE profiles SET name=?,listed=1 WHERE id=?", (name, guest))
            return True

        player = target["id"]
        db.execute("INSERT INTO profile_links VALUES(?,?)", (guest, player))
        db.execute("""INSERT INTO daily SELECT ?,day,game,plays,seconds FROM daily WHERE player=?
            ON CONFLICT(player,day,game) DO UPDATE SET
              plays=plays+excluded.plays, seconds=seconds+excluded.seconds""", (player, guest))
        db.execute("""INSERT OR IGNORE INTO runs
            SELECT ?,id,game,seconds,qualified,seen,started FROM runs WHERE player=?""", (player, guest))
        for row in db.execute("SELECT game,score FROM bests WHERE player=?", (guest,)).fetchall():
            compare = "MIN" if row["game"] in low_games else "MAX"
            db.execute(f"""INSERT INTO bests VALUES(?,?,?) ON CONFLICT(player,game)
                DO UPDATE SET score={compare}(score,excluded.score)""", (player,row["game"],row["score"]))
        db.execute("DELETE FROM daily WHERE player=?", (guest,))
        db.execute("DELETE FROM runs WHERE player=?", (guest,))
        db.execute("DELETE FROM bests WHERE player=?", (guest,))
        return True


def settings(data_dir, token, listed, favourite, games):
    if type(listed) is not bool or (favourite is not None and
                                   (not isinstance(favourite, str) or favourite not in games)):
        raise ValueError("Invalid profile settings.")
    with database(data_dir) as db:
        profile = current(db, token)
        if not profile or profile["name"].startswith("-"):
            return False
        db.execute("UPDATE profiles SET listed=?,favourite=? WHERE id=?", (listed, favourite, profile["id"]))
        return True


def credit(data_dir, token, entry, now=None):
    now = int(time.time()) if now is None else now
    with database(data_dir) as db:
        db.execute("BEGIN IMMEDIATE")
        profile = current(db, token)
        if not profile or profile["id"] != entry["profile"]:
            return False
        player = profile["id"]
        key = (player, entry["id"])
        run = db.execute("SELECT * FROM runs WHERE player=? AND id=?", key).fetchone()
        if run and run["game"] != entry["game"]:
            return False
        before = run["seconds"] if run else 0
        # A new run starts at zero. Later updates cannot accrue faster than wall time.
        # Five seconds tolerate timer rounding and slightly reordered network delivery.
        allowance = max(0, now - run["seen"]) + 5 if run else 0
        span = max(0, now - run["started"] + 5 - before) if run else 0
        delta = min(max(0, entry["seconds"] - before), allowance, span)
        total = before + delta
        qualified = bool(run and run["qualified"])
        earns_play = not qualified and (total >= 120 or (entry["result"] and total >= 5))
        if run is None or delta or earns_play:
            db.execute("""INSERT INTO runs VALUES(?,?,?,?,?,?,?) ON CONFLICT(player,id)
                DO UPDATE SET seconds=excluded.seconds, qualified=excluded.qualified, seen=excluded.seen""",
                       (*key, entry["game"], total, qualified or earns_play, now, run["started"] if run else now))
        if run is None or delta or earns_play:
            db.execute("""INSERT INTO daily VALUES(?,?,?,?,?) ON CONFLICT(player,day,game)
                DO UPDATE SET plays=plays+excluded.plays, seconds=seconds+excluded.seconds""",
                       (player, now // DAY, entry["game"], int(earns_play), delta))
        return True


def personal_best(data_dir, token, game, score, low):
    with database(data_dir) as db:
        profile = current(db, token)
        if profile:
            compare = "MIN" if low else "MAX"
            db.execute(f"""INSERT INTO bests VALUES(?,?,?) ON CONFLICT(player,game)
                DO UPDATE SET score={compare}(score,excluded.score)""", (profile["id"], game, score))


def monday():
    now = datetime.now(timezone.utc)
    return int(now.timestamp()) // DAY - now.weekday()


def game_rankings(db, period, games):
    since = monday() if period == "week" else 0
    totals = dict(db.execute("SELECT game,SUM(plays) FROM daily WHERE day>=? GROUP BY game", (since,)))
    return [{"game": game, "plays": totals.get(game, 0)}
            for game in sorted(games, key=lambda game: (-totals.get(game, 0), games[game][0].casefold()))]


def rankings(db, period, game=None):
    since = monday() if period == "week" else 0
    rows = db.execute("""WITH by_day AS (
            SELECT player,day,SUM(plays) AS plays,SUM(seconds) AS seconds
            FROM daily WHERE day>=? AND (? IS NULL OR game=?) GROUP BY player,day
        )
        SELECT p.id,p.name,SUM(d.plays) AS plays,
               SUM(d.plays*10+MIN(?,d.seconds/60)) AS points
        FROM by_day d JOIN profiles p ON p.id=d.player
        WHERE p.listed=1 GROUP BY p.id""", (since, game, game, DAILY_TIME_CAP))
    rows = [dict(row) for row in rows]
    def ordered(metric):
        return sorted((r for r in rows if r[metric]), key=lambda r: (-r[metric], r["name"].casefold(), r["id"]))[:25]
    return {"plays": ordered("plays"), "loyalty": ordered("points")}


def profile_view(db, profile):
    player = profile["id"]
    games = [dict(row) for row in db.execute("""SELECT game,SUM(plays) plays,SUM(seconds) seconds
        FROM daily WHERE player=? GROUP BY game ORDER BY plays DESC,seconds DESC,game""", (player,))]
    totals = db.execute("""SELECT COALESCE(SUM(plays*10+MIN(?,seconds/60)),0) FROM
        (SELECT SUM(plays) plays,SUM(seconds) seconds FROM daily WHERE player=? GROUP BY day)""",
                        (DAILY_TIME_CAP, player)).fetchone()[0]
    bests = {row["game"]:row["score"] for row in db.execute("SELECT game,score FROM bests WHERE player=?", (player,))}
    medals = []
    if profile["listed"]:
        for game in [None, *(row["game"] for row in games)]:
            top = rankings(db, "week", game)["plays"][:3]
            medals.extend(dict(game=game, place=i) for i,row in enumerate(top, 1) if row["id"] == player)
    name = profile["name"]
    return {**dict(profile), "name":None if name.startswith("-") else name, "games":games, "points":totals, "bests":bests, "medals":medals}
