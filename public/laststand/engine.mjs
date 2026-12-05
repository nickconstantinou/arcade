// Last Stand deterministic grid routing. Rebuild only when movement costs change.
export function buildRoutingField(width, height, costs, objective) {
  const size = width * height;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 ||
      !Number.isSafeInteger(size) || costs.length !== size ||
      !Number.isInteger(objective) || objective < 0 || objective >= size ||
      !Number.isFinite(costs[objective]) ||
      Array.from(costs).some(cost => cost !== Infinity && (!Number.isFinite(cost) || cost < 1))) {
    throw new RangeError("Invalid routing grid");
  }
  const distance = new Float64Array(size).fill(Infinity);
  const next = new Int32Array(size).fill(-1);
  const settled = new Uint8Array(size);
  distance[objective] = 0;
  // Reverse Dijkstra: one field for all enemies sharing these movement costs.
  // Infinity denotes permanent scenery; finite extra cost denotes a breach.
  // On a compact grid a linear minimum scan avoids a heap and its bookkeeping.
  for (let count = 0; count < size; count++) {
    let tile = -1, best = Infinity;
    for (let i = 0; i < size; i++) {
      if (!settled[i] && distance[i] < best) {
        best = distance[i];
        tile = i;
      }
    }
    if (tile < 0) break;
    settled[tile] = 1;
    const x = tile % width, y = Math.floor(tile / width);
    const neighbors = [
      x > 0 ? tile - 1 : -1,
      x + 1 < width ? tile + 1 : -1,
      y > 0 ? tile - width : -1,
      y + 1 < height ? tile + width : -1,
    ];
    for (const previous of neighbors) {
      if (previous < 0 || settled[previous] || costs[previous] === Infinity) continue;
      const candidate = best + costs[tile];
      if (candidate < distance[previous]) {
        distance[previous] = candidate;
        next[previous] = tile;
      }
    }
  }
  return {distance, next};
}
