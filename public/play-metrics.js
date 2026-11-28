const KEY = "arcade-play-metrics";
let play;

export function metricsEnabled() {
  try { return localStorage.getItem(KEY) !== "off"; } catch { return false; }
}

export function setMetricsEnabled(enabled) {
  try { localStorage.setItem(KEY, enabled ? "on" : "off"); } catch {}
}

function elapsed() {
  const now = performance.now();
  play.seconds += play.active ? Math.max(0, now - play.time) / 1000 : 0;
  play.time = now;
  play.active = !document.hidden && !play.result && !play.left && play.isActive() &&
    !document.querySelector("#arcade.shared-pause.show");
}

function send(beacon = false) {
  if (!play || !metricsEnabled()) return;
  play.stage = Math.max(play.stage, play.getStage());
  const {id, game, stage, result, left, scoreSaved, seconds} = play;
  const body = JSON.stringify({id, game, stage, result, left, scoreSaved,
    seconds: Math.min(86400, Math.floor(seconds))});
  if (beacon && navigator.sendBeacon?.("/api/play-metrics", body)) return;
  fetch("/api/play-metrics", {method:"POST", body, keepalive:true}).catch(() => {});
}

export function observePlay(game, isActive, getStage) {
  queueMicrotask(() => {
    if (play || !metricsEnabled() || typeof crypto.randomUUID !== "function") return;
    function sample() {
      if (!play) {
        if (document.hidden || !isActive()) return;
        play = {id:crypto.randomUUID(), game, isActive, getStage:stage, stage:0, seconds:0,
          active:!document.hidden, time:performance.now(), result:false, left:false, scoreSaved:false};
        send();
        return;
      }
      elapsed();
      const current = stage();
      if (current > play.stage) send();
    }
    function stage() {
      const value = getStage?.();
      return Number.isInteger(value) ? Math.max(0, Math.min(100, value)) : 0;
    }
    sample();
    setInterval(sample, 1000);
    setInterval(() => { if (play && !document.hidden && !play.result) send(); }, 30000);
    document.addEventListener("visibilitychange", () => {
      if (!play) return;
      sample();
      if (document.hidden) send(true);
    });
    addEventListener("pagehide", event => {
      if (!play) return;
      elapsed();
      play.active = false;
      if (!event.persisted) play.left = true;
      send(true);
    });
    addEventListener("pageshow", event => {
      if (event.persisted && play) { play.time = performance.now(); sample(); }
    });
  });
}

export function recordResult(game) {
  if (play?.game !== game || play.result) return;
  elapsed();
  play.result = true;
  play.active = false;
  send(true);
}

export function recordScoreSaved(game) {
  if (play?.game !== game) return;
  play.scoreSaved = true;
  send(true);
}

export function recordExit(game) {
  if (play?.game !== game || play.left) return;
  elapsed();
  play.left = true;
  play.active = false;
  send(true);
}
