import { guardBack, offerScore, returnToMenu, showPause } from "../arcade.js";
import { recordResult } from "../play-points.js";
import { clearSavedGame, readSavedGame, saveGame } from "../saved-game.js";
import { persistPlayerRun, playerRunSnapshot, resumePlayerRun } from "../player-credit.js";
import { music } from "../music.js";
import { BAYS, COLORS, POINTS, STEP, boardOne, cells, cleared, generateLevel, hint, jammed, restoreLevel, snapshotLevel, tap } from "./rules.mjs";

const ID = "parkride";
const $ = id => document.getElementById(id);
const canvas = $("board"), ctx = canvas.getContext("2d");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

let level = 1, lives = 3, score = 0, bumps = 0, state, mode = "playing";
let layout, cursor = null, hinted = null, hintUntil = 0, lastBoard = 0, shake = new Map();
let flights = [], departures = [], hops = [], sparks = [], queueDots = [];
const arrival = new Map(); // bay index -> time the vehicle parks

// ---------- sound ----------
const tones = {exit:[420,720,.12,"triangle"], bump:[150,90,.16,"square"], board:[880,990,.05,"sine"],
  depart:[520,1040,.22,"triangle"], full:[260,200,.18,"square"], hint:[600,900,.14,"sine"]};
function sound(kind) {
  try {
    if (localStorage.getItem("ride-muted") === "1") return;
    const audio = music.ctx;
    if (!audio || audio.state !== "running") return;
    const [from, to, length, type] = tones[kind], now = audio.currentTime;
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, now);
    o.frequency.exponentialRampToValueAtTime(to, now + length);
    g.gain.setValueAtTime(.001, now);
    g.gain.linearRampToValueAtTime(kind === "board" ? .05 : .11, now + .01);
    g.gain.exponentialRampToValueAtTime(.001, now + length);
    o.connect(g).connect(audio.destination);
    o.start(now); o.stop(now + length + .02);
  } catch {}
}

// ---------- layout ----------
function measure() {
  const dpr = Math.min(devicePixelRatio || 1, 2.5);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const wide = w > h * 1.15, pad = Math.max(8, Math.min(w, h) * .025);
  let queue, bays, lot;
  if (wide) {
    const side = w * .42;
    queue = {x: pad, y: pad, w: side - pad * 1.5, h: h * .58 - pad};
    bays = {x: pad, y: h * .58 + pad * .5, w: side - pad * 1.5, h: h * .42 - pad * 1.5};
    lot = {x: side + pad * .5, y: pad, w: w - side - pad * 1.5, h: h - pad * 2};
  } else {
    queue = {x: pad, y: pad * .6, w: w - pad * 2, h: h * .25};
    bays = {x: pad, y: h * .25 + pad, w: w - pad * 2, h: h * .14};
    lot = {x: pad, y: h * .39 + pad * 1.6, w: w - pad * 2, h: h * .61 - pad * 2.6};
  }
  layout = {w, h, wide, queue, bays, lot};
  if (state) fitLot();
}
function fitLot() {
  const {lot} = layout, {cols, rows} = state.lot;
  const size = Math.min(lot.w / cols, lot.h / rows);
  layout.cell = size;
  layout.ox = lot.x + (lot.w - size * cols) / 2;
  layout.oy = lot.y + (lot.h - size * rows) / 2;
  const slot = Math.min(layout.bays.w / BAYS, layout.bays.h * .9);
  layout.slot = slot;
  layout.bx = layout.bays.x + (layout.bays.w - slot * BAYS) / 2;
  layout.by = layout.bays.y + (layout.bays.h - slot) / 2;
  const q = layout.queue, perRow = 14;
  layout.r = Math.min(q.w / perRow / 2.2, q.h / 5 / 2.2);
  layout.perRow = Math.max(6, Math.floor(q.w / (layout.r * 2.2)));
  layout.qRows = Math.max(2, Math.floor(q.h / (layout.r * 2.2)));
}
new ResizeObserver(() => { measure(); draw(); }).observe(canvas);

const baySize = v => layout.slot * .9 / (v.len - .2);
const bayCenter = i => ({x: layout.bx + layout.slot * (i + .5), y: layout.by + layout.slot / 2});
function queueSpot(i) {
  // A winding line: the front waits at the bottom-left, nearest the bays.
  const {queue: q, r, perRow} = layout, step = r * 2.2;
  const row = Math.floor(i / perRow), col = i % perRow;
  const x = q.x + (q.w - step * perRow) / 2 + step * (row % 2 ? perRow - 1 - col : col) + step / 2;
  return {x, y: q.y + q.h - step * (row + .5)};
}
function vehicleRect(v) {
  const [first] = cells(v), {cell, ox, oy} = layout;
  const horizontal = v.dir === "left" || v.dir === "right";
  return {x: ox + first[0] * cell, y: oy + first[1] * cell,
    w: cell * (horizontal ? v.len : 1), h: cell * (horizontal ? 1 : v.len)};
}

// ---------- drawing ----------
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h);
}
const angle = {up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2};
/** Draws a vehicle centred on (cx, cy), facing `dir`, `size` is one grid cell. */
function drawVehicle(v, cx, cy, size, dir = v.dir, {alpha = 1, glow = false, riders = null} = {}) {
  const color = COLORS[v.color], w = size * .78, h = size * (v.len - .2);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  ctx.rotate(angle[dir]);
  if (glow) { ctx.shadowColor = "#fff6a0"; ctx.shadowBlur = size * .45; }
  ctx.fillStyle = "#00000040";
  roundRect(-w / 2 + size * .05, -h / 2 + size * .08, w, h, size * .2); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = color.dark;
  roundRect(-w / 2, -h / 2, w, h, size * .2); ctx.fill();
  ctx.fillStyle = color.fill;
  roundRect(-w / 2 + size * .05, -h / 2 + size * .04, w - size * .1, h - size * .12, size * .17); ctx.fill();
  // wheels
  ctx.fillStyle = "#1c2230";
  for (const y of v.len === 3 ? [-h * .32, h * .32] : [-h * .27, h * .27]) {
    ctx.fillRect(-w / 2 - size * .05, y - size * .09, size * .08, size * .18);
    ctx.fillRect(w / 2 - size * .03, y - size * .09, size * .08, size * .18);
  }
  // windscreen at the front, plus side windows on buses
  ctx.fillStyle = "#cdeeff";
  roundRect(-w * .36, -h / 2 + size * .12, w * .72, size * .2, size * .06); ctx.fill();
  if (v.len === 3) for (let i = 0; i < 3; i++) {
    roundRect(-w * .38, -h / 2 + size * (.55 + i * .55), w * .18, size * .32, size * .04); ctx.fill();
    roundRect(w * .2, -h / 2 + size * (.55 + i * .55), w * .18, size * .32, size * .04); ctx.fill();
  }
  // arrow on the roof
  if (riders === null) {
    const s = size * .2, y = v.len === 3 ? size * .05 : size * .12;
    ctx.fillStyle = "#ffffff"; ctx.strokeStyle = color.dark; ctx.lineWidth = Math.max(1, size * .03);
    ctx.beginPath();
    ctx.moveTo(0, y - s * 1.5); ctx.lineTo(s * 1.1, y - s * .2); ctx.lineTo(s * .4, y - s * .2);
    ctx.lineTo(s * .4, y + s * 1.2); ctx.lineTo(-s * .4, y + s * 1.2); ctx.lineTo(-s * .4, y - s * .2);
    ctx.lineTo(-s * 1.1, y - s * .2); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else {
    // seats: filled seats show which riders are aboard
    const seats = v.len === 3 ? 6 : 4, rowsOf = seats / 2;
    for (let i = 0; i < seats; i++) {
      const sx = (i % 2 ? 1 : -1) * w * .17;
      const sy = -h / 2 + size * .55 + Math.floor(i / 2) * (h - size * .85) / (rowsOf - 1);
      ctx.beginPath(); ctx.arc(sx, sy, size * .1, 0, Math.PI * 2);
      ctx.fillStyle = i < riders ? "#fffaf0" : color.dark; ctx.fill();
    }
  }
  ctx.restore();
}
function drawCritter(x, y, r, color, bob = 0) {
  const c = COLORS[color];
  y -= bob;
  ctx.fillStyle = c.dark;
  ctx.beginPath();
  ctx.moveTo(x - r * .85, y - r * .35); ctx.lineTo(x - r * .55, y - r * 1.15); ctx.lineTo(x - r * .1, y - r * .7);
  ctx.moveTo(x + r * .85, y - r * .35); ctx.lineTo(x + r * .55, y - r * 1.15); ctx.lineTo(x + r * .1, y - r * .7);
  ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = c.dark; ctx.fill();
  ctx.beginPath(); ctx.arc(x - r * .08, y - r * .08, r * .86, 0, Math.PI * 2); ctx.fillStyle = c.fill; ctx.fill();
  if (r < 3) return;
  ctx.fillStyle = "#1b1b28";
  ctx.beginPath(); ctx.arc(x - r * .32, y - r * .12, r * .14, 0, Math.PI * 2); ctx.arc(x + r * .28, y - r * .12, r * .14, 0, Math.PI * 2); ctx.fill();
}

function drawScene(now) {
  const {w, h, queue: q, lot} = layout, {cell, ox, oy} = layout, {cols, rows} = state.lot;
  // plaza and road
  ctx.fillStyle = "#dfe7ef"; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#c9d5e2";
  for (let x = 0; x < w; x += 28) for (let y = 0; y < h; y += 28) if ((x + y) / 28 % 2 === 0) ctx.fillRect(x, y, 28, 28);
  ctx.fillStyle = "#f4f8fb"; roundRect(q.x - 4, q.y - 4, q.w + 8, q.h + 8, 14); ctx.fill();
  ctx.fillStyle = "#4b5563"; roundRect(layout.bays.x - 4, layout.bays.y - 4, layout.bays.w + 8, layout.bays.h + 8, 14); ctx.fill();
  ctx.fillStyle = "#59636f"; roundRect(lot.x - 6, lot.y - 6, lot.w + 12, lot.h + 12, 16); ctx.fill();
  ctx.fillStyle = "#626d7a"; roundRect(ox - 4, oy - 4, cell * cols + 8, cell * rows + 8, 10); ctx.fill();
  ctx.strokeStyle = "#ffffff22"; ctx.lineWidth = 1;
  for (let x = 1; x < cols; x++) { ctx.beginPath(); ctx.moveTo(ox + x * cell, oy); ctx.lineTo(ox + x * cell, oy + rows * cell); ctx.stroke(); }
  for (let y = 1; y < rows; y++) { ctx.beginPath(); ctx.moveTo(ox, oy + y * cell); ctx.lineTo(ox + cols * cell, oy + y * cell); ctx.stroke(); }

  // bays
  const {slot, bx, by} = layout;
  for (let i = 0; i < BAYS; i++) {
    ctx.setLineDash([slot * .08, slot * .06]); ctx.strokeStyle = "#f1f5f9"; ctx.lineWidth = Math.max(1.5, slot * .03);
    roundRect(bx + i * slot + slot * .1, by + slot * .06, slot * .8, slot * .88, slot * .12); ctx.stroke();
    ctx.setLineDash([]);
  }
  state.bays.forEach((v, i) => {
    if (!v || (arrival.get(i) ?? 0) > now) return;
    const c = bayCenter(i), size = baySize(v);
    drawVehicle(v, c.x, c.y, size, "up", {riders: v.riders});
  });

  // vehicles still in the lot
  for (const v of state.lot.vehicles) {
    const r = vehicleRect(v), wobble = shake.get(v.id);
    let dx = 0, dy = 0;
    if (wobble && wobble.until > now) {
      const t = 1 - (wobble.until - now) / wobble.length, [sx, sy] = STEP[v.dir];
      const reach = wobble.reach * Math.sin(Math.PI * Math.min(1, t * 1.15));
      if (wobble.mover) { dx = sx * reach * cell; dy = sy * reach * cell; }
      else { dx = Math.sin(t * 40) * cell * .05 * (1 - t); }
    }
    drawVehicle(v, r.x + r.w / 2 + dx, r.y + r.h / 2 + dy, cell, v.dir,
      {glow: v.id === hinted && hintUntil > now});
    if (cursor === v.id && document.activeElement === canvas) {
      ctx.strokeStyle = "#fff36b"; ctx.lineWidth = 3; roundRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4, cell * .18); ctx.stroke();
    }
  }

  // vehicles driving from the lot to a bay
  flights = flights.filter(f => now < f.end);
  for (const f of flights) {
    const t = Math.min(1, (now - f.start) / (f.end - f.start));
    let x, y, dir = f.v.dir, size = cell;
    if (t < f.split) {
      const k = t / f.split;
      x = f.from.x + (f.edge.x - f.from.x) * k; y = f.from.y + (f.edge.y - f.from.y) * k;
    } else {
      const k = (t - f.split) / (1 - f.split), ease = k * k * (3 - 2 * k);
      x = f.edge.x + (f.to.x - f.edge.x) * ease; y = f.edge.y + (f.to.y - f.edge.y) * ease - Math.sin(Math.PI * ease) * cell * .6;
      size = cell + (f.size - cell) * ease;
      dir = ease > .5 ? "up" : f.v.dir;
    }
    drawVehicle(f.v, x, y, size, dir);
  }

  // full vehicles pulling away
  departures = departures.filter(d => now < d.end);
  for (const d of departures) {
    const t = (now - d.start) / (d.end - d.start);
    drawVehicle(d.v, d.x, d.y - t * t * layout.h * .35, d.size, "up", {riders: d.v.capacity, alpha: 1 - t});
  }

  // passengers
  const shown = Math.min(state.queue.length, layout.perRow * layout.qRows);
  while (queueDots.length < shown) queueDots.push(null);
  queueDots.length = shown;
  for (let i = shown - 1; i >= 0; i--) {
    const target = queueSpot(i);
    const dot = queueDots[i] ?? (queueDots[i] = {...target});
    const ease = reduceMotion ? 1 : .25;
    dot.x += (target.x - dot.x) * ease; dot.y += (target.y - dot.y) * ease;
    const bob = i < 3 && !reduceMotion ? Math.abs(Math.sin(now / 160 + i)) * layout.r * .25 : 0;
    drawCritter(dot.x, dot.y, layout.r, state.queue[i], bob);
  }
  if (state.queue.length > shown) {
    ctx.fillStyle = "#334155"; ctx.font = `700 ${Math.max(11, layout.r * 1.2)}px system-ui`;
    ctx.textAlign = "right"; ctx.fillText(`+${state.queue.length - shown}`, q.x + q.w - 4, q.y + layout.r * 1.6);
  }
  hops = hops.filter(p => now < p.end);
  for (const p of hops) {
    const t = (now - p.start) / (p.end - p.start);
    drawCritter(p.from.x + (p.to.x - p.from.x) * t, p.from.y + (p.to.y - p.from.y) * t - Math.sin(Math.PI * t) * layout.r * 3,
      layout.r * (1 - t * .5), p.color);
  }
  sparks = sparks.filter(s => now < s.end);
  for (const s of sparks) {
    const t = (now - s.start) / (s.end - s.start);
    ctx.globalAlpha = 1 - t; ctx.fillStyle = s.color;
    ctx.beginPath(); ctx.arc(s.x + s.vx * t, s.y + s.vy * t + 40 * t * t, 3 * (1 - t) + 1, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
}
function draw(now = performance.now()) {
  if (!layout || !state) return;
  ctx.clearRect(0, 0, layout.w, layout.h);
  drawScene(now);
}

// ---------- game flow ----------
function hud(message) {
  $("level").textContent = level;
  $("lives").textContent = "♥".repeat(lives) + "♡".repeat(Math.max(0, 3 - lives));
  $("lives").setAttribute("aria-label", `${lives} ${lives === 1 ? "life" : "lives"}`);
  $("score").textContent = score.toLocaleString("en-GB");
  if (message !== undefined) $("status").textContent = message;
}
// ---------- saved run ----------
// The run saves after moves and between levels, so closing the app keeps your place.
let dirty = false, lastSave = 0;
function save({board = true, nextLevel = level} = {}) {
  if (mode === "over" || !state) return;
  saveGame(ID, {level: nextLevel, lives, score, bumps, board: board ? snapshotLevel(state) : null, playerRun: playerRunSnapshot()});
  dirty = false; lastSave = performance.now();
}
persistPlayerRun(() => save({board: mode === "playing" || mode === "paused"}));
function resume(saved) {
  if (!saved) return false;
  resumePlayerRun(saved.playerRun);
  level = saved.level; lives = saved.lives; score = saved.score;
  const restored = saved.board ? restoreLevel(level, saved.board) : null;
  if (restored) {
    setLevel(restored);
    bumps = Number.isSafeInteger(saved.bumps) && saved.bumps >= 0 ? saved.bumps : 0;
    hud(`Welcome back · level ${level}`);
  } else startLevel();
  return true;
}

function startLevel(seed = Date.now()) {
  setLevel(generateLevel(level, seed));
  hud(`Level ${level} · ${state.queue.length} passengers waiting`);
  save();
}
function setLevel(next) {
  state = next;
  bumps = 0; hinted = null; cursor = state.lot.vehicles[0]?.id ?? null;
  flights = []; departures = []; hops = []; queueDots = []; arrival.clear(); shake.clear();
  mode = "playing";
  if (layout) fitLot();
}

function press(id) {
  if (mode !== "playing") return;
  const v = state.lot.vehicles.find(item => item.id === id);
  if (!v) return;
  const now = performance.now();
  const from = vehicleRect(v);
  const result = tap(state, id);
  if (result.type === "blocked") {
    bumps++;
    score = Math.max(0, score - POINTS.bump);
    shake.set(id, {until: now + 360, length: 360, mover: true, reach: Math.max(.25, result.distance - .75)});
    shake.set(result.id, {until: now + 420, length: 420, mover: false, reach: 0});
    sound("bump");
    hud(`Blocked! −${POINTS.bump}`);
    navigator.vibrate?.(30);
    return;
  }
  if (result.type === "full") { sound("full"); hud("All bays are full. Wait for a vehicle to fill up."); return; }
  if (result.type !== "exit") return;
  sound("exit");
  if (hinted === id) hinted = null;
  // Drive straight out to the edge of the lot, then round to the bay.
  const [sx, sy] = STEP[v.dir], {lot, cell} = layout;
  const center = {x: from.x + from.w / 2, y: from.y + from.h / 2};
  const edge = {...center};
  if (sx > 0) edge.x = lot.x + lot.w + cell; if (sx < 0) edge.x = lot.x - cell;
  if (sy > 0) edge.y = lot.y + lot.h + cell * .4; if (sy < 0) edge.y = lot.y - cell * .2;
  const travel = reduceMotion ? 120 : 520, drive = reduceMotion ? 0 : Math.min(320, Math.hypot(edge.x - center.x, edge.y - center.y) * 1.2);
  const size = baySize(v);
  flights.push({v, from: center, edge, to: bayCenter(result.bay), size, start: now, end: now + drive + travel, split: drive / (drive + travel)});
  arrival.set(result.bay, now + drive + travel);
  dirty = true;
  if (cursor === id) cursor = nearest(center.x, center.y);
}

function tick(now) {
  if (mode === "playing" && now - lastBoard > (reduceMotion ? 40 : 85)) {
    lastBoard = now;
    const ready = state.bays.map((v, i) => v && (arrival.get(i) ?? 0) <= now);
    const front = queueDots[0] ? {...queueDots[0]} : queueSpot(0);
    const saved = state.bays.map((v, i) => ready[i] ? v : null);
    // Only parked vehicles can take passengers.
    const parked = {...state, bays: saved};
    const result = boardOne(parked);
    if (result) {
      state.queue = parked.queue;
      if (result.full) state.bays[result.bay] = null;
      queueDots.shift();
      score += POINTS.board;
      const to = bayCenter(result.bay);
      hops.push({from: front, to, color: result.color, start: now, end: now + (reduceMotion ? 60 : 200)});
      sound("board");
      if (result.full) {
        score += POINTS.depart;
        const size = baySize(result.vehicle);
        departures.push({v: result.vehicle, x: to.x, y: to.y, size, start: now + 150, end: now + 800});
        for (let i = 0; i < 14; i++) {
          const a = Math.random() * Math.PI * 2, s = 30 + Math.random() * 50;
          sparks.push({x: to.x, y: to.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30,
            color: i % 2 ? COLORS[result.color].fill : "#fff3a0", start: now, end: now + 700});
        }
        sound("depart");
      }
      hud();
      dirty = true;
    } else if (!flights.length && !hops.length) {
      if (dirty && now - lastSave > 700) save();
      if (cleared(state)) levelCleared();
      else if (jammed(state)) jam();
    }
  }
  draw(now);
  requestAnimationFrame(tick);
}

function levelCleared() {
  mode = "between";
  const bonus = POINTS.level * level, clean = bumps === 0 ? 100 * level : 0;
  score += bonus + clean;
  hud(`Level ${level} cleared!`);
  music.jingle("clear");
  $("levelTitle").textContent = `Level ${level} cleared!`;
  $("levelText").textContent = `Level bonus +${bonus.toLocaleString("en-GB")}${clean ? ` · No bumps +${clean.toLocaleString("en-GB")}` : ""}`;
  $("levelNext").textContent = "Next level";
  $("levelDialog").returnValue = "";
  $("levelDialog").dataset.next = "level";
  save({board: false, nextLevel: level + 1});
  $("levelDialog").showModal();
}
function jam() {
  mode = "between";
  lives--;
  hud("Jammed!");
  navigator.vibrate?.([40, 60, 40]);
  if (!lives) { gameOver(); return; }
  save({board: false});
  music.jingle("over");
  $("levelTitle").textContent = "Gridlock!";
  $("levelText").textContent = `Every bay is full and nobody at the front can board. ${lives} ${lives === 1 ? "life" : "lives"} left. Try level ${level} again with a new layout.`;
  $("levelNext").textContent = "Try again";
  $("levelDialog").dataset.next = "retry";
  $("levelDialog").showModal();
}
$("levelDialog").addEventListener("cancel", event => event.preventDefault());
$("levelDialog").onclose = () => {
  if (mode !== "between") return;
  if ($("levelDialog").dataset.next === "level") level++;
  startLevel();
  canvas.focus({preventScroll: true});
};
async function gameOver() {
  mode = "over";
  music.play(null);
  music.jingle("over");
  recordResult(ID, score);
  const id = await offerScore(ID, score);
  clearSavedGame(ID);
  returnToMenu(ID, `GRIDLOCK ON LEVEL ${level} · ${score.toLocaleString("en-GB")} POINTS`, id);
}

$("hint").onclick = () => {
  if (mode !== "playing") return;
  const v = hint(state);
  if (!v) return;
  hinted = v.id; hintUntil = performance.now() + 2600; cursor = v.id;
  score = Math.max(0, score - POINTS.hint);
  sound("hint");
  hud(`Try the glowing ${COLORS[v.color].name.toLowerCase()} ${v.len === 3 ? "bus" : "car"} · −${POINTS.hint}`);
};

// ---------- input ----------
function vehicleAt(px, py) {
  const pad = layout.cell * .12;
  return state.lot.vehicles.find(v => {
    const r = vehicleRect(v);
    return px >= r.x - pad && px <= r.x + r.w + pad && py >= r.y - pad && py <= r.y + r.h + pad;
  });
}
canvas.addEventListener("pointerdown", event => {
  if (mode !== "playing") return;
  const box = canvas.getBoundingClientRect();
  const v = vehicleAt(event.clientX - box.left, event.clientY - box.top);
  if (v) { cursor = v.id; press(v.id); }
});
function nearest(x, y, dir) {
  let best = null, bestScore = Infinity;
  for (const v of state.lot.vehicles) {
    if (v.id === cursor) continue;
    const r = vehicleRect(v), dx = r.x + r.w / 2 - x, dy = r.y + r.h / 2 - y;
    if (dir === "left" && dx >= -2 || dir === "right" && dx <= 2 || dir === "up" && dy >= -2 || dir === "down" && dy <= 2) continue;
    const along = dir === "left" || dir === "right" ? Math.abs(dx) : Math.abs(dy);
    const across = dir ? (dir === "left" || dir === "right" ? Math.abs(dy) : Math.abs(dx)) : 0;
    const d = dir ? along + across * 2.5 : Math.hypot(dx, dy);
    if (d < bestScore) { bestScore = d; best = v.id; }
  }
  return best;
}
const keyDirs = {ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right"};
addEventListener("keydown", event => {
  if (mode !== "playing" || event.repeat || document.querySelector("dialog[open], #arcade.show")) return;
  const key = event.key;
  if (key === "Escape" || key.toLowerCase() === "p") { pause(); return; }
  if (key.toLowerCase() === "h") { $("hint").click(); return; }
  if (document.activeElement !== canvas) return;
  if (keyDirs[key]) {
    event.preventDefault();
    const current = state.lot.vehicles.find(v => v.id === cursor);
    if (!current) { cursor = state.lot.vehicles[0]?.id ?? null; return; }
    const r = vehicleRect(current);
    cursor = nearest(r.x + r.w / 2, r.y + r.h / 2, keyDirs[key]) ?? cursor;
  } else if ((key === "Enter" || key === " ") && cursor !== null) {
    event.preventDefault();
    press(cursor);
  }
});

function pause() {
  if (mode !== "playing") return;
  mode = "paused";
  save();
  music.play(null);
  // Main Menu keeps the saved run; choose Resume Level on the leaderboard to carry on.
  showPause(ID, () => {
    mode = "playing";
    music.play("ride");
    canvas.focus({preventScroll: true});
  });
}
$("pause").onclick = pause;
guardBack(() => mode === "playing", pause);

addEventListener("pagehide", () => { if (mode === "playing" || mode === "paused") save(); });
document.addEventListener("visibilitychange", () => { if (document.hidden && (mode === "playing" || mode === "paused")) save(); });

measure();
const fresh = location.hash === "#new";
if (fresh) { clearSavedGame(ID); history.replaceState(null, "", location.pathname + location.search); }
if (fresh || !resume(readSavedGame(ID))) startLevel();
music.play("ride");
requestAnimationFrame(tick);
