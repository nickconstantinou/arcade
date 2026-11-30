import { fetchBoard, guardBack, offerScore, returnToMenu, showPause } from "../arcade.js";
import { recordResult } from "../play-points.js";
import { music } from "../music.js";
import { H, STAGES, W, createGame, girderY, step } from "./engine.mjs";

const ID = "geartower";
const $ = id => document.getElementById(id);
const screen = $("screen"), out = screen.getContext("2d");
// Draw at the original arcade resolution, then scale up with crisp pixels.
const buffer = document.createElement("canvas");
buffer.width = W; buffer.height = H;
const ctx = buffer.getContext("2d");
const game = createGame();
let paused = false, ended = false, last = performance.now(), lag = 0, jumpPending = false, hiscore = 0;
const keys = new Set(), pointers = new Map();
const keyMap = {ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", ArrowUp: "up", KeyW: "up",
  ArrowDown: "down", KeyS: "down", Space: "jump", KeyZ: "jump", KeyX: "jump"};
const held = action => [...keys].some(code => keyMap[code] === action) || [...pointers.values()].includes(action);

// ---------- sound ----------
const tones = {jump: [300, 620, .12, "square"], land: [140, 90, .05, "triangle"], score: [880, 1320, .1, "square"],
  smash: [200, 60, .18, "sawtooth"], death: [520, 60, .9, "square"], rivet: [700, 1000, .08, "square"],
  wrench: [440, 880, .3, "triangle"], clear: [520, 1040, .4, "triangle"], throw: [120, 80, .12, "triangle"],
  thud: [90, 60, .06, "triangle"], life: [660, 1320, .35, "square"]};
function sound(kind) {
  try {
    if (localStorage.getItem("gear-muted") === "1") return;
    const audio = music.ctx, tone = tones[kind];
    if (!tone || !audio || audio.state !== "running") return;
    const [from, to, length, type] = tone, now = audio.currentTime;
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, now);
    o.frequency.exponentialRampToValueAtTime(to, now + length);
    g.gain.setValueAtTime(.001, now);
    g.gain.linearRampToValueAtTime(kind === "land" || kind === "thud" ? .04 : .09, now + .01);
    g.gain.exponentialRampToValueAtTime(.001, now + length);
    o.connect(g).connect(audio.destination);
    o.start(now); o.stop(now + length + .02);
  } catch { /* Audio is optional. */ }
}

// ---------- original pixel art ----------
const PAL = {Y: "#ffd23f", y: "#c99700", O: "#ff8c2b", o: "#c45a0c", W: "#fff4e0", K: "#1b1b28", B: "#3f8cff", b: "#1f56b8", S: "#6b3b1f"};
// Juno, a builder fox in a hard hat.
const JUNO = {
  stand: ["....YYYY....", "...YYYYYY...", "..yYYYYYYy..", "...OOOOOO...", "..OOKOOKOO..", "..OOWWWWOO..", "...OWWKWO...",
    "....OOOO....", "...BBBBBB...", "..OBBYYBBO..", "..OBBBBBBOoo", "...BBBBBB.oO", "...BB..BB...", "...BB..BB...", "..SSS..SSS..", "..SSS..SSS.."],
  walk: ["....YYYY....", "...YYYYYY...", "..yYYYYYYy..", "...OOOOOO...", "..OOKOOKOO..", "..OOWWWWOO..", "...OWWKWO...",
    "....OOOO....", "...BBBBBB...", "..OBBYYBBO..", "..OBBBBBBOoo", "...BBBBBB.oO", "..BB....BB..", "..BB....BB..", ".SSS....SSS.", ".SSS....SSS."],
  climb: ["....YYYY....", "...YYYYYY...", "..yYYYYYYy..", "O..OOOOOO..O", "O.OOOOOOOO.O", "OOOOOOOOOOOO", "...OOOOOO...",
    "....OOOO....", "...BBBBBB...", "...BBBBBB...", "...BBBBBB...", "...BBBBBB...", "...BB..BB...", "...BB...BB..", "..SSS...SSS.", "..SSS......."],
};
function sprite(rows, x, y, flip = false) {
  rows.forEach((row, r) => [...row].forEach((c, i) => {
    if (c === ".") return;
    ctx.fillStyle = PAL[c];
    ctx.fillRect(Math.round(x + (flip ? row.length - 1 - i : i)), Math.round(y + r), 1, 1);
  }));
}
const rect = (x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(Math.round(x), Math.round(y), w, h); };

function drawBolt(x, y, frame, angry) {
  // Big Bolt: a hulking wind-up robot (feet at y). Its key turns as it works.
  const sway = Math.sin(frame / 12) > 0 ? 1 : 0;
  rect(x - 12, y - 4, 9, 4, "#3a4352"); rect(x + 3, y - 4, 9, 4, "#3a4352");
  rect(x - 13, y - 22, 26, 18, "#8a97a8"); rect(x - 13, y - 22, 26, 2, "#b9c4d2"); rect(x - 13, y - 6, 26, 2, "#5b6676");
  rect(x - 6, y - 17, 12, 8, "#5b6676"); rect(x - 4, y - 15, 8, 4, angry ? "#ff4040" : "#ffd23f");
  rect(x - 19, y - 20 + sway * 3, 6, 12, "#6f7b8c"); rect(x + 13, y - 20 + (1 - sway) * 3, 6, 12, "#6f7b8c");
  rect(x - 20, y - 9 + sway * 3, 8, 4, "#3a4352"); rect(x + 12, y - 9 + (1 - sway) * 3, 8, 4, "#3a4352");
  rect(x - 10, y - 34, 20, 12, "#8a97a8"); rect(x - 10, y - 34, 20, 2, "#b9c4d2");
  rect(x - 7, y - 30, 5, 4, "#1b1b28"); rect(x + 2, y - 30, 5, 4, "#1b1b28");
  rect(x - 6, y - 29, 3, 2, angry ? "#ff4040" : "#ff8a3d"); rect(x + 3, y - 29, 3, 2, angry ? "#ff4040" : "#ff8a3d");
  rect(x - 5, y - 25, 10, 2, "#3a4352");
  rect(x - 1, y - 39, 2, 5, "#5b6676"); rect(x - 2, y - 41, 4, 3, frame % 30 < 15 ? "#ff4040" : "#ffd23f");
  // the wind-up key on its back
  const k = Math.floor(frame / 8) % 2;
  rect(x + 13, y - 18, 4, 2, "#ffd23f"); rect(x + 17, y - 21 + k, 2, 8 - k * 2, "#ffd23f"); rect(x + 19, y - 19, 3, 4, "#c99700");
}
function drawPup(x, y, frame) {
  // Sprocket, a little clockwork pup waiting to be rescued.
  const hop = frame % 40 < 6 ? 1 : 0;
  y -= hop;
  rect(x - 6, y - 7, 11, 5, "#d9a441"); rect(x + 3, y - 11, 6, 6, "#d9a441"); rect(x + 7, y - 13, 2, 3, "#8c5a1c");
  rect(x + 7, y - 9, 1, 1, "#1b1b28"); rect(x + 9, y - 8, 1, 1, "#1b1b28");
  rect(x - 5, y - 2, 2, 2, "#8c5a1c"); rect(x + 2, y - 2, 2, 2, "#8c5a1c"); rect(x - 8, y - 9 + (frame % 20 < 10 ? 0 : 1), 2, 3, "#d9a441");
  rect(x - 2, y - 6, 3, 3, "#b9c4d2");
  if (frame % 60 < 30) { ctx.fillStyle = "#fff4e0"; ctx.font = "6px Arcade, monospace"; ctx.fillText("HELP!", x - 10, y - 16); }
}
function drawCog(c) {
  ctx.save();
  ctx.translate(Math.round(c.x), Math.round(c.y));
  ctx.rotate(c.spin);
  ctx.fillStyle = "#b07a3a";
  for (let i = 0; i < 8; i++) { ctx.rotate(Math.PI / 4); ctx.fillRect(-1, -6, 2, 2); }
  ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#e0b060"; ctx.fillRect(-3, -1, 6, 2); ctx.fillRect(-1, -3, 2, 6);
  ctx.fillStyle = "#3a2410"; ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}
function drawSpark(s, frame) {
  const f = (frame + s.x) % 8 < 4;
  rect(s.x - 4, s.y - 9, 8, 8, f ? "#3fb0ff" : "#7fd6ff");
  rect(s.x - 2, s.y - 7, 4, 4, "#fff6a0");
  rect(s.x - 5 + (f ? 0 : 9), s.y - 11, 1, 2, "#bfe9ff");
  rect(s.x - 3, s.y - 7, 1, 1, "#1b1b28"); rect(s.x + 2, s.y - 7, 1, 1, "#1b1b28");
}
function drawWrench(x, y, small = false) {
  const s = small ? 0.7 : 1;
  ctx.save(); ctx.translate(x, y); ctx.rotate(-0.6); ctx.scale(s, s);
  rect(-1, -2, 2, 10, "#c8d2de"); rect(-3, -6, 6, 4, "#c8d2de"); rect(-1, -6, 2, 2, "#0b1022"); rect(-1, 7, 2, 2, "#c4381f");
  ctx.restore();
}
function drawGirder(g, gi, game) {
  for (let x = Math.floor(g.x1); x <= g.x2; x++) {
    const y = Math.round(girderY(g, x));
    const gap = game.rivets.some(r => r.gone && r.g === gi && Math.abs(r.x - x) < 4);
    if (gap) continue;
    rect(x, y, 1, 1, "#ff8a6a"); rect(x, y + 1, 1, 4, "#d8452f"); rect(x, y + 5, 1, 1, "#7a1f14");
    const k = (x - g.x1) % 8;
    if (k === Math.floor((y % 4))) rect(x, y + 2, 1, 2, "#7a1f14");
    if (k === 0) rect(x, y + 1, 1, 4, "#a22f1e");
  }
}
function drawLadder(L, stage) {
  const top = girderY(stage.girders[L.hi], L.x), bottom = girderY(stage.girders[L.lo], L.x);
  rect(L.x - 4, top, 1, bottom - top, "#5fd3e6"); rect(L.x + 3, top, 1, bottom - top, "#5fd3e6");
  for (let y = top + 3; y < bottom; y += 4) rect(L.x - 4, y, 8, 1, "#3aa7bd");
}

const stars = Array.from({length: 40}, (_, i) => [(i * 53) % W, (i * 97) % 150 + 24, i % 3]);
function drawScene() {
  const {stage, player: p, frame} = game;
  ctx.fillStyle = "#0b1022"; ctx.fillRect(0, 0, W, H);
  for (const [x, y, k] of stars) if ((frame >> 4) % 4 !== k) rect(x, y, 1, 1, "#33407a");
  // distant city
  for (let x = 0; x < W; x += 16) { const h = 18 + ((x * 7) % 30); rect(x, H - 12 - h, 14, h, "#121a36"); if ((x / 16) % 2) rect(x + 4, H - h, 2, 2, "#3a4a80"); }
  stage.ladders.forEach(L => drawLadder(L, stage));
  stage.girders.forEach((g, gi) => drawGirder(g, gi, game));
  for (const r of game.rivets) if (!r.gone) {
    const y = girderY(stage.girders[r.g], r.x);
    rect(r.x - 3, y - 1, 6, 7, "#ffd23f"); rect(r.x - 1, y + 1, 2, 2, "#c99700");
  }
  if (stage.kind === "girders") {
    // the recycling furnace at the foot of the tower, where spent cogs end up
    const y = girderY(stage.girders[0], 10);
    rect(2, y - 14, 18, 14, "#4a5264"); rect(2, y - 14, 18, 2, "#7a8496"); rect(5, y - 9, 12, 5, frame % 10 < 5 ? "#ff8c2b" : "#ffd23f");
    // spare cogs stacked beside Big Bolt
    const by = girderY(stage.girders[stage.bolt.g], 6);
    for (let i = 0; i < 3; i++) drawCog({x: 6, y: by - 5 - i * 9, spin: 0});
  }
  for (const w of game.wrenches) if (!w.taken) drawWrench(w.x, girderY(stage.girders[w.g], w.x) - 22 + (frame % 40 < 20 ? 0 : 1));
  const pup = stage.girders[stage.pup.g];
  drawPup(stage.pup.x, girderY(pup, stage.pup.x), frame);
  const bolt = stage.girders[stage.bolt.g];
  const boltDrop = game.phase === "clear" && stage.kind === "rivets" ? Math.min(200, (170 - game.timer) * 2) : 0;
  drawBolt(stage.bolt.x, girderY(bolt, stage.bolt.x) + boltDrop, frame, game.phase === "dying");
  game.cogs.forEach(drawCog);
  game.sparks.forEach(s => drawSpark(s, frame));
  // the climber
  const dying = game.phase === "dying";
  if (!dying || game.timer > 40 || frame % 6 < 3) {
    const rows = p.climb ? JUNO.climb : !p.air && Math.floor(p.walk / 6) % 2 ? JUNO.walk : JUNO.stand;
    const flip = p.climb ? Math.floor(p.walk / 8) % 2 === 1 : p.face < 0;
    sprite(rows, p.x - 6, p.y - 16, flip);
    if (p.wrench) {
      const swing = Math.floor(frame / 6) % 2;
      drawWrench(p.x + p.face * (swing ? 9 : 6), p.y - (swing ? 10 : 18));
      if (p.wrench < 120 && frame % 8 < 4) rect(p.x - 6, p.y - 18, 12, 1, "#ff4040");
    }
  }
  drawHud();
}
function text(s, x, y, color = "#fff0cf", align = "left") {
  ctx.font = "8px Arcade, monospace"; ctx.textAlign = align; ctx.fillStyle = color; ctx.fillText(s, x, y); ctx.textAlign = "left";
}
function drawHud() {
  text(`${String(game.score).padStart(6, "0")}`, 4, 10, "#fff0cf");
  text(`HI ${String(Math.max(hiscore, game.score)).padStart(6, "0")}`, W / 2, 10, "#ff8a6a", "center");
  text(`L${game.level}`, W - 4, 10, "#5fd3e6", "right");
  rect(W - 54, 14, 50, 12, "#1d2747"); rect(W - 54, 14, 50, 1, "#5fd3e6");
  text(String(game.bonus).padStart(4, "0"), W - 29, 24, game.bonus <= 1000 ? "#ff4040" : "#ffd23f", "center");
  for (let i = 0; i < Math.min(game.lives - 1, 5); i++) { rect(4 + i * 9, 16, 6, 3, "#ffd23f"); rect(4 + i * 9, 19, 6, 4, "#ff8c2b"); }
  if (game.frame < 110 && game.phase === "play") {
    rect(0, 120, W, 22, "#000a");
    text(game.stage.name.toUpperCase(), W / 2, 135, "#ffd23f", "center");
  }
  if (game.phase === "clear") {
    rect(0, 112, W, 34, "#000b");
    text(game.stage.kind === "rivets" ? "BOLT TOPPLES!" : "SPROCKET SAVED!", W / 2, 126, "#ffd23f", "center");
    text("STAGE CLEAR", W / 2, 140, "#5fd3e6", "center");
  }
  if (game.phase === "over") { rect(0, 116, W, 22, "#000b"); text("GAME OVER", W / 2, 131, "#ff4040", "center"); }
}

// Fit the playfield to its space at the arcade's 7:8 shape.
const wrap = $("stageWrap");
new ResizeObserver(() => {
  const scale = Math.max(0.5, Math.min(wrap.clientWidth / W, wrap.clientHeight / H));
  screen.style.width = `${Math.floor(W * scale)}px`;
  screen.style.height = `${Math.floor(H * scale)}px`;
}).observe(wrap);

function present() {
  const dpr = Math.min(devicePixelRatio || 1, 3);
  const w = Math.round(screen.clientWidth * dpr), h = Math.round(screen.clientHeight * dpr);
  if (w && h && (screen.width !== w || screen.height !== h)) { screen.width = w; screen.height = h; }
  out.imageSmoothingEnabled = false;
  out.drawImage(buffer, 0, 0, screen.width, screen.height);
}

// ---------- loop ----------
function frame(now) {
  if (!paused && !ended) {
    lag = Math.min(lag + now - last, 250);
    while (lag >= 1000 / 60) {
      lag -= 1000 / 60;
      step(game, {left: held("left"), right: held("right"), up: held("up"), down: held("down"), jump: jumpPending});
      jumpPending = false;
      for (const e of game.events) sound(e);
      if (game.events.includes("clear")) music.jingle("clear");
      game.events.length = 0;
      if (game.phase === "over") { finish(); break; }
    }
  }
  last = now;
  drawScene();
  present();
  requestAnimationFrame(frame);
}

async function finish() {
  if (ended) return;
  ended = true;
  music.play(null);
  music.jingle("over");
  recordResult(ID, game.score);
  await new Promise(r => setTimeout(r, 1600));
  const id = await offerScore(ID, game.score);
  returnToMenu(ID, `GAME OVER · LEVEL ${game.level} · ${game.score.toLocaleString("en-GB")} POINTS`, id);
}

// ---------- input ----------
function clearInputs() { keys.clear(); pointers.clear(); jumpPending = false; document.querySelectorAll(".held").forEach(b => b.classList.remove("held")); }
function pause() {
  if (paused || ended || game.phase === "over") return;
  paused = true;
  clearInputs();
  music.play(null);
  showPause(ID, () => {
    paused = false;
    last = performance.now(); lag = 0;
    music.play("gear");
    screen.focus({preventScroll: true});
  }, async () => {
    ended = true;
    const id = await offerScore(ID, game.score);
    returnToMenu(ID, `LEVEL ${game.level} · ${game.score.toLocaleString("en-GB")} POINTS`, id);
  });
}
$("pause").onclick = pause;
guardBack(() => !paused && !ended, pause);
addEventListener("blur", clearInputs);
addEventListener("keydown", event => {
  if (paused || ended || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.code === "Escape" || event.code === "KeyP") { if (!event.repeat) pause(); return; }
  const action = keyMap[event.code];
  if (!action || (event.target instanceof HTMLButtonElement && event.code === "Space")) return;
  event.preventDefault();
  if (action === "jump" && !event.repeat) jumpPending = true;
  keys.add(event.code);
});
addEventListener("keyup", event => keys.delete(event.code));

// Touch: a thumb can slide across the pad without lifting, and Jump works with a second thumb.
function refreshHeld() {
  const active = new Set(pointers.values());
  document.querySelectorAll("[data-input]").forEach(b => b.classList.toggle("held", active.has(b.dataset.input)));
}
function track(event) {
  const target = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-input]");
  const before = pointers.get(event.pointerId);
  const action = target?.dataset.input;
  if (event.type === "pointerdown" && action === "jump") jumpPending = true;
  if (action === "jump" && before !== "jump" && event.type !== "pointerdown") return;
  // Keep following a thumb that slides through the gap between buttons.
  pointers.set(event.pointerId, action ?? null);
  refreshHeld();
}
const touch = $("touch");
// Touches stay implicitly captured by the first button, and moves still bubble here, so the
// button under the thumb is looked up on every move.
touch.addEventListener("pointerdown", event => { event.preventDefault(); track(event); });
touch.addEventListener("pointermove", event => { if (pointers.has(event.pointerId)) track(event); });
for (const type of ["pointerup", "pointercancel"]) {
  touch.addEventListener(type, event => { pointers.delete(event.pointerId); refreshHeld(); });
}
touch.addEventListener("contextmenu", event => event.preventDefault());

fetchBoard(ID).then(scores => { hiscore = scores?.[0]?.score ?? 0; });
music.play("gear");
screen.focus({preventScroll: true});
requestAnimationFrame(frame);

// Test & verification hook
window.__gear = { get game() { return game; }, get paused() { return paused; }, stages: STAGES };
