import { LEVELS } from "./levels.mjs";

export const TILE = 16, WIDTH = 320, HEIGHT = 208;
const STEP_GRAVITY = 0.29;
const box = (x,y,w,h) => ({x,y,w,h});
const horizontal = (a,b) => a.x + a.w > b.x && a.x < b.x + b.w;
const vertical = (a,b) => a.y + a.h > b.y && a.y < b.y + b.h;
const overlap = (a,b) => horizontal(a,b) && vertical(a,b);
const approach = (a,b,n) => a < b ? Math.min(a+n,b) : Math.max(a-n,b);

export class Run {
  constructor() {
    this.lives = 4;
    this.score = 0;
    this.coins = 0;
    this.hearts = 2;
    this.load(0);
  }
  load(index) {
    this.index = index;
    this.map = LEVELS[index];
    this.time = 0;
    this.deaths = 0;
    this.events = [];
    this.state = "play";
    this.saved = 2*TILE;
    const {ground, ledges, steppingStones = [], blocks, lifts, enemies, prizes, coins, boss} = this.map;
    const tileBox = (x,y,w,h) => box(x*TILE,y*TILE,w*TILE,h*TILE);
    this.solids = [
      ...ground.map(([x,y,w]) => Object.assign(tileBox(x,y,w,4), {kind:"ground"})),
      ...[...ledges,...steppingStones].map(([x,y,w]) => Object.assign(tileBox(x,y,w,1), {kind:"ledge"})),
      ...blocks.flatMap(([x,y,w]) => Array.from({length:w}, (_,i) =>
        Object.assign(tileBox(x+i,y,1,1), {kind:"block"}))),
    ];
    const [cacheX,cacheY] = this.map.cache;
    this.solids.find(s => s.kind==="block" && s.x===cacheX*TILE && s.y===cacheY*TILE).cache=true;
    this.lifts = lifts.map(([x,y,w,dx,dy],i) => Object.assign(tileBox(x,y,w,0.5),
      {ox:x*TILE,oy:y*TILE,ax:dx*TILE,ay:dy*TILE,phase:i*43,kind:"lift"}));
    this.items = [
      ...coins.flatMap(([x,y,w]) => Array.from({length:w}, (_,i) => ({
        x:(x+i)*TILE+4,y:y*TILE+4,w:8,h:9,kind:"coin",
      }))),
      ...prizes.map(([x,y,kind]) => ({x:x*TILE+2,y:y*TILE+1,w:12,h:13,kind})),
    ];
    this.alcove = {x:this.map.alcove*TILE,y:11*TILE-38,w:42,h:38,found:false};
    this.items.push({x:this.alcove.x+22,y:11*TILE-16,w:12,h:13,kind:"gem",hidden:true});
    this.foes = enemies.map(([x,y,kind]) => {
      const floor = this.solids.find(s => s.y===y*TILE && s.x<=x*TILE && s.x+s.w>=x*TILE+14);
      return {x:x*TILE,y:y*TILE-14,w:14,h:14,base:y*TILE-14,kind,dir:1,hp:1,
        left:Math.max(floor?.x ?? 0,(x-3)*TILE),
        right:Math.min((floor?.x+floor?.w || this.map.width*TILE)-14,(x+3)*TILE)};
    });
    if (boss) {
      const [x,left,right,hp] = boss;
      this.boss = {x:x*TILE,y:11*TILE-31,w:31,h:31,base:11*TILE-31,left:left*TILE,
        right:right*TILE,kind:3,dir:-1,hp,max:hp,flash:0};
      this.foes.push(this.boss);
    } else this.boss = null;
    this.spawn();
  }
  spawn() {
    this.player = {x:this.saved,y:11*TILE-24,w:11,h:21,vx:0,vy:0,face:1,air:0,
      coyote:0,buffer:0,flash:70,ride:null,ground:false};
  }
  loseLife() {
    this.deaths++;
    this.lives--;
    this.events.push({kind:"fall"});
    if (!this.lives) { this.state = "over"; return; }
    this.hearts = 2;
    this.spawn();
  }
  collect(item) {
    item.dead = true;
    const {kind,x,y} = item;
    this.events.push({kind,x,y});
    if (kind==="coin") {
      this.score += 25;
      if (++this.coins % 35 === 0) this.lives++;
    } else if (kind==="gem") this.score += 650;
    else if (kind==="life") { this.lives++; this.score += 150; }
    else { this.hearts = Math.min(3,this.hearts+1); this.score += 100; }
  }
  step(input) {
    if (this.state !== "play") return;
    this.time++;
    const p = this.player;
    const direction = Number(!!input.right) - Number(!!input.left);
    const limit = input.run ? 3.55 : 2.35;
    if (direction) {
      p.face = direction;
      p.vx = approach(p.vx,direction*limit,p.ground ? 0.38 : 0.24);
    } else p.vx = approach(p.vx,0,p.ground ? 0.31 : 0.105);
    if (p.flash) p.flash--;
    if (input.press) p.buffer = 7;
    if (p.buffer && (p.coyote || p.air < 2)) {
      const first = p.coyote > 0;
      p.air = first ? 1 : p.air+1;
      p.vy = first ? -5.55 : -5.05;
      p.ground = false;
      p.coyote = p.buffer = 0;
      p.ride = null;
      this.events.push({kind:first?"jump":"double",x:p.x,y:p.y+p.h});
    }
    if (p.buffer) p.buffer--;
    if (p.coyote && !p.ground && !--p.coyote) p.air = Math.max(1,p.air);
    if (!input.jump && p.vy < -2.3) p.vy = -2.3;
    p.vy = Math.min(7,p.vy+STEP_GRAVITY);
    let carryX = 0, carryY = 0;
    for (const lift of this.lifts) {
      const oldX = lift.x, oldY = lift.y;
      const phase = (1-Math.cos((this.time+lift.phase)/36))/2;
      lift.x = lift.ox + phase*lift.ax;
      lift.y = lift.oy - phase*lift.ay;
      if (p.ride === lift) { carryX = lift.x-oldX; carryY = lift.y-oldY; }
    }

    const oldX = p.x, oldY = p.y;
    p.x = Math.max(0,Math.min(this.map.width*TILE-p.w,p.x+p.vx+carryX));
    // Ledges and lifts are one-way surfaces. Ground and breakable blocks also stop side movement.
    for (const s of this.solids) {
      if (s.dead || s.kind==="ledge" || !overlap(p,s)) continue;
      if (oldX+p.w<=s.x) { p.x=s.x-p.w; p.vx=0; }
      else if (oldX>=s.x+s.w) { p.x=s.x+s.w; p.vx=0; }
    }
    p.y += p.vy+carryY;
    p.ground = false;
    p.ride = null;
    let contact = null;
    const falling = p.vy >= 0;
    for (const s of [...this.solids,...this.lifts]) {
      if (s.dead || !horizontal(p,s)) continue;
      const crossed = falling
        ? oldY+p.h <= s.y+(s.kind==="lift"?1:0) && p.y+p.h>=s.y
        : s.kind!=="lift" && s.kind!=="ledge" && oldY>=s.y+s.h && p.y<=s.y+s.h;
      if (!crossed) continue;
      if (!contact || (falling ? s.y<contact.y : s.y+s.h>contact.y+contact.h)) contact=s;
    }
    if (contact) {
      if (falling) {
        p.y=contact.y-p.h; p.vy=0; p.air=0; p.coyote=6; p.ground=true;
        if (contact.kind==="lift") p.ride=contact;
      } else {
        p.y=contact.y+contact.h; p.vy=0;
        if (contact.kind==="block") {
          contact.dead=true;
          this.score+=40;
          if (contact.cache) {
            this.collect({kind:"gem",x:contact.x+8,y:contact.y+5});
          }
          this.events.push({kind:"break",x:contact.x+8,y:contact.y+8});
        }
      }
    }
    if (p.y>HEIGHT+30) { this.loseLife(); return; }

    for (const foe of this.foes) {
      if (!foe.hp) continue;
      if (foe.flash) foe.flash--;
      const speed = foe.kind===3 ? 0.85+(foe.max-foe.hp)*0.23 : [0.58,0.79,0.92][foe.kind];
      foe.x += speed*foe.dir;
      if (foe.x>=foe.right || foe.x<=foe.left) {
        foe.x=Math.max(foe.left,Math.min(foe.right,foe.x));
        foe.dir *= -1;
      }
      const t = this.time + foe.left;
      if (foe.kind===1) foe.y=foe.base-Math.max(0,Math.sin(t/27))*23;
      if (foe.kind===2) foe.y=foe.base-15-Math.sin(t/24)*11;
      if (foe.kind===3) foe.y=foe.base-Math.max(0,Math.sin(t/(foe.hp===1?24:36))**3)*19;
      if (!overlap(p,foe) || foe.flash) continue;
      if (falling && oldY+p.h<=foe.y+6) {
        foe.hp--;
        foe.flash=30;
        p.y=foe.y-p.h;
        p.vy=-5.15;
        p.air=1;
        p.ground=false;
        p.coyote=0;
        p.ride=null;
        this.score += foe.kind===3 ? (foe.hp ? 300 : 1400) : 150;
        this.events.push({kind:"stomp",x:foe.x+foe.w/2,y:foe.y});
      } else if (!p.flash) {
        if (--this.hearts<=0) { this.loseLife(); return; }
        p.flash=100;
        p.vx=(p.x<foe.x?-1:1)*3.3;
        p.vy=-3.7;
        this.events.push({kind:"hurt"});
      }
    }
    if (!this.alcove.found && overlap(p,this.alcove)) {
      this.alcove.found=true;
      this.events.push({kind:"alcove",x:this.alcove.x+21,y:this.alcove.y+13});
    }
    for (const item of this.items) if (!item.dead && overlap(p,item)) this.collect(item);
    const checkpoint = this.map.checkpoint*TILE;
    if (this.saved!==checkpoint && Math.abs(p.x-checkpoint)<13 && p.y+p.h>10*TILE) {
      this.saved=checkpoint;
      this.hearts=Math.max(2,this.hearts);
      this.events.push({kind:"checkpoint",x:checkpoint,y:10*TILE});
    }
    if (p.x>this.map.exit*TILE && p.y+p.h>8*TILE && !this.boss?.hp) {
      const speed = Math.max(0,1200-Math.floor(this.time/6));
      this.bonus = 1500+speed+(this.deaths ? 0 : 650);
      this.score += this.bonus;
      this.state = "clear";
      this.events.push({kind:"clear"});
    }
  }
}
