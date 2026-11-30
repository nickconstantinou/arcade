import test from "node:test";
import assert from "node:assert/strict";
import {BAYS, CAPACITY, boardOne, cells, cleared, generateLevel, hint, jammed, levelSpec, restoreLevel, snapshotLevel, tap} from "../public/ride/rules.mjs";

function settle(state) {
  while (boardOne(state));
}

test("levels are valid, deterministic per seed and get harder", () => {
  for (let level = 1; level <= 14; level++) {
    const state = generateLevel(level, 42);
    const {lot, queue, spec} = state;
    const seen = new Set();
    for (const v of lot.vehicles) for (const [x, y] of cells(v)) {
      assert.ok(x >= 0 && y >= 0 && x < lot.cols && y < lot.rows);
      assert.ok(!seen.has(`${x},${y}`), "vehicles overlap");
      seen.add(`${x},${y}`);
    }
    assert.ok(lot.vehicles.length >= Math.floor(spec.vehicles * 0.6), `level ${level} too sparse`);
    assert.equal(queue.length, lot.vehicles.reduce((sum, v) => sum + CAPACITY[v.len], 0));
    assert.deepEqual(generateLevel(level, 42).queue, queue);
  }
  assert.ok(levelSpec(10).vehicles > levelSpec(1).vehicles);
  assert.ok(levelSpec(10).colors > levelSpec(1).colors);
});

test("following the generated order always clears the level", () => {
  for (let seed = 1; seed <= 300; seed++) {
    const level = 1 + seed % 14;
    const state = generateLevel(level, seed);
    for (const id of state.solution) {
      const result = tap(state, id);
      assert.equal(result.type, "exit", `seed ${seed} level ${level}: ${result.type}`);
      settle(state);
      assert.ok(!jammed(state), `seed ${seed} jammed`);
    }
    assert.ok(cleared(state), `seed ${seed} not cleared`);
  }
});

test("hint-guided play clears levels", () => {
  for (let seed = 1; seed <= 150; seed++) {
    const state = generateLevel(1 + seed % 12, seed * 13);
    for (let moves = 0; !cleared(state); moves++) {
      assert.ok(moves < 200 && !jammed(state), `seed ${seed} stalled`);
      const v = hint(state);
      assert.equal(tap(state, v.id).type, "exit");
      settle(state);
    }
  }
});

test("blocked, full bays, boarding and jams", () => {
  const state = {
    lot: {cols: 4, rows: 1, vehicles: [
      {id: 0, len: 2, dir: "right", x: 0, y: 0, color: 0},
      {id: 1, len: 2, dir: "right", x: 2, y: 0, color: 1},
    ]},
    queue: [1, 1, 1, 1, 0],
    bays: Array(BAYS).fill(null),
  };
  assert.deepEqual(tap(state, 0), {type: "blocked", vehicle: state.lot.vehicles[0], id: 1, distance: 1});
  assert.equal(tap(state, 1).type, "exit");
  assert.equal(boardOne(state).full, false);
  settle(state);
  assert.ok(state.bays.every(v => v === null), "full vehicle departs");
  assert.deepEqual(state.queue, [0]);

  const stuck = {lot: {cols: 1, rows: 1, vehicles: []}, queue: [2],
    bays: Array.from({length: BAYS}, () => ({color: 1, riders: 0, capacity: 4}))};
  assert.ok(jammed(stuck));
  stuck.lot.vehicles.push({id: 9, len: 2, dir: "up", x: 0, y: 0, color: 2});
  assert.equal(tap(stuck, 9).type, "full");
});

test("a saved level restores mid-play and can still be cleared", () => {
  for (let seed = 1; seed <= 60; seed++) {
    const level = 1 + seed % 10;
    const state = generateLevel(level, seed);
    // Play part of the level, leaving vehicles waiting in the bays.
    for (const id of state.solution.slice(0, 3)) { tap(state, id); for (let i = 0; i < 3; i++) boardOne(state); }
    const restored = restoreLevel(level, JSON.parse(JSON.stringify(snapshotLevel(state))));
    assert.ok(restored, `seed ${seed} did not restore`);
    assert.deepEqual(snapshotLevel(restored), snapshotLevel(state));
    for (let moves = 0; !cleared(restored); moves++) {
      while (boardOne(restored));
      if (cleared(restored)) break;
      assert.ok(moves < 200 && !jammed(restored), `seed ${seed} stalled after restore`);
      assert.equal(tap(restored, hint(restored).id).type, "exit");
    }
  }
});

test("damaged saves are rejected", () => {
  const good = snapshotLevel(generateLevel(3, 9));
  assert.ok(restoreLevel(3, good));
  const broken = [
    {...good, queue: good.queue.slice(1)},
    {...good, bays: good.bays.slice(1)},
    {...good, vehicles: [...good.vehicles, {...good.vehicles[0]}]},
    {...good, vehicles: good.vehicles.map((v, i) => i ? v : {...v, x: 99})},
    {...good, queue: good.queue.map((c, i) => i ? c : 42)},
    null, {},
  ];
  for (const save of broken) assert.equal(restoreLevel(3, save), null);
});
