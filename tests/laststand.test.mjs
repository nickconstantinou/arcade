import { test } from "node:test";
import { buildRoutingField } from "../public/laststand/engine.mjs";

test("movement category costs select detours or breaches", function avoidsExpensiveWall() {
  const field = buildRoutingField(3, 3, [1,1,1,1,10,1,1,1,1], 5);
  if (field.distance[3] !== 4 || field.next[3] === 4) throw Error("Expected open detour");
  const cheap = buildRoutingField(3, 3, [1,1,1,1,2,1,1,1,1], 5);
  if (cheap.distance[3] !== 3 || cheap.next[3] !== 4) throw Error("Expected breach");
});

test("destructible enclosure remains viable, permanent scenery does not", function enclosedObjective() {
  const field = buildRoutingField(3, 3, [1,8,1,8,1,8,1,8,1], 4);
  if (field.distance[0] !== 9 || ![1,3].includes(field.next[0])) throw Error("Enclosure should be breachable");
  const blocked = buildRoutingField(3, 3, [1,Infinity,1,Infinity,1,Infinity,1,Infinity,1], 4);
  if (blocked.distance[0] !== Infinity || blocked.next[0] !== -1) throw Error("Permanent enclosure should be unreachable");
});

test("destroyed barricades change the shared field", function destructionChangesRoute() {
  const costs = [1,1,1,1,10,1,1,1,1];
  const before = buildRoutingField(3, 3, costs, 5);
  costs[4] = 1;
  const after = buildRoutingField(3, 3, costs, 5);
  if (after.next[3] !== 4 || after.distance[3] !== 2 || before.distance[3] !== 4) throw Error("Rebuild failed");
});

test("routes are deterministic, adjacent and strictly descending", function pathsStrictlyDescend() {
  const width = 5, height = 4, objective = 12;
  const costs = [1,2,1,Infinity,1,1,4,1,1,1,1,Infinity,1,7,1,1,1,1,1,1];
  const a = buildRoutingField(width,height,costs,objective);
  const b = buildRoutingField(width,height,costs,objective);
  for (let start = 0; start < costs.length; start++) {
    if (a.next[start] !== b.next[start] || a.distance[start] !== b.distance[start]) throw Error("Nondeterministic field");
    if (!Number.isFinite(a.distance[start])) continue;
    let tile = start, steps = 0;
    while (tile !== objective) {
      const next = a.next[tile];
      if (next < 0 || Math.abs(tile % width - next % width) + Math.abs(Math.floor(tile/width)-Math.floor(next/width)) !== 1 ||
          a.distance[tile] !== costs[next] + a.distance[next] || ++steps > costs.length) throw Error("Invalid route");
      tile = next;
    }
  }
});

test("invalid grids are rejected", function invalidInputs() {
  for (const args of [[0,1,[],0],[2,1,[1],0],[2,1,[1,0],0],[2,1,[1,NaN],0],[2,1,[1,Infinity],1],[2,1,[1,1],2]]) {
    let rejected = false;
    try { buildRoutingField(...args); } catch (e) { rejected = e instanceof RangeError; }
    if (!rejected) throw Error("Invalid grid accepted");
  }
});
