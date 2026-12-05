// Saved runs are local to this browser profile and use a per-game schema.
const keyFor = game => `arcade-save:${game}`;
export const between = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
export function readSavedGame(game) {
  try {
    const save = JSON.parse(localStorage.getItem(keyFor(game)));
    if (save?.version !== 1) return null;
    const valid = game === "dinopinball" ? between(save.level, 1, 3) && between(save.ballNum, 1, 3)
      : game === "hiddenatlas" ? between(save.scene, 1, 6) && between(save.points, -999999, 999999)
      : game === "laststand" ? (save.run?.rules === 1 && ["day","night","over","clear"].includes(save.run.phase) || save.run?.rules === 2 && save.run.config?.mode === "survival" && ["night","over","clear"].includes(save.run.phase)) && between(save.run.wave, 1, 1000) && between(save.run.score, 0, 9999999)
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

export const POTION_SAVE_KEY = "potion-progress";
export function readPotionProgress() {
  try {
    const value = JSON.parse(localStorage.getItem(POTION_SAVE_KEY));
    if (value === null) return {level:1,score:0,submitted:0};
    if (value?.version !== undefined && value.version !== 1) throw Error("Unknown save version");
    const integer = n => Number.isSafeInteger(n) && n >= 0;
    const {level, score, submitted = 0} = value;
    if (!integer(level) || level < 1 || !integer(score) || !integer(submitted) || submitted > score) throw Error("Invalid save");
    return {level,score,submitted};
  } catch {
    return {level:1,score:0,submitted:0,recovery:true};
  }
}

// One discovery path for the menu, homepage and direct launch decisions.
// The existing validated save formats remain the source of truth.
export function savedGameStatus(game) {
  if (game === "potionpour") {
    const progress = readPotionProgress();
    if (progress.recovery) return {recovery: true, potion: true};
    return progress.level > 1 || progress.score > 0
      ? {label: `▶ CONTINUE LEVEL ${progress.level}`, potion: true} : null;
  }
  const save = readSavedGame(game);
  if (!save) return null;
  let label;
  if (game === "dinopinball") label = save.finished ? "▶ SAVE SCORE" : `▶ RESUME BALL ${save.ballNum}`;
  else if (game === "hiddenatlas") label = save.finished ? "▶ SAVE SCORE" : `▶ RESUME SCENE ${save.scene}`;
  else if (game === "parkride") label = `▶ RESUME LEVEL ${save.level}`;
  else if (game === "laststand") label = ["clear","over"].includes(save.run.phase) ? "▶ VIEW RESULT" : save.run.rules === 2 ? "▶ RESUME SURVIVAL" : `▶ RESUME WAVE ${save.run.wave}`;
  else label = `▶ RESUME ROUND ${save.round}`;
  return {label};
}
