const KEY = "arcade-profile-active";
let run, base = 0, writeSnapshot, owner, preserveOwner = false;

export function profileActive() {
  try { return localStorage.getItem(KEY) || null; } catch { return null; }
}

export function markProfile(active) {
  try { localStorage.setItem(KEY, active || ""); } catch {}
}

export function setProfileScoreName(name) {
  try { localStorage.setItem("arcade-profile-score-name", (name || "").toUpperCase().slice(0,10)); } catch {}
}

export function profileScoreName() {
  try { return localStorage.getItem("arcade-profile-score-name") || ""; } catch { return ""; }
}

export function rememberLinkedPlayer(from, to) {
  if (!from || from === to) return;
  try { localStorage.setItem("arcade-linked-player", JSON.stringify({from,to})); } catch {}
}

function ownsSavedRun(saved) {
  const active = profileActive();
  if (!active) return false;
  if (saved.owner === active) return true;
  try {
    const link = JSON.parse(localStorage.getItem("arcade-linked-player"));
    return link?.to === active && link?.from === saved.owner;
  } catch { return false; }
}

function validSavedRun(saved) {
  return saved && typeof saved.id === "string" && Number.isInteger(saved.seconds) &&
    saved.seconds >= 0 && saved.seconds <= 86400;
}

export function resumePlayerRun(saved, {preserveOwner: retainOwner = false} = {}) {
  preserveOwner = retainOwner;
  if (retainOwner) {
    // Retain the original snapshot even when this profile cannot claim it.
    // The observer must not establish a replacement run for this save.
    run = saved ?? undefined;
    base = validSavedRun(run) ? run.seconds : 0;
  } else if (validSavedRun(saved) && ownsSavedRun(saved)) {
    run = saved;
    base = saved.seconds;
  }
}

export function playerRunSnapshot() { return run; }

export function persistPlayerRun(write) { writeSnapshot = write; }

let guestRequest;
export function ensurePlayer() {
  if (profileActive()) return Promise.resolve(profileActive());
  if (!guestRequest) {
    guestRequest = fetch("/api/players/guest", {method:"POST", body:"{}", keepalive:true})
      .then(async response => {
        if (!response.ok) throw Error("Could not start the player session.");
        const {id} = await response.json();
        markProfile(id);
        return id;
      }).finally(() => { guestRequest = undefined; });
  }
  return guestRequest;
}

export function creditPlay(game, seconds, result, score) {
  if (preserveOwner && run && (!validSavedRun(run) || !ownsSavedRun(run))) return;
  const profile = profileActive();
  if (!profile) {
    return ensurePlayer().then(() => creditPlay(game, seconds, result, score)).catch(() => {});
  }
  if (!preserveOwner && owner && owner !== profile) return;
  owner = profile;
  if (!run) run = {id:crypto.randomUUID(), owner, seconds:0};
  const total = Math.max(run.seconds, Math.min(86400, base + seconds));
  const changed = run.seconds !== total;
  run = {id:run.id, owner:preserveOwner ? run.owner : owner, seconds:total};
  if (changed || seconds === 0) writeSnapshot?.();
  return fetch("/api/players/credit", {
    method:"POST", keepalive:true, body:JSON.stringify({id:run.id, profile:owner, game, seconds:total, result, score}),
  }).catch(() => {});
}
