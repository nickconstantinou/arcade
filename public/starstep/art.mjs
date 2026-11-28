import { WIDTH, HEIGHT } from "./engine.mjs";

const THEMES = [
  ["#407cd2","#87d9ef","#f8ebaa","#77b8b2","#479987","#335e67","#42655b","#6baa58","#b5df76","#6d473e","#935e44","#c98959"],
  ["#161436","#382753","#f7b5ff","#46315e","#603d76","#423052","#62436d","#79657e","#c0a5d0","#322842","#463453","#6d4873"],
  ["#263351","#a36683","#ffe0a2","#645878","#4e5272","#2d414e","#335955","#598964","#a1bd77","#483c49","#61505a","#896564"],
  ["#272041","#935568","#ffb798","#66425e","#54425e","#3a334d","#4d3b59","#9b696e","#edb487","#463041","#674253","#976675"],
];
const HERO = [
  "......oooo......",".....oaaaao.....","....oabbbbao....","...oabbbbbbbo...",
  "..oabbbbbbbaoo..","..oabbbbbbaoo...","...oaaaoeoeo....","...oeeeoeoeo....",
  "...oeeeseeeo....","....oeeeeeoo....","..rrrooooorrr...","..orrrrrrrrrro..",
  ".ororrwwrrrrro..",".orrrowwrrooo...",".oooorrrrrooo...","....oppppo......",
  "....opppppo.....","....op..opo.....",
];
const CRITTERS = [
  ["....o....o....","...oyo..oyo...","...oyoooyyo...","..oyyyyyyyyo..",".oyylllyyyyyo.",
   ".oylyyylooyoo.",".oylyyyloeoeo.",".oyyyyyyeeeeo.","..oyyyyyyeoo..","...ooooooo....","..oopo.oopo..."],
  ["..oo......oo..",".oroo....ooro.",".orrrroorrrro.","..orrrrrrrro..","..orrreeerro..",
   ".orreoeoerreo.",".orreeeeerrro.","..orrrrrrrro..","..oorrrrrroo..","..oopo.oopo..."],
  ["............","o..........o","oyo..oooo.oyo","oyyooaaaaoyyo","oyyoaeeeaoyyo",
   ".ooaoeoeaooo",".oaaeeeaaao.","..oaaaaaao..","...ooaooo...",".....o......"],
];
const COLORS = {o:"#241e38",a:"#9b4b60",b:"#e68569",e:"#fff0b5",s:"#ee9b83",r:"#318d8e",w:"#9ef5cb",p:"#574565",y:"#ddb258",l:"#fff196"};
const noise = n => ((n*1664525 + 1013904223) >>> 16)%997/997;
const clamp = (x,a,b) => Math.max(a,Math.min(x,b));

export function artwork(ctx, run, camera, particles) {
  const theme = THEMES[run.map.theme];
  const [top,bottom,sun,far,middle,tree,leaf,grass,light,dirt,brick,edge] = theme;
  const t = run.time, biome = run.map.theme;
  const rect = (x,y,w,h,color) => {
    ctx.fillStyle=color;
    ctx.fillRect(Math.floor(x),Math.floor(y),w,h);
  };
  const poly = (points,color) => {
    ctx.fillStyle=color;
    ctx.beginPath();
    points.forEach(([x,y],i) => i ? ctx.lineTo(Math.floor(x),Math.floor(y)) : ctx.moveTo(Math.floor(x),Math.floor(y)));
    ctx.fill();
  };
  const ellipse = (x,y,rx,ry,color) => {
    for (let row=-ry;row<=ry;row+=2) {
      const half=Math.round(rx*Math.sqrt(Math.max(0,1-(row/ry)**2)));
      rect(x-half,y+row,half*2+1,2,color);
    }
  };
  const sprite = (pattern,x,y,direction=1,scale=1) => {
    for (let row=0;row<pattern.length;row++) {
      for (let col=0;col<pattern[row].length;col++) {
        const color=COLORS[pattern[row][col]];
        if (color) rect(x+(direction>0?col:pattern[row].length-1-col)*scale,y+row*scale,scale,scale,color);
      }
    }
  };

  const sky = ctx.createLinearGradient(0,0,0,164);
  sky.addColorStop(0,top);
  sky.addColorStop(1,bottom);
  rect(0,0,WIDTH,HEIGHT,sky);
  const sx=248-camera*0.022;
  if (biome!==1) {
    ellipse(sx,52,24,24,sun);
    for (let i=0;i<6;i++) rect(sx-20+i*2,58+i*3,41-i*4,1,bottom);
  } else {
    for (let i=0;i<12;i++) {
      const x=((i*37-camera*.25)%444+444)%444-30;
      const tip=13+noise(i*6)*35;
      poly([[x-15,0],[x+24,0],[x+12,15],[x+3,tip],[x-4,14]],"#28203e");
      poly([[x-15,0],[x+3,tip],[x-7,9]],"#33244d");
    }
  }
  for (let i=0;i<16;i++) {
    const x=((i*89-camera*0.12)%384+384)%384-32, y=28+noise(i*91)*62;
    if (run.map.theme===0) {
      ellipse(x,y+3,18,4,"#b2dbe5");
      ellipse(x-5,y,10,5,"#d4e9e8");
      rect(x-13,y+1,21,3,"#e9f5e7");
    } else {
      const sparkle=(t+i*13)%110<24;
      rect(x,y,sparkle?3:1,1,sun);
      if (sparkle) rect(x+1,y-1,1,3,sun);
    }
  }
  for (let layer=0;layer<2;layer++) {
    const offset=camera*(layer?0.36:0.20), pitch=layer?70:97;
    for (let i=Math.floor(offset/pitch)-1;i<(offset+WIDTH)/pitch+1;i++) {
      const x=i*pitch-offset, peak=70+layer*30+noise(i+layer*33)*28;
      poly([[x-35,182],[x+7,peak+36],[x+29,peak],[x+51,peak+23],[x+61,peak+18],[x+pitch+24,182]],layer?middle:far);
      poly([[x+29,peak],[x+38,peak+30],[x+31,peak+53],[x+17,144],[x+9,182],[x-35,182],[x+7,peak+36]],layer?far:middle);
    }
  }
  const parallax=camera*0.57;
  for (let i=Math.floor(parallax/47)-1;i<(parallax+WIDTH)/47+1;i++) {
    const x=i*47-parallax, y=103+noise(i*13)*37;
    if (run.map.theme===1) {
      poly([[x,176],[x+3,y+17],[x+12,y],[x+24,y+21],[x+25,176]],tree);
      poly([[x+5,172],[x+8,y+20],[x+12,y],[x+14,y+25],[x+13,172]],leaf);
      poly([[x+19,176],[x+22,y+38],[x+31,y+26],[x+37,y+48],[x+37,176]],leaf);
      rect(x+11,y+9,2,10,grass);
    } else if (run.map.theme===3) {
      rect(x,y+9,29,68,tree);
      for (let j=0;j<4;j++) rect(x+j*8,y,5,10,tree);
      rect(x+2,y+12,2,62,leaf);
      rect(x+12,y+28,5,12,sun);
      rect(x+14,y+29,3,10,dirt);
    } else if (biome===2) {
      rect(x+13,y-29,8,105,tree);
      rect(x+15,y-21,2,91,leaf);
      poly([[x+17,y+9],[x+2,y-4],[x-3,y-11],[x+16,y-2]],tree);
      ellipse(x+12,y-24,24,17,tree);
      ellipse(x+4,y-29,17,10,leaf);
      rect(x+4,y-4,1,14,tree);
      rect(x+2,y+9,5,8,"#654f5d");
      rect(x+3,y+10,3,5,sun);
      rect(x+4,y+10,1,2,"#fff0cd");
    } else {
      rect(x+10,y+17,7,56,tree);
      rect(x+11,y+22,2,51,leaf);
      ellipse(x+13,y+13,17,18,tree);
      ellipse(x+12,y+9,14,14,leaf);
      ellipse(x+8,y+4,7,7,grass);

    }
  }
  if (biome===3) {
    rect(0,197,WIDTH,11,"#823d51");
    for (let i=0;i<21;i++) {
      const x=((i*29-camera+t*.38)%348+348)%348-14;
      rect(x,197+(i%3),9,1,i%3?"#df7564":"#ffbc79");
      rect(x+4,203+(i%2),5,1,"#b45b5e");
    }
  }
  const visible = s => !s.dead && s.x+s.w>=camera-24 && s.x<camera+WIDTH+24;
  for (const s of run.solids) {
    if (!visible(s)) continue;
    const x=s.x-camera;
    if (s.kind==="block") {
      rect(x,s.y,16,16,"#342139");
      rect(x+1,s.y+1,14,13,edge);
      rect(x+2,s.y+3,12,9,brick);
      rect(x+2,s.y+2,12,1,light);
      rect(x+7,s.y+4,2,8,edge);
      rect(x+3,s.y+7,10,2,edge);
      if (s.cache) rect(x+10,s.y+10,2,2,light);
      continue;
    }
    rect(Math.max(-1,x),s.y,Math.min(s.w,WIDTH-x+1,s.w+Math.min(0,x+1)),s.h,dirt);
    const first=Math.max(0,Math.floor(-x/16));
    for (let j=first;j<s.w/16 && x+j*16<WIDTH;j++) {
      const xx=x+j*16, y=s.y, seed=Math.round(s.x+j*16);
      rect(xx,y,16,4,grass);
      rect(xx,y,16,1,light);
      rect(xx+1,y+3,3+Math.floor(noise(seed)*9),3,grass);
      rect(xx+3,y+7,5,2,brick);
      rect(xx+9,y+10,4,2,edge);
      if (s.kind==="ground") {
        for (let k=0;k<4;k++) {
          const bx=xx+(k%2)*8, by=y+16+k*8;
          rect(bx,by,8,5,brick);
          rect(bx+1,by,5,1,edge);
        }
        if (noise(seed)>0.64) {
          const shift=Math.sin(t/26+j)>0 ? 1 : 0;
          rect(xx+4,y-5,1,5,grass);
          rect(xx+4+shift,y-6,3,2,light);
          rect(xx+10,y-2,3,2,leaf);
        }
      }
    }
  }
  for (const s of run.lifts) {
    if (!visible(s)) continue;
    const x=s.x-camera;
    rect(s.ox-camera,s.oy+8,s.ax+4,1,grass);
    rect(x,s.y,s.w,8,"#392836");
    rect(x,s.y,s.w,2,"#ffe6af");
    rect(x+2,s.y+2,s.w-4,4,"#cc8964");
    for (let j=4;j<s.w-3;j+=8) rect(x+j,s.y+3,3,2,"#69394c");
  }
  const nook=run.alcove;
  const nx=nook.x-camera;
  if (visible(nook)) {
    rect(nx+5,nook.y+9,nook.w-10,nook.h-9,tree);
    rect(nx+8,nook.y+4,nook.w-16,8,tree);
    rect(nx+3,nook.y+14,3,nook.h-14,leaf);
    rect(nx+nook.w-6,nook.y+14,3,nook.h-14,leaf);
    rect(nx+11,nook.y+8,nook.w-22,2,grass);
    if (!nook.found) {
      for (let i=0;i<6;i++) rect(nx+7+i*5,nook.y+13,3,nook.h-14,leaf);
      rect(nx+13,nook.y+27,1,2,light);
    }
  }
  for (const item of run.items) {
    if (!visible(item) || (item.hidden && !nook.found)) continue;
    const x=item.x-camera,y=item.y+Math.round(Math.sin(t/13+item.x/31));
    if (item.kind==="coin") {
      const w=2+Math.round(Math.abs(Math.sin(t/12+item.x/45))*6);
      rect(x+(8-w)/2,y+1,w,8,"#a95d45");
      rect(x+(8-w)/2,y,w,7,"#f9bf58");
      if (w>3) rect(x+3,y+1,2,4,"#fff6ad");
    } else {
      const color={gem:"#a5f5d8",heart:"#ff939e",life:"#f9bd6d"}[item.kind];
      poly([[x,y+5],[x+4,y],[x+8,y],[x+12,y+5],[x+6,y+13]],"#42304d");
      poly([[x+1,y+5],[x+4,y+1],[x+8,y+1],[x+11,y+5],[x+6,y+11]],color);
      rect(x+4,y+3,2,2,"#fffdda");
    }
  }
  const marker=run.map.checkpoint*16-camera;
  rect(marker,140,2,36,"#e6b98f");
  rect(marker-3,139,8,3,light);
  const lit=run.saved===run.map.checkpoint*16;
  poly([[marker+2,142],[marker+18,142],[marker+15,147],[marker+19,152],[marker+2,152]],lit?"#a7f5ba":"#e69a81");
  rect(marker+6,144,3,5,"#ffeed2");

  const gate=run.map.exit*16-camera;
  rect(gate-8,140,31,36,dirt);
  rect(gate-7,142,29,32,edge);
  rect(gate-3,145,21,31,"#452f48");
  rect(gate+1,150,13,26,run.boss?.hp?"#825766":"#6fc6ac");
  for (let j=0;j<3;j++) rect(gate+2+j*5,153,2,22,run.boss?.hp?"#cf9187":"#b8eed5");
  rect(gate+4,136,7,6,"#ffe5a2");

  for (const foe of run.foes) {
    if (!foe.hp || !visible(foe) || (foe.flash && t%6<3)) continue;
    const x=foe.x-camera,y=foe.y;
    if (foe.kind===3) {
      sprite(CRITTERS[0],x+1,y+5,foe.dir,2);
      rect(x+7,y+3,16,6,"#cf6a67");
      for (let j=0;j<3;j++) rect(x+7+j*6,y,4,5,"#ffcf74");
      rect(x+13,y+4,4,4,"#a4f2cb");
      for (let j=0;j<foe.max;j++) rect(x+2+j*6,y-5,4,2,j<foe.hp?"#ff9c8e":"#5e4867");
    } else {
      sprite(CRITTERS[foe.kind],x,y+2+(t%16<8?1:0),foe.dir);
    }
  }
  const p=run.player,x=p.x-camera-3,y=p.y-1;
  if (!p.flash || t%8<5) {
    const bob = p.ground && Math.abs(p.vx)>0.4 ? (Math.floor(t/6)%2) : 0;
    sprite(HERO,x,y+bob,p.face);
    rect(x+4+(p.face>0?0:3),y+18,4,3-bob,"#2c243d");
    rect(x+9-(p.face>0?0:3),y+18-bob,4,2+bob,"#594263");
    if (!p.ground || Math.abs(p.vx)>2.5)
      poly([[x+8-p.face*3,y+11],[x+8-p.face*13,y+9+(t%8<4?2:0)],[x+8-p.face*10,y+14],[x+8-p.face*2,y+13]],"#f6bd76");
  }
  for (const dot of particles) {
    if (dot.life<=0) continue;
    rect(dot.x-camera,dot.y,dot.life>14?2:1,dot.life>14?2:1,dot.color);
  }
}

export function cameraTarget(run) {
  return clamp(run.player.x-113,0,run.map.width*16-WIDTH);
}
