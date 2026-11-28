import { test } from "node:test";
import assert from "node:assert/strict";
import { Run } from "../public/starstep/engine.mjs";

const step = (run, input = {}, count = 1) => {
  for (let i=0;i<count;i++) run.step({left:false,right:false,...input,press:i===0 && input.press});
};

test("jump height responds to release and only one midair jump is allowed", () => {
  const short = new Run(), tall = new Run();
  for (const run of [short,tall]) {
    step(run,{},10);
    step(run,{press:true,jump:true});
  }
  step(short,{},11);
  step(tall,{jump:true},11);
  assert.ok(tall.player.y < short.player.y-20);
  step(tall,{press:true,jump:true});
  assert.equal(tall.player.air,2);
  step(tall,{press:true,jump:true});
  assert.ok(tall.player.vy>-4.76,"a third press must not reset upward velocity");
  step(tall,{},50);
  assert.equal(tall.player.air,0);
  assert.equal(tall.player.y+tall.player.h,176);
});

test("ledge landing, lift carry and upward block hits resolve at the surface", () => {
  const run = new Run();
  const ledge = run.solids.find(s => s.kind==="ledge");
  const p=run.player;
  Object.assign(p,{x:ledge.x+8,y:ledge.y-24,vy:4});
  step(run);
  assert.equal(p.y+p.h,ledge.y);
  assert.ok(p.ground);
  const lift=run.lifts[1];
  Object.assign(p,{x:lift.x+8,y:lift.y-p.h,vy:0,ride:lift});
  step(run,{},40);
  assert.equal(p.ride,lift);
  assert.ok(Math.abs(p.x-lift.x-8)<0.01);
  const cache=run.solids.find(s => s.cache);
  const before = run.score;
  Object.assign(p,{x:cache.x+2,y:cache.y+cache.h+1,vy:-5,ride:null});
  step(run,{jump:true});
  assert.equal(p.y,cache.y+cache.h);
  assert.ok(cache.dead);
  assert.ok(run.score-before>=690);
});

test("stomps score, checkpoints respawn, bosses gate exits, and lives can run out", () => {
  const run=new Run();
  const foe=run.foes[0];
  Object.assign(run.player,{x:foe.x+2,y:foe.y-24,vy:4});
  step(run);
  assert.equal(foe.hp,0);
  assert.equal(run.score,150);
  run.load(2);
  Object.assign(run.player,{x:run.map.exit*16+1,y:155});
  step(run);
  assert.equal(run.state,"play");
  Object.assign(run.player,{x:run.map.checkpoint*16,y:155});
  step(run);
  run.player.y=250;
  step(run);
  assert.equal(run.player.x,run.map.checkpoint*16);
  run.boss.hp=0;
  Object.assign(run.player,{x:run.map.exit*16+1,y:155});
  step(run);
  assert.equal(run.state,"clear");
  assert.ok(run.bonus>=1500);
  run.load(3);
  while (run.state==="play") { run.player.y=250; step(run); }
  assert.equal(run.lives,0);
  assert.equal(run.state,"over");
});

test("late-stage gaps can be crossed at walking speed with short jumps", () => {
  for (const level of [2,3]) {
    const run = new Run();
    run.load(level);
    for (let i=0;i<run.map.ground.length-1;i++) {
      run.load(level);
      // Isolate the fixed route from enemies and lift timing.
      run.foes=[];
      run.lifts=[];
      const [x,,width]=run.map.ground[i];
      const edge=(x+width)*16, destination=run.map.ground[i+1][0]*16+4;
      const player=run.player;
      Object.assign(player,{x:edge-13,y:155,vx:2.35,ground:true,coyote:6});
      let jumps=0;
      for (let tick=0;tick<80 && run.player===player && player.x<destination;tick++) {
        const press=tick===0 || (tick>8 && jumps<2 && (player.ground || player.vy>=-.2));
        if (press) jumps++;
        run.step({right:true,press,jump:press});
      }
      assert.ok(run.player===player && player.x>=destination,
        `${run.map.name}, gap ${i+1}`);
    }
  }
});
