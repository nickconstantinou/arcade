# Arcade

A browser arcade with a Python standard-library server for game pages and shared leaderboards.

## Run locally

Use Python 3.9 or later. No dependencies need to be installed.

```bash
python3 server.py
```

Open http://localhost:8080. Set the `PORT` environment variable to use a different port. The server creates `data/` when it saves the first score.

Social preview URLs use the deployed origin configured in `server.py`.

## Player profiles

Players enter a leaderboard name on their first visit. Their browser’s points
carry into the named record and the name fills future score entries. Entering
the same family name on another device opens the same player record. Favourite games are chosen by the player. Most-played games are
calculated from qualifying plays. Weekly rankings use Monday at 00:00 UTC.

Points award one point per full minute of active play, with no daily cap, plus
five points for each different game that qualifies on a UTC day. A game
qualifies after two active minutes, or after a result at five seconds or more.
Further rounds of that game still add minutes and most-play counts. Points
recorded before this rule stay as they were. The arcade screens do not explain
the formula. Saved Rummy, Yacht Roll, Dino Pinball, Park & Ride and Hidden Atlas runs retain their points
run identifiers. Rankings and bests begin with new signed-in play. The point
system is intended for friendly competition and uses browser-reported activity.

Profiles and aggregate player stats live in `data/players.sqlite3`. The
profile cookie is HttpOnly and Secure, so use HTTPS or a loopback origin for
testing. The session token is stored as a hash.

## Last Stand

Last Stand uses the existing vendored Three.js with original procedural geometry, colours, scenery and animation. No downloaded art, texture packs or external runtime assets. Icons and social card are original artwork. The fixed 20 Hz simulation is independent of the renderer and uses deterministic shared routing fields for normal and heavy enemies. The five environments contain 15 campaign missions; only Endless results use the shared leaderboard. Daily challenge URLs specify rules version, UTC date and target score; campaign stars and daily bests are local to the browser. A run and its player-credit identifier are saved during construction, every five seconds during combat, at pause/visibility changes and wave boundaries. Restart explicitly discards the run; score submission is attempted once per completed saved run (a failed network attempt is not automatically replayed). Like other Arcade games, friendly score submission is browser-reported, not anti-cheat protected.

Real-device playability, visual quality, load time, frame time, memory and heavy-horde performance are qualification targets, not claims established by the simulation tests. Low effects mode reduces the pixel ratio and particle budget without changing simulation rules.
