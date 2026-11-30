// Gear Tower engine. Pure logic at a fixed 60 steps per second, so it can be tested in Node.
export const W = 224, H = 256;
// A jump lasts about 0.6 s and carries ~55 px when moving, enough to clear an oncoming cog.
export const JUMP = -3, GRAVITY = 0.16, WALK = 1, AIR = 1.5, CLIMB = 0.8, SAFE_DROP = 24;
// Pressing up or down within this distance of a ladder lines the climber up with it.
export const LADDER_REACH = 10;
export const WRENCH_TIME = 480, SPARK_SCORE = 500, COG_SMASH = 300, JUMP_SCORE = 100, RIVET_SCORE = 100;

const flat = (x1, x2, y, extra = {}) => ({x1, x2, yL: y, yR: y, ...extra});
const ladder = (lo, hi, x) => ({lo, hi, x});

// Original layouts. Girders alternate their slope so rolling cogs zig-zag down the tower.
export const STAGES = [
  {
    name: "Girder Yard", kind: "girders", bonus: 5000,
    girders: [
      flat(0, 224, 244, {roll: -1}),
      {x1: 0, x2: 208, yL: 207, yR: 215},
      {x1: 16, x2: 224, yL: 182, yR: 174},
      {x1: 0, x2: 208, yL: 141, yR: 149},
      {x1: 16, x2: 224, yL: 116, yR: 108},
      {x1: 0, x2: 192, yL: 75, yR: 83},
      flat(80, 128, 48, {goal: true}),
    ],
    ladders: [ladder(0, 1, 180), ladder(0, 1, 100), ladder(1, 2, 40), ladder(1, 2, 120), ladder(2, 3, 96), ladder(2, 3, 180),
      ladder(3, 4, 32), ladder(3, 4, 140), ladder(4, 5, 176), ladder(4, 5, 88), ladder(5, 6, 112)],
    wrenches: [{g: 1, x: 160}, {g: 4, x: 60}],
    start: {g: 0, x: 40}, bolt: {g: 5, x: 30}, pup: {g: 6, x: 96}, bin: 18,
  },
  {
    name: "Rivet Deck", kind: "rivets", bonus: 6000,
    girders: [flat(8, 216, 244), flat(16, 208, 204), flat(24, 200, 164), flat(32, 192, 124), flat(40, 184, 84), flat(72, 152, 52, {top: true})],
    ladders: [ladder(0, 1, 24), ladder(0, 1, 112), ladder(0, 1, 200), ladder(1, 2, 60), ladder(1, 2, 164),
      ladder(2, 3, 64), ladder(2, 3, 112), ladder(2, 3, 156), ladder(3, 4, 72), ladder(3, 4, 152)],
    rivets: [{g: 1, x: 36}, {g: 1, x: 188}, {g: 2, x: 44}, {g: 2, x: 180}, {g: 3, x: 52}, {g: 3, x: 172}, {g: 4, x: 60}, {g: 4, x: 164}],
    wrenches: [{g: 2, x: 92}, {g: 3, x: 132}],
    start: {g: 0, x: 40}, bolt: {g: 5, x: 112}, pup: {g: 5, x: 140},
  },
];

export const girderY = (g, x) => g.yL + (g.yR - g.yL) * (x - g.x1) / (g.x2 - g.x1);
export const rollDir = g => g.roll ?? (g.yR > g.yL ? 1 : -1);

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createGame(seed = Date.now()) {
  const game = {score: 0, lives: 3, level: 1, stageIndex: 0, random: rng(seed), events: [], extraLife: false};
  loadStage(game);
  return game;
}

/** Restarts the current stage: after a lost life, or when a stage begins. */
export function loadStage(game) {
  const stage = STAGES[game.stageIndex];
  game.stage = stage;
  game.phase = "play";
  game.timer = 0;
  game.frame = 0;
  game.bonus = stage.bonus;
  const g = stage.girders[stage.start.g];
  game.player = {x: stage.start.x, y: girderY(g, stage.start.x), g: stage.start.g, vy: 0, air: false, climb: null,
    face: 1, wrench: 0, takeoff: 0, walk: 0};
  game.cogs = [];
  game.sparks = [];
  game.wrenches = stage.wrenches.map(w => ({...w, taken: false}));
  game.rivets = (stage.rivets ?? []).map(r => ({...r, gone: false}));
  game.throwIn = 110;
  game.sparkIn = 150;
  if (stage.kind === "rivets") for (let i = 0; i < Math.min(1 + game.level, 4); i++) spawnSpark(game, i % 2 ? 2 : 3);
}

// Level 1 starts gently; every loop of both stages speeds things up.
const speedUp = game => 0.75 + (game.level - 1) * 0.15;

/** A floor supports this x if it spans it and no removed rivet leaves a gap there. */
export function supports(game, gi, x) {
  const g = game.stage.girders[gi];
  if (x < g.x1 || x > g.x2) return false;
  return !game.rivets.some(r => r.gone && r.g === gi && Math.abs(r.x - x) < 4);
}

function spawnSpark(game, gi) {
  const g = game.stage.girders[gi];
  const x = g.x1 + 12 + game.random() * (g.x2 - g.x1 - 24);
  game.sparks.push({x, y: girderY(g, x), g: gi, dir: game.random() < .5 ? -1 : 1, climb: null, cooldown: 60});
}

function die(game) {
  if (game.phase !== "play") return;
  game.phase = "dying";
  game.timer = 100;
  game.events.push("death");
}

function addScore(game, points, event) {
  game.score += points;
  if (event) game.events.push(event);
  if (!game.extraLife && game.score >= 15000) {
    game.extraLife = true;
    game.lives++;
    game.events.push("life");
  }
}

function stepPlayer(game, input) {
  const p = game.player, {girders, ladders} = game.stage;
  if (p.climb) {
    const L = p.climb, top = girderY(girders[L.hi], L.x), bottom = girderY(girders[L.lo], L.x);
    if (input.up) p.y -= CLIMB;
    if (input.down) p.y += CLIMB;
    if (input.up || input.down) p.walk++;
    if (p.y <= top) { p.y = top; p.g = L.hi; p.climb = null; }
    else if (p.y >= bottom) { p.y = bottom; p.g = L.lo; p.climb = null; }
    return;
  }
  if (!p.air && !p.wrench && (input.up || input.down)) {
    const L = ladders.filter(l => Math.abs(l.x - p.x) < LADDER_REACH && (input.up ? l.lo === p.g : l.hi === p.g))
      .sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
    if (L) { p.climb = L; p.x = L.x; return; }
  }
  const dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (!p.air) {
    if (dx) { p.face = dx; p.walk++; }
    p.x = Math.min(W - 6, Math.max(6, p.x + dx * WALK));
    p.vx = dx * WALK;
    if (input.jump && !p.wrench) {
      p.air = true; p.vy = JUMP; p.takeoff = p.y; p.vx = dx * AIR;
      game.events.push("jump");
      return;
    }
    if (supports(game, p.g, p.x)) p.y = girderY(girders[p.g], p.x);
    else { p.air = true; p.vy = 0; p.takeoff = p.y; p.vx = 0; }
    return;
  }
  // In the air: keep the take-off direction, fall, and land on the first floor crossed.
  const before = p.y;
  p.x = Math.min(W - 6, Math.max(6, p.x + p.vx));
  p.vy = Math.min(p.vy + GRAVITY, 4);
  p.y += p.vy;
  if (p.vy <= 0) return;
  let landing = -1, best = Infinity;
  girders.forEach((g, gi) => {
    if (!supports(game, gi, p.x)) return;
    const y = girderY(g, p.x);
    if (before <= y + 0.01 && p.y >= y && y < best) { best = y; landing = gi; }
  });
  if (landing < 0) { if (p.y > H) die(game); return; }
  p.y = best; p.g = landing; p.air = false; p.vy = 0;
  if (p.y - p.takeoff > SAFE_DROP) die(game);
  else game.events.push("land");
}

function stepCogs(game) {
  const {girders, ladders, bin} = game.stage, speed = 1 * speedUp(game), p = game.player;
  for (const cog of game.cogs) {
    cog.spin += cog.dir * speed * 0.2;
    if (cog.mode === "roll") {
      const g = girders[cog.g];
      cog.x += cog.dir * speed;
      if (cog.g === 0 && cog.x < bin) { cog.gone = true; continue; }
      if (cog.x < g.x1 || cog.x > g.x2) { cog.mode = "fall"; cog.vy = 0; continue; }
      cog.y = girderY(g, cog.x) - 5;
      const L = ladders.find(l => l.hi === cog.g && l !== cog.last && Math.abs(l.x - cog.x) <= speed / 2 + 0.01);
      if (L) {
        cog.last = L;
        // Cogs sometimes tumble down a ladder, more often when the climber is below.
        const chance = p.g < cog.g ? 0.35 : 0.12;
        if (game.random() < chance) { cog.mode = "ladder"; cog.ladder = L; cog.x = L.x; }
      }
    } else if (cog.mode === "ladder") {
      cog.y += 1.1;
      const L = cog.ladder, bottom = girderY(girders[L.lo], L.x) - 5;
      if (cog.y >= bottom) { cog.y = bottom; cog.g = L.lo; cog.mode = "roll"; cog.dir = rollDir(girders[L.lo]); cog.last = null; }
    } else {
      const before = cog.y;
      cog.vy = Math.min(cog.vy + 0.15, 4);
      cog.y += cog.vy;
      cog.x += cog.dir * 0.4;
      const below = girders.findIndex((g, gi) => gi < cog.g && cog.x >= g.x1 && cog.x <= g.x2 &&
        before <= girderY(g, cog.x) - 5 && cog.y >= girderY(g, cog.x) - 5);
      if (below >= 0) {
        cog.g = below; cog.mode = "roll"; cog.y = girderY(girders[below], cog.x) - 5; cog.dir = rollDir(girders[below]); cog.last = null;
        game.events.push("thud");
      }
      if (cog.y > H + 10) cog.gone = true;
    }
  }
  game.cogs = game.cogs.filter(c => !c.gone);
  if (--game.throwIn <= 0) {
    const g = girders[game.stage.bolt.g], x = game.stage.bolt.x + 22;
    game.cogs.push({x, y: girderY(g, x) - 5, g: game.stage.bolt.g, dir: 1, mode: "roll", vy: 0, spin: 0, last: null, jumped: false});
    game.throwIn = Math.max(70, Math.round((195 - game.level * 20) * (0.75 + game.random() * 0.5)));
    game.events.push("throw");
  }
}

function stepSparks(game) {
  const {girders, ladders} = game.stage, speed = 0.45 * speedUp(game);
  for (const s of game.sparks) {
    if (s.climb) {
      const L = s.climb, target = s.climbDir < 0 ? girderY(girders[L.hi], L.x) : girderY(girders[L.lo], L.x);
      s.y += s.climbDir * 0.5;
      if ((s.climbDir < 0 && s.y <= target) || (s.climbDir > 0 && s.y >= target)) {
        s.y = target; s.g = s.climbDir < 0 ? L.hi : L.lo; s.climb = null; s.cooldown = 50;
      }
      continue;
    }
    const nx = s.x + s.dir * speed;
    if (!supports(game, s.g, nx) || !supports(game, s.g, nx + s.dir * 4)) s.dir *= -1;
    else s.x = nx;
    s.y = girderY(girders[s.g], s.x);
    if (--s.cooldown > 0) continue;
    const L = ladders.find(l => Math.abs(l.x - s.x) < speed && (l.lo === s.g || l.hi === s.g) && !girders[l.hi].top);
    if (L && game.random() < 0.3) {
      s.climb = L; s.x = L.x; s.climbDir = L.lo === s.g ? -1 : 1;
    } else if (L) s.cooldown = 30;
  }
  if (--game.sparkIn <= 0) {
    if (game.sparks.length < Math.min(2 + game.level, 5)) spawnSpark(game, 4);
    game.sparkIn = 420;
  }
}

// A forgiving hitbox: the climber's body is narrower than the sprite.
function overlaps(p, x, y, r) {
  return Math.abs(p.x - x) < 3 + r - 1 && y + r - 2 > p.y - 14 && y - r + 2 < p.y;
}

function stepContacts(game) {
  const p = game.player;
  for (const w of game.wrenches) {
    const g = game.stage.girders[w.g], wy = girderY(g, w.x) - 22;
    if (!w.taken && overlaps(p, w.x, wy, 4)) {
      w.taken = true; p.wrench = WRENCH_TIME;
      game.events.push("wrench");
    }
  }
  if (p.wrench) p.wrench--;
  for (const cog of game.cogs) {
    if (p.wrench && Math.abs(cog.y - (p.y - 8)) < 14 && (cog.x - p.x) * p.face >= -4 && (cog.x - p.x) * p.face < 18) {
      cog.gone = true; addScore(game, COG_SMASH, "smash"); continue;
    }
    if (overlaps(p, cog.x, cog.y, 5)) { die(game); return; }
    if (p.air && !cog.jumped && Math.abs(cog.x - p.x) < 6 && cog.y > p.y && cog.y - p.y < 26) {
      cog.jumped = true; addScore(game, JUMP_SCORE, "score");
    }
  }
  game.cogs = game.cogs.filter(c => !c.gone);
  for (const s of game.sparks) {
    if (p.wrench && Math.abs(s.y - p.y) < 12 && (s.x - p.x) * p.face >= -4 && (s.x - p.x) * p.face < 18) {
      s.gone = true; addScore(game, SPARK_SCORE, "smash"); continue;
    }
    if (overlaps(p, s.x, s.y - 5, 5)) { die(game); return; }
  }
  game.sparks = game.sparks.filter(s => !s.gone);
  // Rivets come out as the climber walks over them.
  if (!p.air && !p.climb) for (const r of game.rivets) {
    if (!r.gone && r.g === p.g && Math.abs(r.x - p.x) < 3) { r.gone = true; addScore(game, RIVET_SCORE, "rivet"); }
  }
}

function cleared(game) {
  const {stage, player: p} = game;
  if (stage.kind === "rivets") return game.rivets.every(r => r.gone);
  return !p.air && !p.climb && stage.girders[p.g].goal;
}

/** Advances one frame. input = {left, right, up, down, jump}; jump is a single press. */
export function step(game, input) {
  game.frame++;
  if (game.phase === "dying" || game.phase === "clear") {
    if (--game.timer > 0) return;
    if (game.phase === "dying") {
      game.lives--;
      if (game.lives <= 0) { game.phase = "over"; game.events.push("over"); return; }
    } else {
      game.stageIndex = (game.stageIndex + 1) % STAGES.length;
      if (game.stageIndex === 0) game.level++;
    }
    loadStage(game);
    return;
  }
  if (game.phase !== "play") return;
  stepPlayer(game, input);
  if (game.phase !== "play") return;
  if (game.stage.kind === "girders") stepCogs(game);
  else stepSparks(game);
  stepContacts(game);
  if (game.phase !== "play") return;
  if (game.frame % 120 === 0) {
    game.bonus = Math.max(0, game.bonus - 100);
    if (!game.bonus) { die(game); return; }
  }
  if (cleared(game)) {
    game.phase = "clear";
    game.timer = 170;
    addScore(game, game.bonus, "clear");
  }
}
