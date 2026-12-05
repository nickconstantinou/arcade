import { offerScore, guardBack, returnToMenu, showPause } from "../arcade.js";
import { recordResult } from "../play-points.js";
import { clearSavedGame, readSavedGame, saveGame } from "../saved-game.js";
import { persistPlayerRun, playerRunSnapshot, resumePlayerRun } from "../player-credit.js";
import { music } from "../music.js";

const ID = "hiddenatlas";
const MISS_COST = 10;
const $ = id => document.getElementById(id);
const canvas = $("picture"), ctx = canvas.getContext("2d");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const sprites = [
  ["Brass key", 120, "key"], ["Teacup", 60, "teacup"], ["Butterfly", 90, "butterfly"],
  ["Pear", 45, "pear"], ["Pocket watch", 140, "watch"], ["Red envelope", 50, "envelope"],
  ["Feather", 105, "feather"], ["Scallop shell", 70, "scallop"], ["Lantern", 80, "lantern"],
  ["Violin", 155, "violin"], ["Ink bottle", 95, "ink"], ["Crescent", 130, "crescent"],
  ["Jade ring", 180, "ring"], ["Sewing scissors", 115, "scissors"],
].map(([name, points, file]) => {
  const image = new Image();
  image.src = `./objects/${file}.webp`;
  return {name, points, image};
});

// Scene coordinates are percentages. Size is a fraction of the illustration's width.
const levels = [
  {name:"The Glasshouse", file:"glasshouse", size:.038, items:[
    [0,23,66,-24], [1,80,60,8], [2,79,32,19], [3,34,77,7], [5,21,60,-16], [6,89,71,-22],
  ]},
  {name:"Harbour Market", file:"harbour", size:.030, items:[
    [7,84,80,12], [8,23,47,4], [0,52,66,-38], [9,37,72,35], [4,73,53,-12],
    [5,20,78,9], [12,57,87,21], [3,91,54,-17], [13,12,61,34],
  ]},
  {name:"Moonlit Observatory", file:"observatory", size:.024, items:[
    [11,74,31,12], [10,23,71,-9], [0,11,47,38], [4,47,60,13], [6,63,79,-29], [7,36,86,13],
    [9,15,83,38], [12,82,69,-19], [13,92,49,-44], [2,36,39,-17], [8,51,89,9], [1,80,84,14],
  ]},
  {name:"The Clockmaker's Study", file:"clockmaker", size:.022, items:[
    [0,14,80,-20], [1,31,62,10], [2,80,16,-12], [3,66,24,8], [4,33,27,15], [5,67,84,-25],
    [6,58,57,30], [9,47,53,-15], [10,25,52,0], [11,57,8,20], [12,85,66,0], [13,34,85,40],
  ]},
  {name:"Winter Toy Shop", file:"toyshop", size:.020, items:[
    [0,40,93,25], [1,17,40,0], [2,64,33,-10], [3,50,41,5], [4,88,52,12], [5,40,74,-15], [6,7,57,40],
    [7,80,70,0], [8,30,10,0], [10,29,52,0], [11,56,9,25], [12,68,92,0], [13,13,79,-30],
  ]},
  {name:"Smugglers' Grotto", file:"grotto", size:.019, items:[
    [0,47,93,10], [1,44,22,0], [2,8,40,15], [3,69,26,0], [4,20,66,-20], [5,12,24,-10], [6,93,22,30],
    [9,85,40,-30], [8,62,10,0], [10,72,77,0], [11,25,9,20], [12,93,86,0], [13,36,83,-35], [7,30,77,10],
  ]},
];
const pictures = levels.map(({file}) => {
  const image = new Image();
  image.src = `./${file}.webp`;
  return image;
});
const pointers = new Map();
let level = 0, points = 0, items = [], picture, state = "loading", startTime = 0, elapsed = 0;
let width = 0, height = 0, sceneWidth = 0, sceneHeight = 0, fit = 1, scale = 1, x = 0, y = 0;
let frame = 0, tap = null, previousTap = null, settlement, sound, noticeTimer;

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
function constrain() {
  const dx = width - sceneWidth * scale, dy = height - sceneHeight * scale;
  x = dx >= 0 ? dx / 2 : clamp(x, dx, 0);
  y = dy >= 0 ? dy / 2 : clamp(y, dy, 0);
}

function paint() {
  frame = 0;
  ctx.clearRect(0, 0, width, height);
  if (!sceneWidth) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.drawImage(picture, 0, 0, sceneWidth, sceneHeight);
  const now = performance.now();
  let animating = false;
  for (const item of items) {
    const progress = item.found ? Math.min(1, (now - item.found) / 460) : 0;
    if (progress === 1 || (item.found && reducedMotion.matches)) continue;
    ctx.save();
    ctx.translate(item.x, item.y - 18 * progress / scale);
    ctx.rotate((item.angle + 35 * progress) * Math.PI / 180);
    ctx.globalAlpha = 1 - progress;
    const size = item.size * (1 + Math.sin(Math.PI * progress) * .38 - .65 * progress);
    ctx.drawImage(item.sceneImage, -size / 2, -size / 2, size, size);
    ctx.restore();
    animating ||= !!item.found;
  }
  ctx.restore();
  if (animating) redraw();
}

function redraw() {
  if (!frame) frame = requestAnimationFrame(paint);
}

function resize(reset = false) {
  const relative = scale / fit;
  const centerX = (width / 2 - x) / scale, centerY = (height / 2 - y) / scale;
  width = canvas.clientWidth;
  height = canvas.clientHeight;
  const dpr = Math.min(3, devicePixelRatio, Math.sqrt(4_000_000 / Math.max(1, width * height)));
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingQuality = "high";
  if (!sceneWidth) return;
  fit = Math.min(width / sceneWidth, height / sceneHeight);
  const fill = Math.max(width / sceneWidth, height / sceneHeight);
  scale = reset ? Math.min(fit * 8, fill) : fit * relative;
  x = width / 2 - (reset ? sceneWidth / 2 : centerX) * scale;
  y = height / 2 - (reset ? sceneHeight / 2 : centerY) * scale;
  changedView();
}

function changedView() {
  previousTap = null;
  constrain();
  $("out").disabled = scale <= fit * 1.001;
  $("in").disabled = scale >= fit * 8 * .999;
  redraw();
}

function zoom(factor, px = width / 2, py = height / 2, targetX = px, targetY = py) {
  const next = clamp(scale * factor, fit, fit * 8);
  x = targetX - (px - x) * next / scale;
  y = targetY - (py - y) * next / scale;
  scale = next;
  changedView();
}

// ---------- saved run ----------
// Progress saves after every guess, on pause, between scenes and when the app is hidden,
// so the atlas can be closed and resumed from the leaderboard.
let restore = null, banked = false;
const sceneTime = () => elapsed + (state === "playing" ? performance.now() - startTime : 0);
function save(extra = {}) {
  if (state === "done" || state === "loading") return;
  // Once a scene's bonus is banked, a resumed run starts the next scene or offers the final score.
  if (banked) extra = level === levels.length - 1 ? {finished: true, found: [], elapsed: 0} : {scene: level + 2, found: [], elapsed: 0};
  saveGame(ID, {scene: level + 1, points, elapsed: Math.round(sceneTime()),
    found: items.flatMap((item, index) => item.found ? [index] : []), playerRun: playerRunSnapshot(), ...extra});
}
persistPlayerRun(() => save());
function applyRestore() {
  if (!restore) return;
  const {found, time} = restore;
  restore = null;
  for (const index of found) {
    const item = items[index];
    item.found = 1;
    item.token.classList.add("found");
    item.token.setAttribute("aria-label", `${item.name}, found`);
  }
  elapsed = time;
  updateScore();
}

function updateScore() {
  $("score").textContent = points.toLocaleString("en-GB");
  $("count").textContent = `${items.filter(item => item.found).length} / ${items.length} found`;
}

function blendWithScene(item) {
  const layer = document.createElement("canvas");
  layer.width = layer.height = 256;
  const brush = layer.getContext("2d");
  brush.imageSmoothingQuality = "high";
  const ratio = 246 / Math.max(item.image.naturalWidth, item.image.naturalHeight);
  const w = item.image.naturalWidth * ratio, h = item.image.naturalHeight * ratio;
  brush.drawImage(item.image, (256 - w) / 2, (256 - h) / 2, w, h);
  // Carry the illustration’s local textures and colour into opaque object silhouettes.
  brush.globalCompositeOperation = "source-atop";
  brush.globalAlpha = .14 + level * .045;
  const patch = item.size * .72;
  brush.translate(128, 128);
  brush.rotate(-item.angle * Math.PI / 180);
  brush.drawImage(picture, item.x - patch, item.y - patch, patch * 2, patch * 2, -182, -182, 364, 364);
  return layer;
}

async function openLevel() {
  const data = levels[level];
  state = "loading";
  banked = false;
  $("chapterEnd").hidden = true;
  for (const id of ["fit", "in", "out"]) $(id).disabled = true;
  $("chapter").textContent = `Scene ${level + 1} of ${levels.length}`;
  $("place").textContent = data.name;
  clearTimeout(noticeTimer);
  $("notice").textContent = "Opening the atlas…";
  const image = pictures[level];
  try {
    await Promise.all([image.decode(), ...data.items.map(([id]) => sprites[id].image.decode())]);
  } catch {
    $("notice").textContent = "The illustration could not load.";
    $("pause").disabled = false;
    return;
  }
  picture = image;
  sceneWidth = picture.naturalWidth;
  sceneHeight = picture.naturalHeight;
  items = data.items.map(([id, px, py, angle], index) => ({
    ...sprites[id], x: px / 100 * sceneWidth, y: py / 100 * sceneHeight,
    angle, size: data.size * sceneWidth * (1 - (index % 3) * .055), found: 0,
  }));
  $("objects").replaceChildren(...items.map(item => {
    item.sceneImage = blendWithScene(item);
    const token = document.createElement("li");
    token.className = "token";
    const label = document.createElement("span");
    label.textContent = item.name;
    const value = document.createElement("strong");
    value.textContent = `+${item.points}`;
    label.append(value);
    const icon = item.image.cloneNode();
    icon.alt = "";
    token.append(icon, label);
    item.token = token;
    return token;
  }));
  $("objects").scrollLeft = 0;
  $("notice").textContent = "";
  $("fit").disabled = false;
  cursor = null;
  updateScore();
  resize(true);
  elapsed = 0;
  applyRestore();
  startTime = performance.now();
  state = "playing";
  music.play("atlas");
  redraw();
  if (items.every(item => item.found)) {
    // Closed just as the scene was finished: award it now.
    state = "clearing";
    completeLevel();
  } else save();
}

function chime() {
  if (localStorage.getItem("atlas-muted") === "1") return;
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  sound ||= new Audio();
  if (sound.state === "suspended") sound.resume().catch(() => {});
  [660, 880, 1175].forEach((frequency, index) => {
    const at = sound.currentTime + index * .047;
    const note = sound.createOscillator(), envelope = sound.createGain();
    note.frequency.value = frequency;
    envelope.gain.setValueAtTime(.001, at);
    envelope.gain.exponentialRampToValueAtTime(.07, at + .015);
    envelope.gain.exponentialRampToValueAtTime(.001, at + .24);
    note.connect(envelope).connect(sound.destination);
    note.start(at);
    note.stop(at + .25);
  });
}

function celebrate(item) {
  const px = x + item.x * scale, py = y + item.y * scale;
  const effect = (className, label = "") => {
    const element = document.createElement("span");
    element.className = className;
    element.textContent = label;
    element.style.left = `${px}px`;
    element.style.top = `${py}px`;
    $("effects").append(element);
    setTimeout(() => element.remove(), 1050);
    return element;
  };
  effect("ring");
  for (let i = 0; i < 14; i++) {
    const star = effect("spark");
    const angle = Math.PI * 2 * i / 14;
    const radius = 28 + Math.random() * 32;
    star.style.setProperty("--dx", `${Math.cos(angle) * radius}px`);
    star.style.setProperty("--dy", `${Math.sin(angle) * radius}px`);
    star.style.setProperty("--size", `${6 + Math.random() * 10}px`);
    star.style.setProperty("--color", ["#ffde80", "#fff4d6", "#a6e9d1"][i % 3]);
  }
  effect("reward", `+${item.points}`);
}

function collect(px, py) {
  let target, best = Infinity;
  for (const item of items) {
    if (item.found) continue;
    const distance = Math.hypot(px - x - item.x * scale, py - y - item.y * scale);
    if (distance <= Math.max(9, item.size * scale * .56) && distance < best) {
      target = item;
      best = distance;
    }
  }
  if (!target) {
    points -= MISS_COST;
    updateScore();
    clearTimeout(noticeTimer);
    $("notice").textContent = `Incorrect guess · −${MISS_COST} points`;
    noticeTimer = setTimeout(() => { $("notice").textContent = ""; }, 1500);
    save();
    return;
  }
  clearTimeout(noticeTimer);
  $("notice").textContent = "";
  target.found = performance.now();
  settlement = target.found;
  target.token.classList.add("found");
  target.token.setAttribute("aria-label", `${target.name}, found`);
  points += target.points;
  updateScore();
  celebrate(target);
  chime();
  redraw();
  if (items.every(item => item.found)) {
    elapsed += performance.now() - startTime;
    state = "clearing";
    setTimeout(() => { if (state === "clearing") completeLevel(); }, 850);
  }
  save();
}

function completeLevel() {
  state = "cleared";
  const bonus = Math.max(0, 450 - Math.floor(elapsed / 1000) * 3);
  points += bonus;
  updateScore();
  const final = level === levels.length - 1;
  if (final) recordResult(ID, Math.max(0,points));
  banked = true;
  save();
  $("endChapter").textContent = `Scene ${level + 1} of ${levels.length}`;
  $("endTitle").textContent = final ? "Atlas complete" : "Scene complete";
  $("bonus").textContent = `Time bonus +${bonus}`;
  const next = $("next");
  next.textContent = final ? "Finish" : "Next scene";
  next.onclick = () => {
    if (state !== "cleared") return;
    if (final) finish();
    else { level++; openLevel(); }
  };
  $("chapterEnd").hidden = false;
  next.focus({preventScroll:true});
}

async function finish() {
  state = "done";
  points = Math.max(0, points);
  updateScore();
  $("next").disabled = true;
  $("game").inert = true;
  music.play(null);
  const highlight = await offerScore(ID, points);
  clearSavedGame(ID);
  returnToMenu(ID, `ATLAS COMPLETE • ${points.toLocaleString("en-GB")} POINTS`, highlight);
}

function pause() {
  if (state === "loading") { returnToMenu(ID); return; }
  if (!["playing", "clearing", "cleared"].includes(state)) return;
  const previous = state;
  if (previous === "playing") elapsed += performance.now() - startTime;
  state = "paused";
  save();
  pointers.clear();
  tap = previousTap = null;
  music.play(null);
  showPause(ID, () => {
    state = previous;
    startTime = performance.now();
    music.play("atlas");
    if (previous === "clearing") {
      const wait = Math.max(0, settlement + 850 - performance.now());
      setTimeout(() => { if (state === "clearing") completeLevel(); }, wait);
    }
    if (previous === "cleared") $("next").focus({preventScroll:true});
  });
}

function position(event) {
  const rect = canvas.getBoundingClientRect();
  return {x:event.clientX - rect.left, y:event.clientY - rect.top};
}

canvas.addEventListener("pointerdown", event => {
  if (state !== "playing" || event.button !== 0) return;
  const point = position(event);
  pointers.set(event.pointerId, point);
  canvas.setPointerCapture(event.pointerId);
  tap = pointers.size === 1 ? {...point, id:event.pointerId} : null;
  if (!tap) previousTap = null;
});
canvas.addEventListener("pointermove", event => {
  if (state !== "playing" || !pointers.has(event.pointerId)) return;
  const previous = pointers.get(event.pointerId), point = position(event);
  const other = [...pointers].find(([id]) => id !== event.pointerId)?.[1];
  pointers.set(event.pointerId, point);
  if (other) {
    const oldDistance = Math.hypot(previous.x - other.x, previous.y - other.y);
    const newDistance = Math.hypot(point.x - other.x, point.y - other.y);
    if (oldDistance >= 4) zoom(newDistance / oldDistance, (previous.x + other.x) / 2,
      (previous.y + other.y) / 2, (point.x + other.x) / 2, (point.y + other.y) / 2);
    return;
  }
  if (tap && Math.hypot(point.x - tap.x, point.y - tap.y) < 7) return;
  const origin = tap || previous;
  tap = null;
  x += point.x - origin.x;
  y += point.y - origin.y;
  changedView();
});
function guess(point, type, time) {
  const sx = (point.x - x) / scale, sy = (point.y - y) / scale;
  if (sx < 0 || sy < 0 || sx >= sceneWidth || sy >= sceneHeight) {
    previousTap = null;
    return;
  }
  const touch = type === "touch";
  const match = previousTap?.type === type && time - previousTap.time <= (touch ? 650 : 460)
    && Math.hypot(point.x - previousTap.x, point.y - previousTap.y) <= (touch ? 18 : 10);
  previousTap = match ? null : {...point, type, time};
  if (match) collect(point.x, point.y);
}

function release(event) {
  if (!pointers.delete(event.pointerId)) return;
  if (event.type === "pointerup" && state === "playing" && tap?.id === event.pointerId && !pointers.size) {
    const point = position(event);
    if (Math.hypot(point.x - tap.x, point.y - tap.y) < 7) guess(point, event.pointerType, event.timeStamp);
    else previousTap = null;
  } else previousTap = null;
  tap = null;
}
for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) canvas.addEventListener(event, release);
addEventListener("blur", () => { pointers.clear(); tap = previousTap = null; });

canvas.addEventListener("wheel", event => {
  event.preventDefault();
  if (state !== "playing") return;
  const point = position(event);
  zoom(Math.exp(-clamp(event.deltaY, -150, 150) * .004), point.x, point.y);
}, {passive:false});
$("fit").onclick = () => zoom(fit / scale);
$("in").onclick = () => zoom(1.35);
$("out").onclick = () => zoom(1 / 1.35);
$("pause").onclick = pause;
guardBack(() => ["playing", "clearing", "cleared"].includes(state), pause);
let cursor;
canvas.addEventListener("focus", () => {
  cursor ??= {x:width / 2,y:height / 2};
  moveCursor(0,0);
});
function moveCursor(dx,dy) {
  cursor ??= {x:width / 2,y:height / 2};
  const px = cursor.x + dx, py = cursor.y + dy;
  cursor.x = clamp(px, 1, width - 1);
  cursor.y = clamp(py, 1, height - 1);
  x += cursor.x - px;
  y += cursor.y - py;
  changedView();
  $("searchTarget").style.left = cursor.x + "px";
  $("searchTarget").style.top = cursor.y + "px";
}
addEventListener("keydown", event => {
  if (event.key === "Escape" || event.key.toLowerCase() === "p") {
    if (!event.repeat && state !== "done" && state !== "paused") pause();
    return;
  }
  if (state !== "playing" || event.target !== canvas) return;
  if ([" ", "Enter"].includes(event.key)) {
    event.preventDefault();
    if (!event.repeat && cursor && cursor.x >= x && cursor.x < x + sceneWidth * scale
      && cursor.y >= y && cursor.y < y + sceneHeight * scale) collect(cursor.x, cursor.y);
    return;
  }
  const step = event.shiftKey ? 45 : 10;
  const offsets = {ArrowLeft:[-step,0], ArrowRight:[step,0], ArrowUp:[0,-step], ArrowDown:[0,step]};
  const offset = offsets[event.key];
  if (offset) {
    event.preventDefault();
    moveCursor(...offset);
  } else if (["+", "="].includes(event.key)) zoom(1.35);
  else if (event.key === "-") zoom(1 / 1.35);
});
new ResizeObserver(() => resize()).observe(canvas);
// Test & verification hook: where each object sits on screen.
window.__atlas = {
  get state() { return state; }, get scene() { return level + 1; }, get points() { return points; },
  get found() { return items.flatMap((item, index) => item.found ? [index] : []); },
  item(index) { const r = canvas.getBoundingClientRect(), item = items[index]; return {x: r.left + x + item.x * scale, y: r.top + y + item.y * scale}; },
};
const hidden = () => { if (["playing", "clearing", "cleared", "paused"].includes(state)) save(); };
addEventListener("pagehide", hidden);
document.addEventListener("visibilitychange", () => { if (document.hidden) hidden(); });

const fresh = location.hash === "#new";
if (fresh) { clearSavedGame(ID); history.replaceState(null, "", location.pathname + location.search); }
const saved = fresh ? null : readSavedGame(ID);
const validFound = list => Array.isArray(list) && new Set(list).size === list.length &&
  list.every(index => Number.isSafeInteger(index) && index >= 0 && index < levels[saved.scene - 1].items.length);
if (saved && (saved.finished === true || (validFound(saved.found) && Number.isSafeInteger(saved.elapsed) && saved.elapsed >= 0))) {
  resumePlayerRun(saved.playerRun);
  points = saved.points;
  level = saved.scene - 1;
  if (saved.finished === true) finish();
  else {
    restore = {found: saved.found, time: Math.min(saved.elapsed, 86400000)};
    openLevel();
  }
} else openLevel();
