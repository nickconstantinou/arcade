// Park & Ride rules. Pure logic so it can be tested without a browser.

export const COLORS = [
  {name: "Red", fill: "#ef5350", dark: "#b3262a"},
  {name: "Blue", fill: "#3f8cff", dark: "#1f56b8"},
  {name: "Yellow", fill: "#ffd23f", dark: "#c99700"},
  {name: "Green", fill: "#43c463", dark: "#1f8a3b"},
  {name: "Purple", fill: "#a66cff", dark: "#6b37c2"},
  {name: "Orange", fill: "#ff9136", dark: "#c45a0c"},
  {name: "Pink", fill: "#ff6fb5", dark: "#c22f7a"},
  {name: "Teal", fill: "#2fd0c6", dark: "#11877f"},
];
export const BAYS = 5;
export const CAPACITY = {2: 4, 3: 6};
export const POINTS = {board: 10, depart: 40, bump: 20, hint: 50, level: 250};
export const STEP = {up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0]};

export function levelSpec(level) {
  const n = Math.min(level, 12) - 1;
  return {
    cols: Math.min(6 + Math.floor(n / 3), 8),
    rows: Math.min(7 + Math.floor(n / 2), 11),
    vehicles: Math.min(8 + n * 2, 30),
    colors: Math.min(3 + Math.floor(n / 2), COLORS.length),
    // Passengers from this many consecutive vehicles are mixed together.
    window: Math.min(2 + Math.floor(n / 3), BAYS - 1),
    buses: Math.min(0.15 + n * 0.03, 0.4),
  };
}

export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}
const pick = (random, list) => list[Math.floor(random() * list.length)];

export function cells(v) {
  const horizontal = v.dir === "left" || v.dir === "right";
  return Array.from({length: v.len}, (_, i) => horizontal ? [v.x + i, v.y] : [v.x, v.y + i]);
}

export function front(v) {
  const all = cells(v);
  return v.dir === "left" || v.dir === "up" ? all[0] : all[all.length - 1];
}

export function occupancy(lot) {
  const grid = new Map();
  for (const v of lot.vehicles) for (const [x, y] of cells(v)) grid.set(`${x},${y}`, v.id);
  return grid;
}

/** First vehicle in the way, or null when the road to the edge is clear. */
export function blocker(lot, v, grid = occupancy(lot)) {
  const [dx, dy] = STEP[v.dir];
  let [x, y] = front(v);
  for (let distance = 1; ; distance++) {
    x += dx; y += dy;
    if (x < 0 || y < 0 || x >= lot.cols || y >= lot.rows) return null;
    const id = grid.get(`${x},${y}`);
    if (id !== undefined) return {id, distance};
  }
}

export const isFree = (lot, v, grid) => blocker(lot, v, grid) === null;

/** Random exit order, or null when some vehicles can never leave. */
export function exitOrder(lot, random = Math.random) {
  const remaining = {...lot, vehicles: [...lot.vehicles]};
  const order = [];
  while (remaining.vehicles.length) {
    const grid = occupancy(remaining);
    const free = remaining.vehicles.filter(v => isFree(remaining, v, grid));
    if (!free.length) return null;
    const next = pick(random, free);
    order.push(next);
    remaining.vehicles = remaining.vehicles.filter(v => v !== next);
  }
  return order;
}

function placeVehicles(spec, random) {
  const lot = {cols: spec.cols, rows: spec.rows, vehicles: []};
  const dirs = Object.keys(STEP);
  for (let tries = 0; lot.vehicles.length < spec.vehicles && tries < spec.vehicles * 60; tries++) {
    const len = random() < spec.buses ? 3 : 2;
    const dir = pick(random, dirs);
    const horizontal = dir === "left" || dir === "right";
    const x = Math.floor(random() * (spec.cols - (horizontal ? len - 1 : 0)));
    const y = Math.floor(random() * (spec.rows - (horizontal ? 0 : len - 1)));
    const v = {id: lot.vehicles.length, len, dir, x, y, color: 0};
    const grid = occupancy(lot);
    if (cells(v).some(([cx, cy]) => grid.has(`${cx},${cy}`))) continue;
    lot.vehicles.push(v);
    // Keep every layout clearable: undo any placement that creates a deadlock.
    if (!exitOrder(lot, random)) lot.vehicles.pop();
  }
  return lot;
}

/**
 * Builds a level that is always winnable. Vehicles leave in a valid order and
 * passengers queue in that order, mixed only within small groups that fit the bays.
 */
export function generateLevel(level, seed = Date.now()) {
  const random = rng(seed + level * 7919);
  const spec = levelSpec(level);
  let lot = placeVehicles(spec, random);
  for (let attempt = 0; attempt < 8 && lot.vehicles.length < spec.vehicles * 0.85; attempt++) {
    const next = placeVehicles(spec, random);
    if (next.vehicles.length > lot.vehicles.length) lot = next;
  }
  const order = exitOrder(lot, random);
  // Spread colours evenly, then deal them in shuffled order.
  const palette = Array.from({length: order.length}, (_, i) => i % spec.colors);
  for (let i = palette.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [palette[i], palette[j]] = [palette[j], palette[i]];
  }
  order.forEach((v, i) => { v.color = palette[i]; });
  const queue = [];
  for (let start = 0; start < order.length; start += spec.window) {
    const group = order.slice(start, start + spec.window).flatMap(v => Array(CAPACITY[v.len]).fill(v.color));
    for (let i = group.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [group[i], group[j]] = [group[j], group[i]];
    }
    queue.push(...group);
  }
  return {level, lot, queue, bays: Array(BAYS).fill(null), spec, solution: order.map(v => v.id)};
}

/** Moves a free vehicle from the lot to the first empty bay. */
export function tap(state, id) {
  const v = state.lot.vehicles.find(item => item.id === id);
  if (!v) return {type: "none"};
  const block = blocker(state.lot, v);
  if (block) return {type: "blocked", vehicle: v, ...block};
  const bay = state.bays.indexOf(null);
  if (bay < 0) return {type: "full", vehicle: v};
  state.lot.vehicles = state.lot.vehicles.filter(item => item !== v);
  state.bays[bay] = {...v, riders: 0, capacity: CAPACITY[v.len]};
  return {type: "exit", vehicle: v, bay};
}

/** Boards the passenger at the front of the queue, if a matching bay vehicle has room. */
export function boardOne(state) {
  if (!state.queue.length) return null;
  const color = state.queue[0];
  const bay = state.bays.findIndex(v => v && v.color === color && v.riders < v.capacity);
  if (bay < 0) return null;
  state.queue.shift();
  const vehicle = state.bays[bay];
  vehicle.riders++;
  const full = vehicle.riders === vehicle.capacity;
  if (full) state.bays[bay] = null;
  return {bay, color, vehicle, full};
}

export const cleared = state => !state.queue.length && !state.lot.vehicles.length && state.bays.every(v => !v);

/** No room left and the passenger at the front has nothing to board. */
export function jammed(state) {
  if (!state.queue.length) return false;
  if (state.bays.includes(null)) return false;
  return !state.bays.some(v => v.color === state.queue[0] && v.riders < v.capacity);
}

/**
 * Suggests the earliest remaining vehicle in the generated order. It is always
 * free, because everything ahead of it has already left, and following these
 * hints from the start always clears the level.
 */
export function hint(state) {
  const remaining = new Map(state.lot.vehicles.map(v => [v.id, v]));
  const next = state.solution?.find(id => remaining.has(id));
  if (next !== undefined) return remaining.get(next);
  const grid = occupancy(state.lot);
  return state.lot.vehicles.find(v => isFree(state.lot, v, grid)) ?? null;
}

/** A compact, JSON-safe copy of the level in progress. */
export function snapshotLevel(state) {
  return {
    cols: state.lot.cols, rows: state.lot.rows,
    vehicles: state.lot.vehicles.map(({id, len, dir, x, y, color}) => ({id, len, dir, x, y, color})),
    queue: [...state.queue],
    bays: state.bays.map(v => v && {id: v.id, len: v.len, dir: v.dir, x: v.x, y: v.y, color: v.color, riders: v.riders}),
    solution: [...(state.solution ?? [])],
  };
}

/** Rebuilds a saved level, or returns null when the save is damaged or inconsistent. */
export function restoreLevel(level, saved) {
  const int = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
  const spec = levelSpec(level);
  if (!saved || !int(saved.cols, 1, 12) || !int(saved.rows, 1, 16) || !Array.isArray(saved.vehicles) ||
      !Array.isArray(saved.queue) || !Array.isArray(saved.bays) || saved.bays.length !== BAYS ||
      !Array.isArray(saved.solution)) return null;
  const vehicleOk = v => v && int(v.id, 0, 999) && (v.len === 2 || v.len === 3) && v.dir in STEP &&
    int(v.color, 0, COLORS.length - 1) && Number.isSafeInteger(v.x) && Number.isSafeInteger(v.y);
  const lot = {cols: saved.cols, rows: saved.rows, vehicles: []};
  const seen = new Set(), ids = new Set();
  for (const raw of saved.vehicles) {
    if (!vehicleOk(raw) || ids.has(raw.id)) return null;
    const v = {id: raw.id, len: raw.len, dir: raw.dir, x: raw.x, y: raw.y, color: raw.color};
    for (const [x, y] of cells(v)) {
      if (!int(x, 0, lot.cols - 1) || !int(y, 0, lot.rows - 1) || seen.has(`${x},${y}`)) return null;
      seen.add(`${x},${y}`);
    }
    ids.add(v.id);
    lot.vehicles.push(v);
  }
  const bays = [];
  for (const raw of saved.bays) {
    if (raw === null) { bays.push(null); continue; }
    if (!vehicleOk(raw) || ids.has(raw.id) || !int(raw.riders, 0, CAPACITY[raw.len] - 1)) return null;
    ids.add(raw.id);
    bays.push({id: raw.id, len: raw.len, dir: raw.dir, x: raw.x, y: raw.y, color: raw.color, riders: raw.riders, capacity: CAPACITY[raw.len]});
  }
  if (!saved.queue.every(color => int(color, 0, COLORS.length - 1))) return null;
  // Every waiting passenger must have exactly one seat, colour by colour.
  const seats = new Map();
  for (const v of lot.vehicles) seats.set(v.color, (seats.get(v.color) ?? 0) + CAPACITY[v.len]);
  for (const v of bays) if (v) seats.set(v.color, (seats.get(v.color) ?? 0) + v.capacity - v.riders);
  for (const color of saved.queue) seats.set(color, (seats.get(color) ?? 0) - 1);
  if ([...seats.values()].some(n => n !== 0)) return null;
  const solution = saved.solution.filter(id => Number.isSafeInteger(id));
  return {level, lot, queue: [...saved.queue], bays, spec, solution};
}
