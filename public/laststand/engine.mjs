import { SIZE, OBJECTIVE, SCORE_CAP, TICKS, RULES, DEFENCES, ENEMIES, ABILITIES, PERKS, THEMES, LEVELS, SURVIVAL_MAPS, SURVIVAL_RULES, SURVIVAL_TICKS } from "./levels.mjs";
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

export function validDay(day){if(typeof day!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(day))return false;const d=new Date(day+"T00:00:00Z");return !isNaN(d.valueOf())&&d.toISOString().slice(0,10)===day&&day>="2026-01-01"&&day<="2099-12-31";}
export function dailyConfig(day){if(!validDay(day))throw new RangeError("Invalid daily date");let seed=2166136261;for(const c of "laststand-v"+RULES+":"+day)seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0;return{mode:"daily",level:seed%15,seed,day,ability:Object.keys(ABILITIES)[(seed>>>8)%4]};}
export function campaignConfig(level,ability="airstrike"){return{mode:"campaign",level,seed:(1234567+level*7919)>>>0,ability,day:null};}
export function endlessConfig(ability="airstrike"){return{mode:"endless",level:0,seed:19382741,ability,day:null};}
export function survivalConfig(level,ability="airstrike"){return{mode:"survival",level,seed:(429123+level*7919)>>>0,ability,day:null};}
export function survivalDailyConfig(day){if(!validDay(day))throw new RangeError("Invalid daily date");let seed=2166136261;for(const c of "laststand-v"+SURVIVAL_RULES+":"+day)seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0;return{mode:"survival",level:seed%SURVIVAL_MAPS.length,seed,day,ability:Object.keys(ABILITIES)[(seed>>>8)%4]};}
export function validConfig(c){if(!c||!Object.hasOwn(ABILITIES,c.ability)||!Number.isInteger(c.level)||c.level<0||c.level>=(c.mode==="survival"?SURVIVAL_MAPS.length:LEVELS.length))return false;const canonical=c.mode==="survival"?(c.day===null?survivalConfig(c.level,c.ability):validDay(c.day)?survivalDailyConfig(c.day):null):c.mode==="campaign"?campaignConfig(c.level,c.ability):c.mode==="endless"?endlessConfig(c.ability):c.mode==="daily"&&validDay(c.day)?dailyConfig(c.day):null;return !!canonical&&Object.keys(canonical).every(k=>canonical[k]===c[k]);}
const inRange=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max, coord=t=>[t%SIZE,Math.floor(t/SIZE)], dist=(x,y,a,b)=>(x-a)**2+(y-b)**2;
export class Run {
 constructor(config){
  if(!validConfig(config))throw new RangeError("Invalid run configuration");
  this.config={...config};this.survival=config.mode==="survival";this.level=this.survival?SURVIVAL_MAPS[config.level]:config.mode==="endless"?{...LEVELS[0],gates:THEMES[0].gates}:LEVELS[config.level];this.rng=config.seed||1;this.phase="day";this.wave=1;this.scrap=config.mode==="endless"?275:this.level.budget;this.hp=100;this.score=0;this.tick=0;this.nightTick=0;this.spawned=0;this.queue=[];this.enemies=[];this.structures=[];this.perks={};this.choices=[];this.used=false;this.buff=0;this.freeze=0;this.nextId=1;this.events=[];this.undoStack=[];this.dirty=true;this.objective=this.level.objective??OBJECTIVE;
  if(this.survival){for(const {tile,kind,hazard} of this.level.starters)this.structures.push({tile,kind,tier:1,hp:hazard?55:kind==="barricade"?80:this.maxHP(kind,1),spent:0,cd:0,angle:0,...(hazard?{hazard:true}:{})});this.startNight();}
 }
 random(){let x=this.rng;x^=x<<13;x^=x>>>17;x^=x<<5;this.rng=x>>>0;return this.rng/4294967296;}
 count(p){return this.perks[p]||0;}
 cost(kind,tier=1){return Math.max(1,Math.ceil(DEFENCES[kind].cost*(tier===1?1:tier===2?.75:1.1)*Math.max(.4,1-.08*this.count("budget"))));}
 maxHP(kind,tier){return Math.round(DEFENCES[kind].hp*(1+.45*(tier-1))*(1+.2*this.count("steel")+(kind==="barricade"?.3*this.count("walls"):0)));}
 get(tile){return this.structures.find(s=>s.tile===tile);}
 validTile(tile){return inRange(tile,0,SIZE*SIZE-1)&&tile!==this.objective&&!this.level.scenery.includes(tile)&&!this.level.gates.includes(tile);}
 remember(){this.undoStack.push({scrap:this.scrap,structures:this.structures.map(s=>({...s}))});if(this.undoStack.length>20)this.undoStack.shift();}
 edit(kind,tile,action="build"){
  if(!(this.phase==="day"||this.survival&&this.phase==="night")||!this.validTile(tile)||this.choices.length)return false;
  const s=this.get(tile);let cost;
  if(action==="build"){if(s||!Object.hasOwn(DEFENCES,kind)||this.survival&&this.enemies.some(e=>e.tile===tile||e.to===tile))return false;cost=this.cost(kind);}
  else if(s?.hazard){if(action!=="detonate"||!this.survival)return false;this.events=[];this.damageStructure(s,s.hp);this.structures=this.structures.filter(v=>v.hp>0);this.enemies=this.enemies.filter(v=>v.hp>0);return true;}
  else if(!s)return false;
  else if(action==="upgrade"){if(s.kind==="spike"||s.tier===3)return false;cost=this.cost(s.kind,s.tier+1);}
  else if(action==="repair"){cost=Math.ceil((this.maxHP(s.kind,s.tier)-s.hp)/5);if(cost<=0)return false;}
  else if(action==="sell"){cost=-Math.floor(s.spent*.55);}
  else return false;
  if(cost>this.scrap)return false;
  if(this.phase==="day")this.remember();this.scrap=Math.min(99999,this.scrap-cost);
  if(action==="build")this.structures.push({tile,kind,tier:1,hp:this.maxHP(kind,1),spent:cost,cd:0,angle:0});
  else if(action==="sell")this.structures=this.structures.filter(v=>v!==s);
  else if(action==="upgrade"){s.tier++;s.spent+=cost;s.hp=this.maxHP(s.kind,s.tier);}
  else s.hp=this.maxHP(s.kind,s.tier);
  this.dirty=true;return true;
 }
 undo(){if(this.phase!=="day"||!this.undoStack.length)return false;const p=this.undoStack.pop();this.scrap=p.scrap;this.structures=p.structures;this.dirty=true;return true;}
 waveInfo(){
  const difficulty=this.survival?Math.floor((this.wave-1)/2):this.config.mode==="endless"?Math.floor((this.wave-1)/3):this.level.id;
  const count=Math.min(300,this.survival?22+this.wave*12:10+this.wave*4+Math.floor(difficulty*2.1));
  const gates=this.config.mode==="endless"?THEMES[0].gates.slice(0,Math.min(4,2+Math.floor(this.wave/3))):this.level.gates;
  const kinds=["walker","runner","brute","bloater","armored"];
  const available=Math.min(5,1+Math.floor((this.wave+Math.floor(difficulty/2))/2));
  return{count,gates,kinds:kinds.slice(0,available),boss:this.wave%5===0||this.config.mode==="campaign"&&this.wave===this.level.waves,difficulty};
 }
 startNight(){
  if(this.phase!=="day"||this.choices.length)return false;this.phase="night";this.undoStack=[];this.nightTick=0;this.spawned=0;this.enemies=[];const w=this.waveInfo();this.queue=[];
  for(let i=0;i<w.count;i++){const kind=w.boss&&i===w.count-1?"titan":w.kinds[Math.floor(this.random()*w.kinds.length)];const tile=this.survival?w.gates[(i+this.wave-1)%w.gates.length]:w.gates[Math.floor(this.random()*w.gates.length)];this.queue.push({kind,tile});}
  this.dirty=true;return true;
 }
 rebuild(){
  this.fields={};
  for(const category of ["normal","heavy"]){
   const costs=Array(SIZE*SIZE).fill(1);
   for(const tile of this.level.scenery)costs[tile]=Infinity;
   for(const s of this.structures)if(s.kind!=="spike")costs[s.tile]=1+Math.ceil(s.hp/(category==="heavy"?45:12));
   this.fields[category]=buildRoutingField(SIZE,SIZE,costs,this.objective);
  }
  this.dirty=false;
 }
 hit(e,damage,kind){if(e.hp<=0)return;const resist=e.kind==="armored"&&kind==="gun"?.55:1;e.hp-=Math.max(1,Math.round(damage*resist));if(e.hp>0)return;e.hp=0;const def=ENEMIES[e.kind];this.scrap=Math.min(99999,this.scrap+def.reward+this.count("salvage"));this.score=Math.min(SCORE_CAP,this.score+Math.round(def.score*(1+.1*this.count("bounty"))));this.events.push({kind:"defeat",x:e.x,y:e.y,enemy:e.kind});if(e.kind==="bloater"){for(const s of this.structures){const [x,y]=coord(s.tile);if(dist(x,y,e.x,e.y)<1.45)this.damageStructure(s,12);}}}
 damageStructure(s,damage){if(s.hp<=0)return;const before=s.hp;s.hp=Math.max(0,s.hp-damage);if(s.kind!=="spike"&&(Math.ceil(before/12)!==Math.ceil(s.hp/12)||Math.ceil(before/45)!==Math.ceil(s.hp/45)))this.dirty=true;if(!s.hp){this.events.push({kind:"break",tile:s.tile});this.dirty=true;if(s.hazard){const [x,y]=coord(s.tile);this.events.push({kind:"blast",x,y});for(const e of this.enemies)if(dist(x,y,e.x,e.y)<=6.25)this.hit(e,80,"mortar");for(const other of this.structures)if(other!==s&&dist(x,y,...coord(other.tile))<=6.25)this.damageStructure(other,60);}}}
 ability(){
  if(this.phase!=="night"||this.used)return false;this.used=true;const kind=this.config.ability;
  if(kind==="airstrike"){for(const e of this.enemies)this.hit(e,95,"airstrike");this.events.push({kind:"airstrike"});this.enemies=this.enemies.filter(e=>e.hp>0);this.structures=this.structures.filter(s=>s.hp>0);}
  else if(kind==="freeze")this.freeze=120;
  else if(kind==="overdrive")this.buff=160;
  else {this.hp=Math.min(100,this.hp+40);for(const s of this.structures)if(s.hp>0&&!s.hazard)s.hp=this.maxHP(s.kind,s.tier);this.dirty=true;}
  return true;
 }
 choose(perk){if(this.phase!=="day"||!this.choices.includes(perk))return false;this.perks[perk]=this.count(perk)+1;this.choices=[];if(perk==="steel"||perk==="walls")for(const s of this.structures)s.hp=this.maxHP(s.kind,s.tier);this.dirty=true;return true;}
 step(){
  if(this.phase!=="night")return;this.events=[];this.tick++;this.nightTick++;
  if(this.dirty)this.rebuild();
  const interval=this.survival?Math.max(3,10-this.wave):Math.max(3,18-Math.floor(this.wave/3)-Math.floor(this.level.id/3));
  if(this.spawned<this.queue.length&&(this.nightTick-1)%interval===0&&this.enemies.length<300){
   const {kind,tile}=this.queue[this.spawned++],def=ENEMIES[kind],[x,y]=coord(tile);
   const scale=1+this.wave*.035+(this.survival?Math.floor(this.wave/2)*.10:this.config.mode==="endless"?Math.floor(this.wave/5)*.12:this.level.id*.065);
   const hp=Math.round(def.hp*scale);this.enemies.push({id:this.nextId++,kind,tile,to:tile,progress:0,x,y,hp,max:hp,cd:0,angle:0});
  }
  const living=this.enemies;
  for(const s of this.structures){
   if(s.hp<=0||s.kind==="barricade")continue;if(s.cd>0){s.cd--;continue;}
   const d=DEFENCES[s.kind],[x,y]=coord(s.tile),range=d.range*(1+.12*this.count("reach")+.1*(s.tier-1));
   let target=null,best=Infinity;
   for(const e of living)if(e.hp>0&&dist(x,y,e.x,e.y)<=range*range){const priority=dist(...coord(this.objective),e.x,e.y);if(priority<best){target=e;best=priority;}}
   if(!target)continue;
   s.angle=Math.atan2(target.x-x,target.y-y);s.cd=Math.max(1,Math.round(d.cooldown/(1+.12*this.count("haste")+(this.buff>0?.8:0))));
   const damage=d.damage*(1+.55*(s.tier-1))*(1+.15*this.count("power"))*(this.buff>0?1.6:1)*(s.kind==="spike"?1+.25*this.count("traps"):1);
   this.events.push({kind:"fire",tile:s.tile,x:target.x,y:target.y,weapon:s.kind});
   this.hit(target,damage,s.kind);
   if(s.kind==="mortar"||s.kind==="flame"||s.kind==="tesla"){
    const radius=(s.kind==="mortar"?1.45:s.kind==="flame"?1.15:2)*(1+.15*this.count("splash"));
    let hits=0;for(const e of living)if(e!==target&&e.hp>0&&dist(e.x,e.y,target.x,target.y)<=radius*radius){this.hit(e,damage*(s.kind==="tesla"?.72:.65),s.kind);if(++hits===3&&s.kind==="tesla")break;}
   }
  }
  if(this.freeze>0)this.freeze--;
  else for(const e of living){
   if(e.hp<=0)continue;const d=ENEMIES[e.kind];if(e.cd>0)e.cd--;
   if(e.tile===this.objective){if(e.cd===0){this.hp=Math.max(0,this.hp-d.attack);e.cd=20;this.events.push({kind:"baseHit",x:e.x,y:e.y});}continue;}
   if(e.to===e.tile){const next=this.fields[e.kind==="brute"||e.kind==="titan"?"heavy":"normal"].next[e.tile];if(next<0)continue;e.to=next;e.progress=0;}
   const barrier=this.get(e.to);
   const [tx,ty]=coord(e.to),[x,y]=coord(e.tile);e.angle=Math.atan2(tx-x,ty-y);
   if(barrier&&barrier.hp>0&&barrier.kind!=="spike"){if(e.cd===0){this.damageStructure(barrier,d.attack);e.cd=12;}continue;}
   e.progress=Math.min(1,e.progress+d.speed);e.x=x+(tx-x)*e.progress;e.y=y+(ty-y)*e.progress;
   if(e.progress>=1){e.tile=e.to;e.progress=0;}
  }
  if(this.buff>0)this.buff--;
  if(this.dirty)this.structures=this.structures.filter(s=>s.hp>0);
  this.enemies=living.filter(e=>e.hp>0);
  if(!this.hp){this.phase="over";return;}
  if(this.survival&&this.tick>=SURVIVAL_TICKS){this.phase="clear";return;}
  if(this.spawned===this.queue.length&&!this.enemies.length){
   this.score=Math.min(SCORE_CAP,this.score+100*this.wave+this.hp);
   this.scrap=Math.min(99999,this.scrap+35+this.wave*5+20*this.count("reserve"));
   this.hp=Math.min(100,this.hp+25*this.count("medic"));
   if(!this.survival&&this.config.mode!=="endless"&&this.wave>=this.level.waves||this.score>=SCORE_CAP||this.wave>=1000){this.phase="clear";return;}
   this.wave++;this.phase="day";this.queue=[];this.spawned=0;this.nightTick=0;this.undoStack=[];
   if(this.survival)this.startNight();
   else if(this.config.mode==="endless"&&this.wave%3===1){const pool=Object.keys(PERKS);this.choices=[];while(this.choices.length<3)this.choices.push(pool.splice(Math.floor(this.random()*pool.length),1)[0]);}
  }
 }
 stars(){return this.phase!=="clear"?0:this.hp>=85?3:this.hp>=45?2:1;}
 snapshot(){const {config,rng,phase,wave,scrap,hp,score,tick,nightTick,spawned,queue,enemies,structures,perks,choices,used,buff,freeze,nextId}=this;return JSON.parse(JSON.stringify({rules:this.survival?SURVIVAL_RULES:RULES,config,rng,phase,wave,scrap,hp,score,tick,nightTick,spawned,queue,enemies,structures,perks,choices,used,buff,freeze,nextId}));}
 static restore(data){
  if(!data||!validConfig(data.config)||data.rules!==(data.config.mode==="survival"?SURVIVAL_RULES:RULES)||!["day","night","over","clear"].includes(data.phase)||!inRange(data.wave,1,1000)||!inRange(data.rng,1,4294967295)||!inRange(data.scrap,0,99999)||!inRange(data.hp,0,100)||!inRange(data.score,0,SCORE_CAP)||!inRange(data.tick,0,100000000)||!inRange(data.nightTick,0,data.tick)||typeof data.used!=="boolean"||!inRange(data.buff,0,160)||!inRange(data.freeze,0,120)||!inRange(data.nextId,1,300001))return null;
  const r=new Run(data.config),finite=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max;
  if(r.config.mode!=="endless"&&data.wave>r.level.waves||!data.perks||typeof data.perks!=="object"||Array.isArray(data.perks)||Object.entries(data.perks).some(([p,n])=>!Object.hasOwn(PERKS,p)||!inRange(n,1,334))||!Array.isArray(data.choices)||![0,3].includes(data.choices.length)||new Set(data.choices).size!==data.choices.length||data.choices.some(p=>!Object.hasOwn(PERKS,p))||data.config.mode!=="endless"&&(Object.keys(data.perks).length||data.choices.length))return null;
  r.perks={...data.perks};
  if(!Array.isArray(data.structures)||data.structures.length>SIZE*SIZE||new Set(data.structures.map(s=>s?.tile)).size!==data.structures.length||data.structures.some(s=>!s||!r.validTile(s.tile)||!Object.hasOwn(DEFENCES,s.kind)||!inRange(s.tier,1,s.kind==="spike"?1:3)||!inRange(s.hp,1,r.maxHP(s.kind,s.tier))||!inRange(s.spent,r.survival?0:1,1000)||(s.hazard!==undefined&&(!r.survival||s.hazard!==true||s.kind!=="barricade"||!r.level.starters.some(v=>v.hazard&&v.tile===s.tile)||s.spent!==0))||!inRange(s.cd,0,100)||!finite(s.angle,-Math.PI,Math.PI)))return null;
  const tile=t=>inRange(t,0,SIZE*SIZE-1)&&!r.level.scenery.includes(t);
  if(!Array.isArray(data.queue)||data.queue.length>300||data.queue.some(s=>!s||!Object.hasOwn(ENEMIES,s.kind)||!tile(s.tile))||!inRange(data.spawned,0,data.queue.length)||!Array.isArray(data.enemies)||data.enemies.length>300||new Set(data.enemies.map(e=>e?.id)).size!==data.enemies.length||data.enemies.some(e=>!e||!inRange(e.id,1,data.nextId-1)||!Object.hasOwn(ENEMIES,e.kind)||!tile(e.tile)||!tile(e.to)||!finite(e.progress,0,1)||!finite(e.x,0,SIZE-1)||!finite(e.y,0,SIZE-1)||!inRange(e.hp,1,100000)||!inRange(e.max,e.hp,100000)||!inRange(e.cd,0,20)||!finite(e.angle,-Math.PI,Math.PI)))return null;
  if(r.survival&&data.phase==="day"||r.survival&&data.tick>SURVIVAL_TICKS||data.phase==="day"&&(data.queue.length||data.enemies.length||data.spawned)||data.phase==="night"&&(!data.queue.length||!data.hp)||data.phase==="over"&&data.hp!==0)return null;
  for(const key of ["rng","phase","wave","scrap","hp","score","tick","nightTick","spawned","queue","enemies","structures","perks","choices","used","buff","freeze","nextId"])r[key]=JSON.parse(JSON.stringify(data[key]));
  r.dirty=true;return r;
 }
}
