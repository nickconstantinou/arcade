"""Arcade profiles and loyalty. The analytics database remains separate."""
from contextlib import closing, contextmanager
from datetime import datetime, timezone
from hashlib import sha256
from http.cookies import SimpleCookie, CookieError
from pathlib import Path
import json
import re
import secrets
import sqlite3
import time
from uuid import uuid4

DAY = 86400
# Points already stored keep the old daily cap. Later play does not.
DAILY_TIME_CAP = 120
VARIETY_POINTS = 5
NAME = re.compile(r"[A-Za-z0-9][A-Za-z0-9 ._'-]{1,17}")
CODE = re.compile(r"[A-Za-z0-9_-]{32}")
COOKIE = "arcade_player"
ID = re.compile(r"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}")


@contextmanager
def database(data_dir, *, cutover=True):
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
          CREATE TABLE IF NOT EXISTS daily_cutover (
            player TEXT, source TEXT, day INTEGER, game TEXT, plays INTEGER NOT NULL DEFAULT 0,
            seconds INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(player,source,day,game)
          );
          CREATE TABLE IF NOT EXISTS bests (
            player TEXT, game TEXT, score INTEGER NOT NULL, PRIMARY KEY(player,game)
          );
          CREATE TABLE IF NOT EXISTS competition_baselines (
            player TEXT PRIMARY KEY
          );
          CREATE TABLE IF NOT EXISTS competition_alerts (
            player TEXT, game TEXT, category TEXT, event_id TEXT NOT NULL,
            payload TEXT NOT NULL, state INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY(player,game,category)
          );
          CREATE TABLE IF NOT EXISTS competition_pending (
            game TEXT PRIMARY KEY, entry_id TEXT NOT NULL, payload TEXT NOT NULL
          );
          CREATE TABLE IF NOT EXISTS meta (
            key TEXT PRIMARY KEY, value TEXT NOT NULL
          );
        """)
        if cutover:
            ensure_cutover(db)
        yield db


def ensure_cutover(db):
    """Keep points already recorded, then count later play with the new rules."""
    if db.execute("SELECT 1 FROM meta WHERE key='points_v2'").fetchone():
        return
    db.execute("BEGIN IMMEDIATE")
    try:
        if db.execute("SELECT 1 FROM meta WHERE key='points_v2'").fetchone():
            db.rollback()
            return
        db.execute("""INSERT INTO daily_cutover(player,source,day,game,plays,seconds)
                      SELECT player,player,day,game,plays,seconds FROM daily""")
        db.execute("INSERT INTO meta(key,value) VALUES('points_v2','1')")
        db.commit()
    except Exception:
        db.rollback()
        raise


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
        # Keep each device's old daily cap separate so merged balances never shrink.
        db.execute("UPDATE daily_cutover SET player=? WHERE player=?", (player, guest))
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


def record_competition_alert(db, player, game, category, event_id, payload):
    previous = db.execute("""SELECT payload,state FROM competition_alerts
        WHERE player=? AND game=? AND category=?""", (player, game, category)).fetchone()
    if previous and previous["state"] < 2 and payload["kind"] == "overtake":
        old = json.loads(previous["payload"])
        if old["kind"] == "overtake":
            payload = {**payload, "fromPosition": min(old["fromPosition"], payload["fromPosition"]),
                       "lostCrown": old["lostCrown"] or payload["lostCrown"],
                       "leftTopTen": old["leftTopTen"] or payload["leftTopTen"]}
    db.execute("""INSERT INTO competition_alerts VALUES(?,?,?,?,?,0)
        ON CONFLICT(player,game,category) DO UPDATE SET
        event_id=excluded.event_id,payload=excluded.payload,state=0""",
        (player, game, category, event_id, json.dumps(payload)))


def competition_alerts(db, player):
    alerts = []
    for row in db.execute("""SELECT game,category,event_id,payload,state
        FROM competition_alerts WHERE player=? AND state<2""", (player,)):
        alerts.append({**json.loads(row["payload"]), "game": row["game"],
                       "category": row["category"], "id": row["event_id"],
                       "unread": row["state"] == 0})
    return alerts


def acknowledge_competition(db, token, game, category, event_id, dismiss):
    profile = current(db, token)
    if not profile:
        return False
    # An acknowledgement of an older event must not clear a newer overtake.
    db.execute("""UPDATE competition_alerts SET state=MAX(state,?)
        WHERE player=? AND game=? AND category=? AND event_id=?""",
        (2 if dismiss else 1, profile["id"], game, category, event_id))
    return True


def personal_best(data_dir, token, game, score, low):
    with database(data_dir) as db:
        db.execute("BEGIN IMMEDIATE")
        profile = current(db, token)
        if profile:
            player = profile["id"]
            old = db.execute("SELECT score FROM bests WHERE player=? AND game=?", (player, game)).fetchone()
            compare = "MIN" if low else "MAX"
            db.execute(f"""INSERT INTO bests VALUES(?,?,?) ON CONFLICT(player,game)
                DO UPDATE SET score={compare}(score,excluded.score)""", (player, game, score))
            if ((old is None or (score < old["score"] if low else score > old["score"]))
                    and db.execute("SELECT 1 FROM competition_baselines WHERE player=?", (player,)).fetchone()):
                record_competition_alert(db, player, game, "best", str(uuid4()),
                                         {"kind": "best", "score": score})


def monday():
    now = datetime.now(timezone.utc)
    return int(now.timestamp()) // DAY - now.weekday()


def game_rankings(db, period, games):
    since = monday() if period == "week" else 0
    totals = dict(db.execute("SELECT game,SUM(plays) FROM daily WHERE day>=? GROUP BY game", (since,)))
    return [{"game": game, "plays": totals.get(game, 0)}
            for game in sorted(games, key=lambda game: (-totals.get(game, 0), games[game][0].casefold()))]


# Historical days use the stored cutover totals. Later active minutes earn one
# point each, and each game's first qualifying play of a UTC day earns five.
SCORE_SQL = """
WITH play_totals AS (
    SELECT player, SUM(plays) AS plays
    FROM daily
    WHERE day>=:since AND (:game IS NULL OR game=:game)
    GROUP BY player
),
snap_days AS (
    SELECT player, source, day, SUM(plays) AS plays, SUM(seconds) AS seconds
    FROM daily_cutover
    WHERE day>=:since AND (:game IS NULL OR game=:game)
    GROUP BY player, source, day
),
snap_games AS (
    SELECT player, day, game, SUM(plays) AS plays, SUM(seconds) AS seconds
    FROM daily_cutover GROUP BY player, day, game
),
snap_points AS (
    SELECT player, SUM(plays*10 + MIN(:cap, seconds/60)) AS points
    FROM snap_days GROUP BY player
),
deltas AS (
    SELECT d.player AS player, d.day AS day,
           SUM(d.seconds) AS seconds,
           SUM(COALESCE(c.seconds, 0)) AS snap_seconds,
           SUM(CASE WHEN d.plays>0 AND COALESCE(c.plays, 0)=0 THEN 1 ELSE 0 END) AS new_games
    FROM daily d
    LEFT JOIN snap_games c
      ON c.player=d.player AND c.day=d.day AND c.game=d.game
    WHERE d.day>=:since AND (:game IS NULL OR d.game=:game)
    GROUP BY d.player, d.day
),
delta_points AS (
    SELECT player, SUM(MAX(0, seconds/60 - snap_seconds/60) + :variety * new_games) AS points
    FROM deltas GROUP BY player
)
SELECT p.id AS id, p.name AS name,
       COALESCE(t.plays, 0) AS plays,
       COALESCE(s.points, 0) + COALESCE(n.points, 0) AS points
FROM profiles p
LEFT JOIN play_totals t ON t.player=p.id
LEFT JOIN snap_points s ON s.player=p.id
LEFT JOIN delta_points n ON n.player=p.id
WHERE (:player IS NULL OR p.id=:player)
  AND (:listed = 0 OR p.listed=1)
"""


def scores(db, since, game=None, player=None, listed=False):
    return [dict(row) for row in db.execute(SCORE_SQL, {
        "since": since, "game": game, "player": player, "listed": int(listed),
        "cap": DAILY_TIME_CAP, "variety": VARIETY_POINTS,
    })]


def rankings(db, period, game=None):
    since = monday() if period == "week" else 0
    rows = scores(db, since, game, listed=True)
    def ordered(metric):
        return sorted((r for r in rows if r[metric]), key=lambda r: (-r[metric], r["name"].casefold(), r["id"]))[:25]
    return {"plays": ordered("plays"), "loyalty": ordered("points")}


def profile_view(db, profile):
    player = profile["id"]
    games = [dict(row) for row in db.execute("""SELECT game,SUM(plays) plays,SUM(seconds) seconds
        FROM daily WHERE player=? GROUP BY game ORDER BY plays DESC,seconds DESC,game""", (player,))]
    found = scores(db, 0, player=player)
    totals = found[0]["points"] if found else 0
    bests = {row["game"]:row["score"] for row in db.execute("SELECT game,score FROM bests WHERE player=?", (player,))}
    medals = []
    if profile["listed"]:
        for game in [None, *(row["game"] for row in games)]:
            top = rankings(db, "week", game)["plays"][:3]
            medals.extend(dict(game=game, place=i) for i,row in enumerate(top, 1) if row["id"] == player)
    name = profile["name"]
    return {**dict(profile), "name":None if name.startswith("-") else name, "games":games, "points":totals, "bests":bests, "medals":medals}
