import { offerScore, guardBack, returnToMenu, showPause } from "../arcade.js";
import { recordResult } from "../play-points.js";
import { music } from "../music.js";
import { available, COST, FACES, legalPairs, matches, newDeal, scoreFor, shuffledDeal, TURTLE } from "./rules.mjs";

const ID = "mahjong";
const $ = id => document.getElementById(id);
const table = $("table"), surface = $("board"), controls = $("game");
const inks = {red:"#a32f29", green:"#216349", blue:"#205375", black:"#282f2a"};
const pattern = [
  [],[[20,25]],[[20,15],[20,35]],[[12,12],[20,25],[28,38]],
  [[12,15],[28,15],[12,35],[28,35]],[[12,13],[28,13],[20,25],[12,37],[28,37]],
  [[12,12],[28,12],[12,25],[28,25],[12,38],[28,38]],
  [[12,13],[20,13],[28,13],[20,25],[12,36],[20,36],[28,36]],
  [[13,10],[27,10],[13,20],[27,20],[13,30],[27,30],[13,40],[27,40]],
  [[10,13],[20,13],[30,13],[10,25],[20,25],[30,25],[10,37],[20,37],[30,37]],
];

function faceArt({suit,rank}) {
  const label = (value,color=inks.black) => `<text x="5" y="9" font-size="8" fill="${color}" font-family="system-ui" font-weight="700">${value}</text>`;
  const glyph = (value,y,color,size) => `<text x="20" y="${y}" fill="${color}" text-anchor="middle" font-size="${size}" font-family="serif" font-weight="bold">${value}</text>`;
  if (suit === "dots") {
    return label(rank,inks.blue)+pattern[rank].map(([x,y],i) => {
      const red = rank===1 || (rank===5 && i===2) || (rank===9 && i>5);
      const color = red ? inks.red : i%3===1 ? inks.blue : inks.green;
      const radius = rank===1 ? 11 : rank>=7 ? 3.8 : 5.3;
      return `<circle cx="${x}" cy="${y}" r="${radius}" fill="none" stroke="${color}" stroke-width="1.6"/><circle cx="${x}" cy="${y}" r="${radius*.48}" fill="${color}"/>`;
    }).join("");
  }
  if (suit === "bamboo") {
    if (rank===1) return label(1,inks.green)+`<path fill="${inks.green}" d="M9 32c4-8 9-15 17-14l2-6 4 4-2 4 5 1-6 3c-2 9-13 11-17 17l2-10z"/><path fill="none" stroke="${inks.red}" stroke-width="2" d="M14 39l6-3m0-8 5-5"/><circle cx="29" cy="18" r="1" fill="#fff5d7"/>`;
    return label(rank,inks.green)+pattern[rank].map(([x,y],i) =>
      `<path d="M${x} ${y-3.8}v7.6" stroke="${i===2 && rank%2 ? inks.red : inks.green}" stroke-width="2.7" stroke-linecap="round"/><path d="M${x-2} ${y}h4" stroke="${inks.blue}" stroke-width="1"/>`
    ).join("");
  }
  if (suit==="characters") return label(rank)+glyph("一二三四五六七八九"[rank-1],23,inks.black,17)+glyph("萬",41,inks.red,18);
  if (suit==="winds") return label("ESWN"[rank-1])+glyph("東南西北"[rank-1],36,inks.black,25);
  if (suit==="dragons") {
    if (rank===3) return label("W",inks.blue)+`<rect x="10" y="13" width="20" height="27" rx="2" fill="none" stroke="${inks.blue}" stroke-width="3"/><rect x="14" y="17" width="12" height="19" fill="none" stroke="${inks.blue}" stroke-width="1"/>`;
    return label(rank===1 ? "R" : "G")+glyph(rank===1 ? "中" : "發",36,rank===1 ? inks.red : inks.green,25);
  }
  const flower = suit==="flowers";
  const petal = [inks.red,inks.blue,"#b67624",inks.green][rank-1];
  const ornament = flower ? `<path d="M19 42q4-10 2-21m-1 13-8-4m9 5 8-5" fill="none" stroke="${inks.green}" stroke-width="2"/>`
    + [0,72,144,216,288].map(angle => `<ellipse cx="20" cy="17" rx="3.5" ry="6" fill="${petal}" transform="rotate(${angle} 20 23)"/>`).join("")
    + '<circle cx="20" cy="23" r="3" fill="#c59332"/>'
    : glyph("春夏秋冬"[rank-1],36,petal,22);
  return label((flower ? "F" : "S")+rank,flower ? inks.red : inks.blue)+ornament;
}

const art = FACES.map(face => `<svg viewBox="0 0 40 50" aria-hidden="true">${faceArt(face)}</svg>`);
const initial = newDeal().board;
let board = new Map(initial), history = [], selection = null, hinted = [], candidates = [];
let state = "playing", penalties = 0, elapsed = 0, started = null, zoom = 1, audio;
const buttons = TURTLE.map(({id,x,y,z}) => {
  const tile = document.createElement("button");
  tile.className = "tile";
  tile.type = "button";
  tile.style.left = `${(x+1)*6.49+0.55+z*.47}%`;
  tile.style.top = `${y*11.32+4.5-z*.64}%`;
  tile.style.zIndex = z+1;
  tile.onclick = () => pick(id);
  surface.append(tile);
  return tile;
});

function clock() {
  return Math.floor((elapsed+(started===null ? 0 : performance.now()-started))/1000);
}
function displayTime() {
  const seconds = clock();
  return `${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,"0")}`;
}
function startClock() { started ??= performance.now(); }
function stopClock() {
  if (started!==null) elapsed += performance.now()-started;
  started = null;
}
function sound(frequency) {
  if (localStorage.getItem("mahjong-muted")==="1") return;
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  audio ??= new Audio();
  if (audio.state==="suspended") audio.resume().catch(() => {});
  const note=audio.createOscillator(), gain=audio.createGain(), now=audio.currentTime;
  note.type="sine";
  note.frequency.value=frequency;
  gain.gain.setValueAtTime(.13,now);
  gain.gain.exponentialRampToValueAtTime(.001,now+.14);
  note.connect(gain).connect(audio.destination);
  note.start(now);
  note.stop(now+.15);
}

function resize() {
  const fit=Math.min(table.clientWidth-10,(table.clientHeight-10)*770/530,960);
  const size=Math.max(fit,100)*zoom;
  surface.style.setProperty("--board-width",`${size}px`);
  surface.style.setProperty("--board-margin",`${Math.max(5,(table.clientHeight-size*530/770)/2)}px`);
}
new ResizeObserver(resize).observe(table);

function render(message) {
  candidates=legalPairs(board);
  for (const [id,button] of buttons.entries()) {
    const face=board.get(id), free=available(board,id);
    button.hidden=face===undefined;
    if (button.hidden) continue;
    button.classList.toggle("free",free);
    button.classList.toggle("blocked",!free);
    button.classList.toggle("selected",selection===id);
    button.classList.toggle("hinted",hinted.includes(id));
    button.setAttribute("aria-label",`${FACES[face].name}, ${free ? "free" : "blocked"}`);
    button.setAttribute("aria-pressed",String(selection===id));
    button.tabIndex=free ? 0 : -1;
    if (button.dataset.face!==String(face)) {
      button.innerHTML=art[face];
      button.dataset.face=face;
    }
  }
  $("tiles").textContent=board.size;
  $("score").textContent=scoreFor(board.size,clock(),penalties).toLocaleString("en-GB");
  $("time").textContent=displayTime();
  $("hint").disabled=!candidates.length || hinted.length>0;
  $("undo").disabled=!history.length;
  $("shuffle").disabled=!board.size;
  $("status").textContent=!board.size ? "Turtle cleared!"
    : !candidates.length ? "No legal pairs. Try Undo, Shuffle or Restart."
    : message ?? `${candidates.length} available ${candidates.length===1 ? "pair" : "pairs"}`;
}

function pick(id) {
  if (state!=="playing") return;
  startClock();
  if (!available(board,id)) { render("That tile is blocked."); return; }
  const previous=selection;
  selection=previous===id ? null : id;
  if (!hinted.includes(id)) hinted=[];
  if (previous===null || selection===null || !matches(board.get(previous),board.get(id))) {
    sound(380);
    render(previous!==null && selection!==null ? "Choose a matching free tile." : undefined);
    return;
  }
  history.push(new Map(board));
  board.delete(previous);
  board.delete(id);
  selection=null;
  hinted=[];
  sound(650);
  if (!board.size) stopClock();
  render();
  if (board.size) {
    if (document.activeElement===document.body) {
      buttons.find(button => !button.hidden && button.tabIndex===0)?.focus({preventScroll:true});
    }
    return;
  }
  state="complete";
  recordResult(ID, scoreFor(0,clock(),penalties));
  music.jingle("fanfare");
  $("finished").textContent=`${scoreFor(0,clock(),penalties).toLocaleString("en-GB")} points · ${displayTime()}`;
  $("completeDialog").showModal();
}

$("hint").onclick=() => {
  if (state!=="playing" || !candidates.length || hinted.length) return;
  startClock();
  selection=null;
  hinted=candidates[0];
  penalties+=COST.hint;
  sound(510);
  render("Matching pair highlighted · −80");
};
$("undo").onclick=() => {
  if (state!=="playing" || !history.length) return;
  board=history.pop();
  selection=null;
  hinted=[];
  penalties+=COST.undo;
  sound(330);
  render("Last move undone · −150");
};
$("shuffle").onclick=() => {
  if (state!=="playing" || !board.size) return;
  startClock();
  const next=shuffledDeal(board);
  history.push(new Map(board));
  board=next.board;
  selection=null;
  hinted=[];
  penalties+=COST.shuffle;
  sound(460);
  render(next.restacked ? "Remaining tiles re-stacked · −350" : "Remaining tiles shuffled · −350");
};

const zoomButton = $("zoom");

function moveView(nextZoom, from, to = from) {
  const x = (table.scrollLeft + from.x - surface.offsetLeft) / surface.offsetWidth;
  const y = (table.scrollTop + from.y - surface.offsetTop) / surface.offsetHeight;
  zoom = Math.max(1, Math.min(4, nextZoom));
  resize();
  table.scrollTo(surface.offsetLeft + x * surface.offsetWidth - to.x,
                 surface.offsetTop + y * surface.offsetHeight - to.y);
  zoomButton.setAttribute("aria-pressed", String(zoom > 1));
  zoomButton.textContent = zoom > 1 ? "Fit" : "Zoom";
}

zoomButton.onclick = () => {
  const center = { x: table.clientWidth / 2, y: table.clientHeight / 2 };
  moveView(zoom > 1 ? 1 : 2, center);
};

function tablePoint(event) {
  const rect = table.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

function gesture() {
  const [first, second] = pointers.values();
  if (!second) return { center: first, span: 0 };
  return {
    center: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
    span: Math.hypot(first.x - second.x, first.y - second.y),
  };
}

const pointers = new Map();
let dragged = false;

table.addEventListener("pointerdown", event => {
  if (event.button !== 0 || pointers.size >= 2) return;
  if (!pointers.size) dragged = false;
  pointers.set(event.pointerId, tablePoint(event));
  if (pointers.size === 2) {
    dragged = true;
    for (const id of pointers.keys()) table.setPointerCapture(id);
  }
});

table.addEventListener("pointermove", event => {
  if (!pointers.has(event.pointerId)) return;
  const point = tablePoint(event);
  const previous = pointers.get(event.pointerId);
  if (!dragged && Math.hypot(point.x - previous.x, point.y - previous.y) < 6) return;
  if (!dragged) table.setPointerCapture(event.pointerId);
  dragged = true;
  const before = gesture();
  pointers.set(event.pointerId, point);
  const after = gesture();
  if (before.span && after.span) {
    moveView(zoom * after.span / before.span, before.center, after.center);
  } else {
    table.scrollBy(before.center.x - after.center.x, before.center.y - after.center.y);
  }
});

for (const type of ["pointerup", "pointercancel"]) {
  window.addEventListener(type, event => pointers.delete(event.pointerId));
}

table.addEventListener("click", event => {
  if (dragged && event.detail) event.stopImmediatePropagation();
}, true);

table.addEventListener("wheel", event => {
  if (!event.ctrlKey && !event.metaKey) return;
  event.preventDefault();
  const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? table.clientHeight : 1);
  moveView(zoom * Math.exp(-delta / 250), tablePoint(event));
}, { passive: false });

const restart=$("restartDialog");
let restartClock=false;
$("restart").onclick=() => {
  if (state!=="playing") return;
  restartClock=started!==null;
  stopClock();
  restart.returnValue="cancel";
  restart.showModal();
};
restart.onclose=() => {
  if (restart.returnValue!=="restart") { if (restartClock) startClock(); return; }
  board=new Map(initial);
  history=[];
  selection=null;
  hinted=[];
  started=null;
  elapsed=0;
  penalties=0;
  render();
};
const complete=$("completeDialog");
complete.addEventListener("cancel",event => event.preventDefault());
complete.onclose=async () => {
  if (state!=="complete") return;
  state="done";
  controls.inert=true;
  music.play(null);
  const score=scoreFor(0,clock(),penalties);
  const id = await offerScore(ID, score);
  returnToMenu(ID,`TURTLE CLEARED · ${score.toLocaleString("en-GB")} POINTS`,id);
};

function pause() {
  if (state!=="playing" || restart.open) return;
  const running=started!==null;
  stopClock();
  state="paused";
  music.play(null);
  showPause(ID,() => {
    state="playing";
    if (running) startClock();
    music.play("atlas");
  });
}
$("pause").onclick=pause;
guardBack(() => state==="playing" && !restart.open,pause);
addEventListener("keydown",event => {
  if (state!=="playing" || restart.open || event.repeat) return;
  if (event.key==="Escape" || event.key.toLowerCase()==="p") pause();
  if (event.key.toLowerCase()==="h") $("hint").click();
  if (event.key.toLowerCase()==="z") $("undo").click();
});
setInterval(() => { $("time").textContent=displayTime(); },250);
music.play("atlas");
render();
