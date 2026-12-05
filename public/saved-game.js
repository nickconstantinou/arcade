// Saved runs are local to this browser profile and use a per-game schema.
const keyFor = game => `arcade-save:${game}`;
export const between = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
export function readSavedGame(game) {
  try {
    const save = JSON.parse(localStorage.getItem(keyFor(game)));
    if (save?.version !== 1) return null;
    const valid = game === "dinopinball" ? between(save.level, 1, 3) && between(save.ballNum, 1, 3)
      : game === "hiddenatlas" ? between(save.scene, 1, 6) && between(save.points, -999999, 999999)
      : game === "laststand" ? save.run?.rules === 1 && between(save.run.wave, 1, 1000) && ["day","night","over","clear"].includes(save.run.phase) && between(save.run.score, 0, 9999999)
      : game === "parkride" ? between(save.level, 1, 999) && between(save.lives, 1, 3) && between(save.score, 0, 9999999)
      : between(save.round, 1, 13);
    return valid ? save : null;
  } catch { return null; }
}

export function saveGame(game, data) {
  try { localStorage.setItem(keyFor(game), JSON.stringify({...data, version:1})); } catch {}
}

export function clearSavedGame(game) {
  try { localStorage.removeItem(keyFor(game)); } catch {}
}
