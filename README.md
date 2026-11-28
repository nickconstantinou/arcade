# Arcade

A browser arcade with a Python standard-library server for game pages and shared leaderboards.

## Run locally

Use Python 3.9 or later. No dependencies need to be installed.

```bash
python3 server.py
```

Open http://localhost:8080. Set the `PORT` environment variable to use a different port. The server creates `data/` when it saves the first score.

Social preview URLs use the deployed origin configured in `server.py`.

## Operator play report

From the arcade directory, print the aggregate report for the last 30 days:

```bash
python3 server.py --play-report 30
```

The report counts game-page visits, results (including game overs), visits that
end before a result, short exits, estimated active time, saved scores, and stages
observed in games that expose a stage or round. Resuming a game counts as a new
visit. Short visits and visits without results can include intentionally paused
runs. Offline sessions may be missed.

Metrics are stored locally in `data/play-metrics.sqlite3`. Snapshots use a
random ID per visit and store no display names, score values, or persistent
player IDs. Records older than 90 days are removed on the next write. Players
can turn collection off under **Arcade menu → Play analytics**. The report is
available locally and is not served by the arcade website.

## Player profiles

Players can save a name from the arcade menu to prefill leaderboard entries.
Profiles stay in the browser where they were created and can opt in to weekly medals and the public
rankings. Favourite games are chosen by the player. Most-played games are
calculated from qualifying plays. Weekly rankings use Monday at 00:00 UTC.

Loyalty awards 10 points per play after two active minutes or a result after
five seconds, plus one point per active minute, capped at 120 time points per
UTC day. Saved Rummy and Yacht Roll runs retain their loyalty run identifiers.
Rankings and bests begin with new signed-in play. The point system is intended
for friendly competition and uses browser-reported activity.

Profiles and aggregate player stats live in `data/players.sqlite3`. The
profile cookie is HttpOnly and Secure, so use HTTPS or a loopback origin for
testing. The session token is stored as a hash. Anonymous telemetry uses its
existing settings and database.
