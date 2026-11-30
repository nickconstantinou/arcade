import test from "node:test";
import assert from "node:assert/strict";
import {STAGES, createGame, girderY, loadStage, step, supports, JUMP_SCORE} from "../public/gear/engine.mjs";

const idle = {left: false, right: false, up: false, down: false, jump: false};
const run = (game, input, frames) => { for (let i = 0; i < frames && game.phase === "play"; i++) step(game, {...idle, ...input}); };
const quiet = game => { game.throwIn = 1e9; game.sparkIn = 1e9; game.cogs = []; game.sparks = []; };

test("every ladder joins two floors it actually touches", () => {
  for (const stage of STAGES) for (const l of stage.ladders) {
    const lo = stage.girders[l.lo], hi = stage.girders[l.hi];
    for (const g of [lo, hi]) assert.ok(l.x >= g.x1 && l.x <= g.x2, `${stage.name} ladder at ${l.x}`);
    assert.ok(girderY(lo, l.x) > girderY(hi, l.x), `${stage.name} ladder at ${l.x} points down`);
  }
  // Rivet gaps never cut into a ladder end.
  const rivets = STAGES[1];
  for (const r of rivets.rivets) for (const l of rivets.ladders) if (l.lo === r.g || l.hi === r.g) assert.ok(Math.abs(l.x - r.x) >= 8);
});

test("a route of ladders leads from the start to the goal on the girder stage", () => {
  const stage = STAGES[0], seen = new Set([stage.start.g]), queue = [stage.start.g];
  while (queue.length) { const g = queue.shift(); for (const l of stage.ladders) if (l.lo === g && !seen.has(l.hi)) { seen.add(l.hi); queue.push(l.hi); } }
  assert.ok(stage.girders.some((g, i) => g.goal && seen.has(i)));
});

test("climbing a ladder, walking to the next and reaching the goal clears the stage", () => {
  const game = createGame(1);
  quiet(game);
  const stage = game.stage, p = game.player;
  // Climb floor by floor using the first ladder found from the current floor.
  for (let guard = 0; guard < 8 && game.phase === "play"; guard++) {
    const L = stage.ladders.find(l => l.lo === p.g);
    if (!L) break;
    while (Math.abs(p.x - L.x) > 0.5 && game.phase === "play") step(game, {...idle, left: p.x > L.x, right: p.x < L.x}), quiet(game);
    p.x = L.x;
    while (p.g === L.lo && game.phase === "play") step(game, {...idle, up: true}), quiet(game);
  }
  assert.equal(game.phase, "clear");
  const before = game.score;
  for (let i = 0; i < 200; i++) step(game, idle);
  assert.equal(game.stageIndex, 1);
  assert.equal(game.stage.kind, "rivets");
  assert.ok(before > 0);
});

test("jumping over a rolling cog scores, touching one costs a life", () => {
  const game = createGame(2);
  quiet(game);
  const p = game.player, g = game.stage.girders[0];
  game.cogs.push({x: p.x + 14, y: girderY(g, p.x + 14) - 5, g: 0, dir: -1, mode: "roll", vy: 0, spin: 0, last: null, jumped: false});
  step(game, {...idle, jump: true});
  run(game, {}, 40);
  assert.equal(game.score, JUMP_SCORE);
  assert.equal(game.phase, "play");
  game.cogs.push({x: p.x + 8, y: girderY(g, p.x + 8) - 5, g: 0, dir: -1, mode: "roll", vy: 0, spin: 0, last: null, jumped: false});
  run(game, {}, 20);
  assert.equal(game.phase, "dying");
  run(game, {}, 0);
  for (let i = 0; i < 120; i++) step(game, idle);
  assert.equal(game.lives, 2);
  assert.equal(game.phase, "play");
});

test("cogs thrown from the top roll all the way down to the bin", () => {
  const game = createGame(3);
  game.player.x = 200; // stand clear at the right of the bottom floor
  let thrown = 0;
  for (let i = 0; i < 2400 && game.phase === "play"; i++) {
    const before = game.cogs.length;
    step(game, idle);
    if (game.cogs.length > before) thrown++;
    if (game.phase !== "play") break;
  }
  assert.ok(thrown >= 5, "Big Bolt keeps throwing");
  assert.ok(game.cogs.every(c => c.y < 260));
});

test("the wrench smashes cogs, and long drops are fatal", () => {
  const game = createGame(4);
  quiet(game);
  const p = game.player, g = game.stage.girders[0];
  p.wrench = 300; p.face = 1;
  game.cogs.push({x: p.x + 10, y: girderY(g, p.x + 10) - 5, g: 0, dir: -1, mode: "roll", vy: 0, spin: 0, last: null, jumped: false});
  step(game, idle);
  assert.equal(game.cogs.length, 0);
  assert.ok(game.score >= 300);
  // Walk off the open end of floor 2 and drop to floor 1.
  game.player = {...p, g: 2, x: 20, y: girderY(game.stage.girders[2], 20), wrench: 0, air: false, climb: null};
  run(game, {left: true}, 80);
  assert.equal(game.phase, "dying");
});

test("pulling every rivet clears the rivet deck, and gaps are dangerous", () => {
  const game = createGame(5);
  game.stageIndex = 1;
  loadStage(game);
  quiet(game);
  const r = game.rivets[0];
  game.player = {...game.player, g: r.g, x: r.x - 10, y: girderY(game.stage.girders[r.g], r.x - 10)};
  run(game, {right: true}, 12);
  assert.ok(r.gone && game.score >= 100);
  assert.equal(supports(game, r.g, r.x), false);
  for (const rv of game.rivets) rv.gone = true;
  step(game, idle);
  assert.equal(game.phase, "clear");
  // Walking into an open rivet gap drops the climber a whole floor.
  const again = createGame(6);
  again.stageIndex = 1; loadStage(again); quiet(again);
  again.rivets[2].gone = true;
  const gap = again.rivets[2];
  again.player = {...again.player, g: gap.g, x: gap.x + 10, y: girderY(again.stage.girders[gap.g], gap.x + 10)};
  run(again, {left: true}, 80);
  assert.equal(again.phase, "dying");
});

test("losing the last life ends the game and levels speed up after both stages", () => {
  const game = createGame(7);
  game.lives = 1;
  game.phase = "dying"; game.timer = 1;
  step(game, idle);
  assert.equal(game.phase, "over");
  const loop = createGame(8);
  loop.stageIndex = 1; loadStage(loop);
  loop.phase = "clear"; loop.timer = 1;
  step(loop, idle);
  assert.equal(loop.level, 2);
  assert.equal(loop.stageIndex, 0);
});

test("pressing up near a ladder lines up and climbs, without exact alignment", () => {
  const game = createGame(11);
  quiet(game);
  const p = game.player, L = game.stage.ladders.find(l => l.lo === 0);
  p.x = L.x + 8; p.y = girderY(game.stage.girders[0], p.x);
  for (let i = 0; i < 120; i++) { step(game, {...idle, up: true}); quiet(game); }
  assert.equal(p.g, L.hi);
  assert.equal(p.x, L.x);
});

test("a running jump clears an oncoming cog on level 1", () => {
  for (let gapPx = 14; gapPx <= 30; gapPx += 4) {
    const game = createGame(12);
    quiet(game);
    const p = game.player, g = game.stage.girders[0];
    p.x = 120; p.y = girderY(g, 120);
    game.cogs.push({x: p.x + gapPx, y: girderY(g, p.x + gapPx) - 5, g: 0, dir: -1, mode: "roll", vy: 0, spin: 0, last: null, jumped: false});
    step(game, {...idle, right: true, jump: true});
    for (let i = 0; i < 60; i++) step(game, {...idle, right: true});
    assert.equal(game.phase, "play", `jumping from ${gapPx}px away`);
    assert.equal(game.score, JUMP_SCORE);
  }
});
