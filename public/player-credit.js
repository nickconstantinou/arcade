const KEY = "arcade-profile-active";
let run, base = 0, writeSnapshot, owner;

export function profileActive() {
  try { return localStorage.getItem(KEY) || null; } catch { return null; }
}

export function markProfile(active) {
  try { localStorage.setItem(KEY, active || ""); } catch {}
}

export function resumePlayerRun(saved) {
  if (saved && saved.owner === profileActive() && typeof saved.id === "string" && Number.isInteger(saved.seconds) &&
      saved.seconds >= 0 && saved.seconds <= 86400) {
    run = saved;
    base = saved.seconds;
  }
}

export function playerRunSnapshot() { return run; }

export function persistPlayerRun(write) { writeSnapshot = write; }

export function creditPlay(game, seconds, result, score) {
  const profile = profileActive();
  if (!profile || (owner && owner !== profile)) return;
  owner = profile;
  if (!run) run = {id:crypto.randomUUID(), owner, seconds:0};
  const total = Math.max(run.seconds, Math.min(86400, base + seconds));
  const changed = run.seconds !== total;
  run = {id:run.id, owner, seconds:total};
  if (changed || seconds === 0) writeSnapshot?.();
  fetch("/api/players/credit", {
    method:"POST", keepalive:true, body:JSON.stringify({id:run.id, profile:owner, game, seconds:total, result, score}),
  }).catch(() => {});
}
