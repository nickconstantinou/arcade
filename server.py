#!/usr/bin/env python3
"""Shut the Box: static file server + shared high-score API (stdlib only)."""
import json, os, re, sqlite3, sys, threading, time
from html import escape
from io import BytesIO
from pathlib import Path
from datetime import datetime, timezone
from functools import partial
from urllib.parse import parse_qs, urlparse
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
SCORE_CAPS = {"mahjong": 14200, "starstep": 47000}
NAME_RE = re.compile(r"^[A-Z0-9 .!?'&_-]{1,10}$")

lock = threading.Lock()
recent = {}         # ip -> [timestamps] for simple rate limiting


def path_for(game):
    return os.path.join(DATA_DIR, GAMES[game])


def load(game):
    try:
        with open(path_for(game)) as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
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


def competitive_summary(db, player_id):
    """Read positions from the existing public boards; never infer an owner from a name."""
    profiles = {row["id"]: dict(row) for row in db.execute("SELECT id,name,listed FROM profiles")}
    links = dict(db.execute("SELECT guest,player FROM profile_links"))
    standings = {}
    crowns = {}
    for game in GAMES:
        seen = set()
        position = 0
        for entry in ranked(load(game), game)[:SHOW]:
            owner = entry.get("player")
            owner = links.get(owner, owner) if isinstance(owner, str) else None
            if owner not in profiles:
                owner = None
            if owner is not None:
                if owner in seen:
                    continue
                seen.add(owner)
            position += 1
            if owner == player_id:
                standings[game] = {"position": position, "score": entry["score"]}
            if position == 1 and owner is not None:
                crowns[owner] = crowns.get(owner, 0) + 1
    ranking = [
        {"id": owner, "name": profiles[owner]["name"], "crowns": count}
        for owner, count in crowns.items()
        if profiles[owner]["listed"] and not profiles[owner]["name"].startswith("-")
    ]
    ranking.sort(key=lambda row: (-row["crowns"], row["name"].casefold(), row["id"]))
    return {"standings": standings, "crowns": crowns.get(player_id, 0),
            "topTen": len(standings), "ranking": ranking}


NO_CACHE_PATHS = {
    "/", "/index.html", "/classic.html", "/arcade.js", "/saved-game.js", "/play-points.js", "/players.js", "/player-credit.js", "/players.css", "/music.js", "/menu.js", "/pwa.js",
    "/hidden-atlas-worker.js", "/find/pwa.js",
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

    def public_list(self, scores, game=None):
        return [{"name": s["name"], "score": s["score"], "date": s["date"], "id": s["id"]}
                for s in ranked(scores, game)[:SHOW]]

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
                if players.name_guest(DATA_DIR, token, entry.get("name"), LOW_GAMES):
                    return self.send_json(200, {})
                return self.send_json(409, {"error": "Reload the leaderboard and try again."})
            if path == "/api/players/settings":
                if players.settings(DATA_DIR, token, entry.get("listed"), entry.get("favourite"), GAMES):
                    return self.send_json(200, {})
                return self.send_json(401, {"error": "Sign in to edit your profile."})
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
            except (OSError, sqlite3.Error):
                return self.send_json(503, {"error": "Profiles are temporarily unavailable."})
        if self.path.split("?")[0] == "/api/scores":
            qs = parse_qs(urlparse(self.path).query)
            game = qs.get("game", ["shutbox"])[0]
            if game not in GAMES:
                return self.send_json(404, {"error": "unknown game"})
            with lock:
                return self.send_json(200, {"scores": self.public_list(load(game), game)})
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
            if not NAME_RE.match(name) or type(score) is not int or not 0 <= score <= SCORE_CAPS.get(game, MAX_SCORE):
                raise ValueError
        except Exception:
            return self.send_json(400, {"error": "bad entry"})
        token = players.token_from(self.headers.get("Cookie"))
        owner = None
        if token:
            if not self.same_origin():
                return self.send_json(403, {"error": "Same-origin only."})
            try:
                with players.database(DATA_DIR) as db:
                    profile = players.current(db, token)
                    if profile:
                        owner = profile["id"]
                        if not profile["name"].startswith("-"):
                            # Match the existing client display-name normalization.
                            name = re.sub(r"[^A-Z0-9 .!?'&_-]", "", profile["name"].strip().upper())[:10]
            except (OSError, sqlite3.Error):
                return self.send_json(503, {"error": "Profiles are temporarily unavailable."})
        with lock:
            scores = load(game)
            if data.get("requireTopTen") is True:
                board = ranked(scores, game)
                cutoff = board[SHOW - 1]["score"] if len(board) >= SHOW else None
                low = game in LOW_GAMES
                eligible = (low or score > 0) and (
                    cutoff is None or (score < cutoff if low else score > cutoff)
                )
                if not eligible:
                    return self.send_json(409, {"error": "score does not qualify"})
            entry = {"id": "%x%04x" % (int(now * 1000), len(scores)), "name": name, "score": score,
                     "t": now, "date": datetime.now(timezone.utc).strftime("%Y-%m-%d")}
            if owner is not None:
                entry["player"] = owner
            scores = ranked(scores + [entry], game)[:KEEP]
            save(game, scores)
            rank = next((i + 1 for i, s in enumerate(scores) if s["id"] == entry["id"]), None)
            return self.send_json(200, {"scores": self.public_list(scores, game), "rank": rank, "id": entry["id"]})


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8080"))
    host = os.environ.get("BIND_HOST", "0.0.0.0")
    ThreadingHTTPServer((host, port), partial(Handler, directory=PUBLIC)).serve_forever()
