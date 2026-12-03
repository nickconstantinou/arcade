# Aruba deployment

The service uses an unprivileged `arcade` user, Python 3.12, and Caddy for TLS.
Install commit-pinned source under `/srv/arcade/releases/<commit>` and point
`/srv/arcade/current` at it. Install `arcade.service` in `/etc/systemd/system/`.
Keep writable data in `/var/lib/arcade`, owned by arcade with mode 0700.
Add the supplied Caddy site to the host configuration after validation.
The backend listens on loopback only. Caddy must remain the only local proxy
and must overwrite untrusted forwarded headers (its default behavior).
The Python HTTP handler has basic security checks; the resource limits and
Caddy boundary are intended for light arcade traffic.

Caddy serves scripts, styles, images, manifests and fonts directly from
`/srv/arcade/current/public`, so the `caddy` user needs read access to it.
Python serves the APIs and HTML pages. When adding a static file type, add its
extension to `@static` in `Caddyfile`; `tests/test_deployment.py` checks this and
the cache rules. Install the Caddyfile as `/etc/caddy/arcade.caddy`.

Before activation, run `python3 -m unittest discover -s tests -v` and
`node --test tests/*.test.mjs`. Validate the systemd unit and full Caddyfile.
Check game pages, social preview origin, profiles and score APIs after start,
including after a service restart. Confirm the Subtext still responds.
Before DNS cutover, check the backend on localhost and qualify the same Caddy
proxy on a temporary loopback HTTP listener. Public TLS issuance requires DNS
to point at Aruba; do not claim public HTTPS verified before that succeeds.

For updates, atomically switch `current` and restart arcade. Roll back by
restoring the previous symlink and restarting. Preserve `/var/lib/arcade`
through releases and rollback. For the initial deployment, rollback means
disabling arcade and removing only its Caddy site, leaving data intact.

Before importing source data, stop arcade, back up any destination data, validate
the source JSON and SQLite backup and install them with arcade ownership. Never
replace an active SQLite database. Restart and verify counts and rankings.
Do not import an initial snapshot as a final migration while the source still
accepts writes. Keep DNS on the source until the final migration is verified.
Backups must include every score JSON file and a SQLite backup-API snapshot;
do not copy a live SQLite file directly. Keep an off-host copy before cutover.
