import { creditPlay, ensurePlayer } from "./player-credit.js";

let play;

function elapsed() {
  const now = performance.now();
  if (play.active) play.seconds += Math.max(0, now - play.time) / 1000;
  play.time = now;
  play.active = !document.hidden && !play.result && !play.left && play.isActive() &&
    !document.querySelector("#arcade.show, .modal.show, dialog[open]");
}

function send() {
  if (play) return creditPlay(play.game, Math.floor(play.seconds), play.result, play.score);
}

export function observePlay(game, isActive) {
  queueMicrotask(() => {
    if (play || typeof crypto.randomUUID !== "function") return;
    ensurePlayer().catch(() => {});
    function sample() {
      if (!play) {
        if (document.hidden || !isActive()) return;
        play = {game, isActive, seconds:0, active:true, time:performance.now(), result:false, left:false};
        send();
        return;
      }
      elapsed();
    }
    sample();
    setInterval(sample, 1000);
    setInterval(() => { if (play?.active) send(); }, 30000);
    document.addEventListener("visibilitychange", () => {
      if (!play) return;
      sample();
      if (document.hidden) send();
    });
    addEventListener("pagehide", event => {
      if (!play) return;
      elapsed();
      play.active = false;
      if (!event.persisted) play.left = true;
      send();
    });
    addEventListener("pageshow", event => {
      if (event.persisted && play) { play.time = performance.now(); sample(); }
    });
  });
}

export function recordResult(game, score) {
  if (play?.game !== game) return;
  if (Number.isInteger(score) && score >= 0) play.score = score;
  if (!play.result) elapsed();
  play.result = true;
  play.active = false;
  send();
}

export function recordExit(game) {
  if (play?.game !== game || play.left) return;
  elapsed();
  play.left = true;
  play.active = false;
  return send();
}

export function recordProgressScore(game, score) {
  if (play?.game !== game || !Number.isInteger(score) || score < 0) return;
  elapsed();
  play.score = score;
  send();
}
