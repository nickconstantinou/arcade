import { profileScoreName } from "./player-credit.js";
import { observePlay, recordExit, recordProgressScore, recordResult } from "./play-points.js";

// Shared arcade bits: list of games, the game slider and leaderboard helpers.
export const GAMES = [
  { id: "shutbox", name: "SHUT THE BOX", url: "/box/#play", tag: "ROLL • FLIP • SHUT",
    footer: "HIGHEST SCORE WINS &middot; SHUT THE BOX = +78 &amp; KEEP GOING", digits: 3 },
  { id: "pacnpaint", name: "PAC 'N' PAINT", url: "/paint/#play", tag: "PAINT EVERY PATH",
    footer: "PAINT EVERY PATH &middot; GRAB A BUCKET &middot; SPLASH THE BLOBS", digits: 6 },
  { id: "honeyheist", name: "HONEY HEIST", url: "/honey/#play", tag: "CLIMB \u2022 JUMP \u2022 GRAB THE HONEY",
    footer: "COLLECT EVERY JAR &middot; BEAT THE CLOCK &middot; BEWARE THE HORNET", digits: 6 },
  { id: "sockhunt", name: "SOCK HUNT", url: "/sock/#play", tag: "EXPLORE THE HOUSE \u2022 FIND EVERY SOCK",
    footer: "12 ROOMS &middot; 25 SOCKS &middot; BACK TO BED BY 7AM", digits: 6 },
  { id: "puffclimb", name: "PUFF CLIMB", url: "/puff/#play", tag: "BOUNCE \u2022 STEER \u2022 CLIMB FOREVER",
    footer: "HOW HIGH CAN PUFF GO? &middot; STARS +10 &middot; STOMPS +50", digits: 6 },
  { id: "hedgehoghop", name: "HEDGEHOG HOP", url: "/hog/#play", tag: "CROSS THE ROAD \u2022 RIDE THE RIVER",
    footer: "GET ALL 5 HEDGEHOGS HOME &middot; BEWARE THE FOX", digits: 6 },
  { id: "bubblereef", name: "BUBBLE REEF", url: "/reef/#play", tag: "AIM \u2022 MATCH 3 \u2022 POP",
    footer: "POP 3+ TO CLEAR &middot; DROP BUBBLES FOR BIG BONUSES", digits: 6 },
  { id: "potionpour", name: "POTION POUR", url: "/potion/#play", tag: "POUR \u2022 SORT \u2022 SOLVE",
    footer: "SORT EVERY POTION &middot; FEWER MOVES = MORE POINTS", digits: 6 },
  { id: "starjet", name: "STAR JET", url: "/jet/#play", tag: "BUILD \u2022 FUEL \u2022 BLAST OFF",
    footer: "BUILD THE ROCKET &middot; COLLECT 6 FUEL PODS &middot; BLAST OFF!", digits: 6 },
  { id: "yachtroll", name: "YACHT ROLL", url: "/yacht/#play", tag: "ROLL \u2022 HOLD \u2022 SCORE BIG",
    footer: "5 DICE &middot; 13 ROUNDS &middot; UPPER 63+ = +35 BONUS", digits: 4 },
  { id: "regrummy", name: "REGIMENTAL RUMMY", url: "/rummy/#play", tag: "ACE TO KING \u2022 LOWEST WINS",
    footer: "13 ROUNDS (A\u2192K WILD) &middot; LOWEST TOTAL SCORE WINS!", digits: 3, low: true },
  { id: "dinopinball", name: "DINO PINBALL", url: "/pinball/#play", tag: "FLIP \u2022 ERUPT \u2022 MULTIBALL",
    footer: "SPELL D-I-N-O OR HIT THE VOLCANO FOR 3-BALL MULTIBALL!", digits: 6 },
  { id: "critterkart", name: "CRITTER KART", url: "/kart/#play", tag: "DRIFT \u2022 BOOST \u2022 WIN THE CUP",
    footer: "3-RACE GRAND PRIX &middot; DRIFT FOR TURBO &middot; GRAB ITEM BOXES", digits: 5 },
  { id: "splatattack", name: "SPLAT ATTACK", url: "/splat/#play", tag: "SNOWBALLS \u2022 PAINTBALLS \u2022 SPLAT!",
    footer: "3 LEVELS &middot; FIND THE KEYS &middot; SPLAT KING FROSTBEARD!", digits: 6 },
  { id: "hiddenatlas", name: "THE HIDDEN ATLAS", url: "/find/", tag: "EXPLORE • SPOT • COLLECT", digits: 6 },
  { id: "mahjong", name: "MAHJONG SOLITAIRE", url: "/mahjong/", tag: "MATCH • UNSTACK • CLEAR THE TURTLE", digits: 6 },
  { id: "geartower", name: "GEAR TOWER", url: "/gear/", tag: "CLIMB • JUMP • DODGE THE COGS", digits: 6 },
  { id: "parkride", name: "PARK & RIDE", url: "/ride/", tag: "TAP • UNJAM • FILL THE SEATS", digits: 6 },
  { id: "starstep", name: "STARSTEP TRAIL", url: "/starstep/", tag: "RUN • DOUBLE JUMP • EXPLORE", digits: 6 },
  { id: "laststand", name: "LAST STAND", url: "/laststand/", tag: "BUILD • DEFEND • SURVIVE", footer: "4-MINUTE SURVIVAL &middot; HIGHEST SCORE WINS", digits: 7 },
];

export const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const RANKS = ["1ST", "2ND", "3RD", "4TH", "5TH", "6TH", "7TH", "8TH", "9TH", "10TH"];

function timeoutSignal(ms) {
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    return AbortSignal.timeout(ms);
  }
  const controller = new AbortController();
  setTimeout(() => controller.abort(), ms);
  return controller.signal;
}

export async function fetchBoard(game) {
  try {
    const r = await fetch(`/api/scores?game=${game}`, { cache: "no-store", signal: timeoutSignal(3500) });
    if (!r.ok) throw 0;
    const {scores, ownScore = null} = await r.json();
    if (!Array.isArray(scores) || !scores.every(row => Number.isSafeInteger(row?.score)) ||
        (ownScore !== null && !Number.isSafeInteger(ownScore))) return null;
    // Keep the existing array interface used by game HUDs and leaderboards.
    return Object.assign(scores, {ownScore});
  } catch { return null; }
}

export async function postScore(game, name, score, submissionId = crypto.randomUUID(), durable = null) {
  const r = await fetch("/api/scores", { method: "POST", headers: { "Content-Type": "application/json" },
    signal: timeoutSignal(8000), body: JSON.stringify({ game, name, score, requireTopTen:true, submissionId,
      ...(durable ? {rulesVersion:durable.rulesVersion, expectedOwner:durable.expectedOwner} : {}) }) });
  if (r.status === 409) {
    if (!durable || (await r.json()).error === "score does not qualify") return null;
    throw new Error("submission outcome unknown");
  }
  if (!r.ok) throw new Error("save failed");
  const result = await r.json();
  if (durable && result.id !== submissionId) throw new Error("publication not confirmed");
  return result;
}

export const qualifies = (board, score, low = false) => !!board && (low
  ? (score >= 0 && (board.ownScore == null || score < board.ownScore) && (board.length < 10 || score < board[9].score))
  : (score > 0 && (board.ownScore == null || score > board.ownScore) && (board.length < 10 || score > board[9].score)));

export function boardHTML(board, highlight, width = 3) {
  if (!board) return `<tr><td colspan="3">HIGH SCORES OFFLINE</td></tr>`;
  let h = "";
  for (let i = 0; i < 10; i++) {
    const e = board[i];
    const name = e ? esc(e.name.padEnd(10, ".")) : "..........";
    const sc = e ? String(e.score).padStart(width, "0") : "-".repeat(width);
    h += `<tr class="c${i % 6}${e && e.id === highlight ? " hi" : ""}"><td class="r">${RANKS[i]}</td><td>${name}</td><td class="r">${sc}</td></tr>`;
  }
  return h;
}

// "< GAME NAME >" slider with dots; swipe left/right on `swipeEl` too.
export function gameSelector(el, currentId, onChange, swipeEl) {
  let i = Math.max(0, GAMES.findIndex(g => g.id === currentId));
  el.innerHTML = `<div class="gamesel">
      <button class="gs-arrow" data-d="-1" aria-label="Previous game">&#9664;</button>
      <div class="gs-mid"><div class="gs-label">SELECT GAME</div><div class="gs-dots"></div></div>
      <button class="gs-arrow" data-d="1" aria-label="Next game">&#9654;</button>
    </div>`;
  const dots = el.querySelector(".gs-dots");
  const draw = () => { dots.innerHTML = GAMES.map((_, k) => `<span class="${k === i ? "on" : ""}"></span>`).join(""); };
  const go = d => { i = (i + d + GAMES.length) % GAMES.length; draw(); onChange(GAMES[i], d); };
  el.querySelectorAll(".gs-arrow").forEach(b => b.onclick = () => go(+b.dataset.d));
  if (swipeEl && !swipeEl._gsSwipe) {
    swipeEl._gsSwipe = true;
    let sx = null, sy = 0;
    swipeEl.addEventListener("touchstart", e => { if (e.target.closest("input,button,a,select,summary")) { sx = null; return; } sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    swipeEl.addEventListener("touchend", e => {
      if (sx == null) return;
      const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) swipeEl._gsGo?.(dx < 0 ? 1 : -1);
      sx = null;
    });
  }
  if (swipeEl) swipeEl._gsGo = go;
  draw();
  return { get game() { return GAMES[i]; } };
}

const leaderboardPanel = "#crt:has(#gameSel:not([hidden]) .gamesel):not(:has(#entry:not([hidden])))";

export const ARCADE_CSS = `
  .gamesel { display: flex; align-items: center; justify-content: center; gap: clamp(6px, 2.5vw, 18px); }
  .gs-arrow { font-family: inherit; background: none; border: none; color: #ffcc33; font-size: 1.6em; cursor: pointer; padding: 6px 10px; min-height: 44px; min-width: 44px; }
  .gs-label { color: #888; font-size: .8em; letter-spacing: .04em; }
  .gs-dots { display: flex; gap: clamp(4px, 1.3vw, 8px); justify-content: center; margin-top: 7px; }
  .gs-dots span { width: clamp(5px, 1.7vw, 10px); height: clamp(5px, 1.7vw, 10px); background: #444; display: inline-block; }
  .gs-dots span.on { background: #ffcc33; }
  /* Keep the selector and score columns anchored as game-specific actions change. */
  ${leaderboardPanel} {
    --score-row: clamp(16px, 4.1dvh, 36px);
    box-sizing: border-box;
    width: min(580px, 100%);
    height: min(780px, 100%);
    padding: clamp(14px, 2.4dvh, 26px) clamp(14px, 4vw, 28px);
    display: grid;
    row-gap: clamp(5px, 1.3dvh, 14px);
    grid-template: "selector" clamp(44px, 6dvh, 54px)
                   "title" clamp(36px, 5.5dvh, 52px)
                   "tag" clamp(24px, 3.6dvh, 34px)
                   "heading" clamp(20px, 3dvh, 30px)
                   "scores" calc(10 * var(--score-row))
                   "message" auto
                   "actions" minmax(64px, 1fr) / minmax(0, 1fr);
    font-size: clamp(9px, min(2.9vw, 2.5dvh), 14px);
    line-height: 1.3;
    touch-action: pan-y;
  }
  ${leaderboardPanel} #gameSel { grid-area: selector; align-self: center; }
  ${leaderboardPanel} #logo { grid-area: title; align-self: center; margin: 0; letter-spacing: 0;
      font-size: clamp(12px, min(4.6vw, 5.2dvh), 28px); }
  ${leaderboardPanel} #tag { display: block; grid-area: tag; align-self: center; margin: 0; color: #5dff8f; font-size: .85em; }
  ${leaderboardPanel} #boardWrap { display: contents; }
  ${leaderboardPanel} h2 { grid-area: heading; align-self: end; margin: 0; font-size: 1em; letter-spacing: .04em; }
  ${leaderboardPanel} #hs { grid-area: scores; align-self: center; width: min(100%, 30em); height: calc(10 * var(--score-row)); table-layout: fixed; }
  ${leaderboardPanel} #hs tr { height: var(--score-row); }
  ${leaderboardPanel} #hs td { padding: 0 4px; }
  ${leaderboardPanel} #hs td[colspan] { vertical-align: middle; line-height: var(--score-row); }
  ${leaderboardPanel} #hs td:first-child:not([colspan]) { width: 22%; }
  ${leaderboardPanel} #hs td:last-child:not([colspan]) { width: 32%; }
  ${leaderboardPanel} #arcadeMsg { grid-area: message; min-height: 0; margin: 0; align-self: center; }
  ${leaderboardPanel} #arcadeMsg:empty { display: none; }
  ${leaderboardPanel} #arcadeActions { grid-area: actions; display: flex; flex-direction: column; align-items: center; justify-content: safe center; gap: 8px; overflow: auto; }
  ${leaderboardPanel} #arcadeActions > * { flex-shrink: 0; }
  /* A saved run adds a New Game button, so give the action area a little more room. */
  ${leaderboardPanel}.has-run { --score-row: clamp(16px, 3.5dvh, 31px); }
  ${leaderboardPanel} #arcadeActions .start { margin: 4px auto; padding: 8px 12px; }
  @media (min-width: 490px) and (max-height: 500px) {
    ${leaderboardPanel} {
      --score-row: clamp(12px, 4.4dvh, 21px);
      padding: 10px 16px;
      row-gap: 4px;
      grid-template: "selector selector" 40px
                     "title title" 2.5em
                     "tag tag" 2.0em
                     "heading message" 1.6em
                     "scores actions" calc(10 * var(--score-row)) / minmax(0, 11fr) minmax(0, 9fr);
      column-gap: 12px;
    }
    ${leaderboardPanel} #arcadeMsg { overflow: auto; }
  }
`;

// Stop the phone's "back" edge-swipe from throwing away a game in progress.
//  - while a game is active we keep one extra history entry; a back gesture/button pops it and pauses instead
//  - touches that start right at the screen edge are not allowed to become the browser's back swipe (iOS Safari)
//  - overscroll navigation is switched off
export function guardBack(isActive, onBack) {
  const path = location.pathname.replace(/\/index\.html$/, "/");
  const game = GAMES.find(entry => new URL(entry.url, location.origin).pathname === path);
  if (game) observePlay(game.id, isActive);
  document.documentElement.style.overscrollBehavior = "none";
  document.body.style.overscrollBehavior = "none";
  let armed = false;
  // history entries only count if added during a user gesture, so arm on taps / key presses
  const arm = () => { if (!armed && isActive()) { history.pushState({ arcadeGuard: true }, "", location.href); armed = true; } };
  addEventListener("pointerdown", arm, true);
  addEventListener("keydown", arm, true);
  addEventListener("popstate", () => {
    if (!armed) return;
    armed = false;
    if (isActive()) onBack(); else history.back();   // not playing any more: let the back go through
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden && isActive()) onBack(); });
  addEventListener("touchstart", e => {
    if (!isActive() || e.target.closest?.("button, input, a, .pbtn")) return;
    const x = e.touches[0].clientX;
    if (x < 30 || x > innerWidth - 30) e.preventDefault();
  }, { passive: false });
}

// Stop double-tap / pinch from zooming the page (iOS ignores user-scalable=no), e.g. when
// tapping the on-screen arrows quickly. Pointer events still fire, so rapid taps keep working.
export function blockZoom() {
  if (window.__zoomBlocked) return; window.__zoomBlocked = true;
  document.head.insertAdjacentHTML("beforeend", "<style>button { touch-action: manipulation; } .pbtn, .dpad, #pad, canvas { touch-action: none; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }</style>");
  const stop = e => {
    if (e.target.closest?.("canvas, .pbtn, .dpad, #pad")) e.preventDefault();
  };
  document.addEventListener("dblclick", stop, { passive: false });
  document.addEventListener("gesturestart", stop, { passive: false });
  let lastEnd = 0;
  document.addEventListener("touchend", e => {
    // Only preventDefault on rapid arrow-pad taps (which use pointerdown, not click);
    // calling preventDefault on buttons/cards swallows their synthetic click events on iOS.
    if (!e.target.closest?.(".pbtn, .dpad, #pad")) return;
    if (e.timeStamp - lastEnd < 400) e.preventDefault();
    lastEnd = e.timeStamp;
  }, { passive: false });
}
blockZoom();

document.head.insertAdjacentHTML("beforeend", `<style>
  #arcade.shared-pause #crt { box-sizing: border-box; width: min(380px, 100%); padding: 20px 12px; }
  #arcade.shared-pause #logo { font-size: clamp(14px, 4vw, 20px); }
  #arcade.shared-pause #arcadeActions { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; }
  #arcade.shared-pause #arcadeActions .abtn { min-height: 44px; margin: 0; }
</style>`);

export const menuURL = game => `/?game=${encodeURIComponent(game)}`;
export function challengeURL(path, target = null, origin = location.origin) {
  const url = new URL(path, origin);
  if (Number.isSafeInteger(target) && target >= 0 && target <= 9999999) {
    url.searchParams.set("challenge", String(target));
    if ((url.pathname === "/laststand/" || url.searchParams.get("game") === "laststand") && !url.searchParams.has("v"))
      url.searchParams.set("v", "2");
  }
  return url;
}
export function challengeTarget(search = location.search) {
  const target = new URLSearchParams(search).get("challenge");
  return target !== null && /^\d{1,7}$/.test(target) ? Number(target) : null;
}

const shareFeedback = new WeakMap();

export async function shareArcade(button, gameId, target = null, rulesVersion = null) {
  const game = GAMES.find(entry => entry.id === gameId);
  const challenge = game && Number.isSafeInteger(target) && target >= 0 && target <= 9999999;
  const link = challengeURL(game ? menuURL(game.id) : "/", challenge ? target : null);
  if (challenge && game.id === "laststand") {
    const params = new URLSearchParams(location.search);
    const incoming = params.get("game") === game.id && challengeTarget() !== null ? params.get("v") ?? "1" : null;
    link.searchParams.set("v", String(rulesVersion ?? incoming ?? 2));
  }
  const url = link.href;
  const title = challenge ? `Beat ${target.toLocaleString()} in ${game.name}` : game?.name || "Arcade";
  const label = button.dataset.shareLabel || button.textContent;
  button.dataset.shareLabel = label;
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({title, url});
      return;
    } catch (error) {
      if (error.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    clearTimeout(shareFeedback.get(button));
    button.textContent = "Copied";
    shareFeedback.set(button, setTimeout(() => { button.textContent = label; }, 1800));
  } catch {
    window.prompt("Copy this link", url);
  }
}


export async function returnToMenu(game, summary = "", highlight = null) {
  const credit = recordExit(game);
  if (credit) {
    // Give the final points update a chance to land before the leaderboard reads the balance.
    await Promise.race([credit, new Promise(resolve => setTimeout(resolve, 450))]);
  }
  // Carry the result across navigation as text. Scores themselves stay in the API.
  const nodes = new DOMParser().parseFromString(summary, "text/html");
  try { sessionStorage.setItem("arcade-result", JSON.stringify({game, summary: nodes.body.textContent, highlight})); } catch {}
  const destination = new URL(menuURL(game), location.origin);
  for (const [key, value] of new URLSearchParams(location.search)) {
    if (key !== "game" && key !== "player") destination.searchParams.append(key, value);
  }
  if (game === "laststand" && challengeTarget() !== null && !destination.searchParams.has("v"))
    destination.searchParams.set("v", "1");
  const go = () => location.replace(destination.pathname + destination.search);
  // A direct launch can have its initial game entry skipped by browser back navigation.
  const cameFromMenu = document.referrer && new URL(document.referrer).origin === location.origin &&
    ["/", "/index.html"].includes(new URL(document.referrer).pathname);
  if (!history.state?.arcadeGuard || !cameFromMenu) { go(); return; }
  // Remove the temporary back-to-pause entry before replacing the game page.
  addEventListener("popstate", event => {
    event.stopImmediatePropagation();
    go();
  }, {capture: true, once: true});
  history.back();
}

let closeActiveModal;
function manageModal(overlay, label, first, escape) {
  closeActiveModal?.();
  const previous = document.activeElement;
  const blocked = [];
  for (let node = overlay; node && node !== document.body; node = node.parentElement) {
    for (const sibling of node.parentElement.children) {
      if (sibling !== node && !sibling.inert) {
        sibling.inert = true;
        blocked.push(sibling);
      }
    }
  }
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", label);
  const onKey = event => {
    if (escape && (event.key === "Escape" || (label === "Paused" && event.key.toLowerCase() === "p"))) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) escape();
      return;
    }
    if (event.key !== "Tab") {
      if (!overlay.contains(event.target)) {
        event.stopPropagation();
        if ([" ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) event.preventDefault();
      }
      return;
    }
    const targets = [...overlay.querySelectorAll("button, input, a[href], [tabindex]")]
      .filter(el => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length);
    if (!targets.length) { event.preventDefault(); return; }
    const index = targets.indexOf(document.activeElement);
    if (index === -1 || (event.shiftKey ? index === 0 : index === targets.length - 1)) {
      event.preventDefault();
      (event.shiftKey ? targets.at(-1) : targets[0]).focus();
    }
  };
  const stopBubble = event => { event.stopPropagation(); };
  let closed = false;
  const observer = new MutationObserver(() => {
    if (!overlay.classList.contains("show")) close();
  });
  const close = () => {
    if (closed) return;
    closed = true;
    observer.disconnect();
    document.removeEventListener("keydown", onKey, true);
    overlay.removeEventListener("keydown", stopBubble);
    for (const el of blocked) el.inert = false;
    for (const attr of ["role","aria-modal","aria-label"]) overlay.removeAttribute(attr);
    if (closeActiveModal === close) closeActiveModal = null;
    if (previous?.focus && !overlay.contains(previous)) previous.focus({preventScroll:true});
  };
  closeActiveModal = close;
  observer.observe(overlay,{attributes:true,attributeFilter:["class"]});
  document.addEventListener("keydown", onKey, true);
  overlay.addEventListener("keydown", stopBubble);
  first.focus({preventScroll:true});
  return close;
}

export function savedScoreName() {
  try {
    return (profileScoreName() || localStorage.getItem("pnp-name") || "").trim().toUpperCase()
      .replace(/[^A-Z0-9 .!?'&_-]/g, "").slice(0, 10);
  } catch { return ""; }
}

export function celebrateScore(container) {
  // A non-interactive burst behind the result copy and controls.
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const burst = document.createElement("div");
  burst.className = "score-confetti";
  burst.setAttribute("aria-hidden", "true");
  const colors = ["#ffcb42","#ff638f","#57e8bb","#65c9ff","#dc8cff"];
  for (let i = 0; i < 26; i++) {
    const piece = document.createElement("i");
    const angle = (i*137.5)*Math.PI/180, radius = 48+(i%8)*11;
    piece.style.setProperty("--x", Math.round(Math.cos(angle)*radius)+"px");
    piece.style.setProperty("--y", Math.round(Math.sin(angle)*radius)+"px");
    piece.style.setProperty("--spin", (i%2?1:-1)*(140+i*19)+"deg");
    piece.style.setProperty("--color", colors[i%colors.length]);
    burst.append(piece);
  }
  container.append(burst);
  setTimeout(() => burst.remove(), 1200);
}

document.head.insertAdjacentHTML("beforeend", `<style>
  .score-confetti { position: fixed; inset: 0; pointer-events: none; overflow: hidden; z-index: 2; }
  .score-confetti i { position: absolute; left: 50%; top: 45%; width: 8px; height: 5px;
    background: var(--color); animation: score-burst 1s ease-out both; }
  @keyframes score-burst {
    from { transform: translate(0, 0) rotate(0); opacity: 1; }
    75% { opacity: 1; }
    to { transform: translate(var(--x), var(--y)) rotate(var(--spin)); opacity: 0; }
  }
  @media(prefers-reduced-motion: reduce){ .score-confetti { display: none; } }
</style>`);

function showSavedScore(overlay, actions, score, result) {
  const message = document.getElementById("arcadeMsg");
  message.textContent = result.rank <= 10 && result.rank >= 1
    ? `HIGH SCORE! · #${result.rank} · ${score.toLocaleString()}`
    : `SCORE SAVED! · ${score.toLocaleString()}`;
  const next = document.createElement("button");
  next.type = "button";
  next.className = "abtn primary";
  next.textContent = "CONTINUE";
  actions.replaceChildren(next);
  celebrateScore(overlay);
  return new Promise(resolve => {
    const done = () => { close(); resolve(result.id); };
    const close = manageModal(overlay, message.textContent, next, done);
    next.onclick = done;
  });
}

export async function offerScore(game, score, low = false, {celebrate = true} = {}) {
  const submissionId = crypto.randomUUID();
  // Potion Pour offers scores when leaving an ongoing save.
  if (game === "potionpour") recordProgressScore(game, score);
  else recordResult(game, score);
  if (low ? score < 0 : score <= 0) return null;
  const overlay = document.getElementById("arcade");
  const actions = document.getElementById("arcadeActions");
  overlay.classList.remove("shared-pause");
  document.getElementById("entry").hidden = true;
  document.getElementById("arcadeMsg").textContent = `SCORE ${score} · CHECKING LEADERBOARD`;
  const skip = document.createElement("button");
  skip.type = "button";
  skip.className = "abtn";
  skip.textContent = "SKIP & RETURN";
  actions.replaceChildren(skip);
  overlay.classList.add("show");
  const close = manageModal(overlay, "Game result", skip, () => skip.click());
  const decision = await Promise.race([
    fetchBoard(game),
    new Promise(resolve => { skip.onclick = () => resolve(false); }),
  ]);
  skip.onclick = null;
  close();
  if (!qualifies(decision, score, low)) return null;
  const name = savedScoreName();
  if (name) {
    const message = document.getElementById("arcadeMsg");
    message.textContent = `SCORE ${score} · SAVING`;
    message.tabIndex = -1;
    actions.replaceChildren();
    const saving = manageModal(overlay, "Saving score", message);
    try {
      const result = await postScore(game, name, score, submissionId);
      saving();
      if (!result) return null;
      return celebrate ? showSavedScore(overlay, actions, score, result) : result.id;
    } catch {
      saving();
      return submitScore(game, score, "COULD NOT SAVE AUTOMATICALLY · TRY AGAIN OR SKIP", {celebrate, submissionId});
    }
  }
  return submitScore(game, score, "", {celebrate, submissionId});
}

// Preserve imports used by existing game pages.
export { POTION_SAVE_KEY, readPotionProgress } from "./saved-game.js";

export function showPause(game, resume, leave = () => returnToMenu(game)) {
  const overlay = document.getElementById("arcade");
  const actions = document.getElementById("arcadeActions");
  document.getElementById("entry").hidden = true;
  document.getElementById("arcadeMsg").textContent = "PAUSED";
  const button = (label, className, onClick) => {
    const element = document.createElement("button");
    element.type = "button";
    element.textContent = label;
    element.className = className;
    element.onclick = onClick;
    return element;
  };
  let close;
  const resumeButton = button("RESUME", "abtn primary", () => {
    close?.();
    overlay.classList.remove("show", "shared-pause");
    resume();
  });
  const leaveButton = button("MAIN MENU", "abtn", () => {
    resumeButton.disabled = leaveButton.disabled = true;
    close?.();
    leave();
  });
  overlay.classList.add("shared-pause");
  const shareButton = button("Share", "abtn", event => shareArcade(event.currentTarget, game));
  shareButton.setAttribute("aria-live", "polite");
  actions.replaceChildren(resumeButton, leaveButton, shareButton);
  overlay.classList.add("show");
  close = manageModal(overlay, "Paused", resumeButton, () => resumeButton.click());
}

export function submitScore(game, score, note = "", {celebrate = true, submissionId = crypto.randomUUID(), durable = null} = {}) {
  const $ = id => document.getElementById(id);
  $("arcade").classList.remove("shared-pause");
  $("arcadeMsg").textContent = "";
  $("arcadeActions").replaceChildren();
  $("entry").hidden = false;
  $("entryInfo").textContent = note ? `SCORE ${score} · ${note}` : `SCORE ${score}`;
  $("arcade").classList.add("show");
  const input = $("entryName");
  const save = $("entrySave");
  const skip = $("entrySkip");
  skip.textContent = durable ? "KEEP RESULT & RETURN" : "SKIP & RETURN";
  input.value = durable?.name ?? savedScoreName();
  input.readOnly = !!durable?.name;
  const close = manageModal($("arcade"), "Save score", input, () => { if (!skip.disabled) skip.click(); });
  return new Promise(resolve => {
    const done = (result, pending = false) => {
      save.onclick = skip.onclick = input.onkeydown = null;
      $("entry").hidden = true;
      close();
      input.readOnly = false;
      if (durable) {
        resolve(pending ? {status:"pending"} : result
          ? {status:"published",id:result.id} : {status:"rejected"});
      } else {
        resolve(result && celebrate ? showSavedScore($("arcade"), $("arcadeActions"), score, result) : result?.id ?? null);
      }
    };
    save.onclick = async () => {
      if (save.disabled) return;
      const name = input.value.trim();
      if (!name) { input.focus(); return; }
      save.disabled = skip.disabled = true;
      try {
        let expectedOwner;
        if (durable) {
          expectedOwner = await durable.prepare(name);
          input.readOnly = true;
        }
        const result = await postScore(game, name, score, submissionId,
          durable && {rulesVersion:durable.rulesVersion, expectedOwner});
        if (result) { try { localStorage.setItem("pnp-name", name); } catch {} }
        done(result);
      } catch {
        $("entryInfo").textContent = durable
          ? "COULD NOT SAVE. TRY AGAIN OR KEEP RESULT."
          : "COULD NOT SAVE. TRY AGAIN.";
      } finally {
        save.disabled = skip.disabled = false;
      }
    };
    skip.onclick = () => done(null, true);
    input.oninput = () => { input.value = input.value.toUpperCase().replace(/[^A-Z0-9 .!?'&_-]/g, "").slice(0, 10); };
    input.onkeydown = event => {
      if (event.key === "Enter") { event.preventDefault(); save.click(); }
    };
  });
}
