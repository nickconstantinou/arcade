import { ARCADE_CSS, challengeTarget, guardBack, submitScore, returnToMenu, showPause } from "../arcade.js";
import { recordResult } from "../play-points.js";
import { clearSavedGame, readSavedGame, saveGame } from "../saved-game.js";
import { persistPlayerRun, playerRunSnapshot, resumePlayerRun, creditPlay, ensurePlayer } from "../player-credit.js";
import { music } from "../music.js";
import { Run, survivalConfig, survivalDailyConfig, validDay } from "./engine.mjs";
import { SIZE, SCORE_CAP, TICKS, DEFENCES, ABILITIES, SURVIVAL_MAPS, SURVIVAL_RULES, SURVIVAL_TICKS } from "./levels.mjs";
import { createArt } from "./art.mjs";

const ID="laststand",$=id=>document.getElementById(id),canvas=$("board");
document.head.insertAdjacentHTML("beforeend","<style>"+ARCADE_CSS+"</style>");
const safeGet=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}};
const safeSet=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));}catch{}};
const SURVIVAL_PROGRESS="laststand:survival:v2";
const formatTime=seconds=>Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
function survivalBest(r){const key=r.config.day??"map:"+r.config.level,p=safeGet(SURVIVAL_PROGRESS,{}),b=p&&typeof p==="object"&&!Array.isArray(p)?p:{};const best=Math.max(Number.isInteger(b[key])&&b[key]>=0&&b[key]<=SCORE_CAP?b[key]:0,r.score);const entries=Object.entries({...b,[key]:best}).filter(([k,v])=>(/^map:[0-7]$/.test(k)||validDay(k))&&Number.isInteger(v)&&v>=0&&v<=SCORE_CAP);safeSet(SURVIVAL_PROGRESS,Object.fromEntries([...entries.filter(([k])=>k.startsWith("map:")),...entries.filter(([k])=>validDay(k)).sort(([a],[b])=>b.localeCompare(a)).slice(0,30)]));return best;}

let art,run=null,paused=false,finished=false,selected="gun",tile=-1;
let last=performance.now(),lag=0,saveAt=0,hudAt=0,noticeUntil=0;
let qualityLow=safeGet("laststand-reduced",matchMedia("(prefers-reduced-motion: reduce)").matches)===true;
let submission=null,legacyUncertain=false,publishing=false;
const validId=id=>typeof id==="string"&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id);
let muted=false;try{muted=localStorage.getItem("laststand-muted")==="1"}catch{}
let frameCount=0,frameTotal=0,autoReduced=false;
const params=new URLSearchParams(location.search),rival=challengeTarget(),requestedMode=params.get("mode"),requestedDay=params.get("day"),target=rival??Number(params.get("target"));
const version=params.get("v"),current=version===String(SURVIVAL_RULES);
const requestedMap=Number(params.get("map")),requestedAbility=params.get("ability");
const mapValid=params.has("map")&&Number.isInteger(requestedMap)&&requestedMap>=0&&requestedMap<SURVIVAL_MAPS.length;
const directChallenge=current&&(requestedMode==="survival"&&mapValid&&Object.hasOwn(ABILITIES,requestedAbility)||requestedMode==="survival-daily"&&validDay(requestedDay));
const boardChallenge=current&&rival!==null&&!requestedMode;
const oldChallenge=!current&&(version!==null||rival!==null||params.has("mode")||params.has("level"));
const today=new Date().toISOString().slice(0,10);
const active=()=>!!run&&!document.hidden&&!paused&&!finished&&!$("setup").open&&run.phase==="night";
function persist() {
 if (!run) return;
 saveGame(ID,{
  run:run.snapshot(),
  playerRun:playerRunSnapshot()??null,
  submission,
  submitted:legacyUncertain
 });
}
persistPlayerRun(persist);
function tell(message){$("notice").textContent=message;noticeUntil=performance.now()+2600;}
function effectsState(){if(art)art.setQuality(!qualityLow);$("quality").textContent=qualityLow?"Effects: low":"Effects: high";$("quality").setAttribute("aria-pressed",String(qualityLow));}
function soundState(){$("sound").textContent=muted?"Sound: off":"Sound: on";$("sound").setAttribute("aria-pressed",String(muted));}
function sound(events){
 if(document.hidden||muted||!events.length)return;
 try{const a=music.ctx;if(!a||a.state!=="running")return;const e=events.find(x=>x.kind==="baseHit"||x.kind==="break"||x.kind==="blast")||events.find(x=>x.kind==="fire"||x.kind==="defeat");if(!e)return;
 const now=a.currentTime,o=a.createOscillator(),g=a.createGain();o.type=e.kind==="fire"?"triangle":"sine";o.frequency.setValueAtTime(e.kind==="fire"?170:280,now);o.frequency.exponentialRampToValueAtTime(48,now+.11);g.gain.setValueAtTime(.025,now);g.gain.exponentialRampToValueAtTime(.001,now+.12);o.connect(g).connect(a.destination);o.start(now);o.stop(now+.13);
 }catch{}
}
function pause(){
 if(!active())return;paused=true;lag=0;persist();music.play(null);
 showPause(ID,()=>{paused=false;lag=0;last=performance.now();if(!document.hidden)music.play(ID);canvas.focus({preventScroll:true});});
}
$("pause").onclick=pause;guardBack(active,pause);
addEventListener("pagehide",persist);
let resumeAudio=false;
document.addEventListener("visibilitychange",()=>{
 lag=0;
 last=performance.now();
 if(document.hidden){
  persist();
  music.play(null);
  resumeAudio=music.ctx?.state==="running"||resumeAudio;
  music.ctx?.suspend().catch(()=>{});
 }else{
  if(resumeAudio)music.ctx?.resume().catch(()=>{});
  resumeAudio=false;
  if(run&&!paused&&!finished&&!$("setup").open)music.play(ID);
 }
 hud();
});
$("quality").onclick=()=>{qualityLow=!qualityLow;autoReduced=true;safeSet("laststand-reduced",qualityLow);effectsState();};
$("sound").onclick=()=>{muted=!muted;try{localStorage.setItem("laststand-muted",muted?"1":"0")}catch{}soundState();};
const symbols={barricade:"▥",gun:"⌖",flame:"♨",mortar:"◉",tesla:"ϟ",spike:"⌃"};
const defenceButtons={};
for(const [kind,d] of Object.entries(DEFENCES)){
 const b=document.createElement("button");b.className="defence";b.type="button";b.style.setProperty("--weapon",d.color);
 const icon=document.createElement("span");icon.textContent=symbols[kind];icon.setAttribute("aria-hidden","true");
 const label=document.createElement("span"),name=document.createElement("strong"),cost=document.createElement("small");name.textContent=d.name;label.append(name,cost);b.append(icon,label);
 b.onclick=()=>{selected=kind;tile=-1;hud();canvas.focus({preventScroll:true});};$("defences").append(b);defenceButtons[kind]={b,cost};
}
function previewMap(level){
 const preview=$("mapPreview");preview.replaceChildren();const tiles=Array.from({length:SIZE*SIZE},(_,i)=>{const c=document.createElement("span");c.className=i===level.objective?"goal":level.gates.includes(i)?"entry":level.weak.includes(i)?"weak":level.starters.some(s=>s.tile===i)?"turret":level.scenery.includes(i)?"solid":"path";return c;});preview.append(...tiles);$("mapHint").textContent=level.description;
}
function setup(){
 for(const m of SURVIVAL_MAPS){const o=document.createElement("option");o.value=String(m.id);o.textContent=m.name;$("mapChoice").append(o);}
 $("mapChoice").value=String(directChallenge&&mapValid?requestedMap:0);
 for(const [key,name] of Object.entries(ABILITIES)){const o=document.createElement("option");o.value=key;o.textContent=name;$("chosenAbility").append(o);}
 $("day").value=directChallenge&&validDay(requestedDay)?requestedDay:today;
 if(directChallenge&&requestedMode==="survival")$("chosenAbility").value=requestedAbility;
 $("mode").value=directChallenge?requestedMode:"survival";
 const saved=readSavedGame(ID),restored=Run.restore(saved?.run);
 const retired=saved?.run?.rules===1,restart=location.hash==="#new";
 if(restored&&!restart){$("resume").hidden=false;$("resume").textContent=["clear","over"].includes(restored.phase)?"View saved result":"Resume "+restored.level.name+" · "+formatTime(Math.floor(restored.tick/TICKS));$("resume").onclick=()=>start(restored,saved);}
 if(oldChallenge){$("challenge").hidden=false;$("challenge").textContent="This challenge uses an unsupported rules version. Choose a current map.";}
 else if(current&&!directChallenge&&!boardChallenge){$("challenge").hidden=false;$("challenge").textContent="This survival challenge is invalid. Choose a map to play.";}
 else if((directChallenge||boardChallenge)&&Number.isSafeInteger(target)&&target>0&&target<=SCORE_CAP){$("challenge").hidden=false;$("challenge").textContent="Rival challenge: beat "+target.toLocaleString()+" points.";}
 if(retired){$("retiredSave").hidden=false;$("retiredSave").textContent="Your original Last Stand save is from retired rules. It cannot be resumed or published to the new board. Starting Survival archives it on this device.";}
 function modeChanged(){
  const daily=$("mode").value==="survival-daily";
  $("dayField").hidden=!daily;$("chosenAbility").disabled=daily;$("mapChoice").disabled=daily;
  if(daily&&validDay($("day").value)){const config=survivalDailyConfig($("day").value);$("chosenAbility").value=config.ability;$("mapChoice").value=String(config.level);}
  previewMap(SURVIVAL_MAPS[Number($("mapChoice").value)]);
  $("modeInfo").textContent=daily?"Everyone plays the same daily map and ability. Daily bests stay on this device.":"Defend for four minutes. Build, upgrade and repair during combat; destroyed walls open new routes. Survival scores compete on the Arcade leaderboard.";
 }
 $("mode").onchange=modeChanged;$("day").onchange=modeChanged;$("mapChoice").onchange=modeChanged;modeChanged();
 $("begin").onclick=()=>{
  const daily=$("mode").value==="survival-daily";
  if(daily&&!validDay($("day").value)){$("modeInfo").textContent="Choose a valid UTC date.";return;}
  if(saved&&!retired&&!restart&&!confirm("Replace your saved run? Any unpublished result will be discarded."))return;
  if(retired){try{localStorage.setItem("laststand:retired-run:v1",JSON.stringify(saved));}catch{$("retiredSave").textContent="Could not archive the retired run. Free browser storage before starting.";return;}}
  const config=daily?survivalDailyConfig($("day").value):survivalConfig(Number($("mapChoice").value),$("chosenAbility").value);
  clearSavedGame(ID);start(new Run(config));
 };
 if(!saved&&directChallenge&&params.get("retry")==="1"&&restart)$("begin").click();else $("setup").showModal();
}
function start(r,saved=null){
 run=r;
 resumePlayerRun(saved?.playerRun,{preserveOwner:true});
 const pending=saved?.submission;
 submission=validId(pending?.id)?pending:null;
 // A malformed or pre-fix attempted submission has no trustworthy retry ID.
 legacyUncertain=!submission&&(saved?.submitted===true||pending!=null);
 finished=false;paused=false;tile=-1;lag=0;last=performance.now();
 if(location.hash==="#new")history.replaceState(null,"",location.pathname+location.search);
 $("setup").close();persist();if(!document.hidden)music.play(ID);hud();art.draw(run,tile,selected,0);
 if(run.phase==="clear"||run.phase==="over")finish(true);
 canvas.focus({preventScroll:true});
}
function edit(action){
 if(!active()||tile<0)return;const structure=run.get(tile);
 if(run.edit(structure?.kind||selected,tile,action)){persist();if(action==="detonate"){art.addEvents(run.events);sound(run.events);tell("Blast! New routes opened");}else tell(action==="sell"?"Defence sold":action==="upgrade"?"Defence upgraded":"Defence repaired");}
 else tell("Not enough scrap or action unavailable.");hud();
}
for(const action of ["upgrade","repair","sell"])$(action).onclick=()=>edit(action==="sell"&&run?.get(tile)?.hazard?"detonate":action);
function chooseTile(t,build){
 if(!active()||t<0)return;tile=t;
 if(build&&!run.get(t)&&run.validTile(t)){
  if(run.edit(selected,t)){persist();tell(DEFENCES[selected].name+" built");}else tell("Tile occupied or not enough scrap");
 }else if(build&&!run.validTile(t))tell("Choose an open build tile.");
 hud();
}
const cameraPointers=new Map();
let cameraGesture=false;

function cameraGesturePosition(){
 const [first,second]=cameraPointers.values();
 if(!second)return {...first,distance:0};
 return {x:(first.x+second.x)/2,y:(first.y+second.y)/2,
  distance:Math.hypot(first.x-second.x,first.y-second.y)};
}

canvas.addEventListener("pointerdown",event=>{
 if(!active()||event.button!==0||cameraPointers.size>=2)return;
 event.preventDefault();
 canvas.focus({preventScroll:true});
 canvas.setPointerCapture(event.pointerId);
 cameraPointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
 cameraGesture=cameraPointers.size===2;
});
canvas.addEventListener("pointermove",event=>{
 if(!cameraPointers.has(event.pointerId)){
  if(event.pointerType==="mouse"&&active()&&!run.get(tile)){
   const next=art.pick(event.clientX,event.clientY);
   if(next!==tile){tile=next;hud();}
  }
  return;
 }
 const before=cameraGesturePosition();
 const point={x:event.clientX,y:event.clientY};
 if(!cameraGesture&&Math.hypot(point.x-before.x,point.y-before.y)<7)return;
 cameraGesture=true;
 cameraPointers.set(event.pointerId,point);
 const after=cameraGesturePosition();
 art.pan(after.x-before.x,after.y-before.y);
 if(before.distance>1&&after.distance>1)art.zoomBy(after.distance/before.distance);
});
function endCameraPointer(event){
 const point=cameraPointers.get(event.pointerId);
 if(!cameraPointers.delete(event.pointerId))return;
 if(event.type==="pointerup"&&!cameraGesture&&Math.hypot(event.clientX-point.x,event.clientY-point.y)<7){
  chooseTile(art.pick(event.clientX,event.clientY),true);
 }
}
for(const type of ["pointerup","pointercancel","lostpointercapture"]){
 canvas.addEventListener(type,endCameraPointer);
}
canvas.addEventListener("wheel",event=>{
 if(!active())return;
 event.preventDefault();
 art.zoomBy(Math.exp(-event.deltaY*.001));
},{passive:false});
canvas.addEventListener("keydown",e=>{
 if(!active())return;
 if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.key)){
  e.preventDefault();if(tile<0)tile=run.objective;const x=tile%SIZE,y=Math.floor(tile/SIZE),dx=Number(e.key==="ArrowRight")-Number(e.key==="ArrowLeft"),dy=Number(e.key==="ArrowDown")-Number(e.key==="ArrowUp");chooseTile(Math.max(0,Math.min(SIZE-1,y+dy))*SIZE+Math.max(0,Math.min(SIZE-1,x+dx)),false);
 }else if(e.key==="Enter"||e.key===" "){e.preventDefault();chooseTile(tile,true);}
});
addEventListener("keydown",e=>{if(active()&&(e.key==="Escape"||e.key.toLowerCase()==="p")){e.preventDefault();pause();}});
$("ability").onclick=()=>{if(active()&&run.ability()){art.addEvents(run.events);persist();tell(ABILITIES[run.config.ability]+" activated");hud();}};
function hud(){
 if(!run)return;
 const fighting=run.phase==="night",info=run.waveInfo();
 $("location").textContent=run.level.theme.name+" · SURVIVAL";
 $("scrap").textContent=run.scrap.toLocaleString();$("hp").textContent=run.hp+"%";$("score").textContent=run.score.toLocaleString();
 $("phase").textContent=fighting?"HOLD THE LINE":run.phase==="clear"?"SURVIVED":"SETTLEMENT LOST";
 $("wave").textContent=formatTime(Math.max(0,Math.ceil((SURVIVAL_TICKS-run.tick)/TICKS)))+" · WAVE "+run.wave;
 $("buildPanel").hidden=!fighting;$("ability").hidden=!fighting;$("pause").disabled=!active();
 $("ability").textContent=run.used?"Ability used":ABILITIES[run.config.ability];$("ability").disabled=run.used;
 const progress=Math.round(100*Math.min(1,run.tick/SURVIVAL_TICKS));$("waveProgress").setAttribute("aria-valuenow",String(progress));$("waveProgress").firstElementChild.style.width=progress+"%";
 if(!fighting)return;
 for(const [kind,{b,cost}] of Object.entries(defenceButtons)){cost.textContent=run.cost(kind)+" scrap";b.setAttribute("aria-pressed",String(kind===selected));b.disabled=run.scrap<run.cost(kind);}
 const s=run.get(tile);$("actions").hidden=!s;
 if(s){
  const max=run.maxHP(s.kind,s.tier),repair=Math.ceil((max-s.hp)/5);
  $("detail").textContent=s.hazard?"Volatile barrels · detonate to blast nearby zombies and walls":DEFENCES[s.kind].name+" · Tier "+s.tier+" · "+s.hp+"/"+max+" HP";
  $("upgrade").textContent="Upgrade "+(s.tier===3||s.kind==="spike"?"—":run.cost(s.kind,s.tier+1));$("upgrade").disabled=!!s.hazard||s.tier===3||s.kind==="spike"||run.scrap<run.cost(s.kind,s.tier+1);
  $("repair").textContent="Repair "+repair;$("repair").disabled=!!s.hazard||repair===0||run.scrap<repair;
  $("sell").textContent=s.hazard?"Detonate":"Sell +"+Math.floor(s.spent*.55);
 }else $("detail").textContent=DEFENCES[selected].desc+(tile>=0&&!run.validTile(tile)?" · Tile blocked":" · Tap an open tile to build");
 $("preview").textContent=run.enemies.length+" zombies · "+(run.queue.length-run.spawned)+" incoming · "+info.gates.length+" entrances";
}
function finish(restored=false){
 if(finished)return;
 finished=true;paused=false;music.play(null);
 if(!restored&&!document.hidden)music.jingle(run.phase==="clear"?"fanfare":"over");
 const best=survivalBest(run),competitive=run.config.day===null;
 if(competitive&&!submission&&!legacyUncertain)submission={id:crypto.randomUUID(),owner:playerRunSnapshot()?.owner??null};
 persist();
 const score=competitive?run.score:undefined;
 if(restored){if(playerRunSnapshot())creditPlay(ID,0,true,score);}else recordResult(ID,score);
 $("resultMode").textContent=(competitive?"SURVIVAL":"DAILY SURVIVAL")+" / "+run.level.theme.name;
 $("resultTitle").textContent=run.phase==="clear"?"You survived four minutes":"The settlement fell";
 $("resultText").textContent=run.score.toLocaleString()+" points · "+formatTime(Math.floor(run.tick/TICKS))+" survived · Wave "+run.wave;
 $("resultBest").textContent="Local best: "+best.toLocaleString();
 $("leaderboard").hidden=!competitive||legacyUncertain;
 $("discard").hidden=!competitive;
 $("leave").textContent=competitive?"Keep result & return":"Return to Arcade";
 $("publication").hidden=!competitive;
 $("publication").textContent=legacyUncertain?"Publication outcome unknown. Keep or explicitly discard this result.":submission?.name?"Publication not confirmed. Retry uses the original submission.":"Your result is saved until published, rejected or discarded.";
 $("result").showModal();hud();
}
function leave(discard=false,highlight=null,message=""){
 const score=run.score;
 if(discard)clearSavedGame(ID);else persist();
 run=null;
 $("result").close();
 returnToMenu(ID,score.toLocaleString()+" POINTS"+(message?" · "+message:""),highlight);
}
async function publish(){
 if(publishing||!submission||legacyUncertain)return;
 publishing=true;
 $("result").close();
 try{
  const outcome=await submitScore(ID,run.score,"",{
   celebrate:false,submissionId:submission.id,
   durable:{
    name:submission.name,
    rulesVersion:SURVIVAL_RULES,
    prepare:async name=>{
     const credit=playerRunSnapshot();
     // Only a run with no established credit may acquire an owner at publication.
     // The server resolves the session and any explicit guest link on every POST.
     const owner=submission.owner??credit?.owner??(credit?null:await ensurePlayer());
     if(!validId(owner)||(credit&&credit.owner!==owner))throw Error("Original player required");
     if(submission.name&&submission.name!==name)throw Error("Original score name required");
     submission={...submission,name,owner};
     persist();
     const stored=readSavedGame(ID)?.submission;
     if(stored?.id!==submission.id||stored.name!==name||stored.owner!==submission.owner)
      throw Error("Could not persist score submission");
     return owner;
    }
   }
  });
  if(outcome.status==="published")leave(true,outcome.id,"SCORE SAVED");
  else if(outcome.status==="rejected")leave(true,null,"SCORE DOES NOT QUALIFY");
  else leave(false,null,"RESULT KEPT");
 }finally{publishing=false;}
}
$("leaderboard").onclick=publish;
$("leave").onclick=()=>leave(run.config.day!==null);
$("discard").onclick=()=>{if(confirm("Discard this completed result? It cannot be recovered."))leave(true);};
function survivalURL(){const url=new URL("/laststand/",location.origin);url.searchParams.set("v",String(SURVIVAL_RULES));url.searchParams.set("mode",run.config.day?"survival-daily":"survival");if(run.config.day)url.searchParams.set("day",run.config.day);else{url.searchParams.set("map",String(run.config.level));url.searchParams.set("ability",run.config.ability);}return url;}
$("retry").onclick=()=>{if(run.config.day===null&&!confirm("Play again and discard this unpublished result?"))return;const url=survivalURL();if(Number.isSafeInteger(target)&&target>0&&target<=SCORE_CAP)url.searchParams.set("target",String(target));url.searchParams.set("retry","1");url.hash="new";run=null;clearSavedGame(ID);history.replaceState(null,"",url.pathname+url.search+url.hash);location.reload();};
$("share").onclick=async()=>{
 const link=survivalURL();link.searchParams.set("target",String(run.score));
 const message="Last Stand: I scored "+run.score.toLocaleString()+" points. Can you beat me?";
 try{if(navigator.share){await navigator.share({title:"Last Stand",text:message,url:link.href});return;}if(navigator.clipboard){await navigator.clipboard.writeText(link.href);$("share").textContent="Challenge link copied";return;}}catch{}
 $("shareLink").hidden=false;$("shareLink").value=link.href;$("shareLink").select();
};
for(const id of ["setup","result"])$(id).addEventListener("cancel",e=>e.preventDefault());
function frame(now){
 const dt=Math.min(.08,Math.max(0,(now-last)/1000));last=now;
 if(active()){
  if(run.phase==="night"){
   lag+=dt;const step=1/TICKS;
   while(lag>=step&&run.phase==="night"){const wave=run.wave;run.step();art.addEvents(run.events);sound(run.events);if(run.events.some(e=>e.kind==="break"&&run.level.weak.includes(e.tile)))tell("Wall breached — routes changed!");if(run.wave!==wave)persist();lag-=step;}
   if(run.phase!=="night"){persist();lag=0;finish();}
   if(now-saveAt>5000){persist();saveAt=now;}
  }else lag=0;
  art.draw(run,tile,selected,dt);
  if(now-hudAt>125){hud();hudAt=now;}
  if(noticeUntil&&now>noticeUntil){$("notice").textContent="";noticeUntil=0;}
  if(!qualityLow&&!autoReduced&&run.enemies.length>30){frameCount++;frameTotal+=dt;if(frameCount>=120){if(frameTotal/frameCount>1/29){qualityLow=true;effectsState();tell("Effects reduced for smoother play");}autoReduced=true;}}
 }
 requestAnimationFrame(frame);
}
try{art=createArt(canvas);effectsState();soundState();art.draw(new Run(survivalConfig(0)),-1,null,0);setup();requestAnimationFrame(frame);}
catch(error){console.error(error);$("fatal").hidden=false;$("controls").hidden=true;$("pause").disabled=true;}
