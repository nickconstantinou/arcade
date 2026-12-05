import { refreshMedals, setupPlayers } from "./players.js";
import { readSavedGame } from "./saved-game.js";
import { POTION_SAVE_KEY, readPotionProgress, ARCADE_CSS, GAMES, boardHTML, fetchBoard, gameSelector, menuURL, shareArcade, challengeTarget } from "./arcade.js";
import { music } from "./music.js";
import { selectInstallTarget } from "./pwa.js";

const guides = {
  laststand: [
    "Defend a settlement in a miniature 3D battlefield. Build and upgrade six defence types using scrap, then start the night and watch them fight automatically. Protect the settlement across five or six waves. Campaign stars unlock 15 missions; Endless survival is the shared Arcade leaderboard mode, with stackable perks. Daily challenges use the same versioned seed for everyone; daily and campaign scores stay separate. Your run saves automatically.",
    "Tap a defence, then an open tile. Tap a placed defence to upgrade, repair or sell it. Tap Undo to reverse a build action. Start Night begins combat; use your one emergency ability and toggle 2× speed if desired. Tap Pause to save and return.",
    "Click tiles to build, or focus the battlefield and use arrow keys to select a tile and Enter to build. P or Escape pauses.",
  ],
  geartower: [
    "Help Juno the builder fox climb the construction tower and rescue Sprocket the clockwork pup from Big Bolt, a giant wind-up robot. In the Girder Yard, Bolt rolls cogs down the sloping girders: jump over them for 100 points, and grab a wrench to smash them for 300. On the Rivet Deck, walk over all eight rivets to topple Bolt while dodging sparks, and jump the gaps you leave behind. Falls from too high cost a life, and so does letting the bonus timer run out. Each loop of both stages gets faster.",
    "Use the arrow pad to walk and climb ladders, and tap Jump with your other thumb. Tap Pause above the playfield.",
    "Use Left/Right or A/D to walk, Up/Down or W/S to climb, and Space, Z or X to jump. P or Escape pauses.",
  ],
  parkride: [
    "Clear the jammed car park and get every critter home. Each car or bus drives in the direction of its arrow, but only if nothing is in the way. Vehicles that get out wait in one of five bays, and critters at the front of the queue hop into a waiting vehicle of their colour. Full vehicles drive off. If all five bays fill up and nobody at the front can board, it's gridlock and you lose a life. Passengers, full departures and cleared levels earn points, with a bonus for clearing a level without bumps. Bumps cost 20 and hints cost 50. Your run saves automatically, so you can close the game and choose Resume Level on the leaderboard to carry on.",
    "Tap a car or bus to drive it out. Tap Hint to light up a safe vehicle to move next. Tap Pause above the car park.",
    "Use the arrow keys to pick a vehicle, then press Enter or Space to drive it out. Press H for a hint. P or Escape pauses.",
  ],
  starstep: [
    "Guide Pip through four stages, from Sunbell Hills to Clockglass Keep. Stomp enemies and bosses, ride lifts, and jump into marked blocks to break them. Look for hidden gem caches and touch flags to save a checkpoint. Coins, gems, stomps and stage clears earn points. Fast clears and keeping all your lives earn bonuses.",
    "Hold or slide across the left pad with one thumb and jump with the other. Tap Run once to toggle extra speed. Hold Jump for height, then release and tap again in the air to double jump. Tap Pause above the playfield.",
    "Use Left/Right or A/D to move, Shift or X to run, and Space, Up or Z to jump. Release and press Jump again in the air to double jump. P or Escape pauses.",
  ],
  mahjong: [
    "Clear all 144 tiles. A free tile has nothing covering it and an open left or right side. Match identical faces, any two flowers, or any two seasons. Each pair is +100. Finishing earns +4,000 and a time bonus of up to +3,000. Hint costs 80, undo 150, and shuffle 350.",
    "Tap two matching bright tiles. Use Zoom for larger tiles and drag the board to see the edges.",
    "Click tiles or focus them with Tab and press Enter. H gives a hint, Z undoes and P pauses.",
  ],
  hiddenatlas: [
    "Find the illustrated objects in the tray. Rarer objects score more. An incorrect guess costs 10 points. Clear all six scenes and earn a bonus for finding everything quickly. Your progress saves automatically, so you can close the atlas and choose Resume Scene on the leaderboard.",
    "Drag to pan, pinch to zoom and double-tap an object in the scene to collect it. Swipe the bottom tray to see the full list.",
    "Drag and scroll to explore, then double-click an object. With the keyboard, Tab to the scene, move the crosshair with arrows, and press Enter to guess at the crosshair. Press P or Escape to pause.",
  ],
  shutbox: [
    "Roll the dice and shut tiles that add to the total. Shut all 12 for a 78-point bonus and keep playing until no move is possible.",
    "Tap the dice to roll, then tap tiles and press Shut tiles. Pinch to zoom and drag to rotate.",
    "Click the dice and tiles. Space or Enter rolls or shuts. Scroll to zoom and drag to rotate.",
  ],
  pacnpaint: [
    "Paint every path. Pick up a paint bucket to turn the tables on the blobs.",
    "Swipe or use the direction pad.",
    "Use the arrow keys or WASD to steer.",
  ],
  honeyheist: [
    "Grab every honey jar before time runs out. Berries stop the clock for a moment. Dodge the beetles.",
    "Use the direction pad to walk or climb and Jump to jump.",
    "Use the arrows or WASD to walk or climb and Space to jump.",
  ],
  sockhunt: [
    "Find all the odd socks in the 12 rooms before morning. Walk off the edge to move to the next room.",
    "Use the direction pad to walk or climb and Jump to jump.",
    "Use the arrows or WASD to walk or climb and Space to jump.",
  ],
  puffclimb: [
    "Puff bounces automatically. Climb as high as you can, collect stars and bounce on blobs.",
    "Slide your finger to steer Puff.",
    "Use Left and Right, A and D, or drag the mouse to steer.",
  ],
  hedgehoghop: [
    "Dodge traffic and ride logs and ducks to get five hedgehogs home.",
    "Swipe or use the direction pad. Tap the play area to hop forward.",
    "Use the arrow keys or WASD to hop.",
  ],
  bubblereef: [
    "Match at least three bubbles to pop them. Drop clusters for bonuses and clear the board before the ceiling comes down.",
    "Drag to aim and release to fire. Tap Next to swap bubbles.",
    "Aim and click, or use the arrows and Space. Press Down to swap.",
  ],
  potionpour: [
    "Sort the potions until each colour fills its own tube. Pour onto the same colour or into an empty tube. You can pour with separate pairs at the same time.",
    "Tap a source tube then a destination tube. Use Hint, Restart or + Tube as needed.",
    "Click tubes or use the number keys. Press H for a hint or R to restart the level.",
  ],
  starjet: [
    "Assemble the rocket, load six fuel pods and board to blast off. Dodge aliens and collect bonus treasure.",
    "Use the direction pad and Jet to fly, and Fire to shoot.",
    "Use the arrows or WASD to fly and Space to shoot.",
  ],
  yachtroll: [
    "Roll up to three times per turn. Hold dice between rolls and fill all 13 score boxes. Score at least 63 in the upper section for a 35-point bonus.",
    "Tap Roll, tap dice to hold them, then tap a score box.",
    "Use Space to roll, 1–5 to hold dice and click a score box.",
  ],
  regrummy: [
    "Play 13 rounds against two computer opponents. Seven cards each, one deck and a different wild rank each round from Ace to King. Meld before laying off or swapping wilds. Wild cards left in hand cost 20 points. Lowest leftover-card total wins.",
    "Tap stock or discard to draw, then select cards to meld, lay off, swap a wild or discard.",
    "Use the mouse to draw and select cards, then click the action you want.",
  ],
  dinopinball: [
    "Hit the ramp and volcano core to advance through the tables. Complete targets to trigger multiball and boost your score.",
    "Hold and release Launch. Tap either side to flip and tap Nudge to bump the table.",
    "Use the left and right arrows for flippers, hold and release Space to launch, and press Up to nudge.",
  ],
  critterkart: [
    "Race five computer rivals over three tracks. Drift for a turbo and hit item boxes for power-ups.",
    "Swipe your left thumb to steer. The kart accelerates automatically. Use Drift, Item and Brake on the right.",
    "Use arrows or WASD to drive, Space or Shift to drift, and X or E for items.",
  ],
  splatattack: [
    "Find keys, collect cocoa and ammo, and splat your way through three stages.",
    "Move with your left thumb. Drag on the right to turn, use Fire to shoot and Swap to change blasters.",
    "Use WASD to move. Click the play area to capture the mouse, then aim and click to fire. Press 1–3 to change blasters.",
  ],
};

const soundKeys = {
  pacnpaint: "pnp-muted", honeyheist: "hh-muted", sockhunt: "sh-muted",
  puffclimb: "puff-muted", hedgehoghop: "hog-muted", bubblereef: "reef-muted",
  potionpour: "potion-muted", starjet: "starjet-muted", yachtroll: "yacht-muted",
  regrummy: "rummy-muted", dinopinball: "pinball-muted", critterkart: "kart-muted",
  splatattack: "splat-muted", hiddenatlas: "atlas-muted", mahjong: "mahjong-muted", starstep: "starstep-muted", parkride: "ride-muted", geartower: "gear-muted", laststand: "laststand-muted",
};
const $ = id => document.getElementById(id);
document.head.insertAdjacentHTML("beforeend", `<style>${ARCADE_CSS}</style>`);

let result = null;
try { result = JSON.parse(sessionStorage.getItem("arcade-result")); sessionStorage.removeItem("arcade-result"); } catch {}
let selected;
let request = 0;

function selectOption(label, values, index, change) {
  const wrapper = document.createElement("label");
  const input = document.createElement("select");
  input.setAttribute("aria-label", label);
  values.forEach((text, value) => input.add(new Option(text, value)));
  input.selectedIndex = index;
  input.onchange = () => change(input.selectedIndex);
  wrapper.append(label + " ", input);
  return wrapper;
}

const safeGet = (key, fallback = null) => { try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; } };
const safeSet = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
const safeRemove = key => { try { localStorage.removeItem(key); } catch {} };

function updateOptions(game) {
  const options = $("options");
  options.replaceChildren();
  const url = new URL(game.url, location.origin);
  const target = challengeTarget();
  if (target !== null && new URLSearchParams(location.search).get("game") === game.id)
    url.searchParams.set("challenge", String(target));
  if(game.id==="laststand"&&target!==null&&new URLSearchParams(location.search).get("game")===game.id)
    url.searchParams.set("v",new URLSearchParams(location.search).get("v")??"1");
  let label = "▶ START";
  const resetRun = $("newRun");
  resetRun.hidden = true;
  resetRun.onclick = null;
  if (["regrummy","yachtroll","dinopinball","parkride","hiddenatlas","laststand"].includes(game.id)) {
    const save = readSavedGame(game.id);
    if (save) {
      if (game.id === "dinopinball") label = save.finished ? "▶ SAVE SCORE" : `▶ RESUME BALL ${save.ballNum}`;
      else if (game.id === "hiddenatlas") label = save.finished ? "▶ SAVE SCORE" : `▶ RESUME SCENE ${save.scene}`;
      else if (game.id === "parkride") label = `▶ RESUME LEVEL ${save.level}`;
      else if (game.id === "laststand") label = ["clear","over"].includes(save.run.phase) ? "▶ VIEW RESULT" : `▶ RESUME WAVE ${save.run.wave}`;
      else label = `▶ RESUME ROUND ${save.round}`;
      resetRun.hidden = false;
      resetRun.onclick = () => {
        if (!confirm("Start a new game and replace your saved run?")) return;
        const fresh = new URL(url);
        fresh.hash = "new";
        location.assign(fresh);
      };
    }
  }
  if (game.id === "critterkart") {
    const racer = Number(safeGet("kart-char", 0));
    const speed = Number(safeGet("kart-diff", 1));
    options.append(
      selectOption("Racer", ["Puff", "Otto", "Hoggy", "Rex", "Pip", "Buzz"], Number.isInteger(racer) && racer >= 0 && racer < 6 ? racer : 0,
        value => safeSet("kart-char", value)),
      selectOption("Speed", ["Easy", "Normal", "Turbo"], Number.isInteger(speed) && speed >= 0 && speed < 3 ? speed : 1,
        value => safeSet("kart-diff", value)),
    );
  }
  if (game.id === "dinopinball") {
    options.append(selectOption("Table", ["Jungle", "Cavern", "Meteor"], 0, value => url.searchParams.set("table", value)));
  }
  if (game.id === "potionpour") {
    const progress = readPotionProgress();
    if (progress.recovery) {
      $("arcadeMsg").textContent = "Saved puzzle unavailable. You can start a new run.";
      const clear = document.createElement("button");
      clear.className = "abtn";
      clear.textContent = "CLEAR SAVED RUN";
      clear.onclick = () => {
        safeRemove(POTION_SAVE_KEY);
        display(game);
      };
      options.append(clear);
    }
    if (progress?.level > 1) {
      label = `▶ CONTINUE LEVEL ${progress.level}`;
      const reset = document.createElement("button");
      reset.className = "abtn";
      reset.textContent = "NEW PUZZLE RUN";
      reset.onclick = () => {
        if (!confirm("Start from level 1? Your saved Potion Pour progress will be cleared.")) return;
        safeRemove(POTION_SAVE_KEY);
        location.assign(url);
      };
      options.append(reset);
    }
  }
  const soundKey = soundKeys[game.id];
  if (soundKey) {
    const sound = document.createElement("button");
    sound.className = "abtn";
    const paint = () => {
      const enabled = safeGet(soundKey) !== "1";
      sound.textContent = enabled ? "SOUND FX: ON" : "SOUND FX: OFF";
      sound.setAttribute("aria-pressed", String(enabled));
    };
    sound.onclick = () => {
      safeSet(soundKey, safeGet(soundKey) === "1" ? "0" : "1");
      paint();
    };
    paint();
    options.append(sound);
  }
  $("play").textContent = label;
  // Longer resume labels use a smaller size so they stay on one line.
  $("play").classList.toggle("long", label.length > 9);
  $("crt").classList.toggle("has-run", !$("newRun").hidden);
  $("play").onclick = () => location.assign(url);
}

async function display(game) {
  selected = game;
  const gameApp = new URLSearchParams(location.search).get("game") === game.id;
  selectInstallTarget(gameApp ? game : null);
  $("installTitle").textContent = gameApp ? `Install ${game.name}` : "Install Arcade";
  $("otherInstall").href = gameApp ? "/" : menuURL(game.id);
  $("otherInstall").textContent = gameApp ? "Install the whole arcade" : `Install only ${game.name}`;
  const token = ++request;
  const completed = result?.game === game.id ? result : null;
  $("logo").textContent = game.name;
  $("tag").textContent = game.tag;
  const target = new URLSearchParams(location.search).get("game") === game.id ? challengeTarget() : null;
  const message = target === null ? "" : `CHALLENGE: BEAT ${target.toLocaleString()}${game.low ? " · LOWER WINS" : ""}`;
  $("arcadeMsg").textContent = [message, completed?.summary].filter(Boolean).join(" · ");
  $("hs").innerHTML = boardHTML([], null, game.digits);
  const [goal, touch, keyboard] = guides[game.id];
  $("goal").textContent = goal;
  $("touch").textContent = touch;
  $("keyboard").textContent = keyboard;
  updateOptions(game);
  refreshMedals(game);
  $("arcadeActions").scrollTop = 0;
  const scores = await fetchBoard(game.id);
  if (request === token) $("hs").innerHTML = boardHTML(scores, completed?.highlight, game.digits);
}

const initial = new URLSearchParams(location.search).get("game");
const showHome = !GAMES.some(game => game.id === initial);
$("home").hidden = !showHome;
$("crt").hidden = showHome;
$("howto").hidden = showHome;
$("options").hidden = showHome;
$("otherInstall").hidden = showHome;
const selector = gameSelector($("gameSel"), initial, game => {
  history.replaceState(null, "", menuURL(game.id));
  display(game);
}, $("crt"));
// Use the existing selector's centre as the home link; no extra row in the
// compact game leaderboard or installed-app landscape layout.
const selectorCentre = $("gameSel").querySelector(".gs-mid");
const homeLink = document.createElement("a");
homeLink.href = "/";
homeLink.className = "gs-mid gs-home";
homeLink.setAttribute("aria-label","Arcade home");
selectorCentre.querySelector(".gs-label").textContent = "ARCADE HOME";
homeLink.append(...selectorCentre.childNodes);
selectorCentre.replaceWith(homeLink);
setupPlayers(GAMES);
if (!showHome) display(selector.game);
else selectInstallTarget(null);

$("share").onclick = event => {
  const game = new URLSearchParams(location.search).get("game");
  shareArcade(event.currentTarget, game === selected?.id ? game : null, challengeTarget());
};

const settings = $("settings");
const menuToggle = $("menuToggle");
menuToggle.onclick = () => {
  settings.showModal();
  menuToggle.setAttribute("aria-expanded", "true");
};
$("closeMenu").onclick = () => settings.close();
settings.addEventListener("close", () => {
  menuToggle.setAttribute("aria-expanded", "false");
  menuToggle.focus();
});

function updateMusic() {
  $("music").textContent = music.enabled ? "MUSIC: ON" : "MUSIC: OFF";
  $("music").setAttribute("aria-pressed", String(music.enabled));
}
updateMusic();
music.onChange(updateMusic);
$("music").onclick = () => music.toggle();
music.play("attract");

addEventListener("keydown", event => {
  if (showHome || settings.open || $("playersDialog").open || event.target.closest("select, input")) return;
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    event.preventDefault();
    $("crt")._gsGo(event.key === "ArrowLeft" ? -1 : 1);
  }
});
addEventListener("pageshow", event => {
  if (!event.persisted || showHome) return;
  display(selected);
});
