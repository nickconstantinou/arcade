import { guardBack, offerScore, returnToMenu, showPause } from "../arcade.js";
import { recordResult } from "../play-metrics.js";
import { music } from "../music.js";
import { Run } from "./engine.mjs";
import { LEVELS } from "./levels.mjs";
import { artwork, cameraTarget } from "./art.mjs";

const ID = "starstep";
const $ = id => document.getElementById(id);
const ctx = document.querySelector("canvas").getContext("2d", {alpha:false});
const run = new Run();
const keyboard = new Set(), pointers = new Map();
const keyMap = {ArrowLeft:"left",KeyA:"left",ArrowRight:"right",KeyD:"right",
  ShiftLeft:"run",ShiftRight:"run",KeyX:"run",Space:"jump",ArrowUp:"jump",KeyZ:"jump"};
const pressed = action => [...keyboard].some(code => keyMap[code]===action) ||
  [...pointers.values()].some(button => button.dataset.input===action);
let touchRun=false, jumpPending=false, paused=false, camera=0, particles=[];
let last=performance.now(), lag=0, stageText="";
const frameTime=1000/60;
const sounds = {
  jump:[330,590,.13], double:[500,850,.17], coin:[780,1210,.085],
  gem:[650,1580,.22], life:[430,1330,.28], heart:[510,940,.18],
  break:[190,80,.14], stomp:[250,110,.15], hurt:[360,90,.28],
  fall:[340,68,.35], checkpoint:[460,1150,.25], alcove:[320,960,.25],
};
function sound(kind) {
  const tone=sounds[kind];
  if (!tone) return;
  try {
    if (localStorage.getItem("starstep-muted")==="1") return;
    const audio=music.ctx;
    if (!audio || audio.state!=="running") return;
    const [from,to,duration]=tone, now=audio.currentTime;
    const o=audio.createOscillator(), g=audio.createGain();
    o.type=kind==="break"?"square":"triangle";
    o.frequency.setValueAtTime(from,now);
    o.frequency.exponentialRampToValueAtTime(to,now+duration);
    g.gain.setValueAtTime(.001,now);
    g.gain.linearRampToValueAtTime(.11,now+.012);
    g.gain.exponentialRampToValueAtTime(.001,now+duration);
    o.connect(g).connect(audio.destination);
    o.start(now);
    o.stop(now+duration);
  } catch { /* Audio is optional. */ }
}
function release(id) {
  const button=pointers.get(id);
  pointers.delete(id);
  if (button && ![...pointers.values()].includes(button)) button.classList.remove("held");
}
function clearInputs() {
  keyboard.clear();
  for (const id of pointers.keys()) release(id);
  jumpPending=false;
}
function pause() {
  if (paused || run.state!=="play") return;
  paused=true;
  clearInputs();
  music.play(null);
  showPause(ID,() => {
    paused=false;
    ctx.canvas.focus({preventScroll:true});
    lag=0;
    music.play("starstep");
  });
}
$("pause").onclick=pause;
guardBack(() => run.state==="play" && !paused,pause, () => run.index + 1);
addEventListener("blur",clearInputs);
document.addEventListener("visibilitychange",() => { if (document.hidden) pause(); });
addEventListener("keydown",event => {
  if (paused || run.state!=="play" || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.code==="Escape" || event.code==="KeyP") {
    if (!event.repeat) pause();
    return;
  }
  if (!keyMap[event.code] || (event.target instanceof HTMLButtonElement && event.code==="Space")) return;
  event.preventDefault();
  if (keyMap[event.code]==="jump" && !pressed("jump") && !event.repeat) jumpPending=true;
  keyboard.add(event.code);
});
addEventListener("keyup",event => keyboard.delete(event.code));
const movePad=$("movePad");
const jumpButton=document.querySelector('[data-input="jump"]');
const [leftButton,rightButton]=movePad.querySelectorAll("button");
const canPlay=() => !paused && run.state==="play";
function hold(id,button) {
  if (pointers.get(id)===button) return;
  release(id);
  pointers.set(id,button);
  button.classList.add("held");
}
function steer(event) {
  const bounds=movePad.getBoundingClientRect();
  const offset=event.clientX-(bounds.left+bounds.width/2);
  // A small overlap keeps slight thumb drift from reversing direction.
  const previous=pointers.get(event.pointerId);
  if (previous && Math.abs(offset)<6) return;
  hold(event.pointerId,offset<0 ? leftButton : rightButton);
}
movePad.addEventListener("pointerdown",event => {
  if (!canPlay() || event.button!==0) return;
  event.preventDefault();
  movePad.setPointerCapture(event.pointerId);
  steer(event);
});
movePad.addEventListener("pointermove",event => {
  if (pointers.has(event.pointerId)) steer(event);
});
jumpButton.addEventListener("pointerdown",event => {
  if (!canPlay() || event.button!==0) return;
  event.preventDefault();
  if (!pressed("jump")) jumpPending=true;
  jumpButton.setPointerCapture(event.pointerId);
  hold(event.pointerId,jumpButton);
});
for (const control of [movePad,jumpButton]) {
  for (const type of ["pointerup","pointercancel","lostpointercapture"])
    control.addEventListener(type,event => release(event.pointerId));
}
$("touchRun").addEventListener("click",() => {
  if (!canPlay()) return;
  touchRun=!touchRun;
  $("touchRun").setAttribute("aria-pressed",String(touchRun));
});
function setText(id,text) {
  const el=$(id);
  if (el.textContent!==text) el.textContent=text;
}
function hud() {
  const stage=`${run.index+1}/${LEVELS.length} · ${run.map.name}`;
  if (stage!==stageText) { stageText=stage; setText("stage",stage); }
  setText("health","♥".repeat(run.hearts));
  const health=`Health: ${run.hearts}`;
  if ($("health").getAttribute("aria-label")!==health) $("health").setAttribute("aria-label",health);
  setText("lives",`${run.lives} UP`);
  setText("score",String(run.score).padStart(6,"0"));
}
function result() {
  clearInputs();
  music.play(null);
  if (run.state==="clear") music.jingle("fanfare");
  const nextLevel=run.state==="clear" && run.index+1<LEVELS.length;
  if (!nextLevel) recordResult(ID, run.score);
  setText("resultTitle", nextLevel ? "Trail cleared!" : run.state==="clear" ? "The keep is free!" : "Game over");
  setText("resultText",`${run.score.toLocaleString()} points${run.state==="clear" ? ` · +${run.bonus.toLocaleString()} stage bonus` : ""}`);
  setText("next",nextLevel?"Next stage":"High scores");
  $("result").showModal();
  $("next").onclick=async () => {
    $("result").close();
    if (nextLevel) {
      run.load(run.index+1);
      ctx.canvas.focus({preventScroll:true});
      camera=0;
      particles=[];
      lag=0;
      music.play("starstep");
    } else {
      const score=run.score;
      const highlight=await offerScore(ID,score);
      returnToMenu(ID,`${run.state==="clear"?"TRAIL COMPLETE":"GAME OVER"} · ${score.toLocaleString()} POINTS`,highlight);
    }
  };
}
$("result").addEventListener("cancel",event => event.preventDefault());

function tick() {
  const previous=run.player;
  const touchSteering=[...pointers.values()].some(button => button===leftButton || button===rightButton);
  run.step({
    left:pressed("left"), right:pressed("right"), run:pressed("run") || (touchRun && touchSteering),
    jump:pressed("jump"), press:jumpPending,
  });
  jumpPending=false;
  const target=cameraTarget(run);
  camera=previous!==run.player ? target : camera+(target-camera)*0.16;
  for (const event of run.events.splice(0)) {
    sound(event.kind);
    if (event.x===undefined) continue;
    for (let i=0;i<9;i++) particles.push({x:event.x,y:event.y,vx:(Math.random()-.5)*2.6,
      vy:-Math.random()*2.5,life:17+Math.random()*16,color:i%2?"#fff1ad":"#a4f2cb"});
  }
  particles=particles.filter(p => p.life>0);
  for (const p of particles) { p.x+=p.vx; p.y+=p.vy; p.vy+=.13; p.life--; }
  if (run.state!=="play") result();
}
function frame(now) {
  if (!paused && run.state==="play") {
    lag += Math.min(70,now-last);
    if (lag>=frameTime) {
      while (lag>=frameTime && run.state==="play") { tick(); lag-=frameTime; }
      artwork(ctx,run,camera,particles);
      hud();
    }
  }
  last=now;
  requestAnimationFrame(frame);
}
hud();
artwork(ctx,run,0,[]);
music.play("starstep");
requestAnimationFrame(frame);
