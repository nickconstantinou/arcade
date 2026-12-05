import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const source = await readFile(new URL("../public/saved-game.js", import.meta.url), "utf8");
const {savedGameStatus, saveGame, clearSavedGame, POTION_SAVE_KEY} =
  await import("data:text/javascript;base64," + Buffer.from(source).toString("base64"));
const storage = new Map();
globalThis.localStorage = {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
  removeItem: key => storage.delete(key),
};

test("shared save discovery uses existing validation and generic round saves", () => {
  storage.clear();
  assert.equal(savedGameStatus("futuregame"),null);
  saveGame("futuregame",{round:3});
  assert.deepEqual(savedGameStatus("futuregame"),{label:"▶ RESUME ROUND 3"});
  saveGame("futuregame",{round:14});
  assert.equal(savedGameStatus("futuregame"),null);
  saveGame("laststand",{run:{rules:1,wave:2,phase:"day",score:100}});
  assert.deepEqual(savedGameStatus("laststand"),{label:"▶ VIEW RETIRED SAVE"});
  saveGame("laststand",{run:{rules:1,wave:2,phase:"clear",score:100}});
  assert.deepEqual(savedGameStatus("laststand"),{label:"▶ VIEW RETIRED SAVE"});
  saveGame("laststand",{run:{rules:2,config:{mode:"survival"},wave:2,phase:"night",score:100}});
  assert.deepEqual(savedGameStatus("laststand"),{label:"▶ RESUME SURVIVAL"});
  saveGame("laststand",{run:{rules:2,config:{mode:"survival"},wave:2,phase:"clear",score:100}});
  assert.deepEqual(savedGameStatus("laststand"),{label:"▶ VIEW RESULT"});
  saveGame("laststand",{run:{rules:2,config:{mode:"survival"},wave:2,phase:"day",score:100}});
  assert.equal(savedGameStatus("laststand"),null);
  clearSavedGame("laststand");
  assert.equal(savedGameStatus("laststand"),null);
});

test("Potion Pour progress discovery preserves legacy format and recovery", () => {
  storage.clear();
  assert.equal(savedGameStatus("potionpour"),null);
  localStorage.setItem(POTION_SAVE_KEY, JSON.stringify({level:4,score:100,submitted:0}));
  assert.deepEqual(savedGameStatus("potionpour"),{label:"▶ CONTINUE LEVEL 4",potion:true});
  localStorage.setItem(POTION_SAVE_KEY, JSON.stringify({version:1,level:1,score:10,submitted:0}));
  assert.deepEqual(savedGameStatus("potionpour"),{label:"▶ CONTINUE LEVEL 1",potion:true});
  localStorage.setItem(POTION_SAVE_KEY, "broken");
  assert.deepEqual(savedGameStatus("potionpour"),{recovery:true,potion:true});
});

test("finished and resumable game-specific saves preserve labels", () => {
  storage.clear();
  saveGame("dinopinball",{level:1,ballNum:2});
  assert.deepEqual(savedGameStatus("dinopinball"),{label:"▶ RESUME BALL 2"});
  saveGame("hiddenatlas",{scene:3,points:100,finished:true});
  assert.deepEqual(savedGameStatus("hiddenatlas"),{label:"▶ SAVE SCORE"});
  saveGame("parkride",{level:4,lives:2,score:150});
  assert.deepEqual(savedGameStatus("parkride"),{label:"▶ RESUME LEVEL 4"});
});
