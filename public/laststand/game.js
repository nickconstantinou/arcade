import { ARCADE_CSS, challengeTarget, shareArcade, guardBack, submitScore, returnToMenu, showPause } from "../arcade.js";
import { recordResult } from "../play-points.js";
import { clearSavedGame, readSavedGame, saveGame } from "../saved-game.js";
import { persistPlayerRun, playerRunSnapshot, resumePlayerRun, creditPlay, ensurePlayer } from "../player-credit.js";
import { music } from "../music.js";
import { Run, campaignConfig, dailyConfig, endlessConfig, survivalConfig, survivalDailyConfig, validDay } from "./engine.mjs";
import { SIZE, OBJECTIVE, SCORE_CAP, TICKS, RULES, DEFENCES, ABILITIES, PERKS, LEVELS, SURVIVAL_MAPS, SURVIVAL_RULES, SURVIVAL_TICKS } from "./levels.mjs";
import { createArt } from "./art.mjs";

const ID="laststand",$=id=>document.getElementById(id),canvas=$("board");
document.head.insertAdjacentHTML("beforeend","<style>"+ARCADE_CSS+"</style>");
const safeGet=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}};
const safeSet=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));}catch{}};
const PROGRESS="laststand:progress:v1",SURVIVAL_PROGRESS="laststand:survival:v2";
const formatTime=seconds=>Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
function survivalBest(r){const key=r.config.day??"map:"+r.config.level,p=safeGet(SURVIVAL_PROGRESS,{}),b=p&&typeof p==="object"&&!Array.isArray(p)?p:{};const best=Math.max(Number.isInteger(b[key])&&b[key]>=0&&b[key]<=SCORE_CAP?b[key]:0,r.score);const entries=Object.entries({...b,[key]:best}).filter(([k,v])=>(/^map:[0-7]$/.test(k)||validDay(k))&&Number.isInteger(v)&&v>=0&&v<=SCORE_CAP);safeSet(SURVIVAL_PROGRESS,Object.fromEntries([...entries.filter(([k])=>k.startsWith("map:")),...entries.filter(([k])=>validDay(k)).sort(([a],[b])=>b.localeCompare(a)).slice(0,30)]));return best;}

function progress(){
 const p=safeGet(PROGRESS,{}),stars=Array.from({length:15},(_,i)=>Number.isInteger(p?.stars?.[i])&&p.stars[i]>=0&&p.stars[i]<=3?p.stars[i]:0);
 const daily=Object.fromEntries(Object.entries(p?.daily&&typeof p.daily==="object"?p.daily:{}).filter(([d,s])=>validDay(d)&&Number.isInteger(s)&&s>=0&&s<=SCORE_CAP).sort(([a],[b])=>b.localeCompare(a)).slice(0,30));
 return {stars,daily,endless:Number.isInteger(p?.endless)&&p.endless>=0&&p.endless<=SCORE_CAP?p.endless:0};
}
let art,run=null,paused=false,finished=false,selected="gun",tile=-1,speed=1;
let last=performance.now(),lag=0,saveAt=0,hudAt=0,noticeUntil=0;
let qualityLow=safeGet("laststand-reduced",matchMedia("(prefers-reduced-motion: reduce)").matches)===true;
let submission=null,legacyUncertain=false,publishing=false;
const validId=id=>typeof id==="string"&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id);
let muted=false;try{muted=localStorage.getItem("laststand-muted")==="1"}catch{}
let frameCount=0,frameTotal=0,autoReduced=false;
const params=new URLSearchParams(location.search),rival=challengeTarget(),requestedMode=params.get("mode")||(rival!==null?"endless":null),requestedDay=params.get("day"),target=rival??Number(params.get("target"));
const version=params.get("v")??String(RULES),compatible=[String(RULES),String(SURVIVAL_RULES)].includes(version);
const requestedMap=Number(params.get("map")),requestedAbility=params.get("ability");
const mapValid=params.has("map")&&Number.isInteger(requestedMap)&&requestedMap>=0&&requestedMap<SURVIVAL_MAPS.length;
const legacyChallenge=version===String(RULES)&&["daily","endless"].includes(requestedMode);
const survivalChallenge=version===String(SURVIVAL_RULES)&&(requestedMode==="survival"&&mapValid&&Object.hasOwn(ABILITIES,requestedAbility)||requestedMode==="survival-daily"&&validDay(requestedDay));
const challenge=legacyChallenge||survivalChallenge;
const today=new Date().toISOString().slice(0,10);
const active=()=>!!run&&!document.hidden&&!paused&&!finished&&!$("setup").open&&!$("perkDialog").open&&["day","night"].includes(run.phase);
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
$("speed").onclick=()=>{speed=speed===1?2:1;$("speed").textContent=speed+"×";};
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
 const p=progress();let unlocked=p.stars.findIndex(n=>n===0);if(unlocked<0)unlocked=14;
 for(const l of LEVELS){const o=document.createElement("option");o.value=String(l.id);o.textContent=(l.id+1)+". "+l.theme.name+" · "+l.name+(p.stars[l.id]?" · "+"★".repeat(p.stars[l.id]):"");o.disabled=l.id>unlocked;$("level").append(o);}
 const wanted=Number(params.get("level"));$("level").value=String(params.has("level")&&Number.isInteger(wanted)&&wanted>=0&&wanted<=unlocked?wanted:unlocked);
 for(const m of SURVIVAL_MAPS){const o=document.createElement("option");o.value=String(m.id);o.textContent=m.name;$("mapChoice").append(o);}
 $("mapChoice").value=String(mapValid?requestedMap:0);
 for(const [key,name] of Object.entries(ABILITIES)){const o=document.createElement("option");o.value=key;o.textContent=name;$("chosenAbility").append(o);}
 $("day").value=compatible&&validDay(requestedDay)?requestedDay:today;
 if(survivalChallenge&&requestedMode==="survival")$("chosenAbility").value=requestedAbility;
 $("mode").value=challenge?requestedMode:!compatible||params.has("level")||requestedMode==="campaign"?"campaign":"survival";
 const saved=location.hash==="#new"?null:readSavedGame(ID);
 const restored=Run.restore(saved?.run);
 if(restored){$("resume").hidden=false;$("resume").textContent=restored.survival?"Resume "+restored.level.name+" · "+formatTime(Math.floor(restored.tick/TICKS)):"Resume "+restored.config.mode+" · wave "+restored.wave;$("resume").onclick=()=>start(restored,saved);}
 if(!compatible){$("challenge").hidden=false;$("challenge").textContent="This challenge uses an unsupported rules version. Choose a current mission.";}else if(version===String(SURVIVAL_RULES)&&!survivalChallenge){$("challenge").hidden=false;$("challenge").textContent="This survival challenge is invalid. Choose a map to play.";}else if(challenge&&params.get("retry")!=="1"){$("challenge").hidden=false;$("challenge").textContent=Number.isSafeInteger(target)&&target>0&&target<=SCORE_CAP?"Rival challenge: beat "+target.toLocaleString()+" points.":"A shared challenge is ready.";}
 function modeChanged(){
  const mode=$("mode").value,maze=mode==="survival"||mode==="survival-daily",daily=mode==="daily"||mode==="survival-daily";
  $("levelField").hidden=mode!=="campaign";$("mapField").hidden=!maze;$("dayField").hidden=!daily;$("chosenAbility").disabled=daily;$("mapChoice").disabled=mode==="survival-daily";
  if(daily&&validDay($("day").value)){const config=maze?survivalDailyConfig($("day").value):dailyConfig($("day").value);$("chosenAbility").value=config.ability;if(maze)$("mapChoice").value=String(config.level);}
  if(maze)previewMap(SURVIVAL_MAPS[Number($("mapChoice").value)]);
  $("modeInfo").textContent=maze?"Defend for four minutes. Build, upgrade and repair during combat; destroyed walls open new routes. "+(daily?"Everyone plays the same daily map and ability.":"Choose any of the eight maps.")+" Bests are local; classic rankings remain separate.":mode==="endless"?"Classic survival. Scores enter the original Arcade leaderboard.":mode==="daily"?"Classic daily challenge with the original rules.":"Classic campaign: earn stars and unlock missions.";
 }
 $("mode").onchange=modeChanged;$("day").onchange=modeChanged;$("mapChoice").onchange=modeChanged;modeChanged();
 $("begin").onclick=()=>{
  if(restored&&!confirm("Replace your saved run with a new mission? Any unpublished result will be discarded."))return;
  const mode=$("mode").value,ability=$("chosenAbility").value;
  if((mode==="daily"||mode==="survival-daily")&&!validDay($("day").value)){$("modeInfo").textContent="Choose a valid UTC date.";return;}
  const config=mode==="survival"?survivalConfig(Number($("mapChoice").value),ability):mode==="survival-daily"?survivalDailyConfig($("day").value):mode==="daily"?dailyConfig($("day").value):mode==="endless"?endlessConfig(ability):campaignConfig(Number($("level").value),ability);
  clearSavedGame(ID);start(new Run(config));
 };
 if(survivalChallenge&&params.get("retry")==="1"&&location.hash==="#new")$("begin").click();else $("setup").showModal();
}
function start(r,saved=null){
 run=r;
 resumePlayerRun(saved?.playerRun,{preserveOwner:true});
 const pending=saved?.submission;
 submission=validId(pending?.id)?pending:null;
 // A malformed or pre-fix attempted submission has no trustworthy retry ID.
 legacyUncertain=!submission&&(saved?.submitted===true||pending!=null);
 finished=false;paused=false;tile=-1;lag=0;last=performance.now();if(run.survival){speed=1;$("speed").textContent="1×";}
 if(location.hash==="#new")history.replaceState(null,"",location.pathname+location.search);
 $("setup").close();persist();if(!document.hidden)music.play(ID);hud();art.draw(run,tile,selected,0);
 if(run.phase==="clear"||run.phase==="over")finish(true);else if(run.choices.length)showPerks();
 canvas.focus({preventScroll:true});
}
function edit(action){
 if(!active()||tile<0)return;const structure=run.get(tile);
 if(run.edit(structure?.kind||selected,tile,action)){persist();if(action==="detonate"){art.addEvents(run.events);sound(run.events);tell("Blast! New routes opened");}else tell(action==="sell"?"Defence sold":action==="upgrade"?"Defence upgraded":"Defence repaired");}
 else tell("Not enough scrap or action unavailable.");hud();
}
for(const action of ["upgrade","repair","sell"])$(action).onclick=()=>edit(action==="sell"&&run?.get(tile)?.hazard?"detonate":action);
$("undo").onclick=()=>{if(active()&&run.undo()){persist();tile=-1;hud();}};
function chooseTile(t,build){
 if(!active()||!(run.phase==="day"||run.survival&&run.phase==="night")||t<0)return;tile=t;
 if(build&&!run.get(t)&&run.validTile(t)){
  if(run.edit(selected,t)){persist();tell(DEFENCES[selected].name+" built");}else tell("Tile occupied or not enough scrap");
 }else if(build&&!run.validTile(t))tell("Choose an open build tile.");
 hud();
}
canvas.addEventListener("pointerdown",e=>{if(e.button!==0)return;e.preventDefault();chooseTile(art.pick(e.clientX,e.clientY),true);});
canvas.addEventListener("pointermove",e=>{if(e.pointerType==="mouse"&&active()&&(run.phase==="day"||run.survival&&run.phase==="night")&&!run.get(tile)){const t=art.pick(e.clientX,e.clientY);if(t!==tile){tile=t;hud();}}});
canvas.addEventListener("keydown",e=>{
 if(!active()||!(run.phase==="day"||run.survival&&run.phase==="night"))return;
 if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.key)){
  e.preventDefault();if(tile<0)tile=run.objective;const x=tile%SIZE,y=Math.floor(tile/SIZE),dx=Number(e.key==="ArrowRight")-Number(e.key==="ArrowLeft"),dy=Number(e.key==="ArrowDown")-Number(e.key==="ArrowUp");chooseTile(Math.max(0,Math.min(SIZE-1,y+dy))*SIZE+Math.max(0,Math.min(SIZE-1,x+dx)),false);
 }else if(e.key==="Enter"||e.key===" "){e.preventDefault();chooseTile(tile,true);}
});
addEventListener("keydown",e=>{if(active()&&(e.key==="Escape"||e.key.toLowerCase()==="p")){e.preventDefault();pause();}});
$("startNight").onclick=()=>{if(active()&&run.startNight()){tile=-1;persist();tell("Nightfall — hold the line!");hud();}};
$("ability").onclick=()=>{if(active()&&run.ability()){art.addEvents(run.events);persist();tell(ABILITIES[run.config.ability]+" activated");hud();}};
function hud(){
 if(!run)return;
 const day=run.phase==="day",night=run.phase==="night",maze=run.survival,build=day||maze&&night,info=run.waveInfo();
 $("location").textContent=run.level.theme.name+" · "+(maze?"SURVIVAL":run.config.mode==="campaign"?run.level.name:run.config.mode.toUpperCase());
 $("scrap").textContent=run.scrap.toLocaleString();$("hp").textContent=run.hp+"%";$("score").textContent=run.score.toLocaleString();
 $("phase").textContent=day?"DAY / BUILD":night?maze?"HOLD THE LINE":"NIGHT / DEFEND":run.phase==="clear"?maze?"SURVIVED":"DAWN / CLEAR":"SETTLEMENT LOST";
 $("wave").textContent=maze?formatTime(Math.max(0,Math.ceil((SURVIVAL_TICKS-run.tick)/TICKS)))+" · WAVE "+run.wave:"WAVE "+run.wave+(run.config.mode==="endless"?"":" / "+run.level.waves);
 $("buildPanel").hidden=!build;$("nightPanel").hidden=!night||maze;$("startNight").hidden=!day;$("ability").hidden=!night;$("speed").hidden=maze;$("speed").disabled=!night;$("undo").hidden=maze;$("pause").disabled=!active();
 $("ability").textContent=run.used?"Ability used":ABILITIES[run.config.ability];$("ability").disabled=run.used;
 $("incoming").textContent=night?run.queue.length-run.spawned:info.count;$("alive").textContent=run.enemies.length;
 $("nightText").textContent=run.freeze?"Horde frozen":run.buff?"Weapons overdriven":"Defences fire automatically. Use your emergency ability wisely.";
 const progress=maze?Math.round(100*Math.min(1,run.tick/SURVIVAL_TICKS)):night?Math.round(100*(run.spawned-run.enemies.length)/Math.max(1,run.queue.length)):0;$("waveProgress").setAttribute("aria-valuenow",String(progress));$("waveProgress").firstElementChild.style.width=progress+"%";
 if(!build)return;
 for(const [kind,{b,cost}] of Object.entries(defenceButtons)){cost.textContent=run.cost(kind)+" scrap";b.setAttribute("aria-pressed",String(kind===selected));b.disabled=run.scrap<run.cost(kind);}
 const s=run.get(tile);$("actions").hidden=!s;$("undo").disabled=!run.undoStack.length;
 if(s){
  const max=run.maxHP(s.kind,s.tier),repair=Math.ceil((max-s.hp)/5);
  $("detail").textContent=s.hazard?"Volatile barrels · detonate to blast nearby zombies and walls":DEFENCES[s.kind].name+" · Tier "+s.tier+" · "+s.hp+"/"+max+" HP";
  $("upgrade").textContent="Upgrade "+(s.tier===3||s.kind==="spike"?"—":run.cost(s.kind,s.tier+1));$("upgrade").disabled=!!s.hazard||s.tier===3||s.kind==="spike"||run.scrap<run.cost(s.kind,s.tier+1);
  $("repair").textContent="Repair "+repair;$("repair").disabled=!!s.hazard||repair===0||run.scrap<repair;
  $("sell").textContent=s.hazard?"Detonate":"Sell +"+Math.floor(s.spent*.55);
 }else $("detail").textContent=DEFENCES[selected].desc+(tile>=0&&!run.validTile(tile)?" · Tile blocked":" · Tap an open tile to build");
 $("preview").textContent=maze?run.enemies.length+" zombies · "+(run.queue.length-run.spawned)+" incoming · "+info.gates.length+" entrances":"Next: "+info.count+" enemies · "+info.gates.length+" entrances"+(info.boss?" · TITAN":"")+" · "+info.kinds.map(k=>k[0].toUpperCase()+k.slice(1)).join(", ");
}
function showPerks(){
 if(!run.choices.length||$("perkDialog").open)return;
 const container=$("perks");container.replaceChildren();
 for(const perk of run.choices){const b=document.createElement("button");b.textContent=PERKS[perk]+(run.count(perk)?" · "+run.count(perk)+" already held":"");b.onclick=()=>{if(run.choose(perk)){$("perkDialog").close();persist();hud();}};container.append(b);}
 $("perkDialog").showModal();
}
function finish(restored=false){
 if(finished)return;
 finished=true;paused=false;music.play(null);
 if(!restored&&!document.hidden)music.jingle(run.phase==="clear"?"fanfare":"over");
 const p=progress(),mode=run.config.mode;
 if(mode==="campaign"&&run.phase==="clear")p.stars[run.config.level]=Math.max(p.stars[run.config.level],run.stars());
 if(mode==="daily")p.daily[run.config.day]=Math.max(p.daily[run.config.day]||0,run.score);
 if(mode==="endless")p.endless=Math.max(p.endless,run.score);
 const mazeBest=run.survival?survivalBest(run):null;
 if(!run.survival)safeSet(PROGRESS,p);
 if(mode==="endless"&&!submission&&!legacyUncertain)submission={id:crypto.randomUUID(),owner:playerRunSnapshot()?.owner??null};
 // Persist the completed result before offering publication or credit.
 persist();
 const score=mode==="endless"?run.score:undefined;
 if(restored){
  if(playerRunSnapshot())creditPlay(ID,0,true,score);
 }else recordResult(ID,score);
 $("resultMode").textContent=(run.survival&&run.config.day?"DAILY SURVIVAL":mode.toUpperCase())+" / "+run.level.theme.name;
 $("resultTitle").textContent=run.phase==="clear"?run.survival?"You survived four minutes":"You held the line":"The settlement fell";
 $("resultText").textContent=run.score.toLocaleString()+" points · "+(run.survival?formatTime(Math.floor(run.tick/TICKS))+" survived · ":"")+"Wave "+run.wave+(mode==="campaign"&&run.stars()?" · "+"★".repeat(run.stars())+"☆".repeat(3-run.stars()):"");
 $("resultBest").textContent=run.survival?"Local best: "+mazeBest.toLocaleString():mode==="daily"?"Daily best: "+p.daily[run.config.day].toLocaleString():mode==="endless"?"Personal best: "+p.endless.toLocaleString():"Your stars and unlocks are saved on this device.";
 $("leaderboard").hidden=mode!=="endless"||legacyUncertain;
 $("discard").hidden=mode!=="endless";
 $("leave").textContent=mode==="endless"?"Keep result & return":"Return to Arcade";
 $("publication").hidden=mode!=="endless";
 $("publication").textContent=legacyUncertain
  ?"A prior submission has no valid recovery ID. The outcome is unknown; keep or explicitly discard this result."
  :submission?.name?"Publication not confirmed. Retry uses the original submission."
  :"Your completed run is saved until its score is published, rejected or discarded.";
 $("nextLevel").hidden=!(mode==="campaign"&&run.phase==="clear"&&run.config.level<14);$("retry").hidden=!run.survival;
 $("share").hidden=mode==="campaign";$("result").showModal();hud();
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
    rulesVersion:RULES,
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
$("leave").onclick=()=>leave(run.config.mode!=="endless");
$("discard").onclick=()=>{if(confirm("Discard this completed result? It cannot be recovered."))leave(true);};
$("nextLevel").onclick=()=>{const next=run.config.level+1;run=null;clearSavedGame(ID);location.assign("/laststand/?level="+next+"#new");};
function survivalURL(){const url=new URL("/laststand/",location.origin);url.searchParams.set("v",String(SURVIVAL_RULES));url.searchParams.set("mode",run.config.day?"survival-daily":"survival");if(run.config.day)url.searchParams.set("day",run.config.day);else{url.searchParams.set("map",String(run.config.level));url.searchParams.set("ability",run.config.ability);}return url;}
$("retry").onclick=()=>{const url=survivalURL();if(Number.isSafeInteger(target)&&target>0&&target<=SCORE_CAP)url.searchParams.set("target",String(target));url.searchParams.set("retry","1");url.hash="new";run=null;clearSavedGame(ID);location.assign(url.href);};
$("share").onclick=async()=>{
 if(run.config.mode==="endless"){await shareArcade($("share"),ID,run.score,RULES);return;}
 const link=run.survival?survivalURL():new URL("/laststand/",location.origin);if(!run.survival){link.searchParams.set("v",String(RULES));link.searchParams.set("mode",run.config.mode);if(run.config.mode==="daily")link.searchParams.set("day",run.config.day);}link.searchParams.set("target",String(run.score));
 const message="Last Stand: I scored "+run.score.toLocaleString()+" points. Can you beat me?";
 try{if(navigator.share){await navigator.share({title:"Last Stand",text:message,url:link.href});return;}if(navigator.clipboard){await navigator.clipboard.writeText(link.href);$("share").textContent="Challenge link copied";return;}}catch{}
 $("shareLink").hidden=false;$("shareLink").value=link.href;$("shareLink").select();
};
for(const id of ["setup","perkDialog","result"])$(id).addEventListener("cancel",e=>e.preventDefault());
function frame(now){
 const dt=Math.min(.08,Math.max(0,(now-last)/1000));last=now;
 if(active()){
  if(run.phase==="night"){
   lag+=dt*speed;const step=1/TICKS;
   while(lag>=step&&run.phase==="night"){const wave=run.wave;run.step();art.addEvents(run.events);sound(run.events);if(run.survival){if(run.events.some(e=>e.kind==="break"&&run.level.weak.includes(e.tile)))tell("Wall breached — routes changed!");if(run.wave!==wave)persist();}lag-=step;}
   if(run.phase!=="night"){persist();lag=0;if(run.phase==="day"){tell("Sunrise — build and repair");if(run.choices.length)showPerks();}else finish();}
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
