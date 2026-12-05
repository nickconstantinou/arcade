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

### Competitive score identity

New scores submitted with a valid profile session retain the server-resolved
player ID in the existing score file. Named sessions use their profile's
leaderboard display name; unnamed sessions keep the chosen score name. Guest
session ownership follows an explicit existing profile link. Anonymous and
historical name-only entries remain unverified; matching names do not establish
ownership. Public score responses continue to omit internal player IDs.

The authenticated `/api/players/me` response includes competitive standings
from the displayed top ten for each registered game. All competitive views
and qualification use the same ordering: sort retained scores by score and
original time, keep the best entry per resolved player (including explicitly
linked guest sessions), then take ten. Unknown owners remain distinct rows.
A verified player's submitted score must improve their own published best and
strictly beat the cutoff when the board is full. The existing 100-entry
retention limit prioritises competitive best entries, then fills remaining
space with historical rows; no migration rewrites existing score files.
Public crown rankings exclude private and unnamed profiles. This is separate
from play points and personal bests. The existing family-name linking model
is intended for friendly competition, not proof of a person's identity.

Rival alerts begin on a named player's first successful home summary; only a
strictly better score from a distinct, verified named rival can generate an
overtake. Anonymous/name-only or unnamed-session rivals cannot safely be
identified and are not used to generate named rival alerts. Ties and self
improvements or repeated scores from a rival already ahead do not produce
overtakes. Outstanding events consolidate per game; the latest overtake and
original lost position are recorded separately. The current reclaim target is
derived from the live board, not stored in an alert. No target is offered if
already reclaimed or impossible to strictly beat. Acknowledgements are fenced
to the event displayed. A small SQLite pending
record written before replacing a score file allows the next read or write to
resolve a process failure between the JSON and SQLite commits. Score files
remain authoritative. Current clients use a stable score submission ID on
retry while the entry is retained. Personal bests remain separate from public
standings; actual improvements after the baseline are recognised.

The Arcade root is the personalised home. Existing game-specific and installed
app URLs keep the game leaderboard, options, resume and restart flow. Challenge
links use `/?game=<registered-id>&challenge=<target-score>` and display the
bounded numeric target on that game's leaderboard. Rematches launch the
registered game URL directly when shared save validation finds no saved run;
otherwise the existing menu preserves explicit resume/restart choices. Game
launch and return navigation preserve challenge and game-specific query
parameters. The homepage uses the same saved-game discovery as the menu, including Potion
Pour's separate progress format and Last Stand. Naming is optional; playing
as a guest does not require a dialog or install. Games and local saves remain
accessible when profile or competition requests fail.

Browser qualification for the competitive home is available with Playwright
installed in a separate test environment: `NODE_PATH=/path/to/node_modules node tests/browser_competition.cjs`.
The production application has no Node package dependency.

## Last Stand

Last Stand uses the existing vendored Three.js and original procedural geometry. Rules v2 replaces the retired campaign, Endless and classic daily modes with eight four-minute survival maps, immediate combat, live construction/repair, destructible shortcuts and chain blasts. Ordinary survival scores use the existing Arcade leaderboard after the operator archives/resets the old Last Stand score data; the server rejects unversioned/v1 submissions and refuses new submissions while old score rows remain. It never resets or deletes data automatically. Daily survival uses a deterministic date-based map and ability; daily bests are local. Direct shared challenges encode v2, map and ability (or UTC date). Generic leaderboard challenges target the overall survival score, not a specific map.

The fixed 20 Hz simulation is independent of rendering. Shared routing fields update when movement costs change. A run saves with its player-credit identifier during edits, every five seconds, at pause/visibility changes and wave boundaries. Retired v1 saves cannot resume or publish; starting v2 archives the old snapshot locally under laststand:retired-run:v1. Unpublished v2 results retain a stable submission UUID and original owner/name for retries; server checks owner/session or explicit guest link before accepting. Unknown publication outcomes retain the saved result. Daily and normal local bests are separate. Restarting an unpublished run requires explicit discard confirmation. Visibility suspends simulation and audio.

Real-device visual quality, frame time, memory and heavy-horde performance remain qualification targets, not claims established by simulation tests. Low effects mode reduces rendering cost without changing rules.
