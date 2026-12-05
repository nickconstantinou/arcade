// Automated browser smoke test; real-device visual/performance qualification is separate.
// NODE_PATH=/path/to/node_modules node tests/browser_laststand.cjs
const assert = require("node:assert/strict");
const {spawn} = require("node:child_process");
const {mkdtempSync,rmSync} = require("node:fs");
const {tmpdir} = require("node:os");
const {join} = require("node:path");
const {createServer} = require("node:net");
const {chromium} = require("playwright");
async function main(){
  const temp=mkdtempSync(join(tmpdir(),"arcade-laststand-")),probe=createServer();
  await new Promise(resolve=>probe.listen(0,"127.0.0.1",resolve));
  const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
  const origin="http://127.0.0.1:"+port;
  const server=spawn("python3",["server.py"],{env:{...process.env,DATA_DIR:temp,BIND_HOST:"127.0.0.1",PORT:String(port)},stdio:"inherit"});
  let browser;
  try{
    for(let i=0;i<100;i++){try{if((await fetch(origin+"/api/scores")).ok)break;}catch{}if(i===99)throw Error("Server failed to start");await new Promise(resolve=>setTimeout(resolve,100));}
    browser=await chromium.launch({headless:true,args:["--no-sandbox","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
    const errors=[];
    async function open(viewport,mobile=false){
      const context=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile,serviceWorkers:"block"});
      const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));
      return{context,page};
    }
    const desktop=await open({width:1280,height:800});
    const page=desktop.page;
    await page.goto(origin+"/laststand/");
    await page.locator("#setup").waitFor({state:"visible",timeout:30000});
    assert.equal(await page.locator("#fatal").isVisible(),false);
    assert.equal(await page.locator("#arcade").isVisible(),false);
    await page.locator("#begin").click();
    await page.waitForFunction(()=>document.querySelector("#scrap").textContent==="235");
    await page.locator("#board").focus();
    await page.keyboard.press("ArrowUp");await page.keyboard.press("Enter");
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem("arcade-save:laststand")).run.structures.length===1);
    assert.match(await page.locator("#detail").textContent(),/Machine gun/);
    await page.locator("#upgrade").click();
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem("arcade-save:laststand")).run.structures[0].tier===2);
    await page.locator("#startNight").click();
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem("arcade-save:laststand")).run.phase==="night");
    await page.locator("#pause").click();
    await page.getByRole("button",{name:"RESUME",exact:true}).waitFor();
    assert.equal(await page.locator("#arcade").isVisible(),true);
    assert.equal(await page.locator("#arcade").evaluate(el=>getComputedStyle(el).position),"fixed");
    const checkpoint=await page.evaluate(()=>JSON.parse(localStorage.getItem("arcade-save:laststand")).run.tick);
    await page.reload();await page.locator("#resume").click();
    await page.waitForFunction(t=>JSON.parse(localStorage.getItem("arcade-save:laststand")).run.tick>=t,checkpoint);
    assert.equal(await page.locator("#nightPanel").isVisible(),true);
    await page.locator("#ability").click();
    assert.equal(await page.locator("#ability").isDisabled(),true);
    await desktop.context.close();
    const crowd=await open({width:1000,height:720});
    await crowd.page.goto(origin+"/laststand/");
    await crowd.page.locator("#setup").waitFor();
    await crowd.page.evaluate(async()=>{
      const {Run,endlessConfig}=await import("/laststand/engine.mjs");
      const r=new Run(endlessConfig("freeze"));r.wave=90;r.startNight();
      r.queue=Array.from({length:300},(_,i)=>({kind:["walker","runner","brute","bloater","armored","titan"][i%6],tile:6}));r.spawned=300;
      r.freeze=120;r.nightTick=1;r.tick=1;
      r.enemies=Array.from({length:300},(_,i)=>{const x=i%13,y=Math.floor(i/13)%13,tile=y*13+x;const safe=r.level.scenery.includes(tile)?6:tile;return{id:i+1,kind:r.queue[i].kind,tile:safe,to:safe,progress:0,x:safe%13,y:Math.floor(safe/13),hp:50,max:50,cd:0,angle:0};});r.nextId=301;
      localStorage.setItem("arcade-save:laststand",JSON.stringify({version:1,run:r.snapshot(),playerRun:null,submitted:false}));
    });
    await crowd.page.reload();await crowd.page.locator("#resume").click();
    await crowd.page.waitForFunction(()=>document.querySelector("#alive").textContent==="300");
    assert.equal(await crowd.page.locator("#fatal").isVisible(),false);
    await crowd.context.close();
    for(const viewport of [{width:390,height:844},{width:844,height:390}]){
      const {context,page}=await open(viewport,true);
      await page.goto(origin+"/laststand/?challenge=2500");
      await page.locator("#setup").waitFor();
      assert.equal(await page.locator("#mode").inputValue(),"endless");
      assert.match(await page.locator("#challenge").textContent(),/2,500/);
      await page.locator("#begin").click();
      assert.equal(await page.locator("#fatal").isVisible(),false);
      const rect=await page.locator("#board").boundingBox();
      // Orthographic projection of tile (6,5), using the fixed camera basis.
      const eye=[9,19,15],len=Math.hypot(...eye),horizontal=Math.hypot(eye[0],eye[2]);
      const right=[eye[2]/horizontal,0,-eye[0]/horizontal];
      const up=[-eye[0]*eye[1]/(horizontal*len),horizontal/len,-eye[2]*eye[1]/(horizontal*len)];
      const aspect=rect.width/rect.height,half=Math.max(9.1,9.35/aspect);
      const px=rect.x+rect.width*(.5+(-right[2])/(2*half*aspect));
      const py=rect.y+rect.height*(.5-(-up[2])/(2*half));
      await page.touchscreen.tap(px,py);
      await page.waitForFunction(()=>JSON.parse(localStorage.getItem("arcade-save:laststand")).run.structures.some(s=>s.tile===71));
      assert.ok(await page.locator("#startNight").isVisible());
      assert.ok(await page.locator("#game").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1));
      if(process.env.LASTSTAND_CAPTURE==="1"&&viewport.width===390){const shot=await page.screenshot({type:"jpeg",quality:45});console.log("LASTSTAND_PORTRAIT:"+shot.toString("base64"));}
      await context.close();
    }
    const daily=await open({width:390,height:844},true);
    await daily.page.goto(origin+"/laststand/?v=1&mode=daily&day=2026-12-05&target=1000");
    await daily.page.locator("#setup").waitFor();
    assert.equal(await daily.page.locator("#mode").inputValue(),"daily");
    assert.equal(await daily.page.locator("#day").inputValue(),"2026-12-05");
    assert.equal(await daily.page.locator("#chosenAbility").isDisabled(),true);
    await daily.page.locator("#begin").click();
    const state=await daily.page.evaluate(()=>JSON.parse(localStorage.getItem("arcade-save:laststand")).run);
    assert.equal(state.config.mode,"daily");assert.equal(state.config.day,"2026-12-05");
    await daily.context.close();
    const offline=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:"allow"});
    const offlinePage=await offline.newPage();offlinePage.on("pageerror",e=>errors.push(e.message));
    await offlinePage.goto(origin+"/laststand/");await offlinePage.locator("#setup").waitFor();
    await offlinePage.waitForFunction(()=>!!navigator.serviceWorker.controller,{},{timeout:60000});
    await offline.setOffline(true);await offlinePage.reload();await offlinePage.locator("#setup").waitFor();
    await offlinePage.locator("#begin").click();assert.equal(await offlinePage.locator("#fatal").isVisible(),false);
    await offline.close();
    assert.deepEqual(errors,[]);
    console.log("Last Stand desktop, portrait, landscape, touch, pause/resume, daily/rematch, 300-enemy rendering and offline smoke checks passed.");
  }finally{await browser?.close();server.kill();await new Promise(resolve=>server.once("exit",resolve));rmSync(temp,{recursive:true,force:true});}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
