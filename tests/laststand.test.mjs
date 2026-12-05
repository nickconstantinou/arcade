import { test } from "node:test";
import { buildRoutingField } from "../public/laststand/engine.mjs";

test("movement category costs select detours or breaches", function avoidsExpensiveWall() {
  const field = buildRoutingField(3, 3, [1,1,1,1,10,1,1,1,1], 5);
  if (field.distance[3] !== 4 || field.next[3] === 4) throw Error("Expected open detour");
  const cheap = buildRoutingField(3, 3, [1,1,1,1,2,1,1,1,1], 5);
  if (cheap.distance[3] !== 3 || cheap.next[3] !== 4) throw Error("Expected breach");
});

test("destructible enclosure remains viable, permanent scenery does not", function enclosedObjective() {
  const field = buildRoutingField(3, 3, [1,8,1,8,1,8,1,8,1], 4);
  if (field.distance[0] !== 9 || ![1,3].includes(field.next[0])) throw Error("Enclosure should be breachable");
  const blocked = buildRoutingField(3, 3, [1,Infinity,1,Infinity,1,Infinity,1,Infinity,1], 4);
  if (blocked.distance[0] !== Infinity || blocked.next[0] !== -1) throw Error("Permanent enclosure should be unreachable");
});

test("destroyed barricades change the shared field", function destructionChangesRoute() {
  const costs = [1,1,1,1,10,1,1,1,1];
  const before = buildRoutingField(3, 3, costs, 5);
  costs[4] = 1;
  const after = buildRoutingField(3, 3, costs, 5);
  if (after.next[3] !== 4 || after.distance[3] !== 2 || before.distance[3] !== 4) throw Error("Rebuild failed");
});

test("routes are deterministic, adjacent and strictly descending", function pathsStrictlyDescend() {
  const width = 5, height = 4, objective = 12;
  const costs = [1,2,1,Infinity,1,1,4,1,1,1,1,Infinity,1,7,1,1,1,1,1,1];
  const a = buildRoutingField(width,height,costs,objective);
  const b = buildRoutingField(width,height,costs,objective);
  for (let start = 0; start < costs.length; start++) {
    if (a.next[start] !== b.next[start] || a.distance[start] !== b.distance[start]) throw Error("Nondeterministic field");
    if (!Number.isFinite(a.distance[start])) continue;
    let tile = start, steps = 0;
    while (tile !== objective) {
      const next = a.next[tile];
      if (next < 0 || Math.abs(tile % width - next % width) + Math.abs(Math.floor(tile/width)-Math.floor(next/width)) !== 1 ||
          a.distance[tile] !== costs[next] + a.distance[next] || ++steps > costs.length) throw Error("Invalid route");
      tile = next;
    }
  }
});

test("invalid grids are rejected", function invalidInputs() {
  for (const args of [[0,1,[],0],[2,1,[1],0],[2,1,[1,0],0],[2,1,[1,NaN],0],[2,1,[1,Infinity],1],[2,1,[1,1],2]]) {
    let rejected = false;
    try { buildRoutingField(...args); } catch (e) { rejected = e instanceof RangeError; }
    if (!rejected) throw Error("Invalid grid accepted");
  }
});

import { Run, validDay, validConfig, survivalConfig, survivalDailyConfig } from "../public/laststand/engine.mjs";
import { SCORE_CAP, ABILITIES, SURVIVAL_MAPS, SURVIVAL_RULES, SURVIVAL_TICKS, TICKS, SIZE } from "../public/laststand/levels.mjs";
const check=(condition,message)=>{if(!condition)throw Error(message)};

test("eight survival layouts start fighting immediately and remain reachable after breaches",()=>{
 check(SURVIVAL_MAPS.length===8,"Map count");
 check(new Set(SURVIVAL_MAPS.map(m=>m.scenery.join(","))).size===8,"Repeated geometry");
 check(new Set(SURVIVAL_MAPS.map(m=>m.objective)).size>=5,"Objectives too similar");
 for(const m of SURVIVAL_MAPS){
  const r=new Run(survivalConfig(m.id));
  check(r.phase==="night"&&r.structures.length>0,"Not immediately playable");
  check(!r.validTile(m.objective)&&m.gates.every(g=>!r.validTile(g)),"Invalid build locations");
  r.rebuild();const before=m.gates.map(g=>r.fields.normal.distance[g]);
  check(Object.values(r.fields).every(f=>m.gates.every(g=>Number.isFinite(f.distance[g]))),m.name+" unreachable");
  let fired=false;
  for(let i=0;i<5*TICKS;i++){r.step();fired ||= r.events.some(e=>e.kind==="fire");}
  check(fired,m.name+" did not start combat within five seconds");
  const s=new Run(survivalConfig(m.id));s.rebuild();
  for(const st of s.structures)if(st.kind==="barricade")s.damageStructure(st,1000);
  s.structures=s.structures.filter(st=>st.hp>0);s.rebuild();
  check(m.gates.some((g,i)=>s.fields.normal.distance[g]<before[i]),m.name+" has no shorter route after a breach");
 }
});
test("survival supports live economy without occupied tile builds or combat undo",()=>{
 const r=new Run(survivalConfig(0)),initial=r.scrap;
 const t=Array.from({length:SIZE*SIZE},(_,i)=>i).find(i=>r.validTile(i)&&!r.get(i));
 check(r.edit("gun",t),"Live construction");
 check(r.scrap===initial-r.cost("gun"),"Live economy/undo");
 check(r.edit("gun",t,"upgrade"),"Live upgrade");
 r.damageStructure(r.get(t),15);check(r.edit("gun",t,"repair"),"Live repair");
 const occupied=Array.from({length:SIZE*SIZE},(_,i)=>i).find(i=>r.validTile(i)&&!r.get(i));
 r.enemies=[{tile:occupied,to:occupied}];
 check(!r.edit("barricade",occupied),"Built on zombie");
});
test("survival daily and mid-combat restore remain deterministic and versioned",()=>{
 const c=survivalDailyConfig("2026-12-05");
 check(validConfig(c)&&JSON.stringify(c)===JSON.stringify(survivalDailyConfig(c.day)),"Daily config");
 check(!validConfig({...c,level:(c.level+1)%8}),"Modified daily map accepted");
 const r=new Run(c);for(let i=0;i<123;i++)r.step();
 const data=r.snapshot(),restored=Run.restore(data);
 check(data.rules===SURVIVAL_RULES&&!!restored,"Survival save not restored");
 check(!Run.restore({...data,rules:1}),"Incompatible save accepted");
 for(let i=0;i<150;i++){r.step();restored.step();}
 check(JSON.stringify(r.snapshot())===JSON.stringify(restored.snapshot()),"Survival restore diverged");
 check(!validDay("2026-02-30"),"Invalid day accepted");
 check(!Run.restore({...data,score:SCORE_CAP+1}),"Invalid score accepted");
 for(const mode of ["campaign","endless","daily"])check(!validConfig({...c,mode}),"Retired mode accepted");
});
test("volatile props detonate once, chain and remain destroyed on restore",()=>{
 for(const id of [1,7]){
  const r=new Run(survivalConfig(id)),hazards=r.structures.filter(s=>s.hazard);
  check(hazards.length===2,"Missing volatile props");
  check(!r.edit("barricade",hazards[0].tile,"repair"),"Volatile prop repair allowed");
  check(r.edit("barricade",hazards[0].tile,"detonate"),"Detonation failed");
  check(r.events.filter(e=>e.kind==="blast").length===2&&!r.structures.some(s=>s.hazard),"Chain failed");
  check(!r.edit("barricade",hazards[0].tile,"detonate"),"Repeated blast");
  const s=Run.restore(r.snapshot());check(s&&!s.structures.some(st=>st.hazard),"Prop resurrected");
 }
});
test("all eight survival maps can be defended for four minutes",()=>{
 for(const m of SURVIVAL_MAPS){
  const r=new Run(survivalConfig(m.id,"repair"));
  for(let i=0;i<SURVIVAL_TICKS&&r.phase==="night";i++){
   if(i%100===0){
    const x=r.objective%SIZE,y=Math.floor(r.objective/SIZE);
    const distance=t=>Math.hypot(t%SIZE-x,Math.floor(t/SIZE)-y);
    const valid=Array.from({length:SIZE*SIZE},(_,t)=>t).filter(t=>r.validTile(t)&&!r.get(t)).sort((a,b)=>distance(a)-distance(b));
    for(const s of r.structures)if(s.hp<r.maxHP(s.kind,s.tier)*.65)r.edit(s.kind,s.tile,"repair");
    if(m.id>=6){
     for(const s of [...r.structures].sort((a,b)=>distance(a.tile)-distance(b.tile)))if(s.kind!=="barricade"&&distance(s.tile)<4&&s.tier<3&&r.scrap>=r.cost(s.kind,s.tier+1))r.edit(s.kind,s.tile,"upgrade");
     for(const t of valid.slice(0,8))r.edit(r.scrap>=95&&distance(t)>1?"mortar":"gun",t);
    }else for(const t of valid.slice(0,8))r.edit("gun",t);
    if(r.hp<45)r.ability();
   }
   r.step();
  }
  check(r.phase==="clear"&&r.tick===SURVIVAL_TICKS&&r.wave>1&&r.score>0,m.name+" could not be completed");
  const state=JSON.stringify(r.snapshot());r.step();check(JSON.stringify(r.snapshot())===state,"Terminal mutation");
  check(Run.restore(r.snapshot()),"Terminal survival restore");
 }
});

test("all four emergency abilities are single-use",()=>{
 for(const kind of Object.keys(ABILITIES)){const r=new Run(survivalConfig(0,kind));r.step();check(r.ability()&&!r.ability(),"Ability repeat");check(Run.restore(r.snapshot()),"Ability save invalid");}
});
test("passive settlement loses and the terminal state is stable",()=>{
 const r=new Run(survivalConfig(0));while(r.phase==="night")r.step();
 check(r.phase==="over"&&r.hp===0,"No game over");
 const before=JSON.stringify(r.snapshot());r.step();check(JSON.stringify(r.snapshot())===before,"Terminal mutation");check(Run.restore(r.snapshot()),"Terminal restore rejected");
});
