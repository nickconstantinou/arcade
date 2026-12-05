#!/usr/bin/env python3
"""Shut the Box: static file server + shared high-score API (stdlib only)."""
import json, os, re, sqlite3, sys, threading, time
from html import escape
from io import BytesIO
from pathlib import Path
from datetime import datetime, timezone
from functools import partial
from urllib.parse import parse_qs, urlparse
from uuid import uuid4
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler

import players

ROOT = os.path.dirname(os.path.abspath(__file__))
PUBLIC = os.path.join(ROOT, "public")
DATA_DIR = os.environ.get("DATA_DIR", os.path.join(ROOT, "data"))
PUBLIC_ORIGIN = os.environ.get("PUBLIC_ORIGIN", "https://svc-f9ef972d4a7f2445cf82.farstax.com").rstrip("/")
with open(Path(ROOT) / "social.json", encoding="utf-8") as social_file:
    SOCIAL_CARDS = json.load(social_file)
SOCIAL_ROUTES = {f"/{card[1]}/": key for key, card in SOCIAL_CARDS.items() if card[1]}
# Keep per-game score files stable; publishable game IDs come from the route registry.
GAMES = {key: ("scores.json" if key == "shutbox" else f"scores-{key}.json")
         for key, card in SOCIAL_CARDS.items() if card[1]}
LOW_GAMES = {"regrummy"}
KEEP = 100          # entries stored
SHOW = 10           # entries shown
MAX_SCORE = 9999999
SCORE_CAPS = {"mahjong": 14200, "starstep": 47000, "laststand": 9999999}
NAME_RE = re.compile(r"^[A-Z0-9 .!?'&_-]{1,10}$")

lock = threading.Lock()
recent = {}         # ip -> [timestamps] for simple rate limiting


def path_for(game):
    return os.path.join(DATA_DIR, GAMES[game])


def load(game, *, strict=False):
    try:
        with open(path_for(game)) as f:
            scores = json.load(f)
            if strict and not isinstance(scores, list):
                raise ValueError("Invalid score file")
            return scores
    except FileNotFoundError:
        return []
    except json.JSONDecodeError:
        if strict:
            raise
        return []


def save(game, scores):
    os.makedirs(DATA_DIR, exist_ok=True)
    tmp = path_for(game) + ".tmp"
    with open(tmp, "w") as f:
        json.dump(scores, f)
    os.replace(tmp, path_for(game))


def ranked(scores, game=None):
    # lowest wins for LOW_GAMES (e.g. Regimental Rummy); otherwise higher wins; ties keep earlier entry ahead
    if game in LOW_GAMES:
        return sorted(scores, key=lambda s: (s["score"], s["t"]))
    return sorted(scores, key=lambda s: (-s["score"], s["t"]))


def competitive_identity(db):
    profiles = {row["id"]: dict(row) for row in db.execute("SELECT id,name,listed FROM profiles")}
    links = dict(db.execute("SELECT guest,player FROM profile_links"))
    return profiles, links


def score_owner(entry, profiles, links):
    owner = entry.get("player")
    owner = links.get(owner, owner) if isinstance(owner, str) else None
    return owner if owner in profiles else None


def competitive_board(scores, game, profiles, links):
    """Best entry per verified owner, before the display cutoff. Unknown rows remain distinct."""
    seen = set()
    board = []
    for entry in ranked(scores, game):
        owner = score_owner(entry, profiles, links)
        if owner is not None:
            if owner in seen:
                continue
            seen.add(owner)
        board.append(entry)
    return board


def retain_scores(scores, game, profiles, links):
    # Keep the best competitive entries first, then as much raw history as the
    # existing storage limit permits. Repeated scores cannot evict another player.
    best = competitive_board(scores, game, profiles, links)[:KEEP]
    if len(best) < KEEP:
        retained = {entry["id"] for entry in best}
        best.extend([entry for entry in ranked(scores, game)
                     if entry["id"] not in retained][:KEEP - len(best)])
    return ranked(best, game)


def competitive_positions(board, profiles, links):
    positions = {}
    for position, entry in enumerate(board[:SHOW], 1):
        owner = score_owner(entry, profiles, links)
        if owner is not None:
            positions[owner] = {"position": position, "score": entry["score"]}
    return positions


def strictly_better(score, previous, game):
    return score < previous if game in LOW_GAMES else score > previous


def own_score(board, owner, profiles, links):
    return next((entry["score"] for entry in board
                 if owner is not None and score_owner(entry, profiles, links) == owner), None)


def qualifies_score(board, owner, score, game, profiles, links):
    if game not in LOW_GAMES and score <= 0:
        return False
    own = own_score(board, owner, profiles, links)
    if own is not None and not strictly_better(score, own, game):
        return False
    return len(board) < SHOW or strictly_better(score, board[SHOW - 1]["score"], game)


def entry_rank(board, entry_id):
    return next((i for i, entry in enumerate(board, 1) if entry["id"] == entry_id), None)


def recover_competition(db, game, scores):
    """Resolve a prepared notification batch using the canonical score file."""
    pending = db.execute("SELECT entry_id,payload FROM competition_pending WHERE game=?", (game,)).fetchone()
    if not pending:
        return
    if any(entry["id"] == pending["entry_id"] for entry in scores):
        for player, payload in json.loads(pending["payload"]):
            players.record_competition_alert(db, player, game, "rival", pending["entry_id"], payload)
    db.execute("DELETE FROM competition_pending WHERE game=?", (game,))
    db.commit()


def prepare_competition(db, game, before, after, entry, profiles, links):
    """Prepare alerts before replacing the score file. A retry or restart resolves the batch once."""
    rival = score_owner(entry, profiles, links)
    # A name-only or unnamed rival cannot reliably establish distinct named identity.
    if rival is None or profiles[rival]["name"].startswith("-"):
        return
    baselines = {row[0] for row in db.execute("SELECT player FROM competition_baselines")}
    old = competitive_positions(before, profiles, links)
    new = competitive_positions(after, profiles, links)
    events = []
    for player, previous in old.items():
        if player == rival or player not in baselines or profiles[player]["name"].startswith("-"):
            continue
        current = new.get(player)
        next_position = current["position"] if current else None
        was_ahead = rival in old and old[rival]["position"] < previous["position"]
        now_ahead = rival in new and (next_position is None or new[rival]["position"] < next_position)
        if (not was_ahead and now_ahead and strictly_better(entry["score"], previous["score"], game)
                and (next_position is None or next_position > previous["position"])):
            events.append([player, {"kind": "overtake", "rival": profiles[rival]["name"],
                           "score": previous["score"], "rivalScore": entry["score"],
                           "fromPosition": previous["position"], "latestFromPosition": previous["position"],
                           "toPosition": next_position,
                           "lostCrown": previous["position"] == 1, "leftTopTen": current is None}])
    if rival in baselines and rival in new:
        previous_alert = db.execute("""SELECT payload FROM competition_alerts
            WHERE player=? AND game=? AND category='rival'""", (rival, game)).fetchone()
        previous = old.get(rival)
        position = new[rival]["position"]
        if previous_alert and (previous is None or position < previous["position"]):
            lost = json.loads(previous_alert["payload"])
            if lost["kind"] == "overtake" and position <= lost["fromPosition"]:
                events.append([rival, {"kind": "reclaimed", "position": position,
                                       "score": new[rival]["score"]}])
    if events:
        db.execute("INSERT INTO competition_pending VALUES(?,?,?)",
                   (game, entry["id"], json.dumps(events)))
        db.commit()


def competitive_summary(db, player_id):
    profiles, links = competitive_identity(db)
    standings = {}
    crowns = {}
    boards = {}
    for game in GAMES:
        scores = load(game, strict=True)
        recover_competition(db, game, scores)
        board = competitive_board(scores, game, profiles, links)
        boards[game] = board
        positions = competitive_positions(board, profiles, links)
        if player_id in positions:
            standings[game] = positions[player_id]
        for owner, standing in positions.items():
            if standing["position"] == 1:
                crowns[owner] = crowns.get(owner, 0) + 1
    ranking = [
        {"id": owner, "name": profiles[owner]["name"], "crowns": count}
        for owner, count in crowns.items()
        if profiles[owner]["listed"] and not profiles[owner]["name"].startswith("-")
    ]
    ranking.sort(key=lambda row: (-row["crowns"], row["name"].casefold(), row["id"]))
    if not profiles[player_id]["name"].startswith("-"):
        db.execute("INSERT OR IGNORE INTO competition_baselines VALUES(?)", (player_id,))
        db.commit()
    alerts = players.competition_alerts(db, player_id)
    for alert in alerts:
        if alert["kind"] != "overtake":
            continue
        game = alert["game"]
        position = alert["fromPosition"]
        current = standings.get(game)
        # Historic overtakes are immutable; the score needed to reclaim the
        # original position is a live projection of the same public board.
        alert["reclaim"] = None
        board = boards.get(game, [])
        if (current is None or current["position"] > position) and 1 <= position <= len(board):
            target = board[position - 1]["score"]
            achievable = target > 0 if game in LOW_GAMES else target < SCORE_CAPS.get(game, MAX_SCORE)
            alert["reclaim"] = {"position": position, "target": target, "achievable": achievable}
    return {"standings": standings, "crowns": crowns.get(player_id, 0),
            "topTen": len(standings), "ranking": ranking, "alerts": alerts,
            "unread": sum(alert["unread"] for alert in alerts)}


NO_CACHE_PATHS = {
    "/", "/index.html", "/classic.html", "/arcade.js", "/saved-game.js", "/play-points.js", "/players.js", "/player-credit.js", "/players.css", "/music.js", "/menu.js", "/pwa.js",
    "/hidden-atlas-worker.js", "/find/pwa.js",
    *{f"/laststand/{file}" for file in ("game.js", "engine.mjs", "levels.mjs", "art.mjs", "style.css")},
    *{f"/starstep/{file}" for file in ("game.js", "engine.mjs", "levels.mjs", "art.mjs", "style.css")},
    *{f"/ride/{file}" for file in ("game.js", "rules.mjs", "style.css")},
    *{f"/gear/{file}" for file in ("game.js", "engine.mjs", "style.css")},
    "/find/game.js", "/find/style.css", "/mahjong/game.js", "/mahjong/rules.mjs", "/mahjong/style.css",
    *{path for route in SOCIAL_ROUTES for path in (route, f"{route}index.html")},
}


class Handler(SimpleHTTPRequestHandler):
    def client_ip(self):
        # Only the local reverse proxy may assert a forwarded client address.
        peer = self.client_address[0]
        forwarded = self.headers.get("X-Forwarded-For", "")
        return forwarded.split(",")[-1].strip() if peer in {"127.0.0.1", "::1"} and forwarded.strip() else peer

    def log_message(self, fmt, *args):
        if getattr(self, "path", "").split("?")[0] == "/api/players/credit":
            return
        sys.stderr.write("%s %s\n" % (self.address_string(), fmt % args))

    def end_headers(self):
        if self.path.startswith("/api/"):
            self.send_header("Cache-Control", "no-store")
        elif self.path.split("?")[0] in NO_CACHE_PATHS:
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def send_json(self, code, obj, cookie=None):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        if cookie is not None:
            age = 31536000 if cookie else 0
            self.send_header("Set-Cookie", f"{players.COOKIE}={cookie}; Path=/; Max-Age={age}; HttpOnly; Secure; SameSite=Strict")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def public_list(self, board):
        return [{"name": s["name"], "score": s["score"], "date": s["date"], "id": s["id"]}
                for s in board[:SHOW]]

    def send_head(self):
        url = urlparse(self.path)
        route = url.path.removesuffix("index.html")
        if route == "/":
            selected = parse_qs(url.query).get("game", ["arcade"])[0]
            key = selected if selected in SOCIAL_CARDS else "arcade"
        else:
            key = SOCIAL_ROUTES.get(route)
        if key is None:
            return super().send_head()

        # Social previews must be in the HTML that crawlers receive before scripts run.
        title, _, description, _, _ = SOCIAL_CARDS[key]
        page = "/" if key == "arcade" else f"/?game={key}"
        image_path = "/find/social-card.jpg" if key == "hiddenatlas" else f"/social/{key}.jpg"
        image = PUBLIC_ORIGIN + image_path
        alt = ("The Hidden Atlas title beside a sunlit illustrated glasshouse."
               if key == "hiddenatlas" else f"{title}, with artwork from the arcade.")
        tags = {
            "og:type": "website", "og:title": title, "og:description": description,
            "og:url": PUBLIC_ORIGIN + page, "og:image": image, "og:image:type": "image/jpeg",
            "og:image:width": "1200", "og:image:height": "630", "og:image:alt": alt,
            "twitter:card": "summary_large_image", "twitter:title": title,
            "twitter:description": description, "twitter:image": image, "twitter:image:alt": alt,
        }
        metadata = []
        for name, value in tags.items():
            attribute = "property" if name.startswith("og:") else "name"
            metadata.append(f'<meta {attribute}="{name}" content="{escape(value, quote=True)}">')
        html = (Path(PUBLIC) / route.lstrip("/") / "index.html").read_text(encoding="utf-8")
        html = re.sub(r"<title>[^<]*</title>", f"<title>{escape(title)}</title>", html, count=1)
        body = html.replace("</head>", "\n".join(metadata) + "\n</head>", 1).encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        return BytesIO(body)

    def player_get(self, path, query):
        token = players.token_from(self.headers.get("Cookie"))
        if path == "/api/players/me":
            # Score writers use the same lock. Read one coherent view of the boards.
            with lock, players.database(DATA_DIR) as db:
                profile = players.current(db, token)
                return self.send_json(200, {
                    "profile": players.profile_view(db, profile) if profile else None,
                    "competition": competitive_summary(db, profile["id"]) if profile else None,
                })
        with players.database(DATA_DIR) as db:
            if path == "/api/players/rankings":
                period = query.get("period", ["week"])[0]
                game = query.get("game", [None])[0]
                if period not in {"week", "all"} or (game is not None and game not in GAMES):
                    return self.send_json(400, {"error": "Invalid ranking."})
                return self.send_json(200, players.rankings(db, period, game))
            if path == "/api/players/games":
                period = query.get("period", ["week"])[0]
                if period not in {"week", "all"}:
                    return self.send_json(400, {"error": "Invalid ranking."})
                games = {game: SOCIAL_CARDS[game] for game in GAMES}
                return self.send_json(200, {"games": players.game_rankings(db, period, games)})
            if path == "/api/players/profile":
                ident = query.get("id", [""])[0]
                profile = db.execute("SELECT id,name,listed,favourite FROM profiles WHERE id=? AND listed=1",
                                     (ident,)).fetchone()
                if profile:
                    return self.send_json(200, {"profile": players.profile_view(db, profile)})
        return self.send_json(404, {"error": "Profile unavailable."})

    def same_origin(self):
        origin = self.headers.get("Origin")
        return (self.headers.get("Sec-Fetch-Site") in {None, "same-origin", "none"} and
                (not origin or origin in {PUBLIC_ORIGIN, "http://" + (self.headers.get("Host") or ""),
                                          "https://" + (self.headers.get("Host") or "")}))

    def player_post(self, path):
        if not self.same_origin():
            return self.send_json(403, {"error": "Same-origin only."})
        token = players.token_from(self.headers.get("Cookie"))
        try:
            size = int(self.headers.get("Content-Length", 0))
            if not 0 < size <= 512:
                raise ValueError
            entry = json.loads(self.rfile.read(size))
            if not isinstance(entry, dict):
                raise ValueError
        except (ValueError, UnicodeError, RecursionError):
            return self.send_json(400, {"error": "Invalid request."})
        try:
            if path == "/api/players/guest":
                session = players.ensure_guest(DATA_DIR, token)
                with players.database(DATA_DIR) as db:
                    profile = players.current(db, session)
                    return self.send_json(200, {"id": profile["id"]}, session)
            if path == "/api/players/create":
                with lock:
                    if players.name_guest(DATA_DIR, token, entry.get("name"), LOW_GAMES):
                        return self.send_json(200, {})
                return self.send_json(409, {"error": "Reload the leaderboard and try again."})
            if path == "/api/players/settings":
                if players.settings(DATA_DIR, token, entry.get("listed"), entry.get("favourite"), GAMES):
                    return self.send_json(200, {})
                return self.send_json(401, {"error": "Sign in to edit your profile."})
            if path == "/api/players/competition":
                game, category, event_id, dismiss = (entry.get(key) for key in ("game", "category", "id", "dismiss"))
                if (not isinstance(game, str) or game not in GAMES or category not in ("rival", "best")
                        or not isinstance(event_id, str) or not players.ID.fullmatch(event_id)
                        or type(dismiss) is not bool):
                    raise ValueError("Invalid notification acknowledgement.")
                with players.database(DATA_DIR) as db:
                    if players.acknowledge_competition(db, token, game, category, event_id, dismiss):
                        return self.send_json(200, {})
                return self.send_json(401, {"error": "Player session unavailable."})
            if path == "/api/players/credit":
                game, ident, seconds, result = (entry.get(key) for key in ("game", "id", "seconds", "result"))
                score = entry.get("score")
                if (not isinstance(game, str) or game not in GAMES or
                        not isinstance(ident, str) or not players.ID.fullmatch(ident) or
                        not isinstance(entry.get("profile"), str) or not players.ID.fullmatch(entry["profile"]) or
                        type(seconds) is not int or not 0 <= seconds <= 86400 or type(result) is not bool or
                        (score is not None and ((not result and game != "potionpour") or type(score) is not int or not 0 <= score <= SCORE_CAPS.get(game, MAX_SCORE)))):
                    raise ValueError("Invalid play credit.")
                if token and players.credit(DATA_DIR, token, entry):
                    if score is not None:
                        players.personal_best(DATA_DIR, token, game, score, game in LOW_GAMES)
                    return self.send_json(200, {})
                return self.send_json(401, {"error": "Sign in to earn points."})
        except ValueError as error:
            return self.send_json(400, {"error": str(error)})
        return self.send_json(404, {"error": "Unknown action."})

    def do_GET(self):
        url = urlparse(self.path)
        if url.path.startswith("/api/players/"):
            try:
                return self.player_get(url.path, parse_qs(url.query))
            except (OSError, sqlite3.Error, ValueError):
                return self.send_json(503, {"error": "Profiles are temporarily unavailable."})
        if self.path.split("?")[0] == "/api/scores":
            qs = parse_qs(urlparse(self.path).query)
            game = qs.get("game", ["shutbox"])[0]
            if game not in GAMES:
                return self.send_json(404, {"error": "unknown game"})
            try:
                with lock, players.database(DATA_DIR) as db:
                    profiles, links = competitive_identity(db)
                    board = competitive_board(load(game, strict=True), game, profiles, links)
                    profile = players.current(db, players.token_from(self.headers.get("Cookie")))
                    own = own_score(board, profile["id"] if profile else None, profiles, links)
                    return self.send_json(200, {"scores": self.public_list(board), "ownScore": own})
            except (OSError, sqlite3.Error, ValueError):
                return self.send_json(503, {"error": "Score storage is temporarily unavailable."})
        return super().do_GET()

    def do_POST(self):
        path = self.path.split("?")[0]
        if path.startswith("/api/players/"):
            if path in {"/api/players/create", "/api/players/guest"}:
                ip = self.client_ip()
                key = ("profile", ip)
                now = time.time()
                with lock:
                    hits = [t for t in recent.get(key, []) if now - t < 60]
                    if len(hits) >= 30:
                        return self.send_json(429, {"error": "Try again in a minute."})
                    recent[key] = hits + [now]
            try:
                return self.player_post(path)
            except (OSError, sqlite3.Error):
                return self.send_json(503, {"error": "Profiles are temporarily unavailable."})
        if self.path.split("?")[0] != "/api/scores":
            return self.send_json(404, {"error": "not found"})
        ip = self.client_ip()
        now = time.time()
        with lock:
            hits = [t for t in recent.get(ip, []) if now - t < 60]
            if len(hits) >= 10:
                return self.send_json(429, {"error": "slow down"})
            recent[ip] = hits + [now]
        try:
            n = int(self.headers.get("Content-Length", 0))
            if not 0 < n <= 1024:
                raise ValueError
            data = json.loads(self.rfile.read(n))
            if not isinstance(data, dict) or not isinstance(data.get("name"), str):
                raise ValueError
            name = data["name"].strip().upper()
            score = data["score"]
            game = data.get("game", "shutbox")
            if game not in GAMES:
                raise ValueError
            # Last Stand has one active rules version; old clients cannot publish.
            expected_owner = data.get("expectedOwner")
            if game == "laststand":
                if type(data.get("rulesVersion")) is not int or data["rulesVersion"] != 2:
                    return self.send_json(400, {"error": "unsupported Last Stand rules version"})
                if not isinstance(expected_owner, str) or not players.ID.fullmatch(expected_owner):
                    return self.send_json(400, {"error": "expected player required"})
            submission_id = data.get("submissionId")
            if submission_id is not None and (not isinstance(submission_id, str) or not players.ID.fullmatch(submission_id)):
                raise ValueError
            if not NAME_RE.match(name) or type(score) is not int or not 0 <= score <= SCORE_CAPS.get(game, MAX_SCORE):
                raise ValueError
        except Exception:
            return self.send_json(400, {"error": "bad entry"})
        token = players.token_from(self.headers.get("Cookie"))
        if token and not self.same_origin():
            return self.send_json(403, {"error": "Same-origin only."})
        try:
            with lock, players.database(DATA_DIR) as db:
                profile = players.current(db, token)
                owner = profile["id"] if profile else None
                if profile and not profile["name"].startswith("-"):
                    name = re.sub(r"[^A-Z0-9 .!?'&_-]", "", profile["name"].strip().upper())[:10]
                profiles, links = competitive_identity(db)
                if game == "laststand" and expected_owner is not None:
                    if owner is None or score_owner({"player": expected_owner}, profiles, links) != owner:
                        return self.send_json(403, {"error": "Original player required."})
                scores = load(game, strict=True)
                if game == "laststand" and any(row.get("rulesVersion") != 2 for row in scores):
                    return self.send_json(503, {"error": "Last Stand leaderboard reset required."})
                recover_competition(db, game, scores)
                board = competitive_board(scores, game, profiles, links)
                if submission_id:
                    for previous in scores:
                        if previous["id"] != submission_id:
                            continue
                        if (score_owner(previous, profiles, links) != owner or previous["score"] != score
                                or (owner is None and previous["name"] != name)):
                            return self.send_json(409, {"error": "Submission ID already used."})
                        return self.send_json(200, {"scores": self.public_list(board),
                                                   "rank": entry_rank(board, submission_id), "id": submission_id})
                if data.get("requireTopTen") is True and not qualifies_score(board, owner, score, game, profiles, links):
                    return self.send_json(409, {"error": "score does not qualify"})
                entry = {"id": submission_id or str(uuid4()), "name": name, "score": score,
                         "t": now, "date": datetime.now(timezone.utc).strftime("%Y-%m-%d")}
                if game == "laststand":
                    entry["rulesVersion"] = 2
                if owner is not None:
                    entry["player"] = owner
                updated = retain_scores(scores + [entry], game, profiles, links)
                new_board = competitive_board(updated, game, profiles, links)
                prepare_competition(db, game, board, new_board, entry, profiles, links)
                save(game, updated)
                recover_competition(db, game, updated)
                return self.send_json(200, {"scores": self.public_list(new_board),
                                           "rank": entry_rank(new_board, entry["id"]), "id": entry["id"]})
        except (OSError, sqlite3.Error, ValueError):
            return self.send_json(503, {"error": "Score storage is temporarily unavailable."})


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8080"))
    host = os.environ.get("BIND_HOST", "0.0.0.0")
    ThreadingHTTPServer((host, port), partial(Handler, directory=PUBLIC)).serve_forever()
