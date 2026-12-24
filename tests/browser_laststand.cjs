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
    // The default mode is the new survival game, including distinct map previews.
    for(let id=0;id<8;id++){
      const viewport=id%2===0?{width:390,height:844}:{width:844,height:390};
      const {context,page}=await open(viewport,true);
      await page.goto(origin+"/laststand/");
      await page.locator("#setup").waitFor();
      assert.equal(await page.locator("#mode").inputValue(),"survival");
      await page.locator("#mapChoice").selectOption(String(id));
      assert.equal(await page.locator("#mapPreview span").count(),169);
      await page.locator("#begin").click();
      assert.ok(await page.locator("#buildPanel").isVisible());
      assert.equal(await page.locator("#startNight").count(),0);
      await page.waitForFunction(()=>/^3:/.test(document.querySelector("#wave").textContent),null,{timeout:5000});
      const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem("arcade-save:laststand")));
      assert.equal(saved.run.rules,2);assert.equal(saved.run.config.level,id);assert.equal(saved.run.phase,"night");
      assert.equal(await page.locator("#fatal").isVisible(),false);
      if(id===0){
        const canvas=page.locator("canvas").first(), rect=await canvas.boundingBox();
        const x=Math.round(rect.x+rect.width/2),y=Math.round(rect.y+rect.height/2);
        await page.evaluate(async()=>{
          const {OrthographicCamera}=await import("/vendor/three.module.js");
          const {translateX,updateProjectionMatrix}=OrthographicCamera.prototype;
          window.cameraMotion={horizontal:0,width:0};
          OrthographicCamera.prototype.translateX=function(distance){
            window.cameraMotion.horizontal+=distance;
            return translateX.call(this,distance);
          };
          OrthographicCamera.prototype.updateProjectionMatrix=function(){
            window.cameraMotion.width=this.right-this.left;
            return updateProjectionMatrix.call(this);
          };
        });
        const cdp=await context.newCDPSession(page);
        const touch=(type,...points)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:points.map(([x,y],id)=>({x,y,id}))});
        await touch("touchStart",[x,y]);
        await touch("touchMove",[x+50,y+24]);
        await touch("touchEnd");
        assert.ok(await page.evaluate(()=>window.cameraMotion.horizontal)<0);
        await touch("touchStart",[x-35,y],[x+35,y]);
        await touch("touchMove",[x-45,y],[x+45,y]);
        const firstWidth=await page.evaluate(()=>window.cameraMotion.width);
        assert.ok(firstWidth>0);
        await touch("touchMove",[x-70,y],[x+70,y]);
        await touch("touchEnd");
        assert.ok(await page.evaluate(()=>window.cameraMotion.width)<firstWidth);
        const tiles=await page.evaluate(()=>JSON.parse(localStorage.getItem("arcade-save:laststand")).run.structures.map(s=>s.tile));
        assert.deepEqual(tiles,saved.run.structures.map(s=>s.tile));
      }

      assert.ok(await page.locator("#game").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      if(process.env.LASTSTAND_CAPTURE_DIR)await page.screenshot({path:join(process.env.LASTSTAND_CAPTURE_DIR,"map-"+(id+1)+".png")});
      await context.close();
    }
    console.log("PASS eight survival maps, immediate combat, mobile HUD and versioned save");
    const desktop=await open({width:1280,height:800});
    const page=desktop.page;
    await page.goto(origin+"/laststand/");
    await page.locator("#setup").waitFor({state:"visible",timeout:30000});
    assert.equal(await page.locator("#fatal").isVisible(),false);
    assert.equal(await page.locator("#arcade").isVisible(),false);
    assert.deepEqual(await page.locator("#mode option").evaluateAll(options=>options.map(o=>o.value)),["survival","survival-daily"]);
    await page.locator("#begin").click();
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem("arcade-save:laststand")).run.rules===2);
    const buildTile=await page.evaluate(async()=>{
      const {Run}=await import("/laststand/engine.mjs");
      const r=Run.restore(JSON.parse(localStorage.getItem("arcade-save:laststand")).run);
      return Array.from({length:169},(_,i)=>i).find(t=>r.validTile(t)&&!r.get(t)&&!r.enemies.some(e=>e.tile===t||e.to===t)&&Math.abs(t%13-r.objective%13)+Math.abs(Math.floor(t/13)-Math.floor(r.objective/13))<=2);
    });
    const objective=await page.evaluate(async()=>{const {SURVIVAL_MAPS}=await import("/laststand/levels.mjs");return SURVIVAL_MAPS[0].objective;});
    await page.locator("#board").focus();
    const dx=buildTile%13-objective%13,dy=Math.floor(buildTile/13)-Math.floor(objective/13);
    for(let i=0;i<Math.abs(dx);i++)await page.keyboard.press(dx<0?"ArrowLeft":"ArrowRight");
    for(let i=0;i<Math.abs(dy);i++)await page.keyboard.press(dy<0?"ArrowUp":"ArrowDown");
    await page.keyboard.press("Enter");
    await page.waitForFunction(t=>JSON.parse(localStorage.getItem("arcade-save:laststand")).run.structures.some(s=>s.tile===t&&s.kind==="gun"),buildTile);
    assert.match(await page.locator("#detail").textContent(),/Machine gun/);
    await page.locator("#upgrade").click();
    await page.waitForFunction(t=>JSON.parse(localStorage.getItem("arcade-save:laststand")).run.structures.some(s=>s.tile===t&&s.tier===2),buildTile);
    await page.locator("#pause").click();
    await page.getByRole("button",{name:"RESUME",exact:true}).waitFor();
    assert.equal(await page.locator("#arcade").isVisible(),true);
    assert.equal(await page.locator("#arcade").evaluate(el=>getComputedStyle(el).position),"fixed");
    const checkpoint=await page.evaluate(()=>JSON.parse(localStorage.getItem("arcade-save:laststand")).run.tick);
    await page.reload();await page.locator("#resume").click();
    await page.waitForFunction(t=>JSON.parse(localStorage.getItem("arcade-save:laststand")).run.tick>=t,checkpoint);
    assert.equal(await page.locator("#buildPanel").isVisible(),true);
    await page.locator("#ability").click();
    assert.equal(await page.locator("#ability").isDisabled(),true);
    await desktop.context.close();
    const crowd=await open({width:1000,height:720});
    await crowd.page.goto(origin+"/laststand/");
    await crowd.page.locator("#setup").waitFor();
    await crowd.page.evaluate(async()=>{
      const {Run,survivalConfig}=await import("/laststand/engine.mjs");
      const r=new Run(survivalConfig(0,"freeze"));r.wave=20;r.startWave();
      r.queue=Array.from({length:300},(_,i)=>({kind:["walker","runner","brute","bloater","armored","titan"][i%6],tile:r.level.gates[0]}));r.spawned=300;
      r.structures=[];r.freeze=120;r.nightTick=1;r.tick=1;
      r.enemies=Array.from({length:300},(_,i)=>{const x=i%13,y=Math.floor(i/13)%13,tile=y*13+x;const safe=r.level.scenery.includes(tile)?r.level.gates[0]:tile;return{id:i+1,kind:r.queue[i].kind,tile:safe,to:safe,progress:0,x:safe%13,y:Math.floor(safe/13),hp:50,max:50,cd:0,angle:0};});r.nextId=301;
      localStorage.setItem("arcade-save:laststand",JSON.stringify({version:1,run:r.snapshot(),playerRun:null,submitted:false}));
    });
    await crowd.page.reload();await crowd.page.locator("#resume").click();
    await crowd.page.waitForFunction(()=>document.querySelector("#preview").textContent.includes("300 zombies"));
    assert.equal(await crowd.page.locator("#fatal").isVisible(),false);
    await crowd.context.close();
    for(const viewport of [{width:390,height:844},{width:844,height:390}]){
      const {context,page}=await open(viewport,true);
      await page.goto(origin+"/laststand/?challenge=2500&v=2");
      await page.locator("#setup").waitFor();
      assert.equal(await page.locator("#mode").inputValue(),"survival");
      assert.match(await page.locator("#challenge").textContent(),/2,500/);
      await page.locator("#begin").click();
      assert.equal(await page.locator("#fatal").isVisible(),false);
      const rect=await page.locator("#board").boundingBox();
      // Orthographic projection of a valid build tile using the fixed camera basis.
      const tile=await page.evaluate(async()=>{const {Run}=await import("/laststand/engine.mjs");const r=Run.restore(JSON.parse(localStorage.getItem("arcade-save:laststand")).run);return Array.from({length:169},(_,i)=>i).find(t=>r.validTile(t)&&!r.get(t)&&!r.enemies.some(e=>e.tile===t||e.to===t)&&Math.abs(t%13-6)<=2&&Math.abs(Math.floor(t/13)-6)<=2);});
      const eye=[9,19,15],len=Math.hypot(...eye),horizontal=Math.hypot(eye[0],eye[2]);
      const right=[eye[2]/horizontal,0,-eye[0]/horizontal];
      const up=[-eye[0]*eye[1]/(horizontal*len),horizontal/len,-eye[2]*eye[1]/(horizontal*len)];
      const aspect=rect.width/rect.height,half=Math.max(9.1,9.35/aspect);
      const x=tile%13-6,z=Math.floor(tile/13)-6;
      const px=rect.x+rect.width*(.5+(x*right[0]+z*right[2])/(2*half*aspect));
      const py=rect.y+rect.height*(.5-(x*up[0]+z*up[2])/(2*half));
      await page.touchscreen.tap(px,py);
      await page.waitForFunction(t=>JSON.parse(localStorage.getItem("arcade-save:laststand")).run.structures.some(s=>s.tile===t),tile);
      assert.ok(await page.locator("#buildPanel").isVisible());
      assert.ok(await page.locator("#game").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1));
      if(process.env.LASTSTAND_CAPTURE==="1"&&viewport.width===390){const shot=await page.screenshot({type:"jpeg",quality:45});console.log("LASTSTAND_PORTRAIT:"+shot.toString("base64"));}
      await context.close();
    }
    const daily=await open({width:390,height:844},true);
    await daily.page.goto(origin+"/laststand/?v=2&mode=survival-daily&day=2026-12-05&target=1000");
    await daily.page.locator("#setup").waitFor();
    assert.equal(await daily.page.locator("#mode").inputValue(),"survival-daily");
    assert.equal(await daily.page.locator("#day").inputValue(),"2026-12-05");
    assert.equal(await daily.page.locator("#chosenAbility").isDisabled(),true);
    await daily.page.locator("#begin").click();
    const state=await daily.page.evaluate(()=>JSON.parse(localStorage.getItem("arcade-save:laststand")).run);
    assert.equal(state.config.mode,"survival");assert.equal(state.config.day,"2026-12-05");
    await daily.context.close();

    // Post-merge regressions: keep the terminal result across uncertain publication.
    const recovery=await open({width:1000,height:720});
    const p=recovery.page;
    await p.goto(origin+"/laststand/");
    await p.locator("#setup").waitFor();
    await p.waitForFunction(()=>!!localStorage.getItem("arcade-profile-active"));
    const seededCredit=await p.evaluate(async()=>{
      const {Run,survivalConfig}=await import("/laststand/engine.mjs");
      const r=new Run(survivalConfig(0));r.phase="over";r.hp=0;r.score=2500;
      const owner=localStorage.getItem("arcade-profile-active"),id=crypto.randomUUID();
      for(const seconds of [0,5]){
        const response=await fetch("/api/players/credit",{
          method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({game:"laststand",id,profile:owner,seconds,result:seconds===5,...(seconds===5?{score:2500}:{})})
        });
        if(!response.ok)throw Error("Could not seed original play credit: "+response.status);
      }
      const playerRun={id,owner,seconds:5};
      localStorage.setItem("arcade-save:laststand",JSON.stringify({version:1,run:r.snapshot(),playerRun}));
      localStorage.setItem("pnp-name","REVIEW");
      return playerRun;
    });
    const getCredit=()=>p.evaluate(async()=>{
      const response=await fetch("/api/players/me");
      const {profile}=await response.json();
      return {points:profile.points,game:profile.games.find(row=>row.game==="laststand")};
    });
    const initialCredit=await getCredit();
    assert.deepEqual(initialCredit.game,{game:"laststand",plays:1,seconds:5});
    assert.equal(initialCredit.points,5);
    let firstId, attempts=0;
    const versions=[];
    await p.route("**/api/scores",async route=>{
      if(route.request().method()!=="POST")return route.continue();
      const data=route.request().postDataJSON();attempts++;versions.push(data.rulesVersion);
      if(!firstId)firstId=data.submissionId;
      assert.equal(data.submissionId,firstId);
      if(attempts===1){
        const committed=await route.fetch();assert.equal(committed.status(),200);
        return route.abort("failed");
      }
      if(attempts===2){
        const committed=await route.fetch();assert.equal(committed.status(),200);
        // Withhold the already-committed response beyond the shared 8-second
        // AbortSignal deadline, not merely a synthetic HTTP error.
        await new Promise(resolve=>setTimeout(resolve,9000));
        await route.abort("timedout").catch(()=>{});
        return;
      }
      return route.continue();
    });
    await p.reload();await p.locator("#resume").click();
    await p.locator("#leaderboard").click();
    await p.locator("#entrySave").click();
    await p.waitForFunction(()=>document.querySelector("#entryInfo").textContent.includes("COULD NOT SAVE"));
    const pending=await p.evaluate(()=>JSON.parse(localStorage.getItem("arcade-save:laststand")));
    assert.equal(pending.submission.id,firstId);
    assert.equal(pending.submission.name,"REVIEW");
    assert.deepEqual(pending.playerRun,seededCredit);
    await p.reload();await p.locator("#resume").click();
    await p.locator("#leaderboard").click();
    const started=Date.now();
    await p.locator("#entrySave").click();
    await p.waitForFunction(()=>document.querySelector("#entryInfo").textContent.includes("COULD NOT SAVE"));
    assert.ok(Date.now()-started>=7500,"Expected client timeout after commit");
    assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem("arcade-save:laststand")).submission.id),firstId);
    await p.reload();await p.locator("#resume").click();
    await p.locator("#leaderboard").click();await p.locator("#entrySave").click();
    await p.waitForURL("**/?game=laststand*");
    assert.equal(attempts,3);
    assert.deepEqual(versions,[2,2,2]);
    assert.equal(await p.evaluate(()=>localStorage.getItem("arcade-save:laststand")),null);
    const board=await (await fetch(origin+"/api/scores?game=laststand")).json();
    assert.equal(board.scores.filter(row=>row.id===firstId).length,1);
    assert.deepEqual(await getCredit(),initialCredit);
    console.log("PASS committed response loss, client timeout, reload, stable submission and play credit");
    await recovery.context.close();

    const hidden=await open({width:1000,height:720});
    const h=hidden.page;
    await h.goto(origin+"/laststand/");await h.locator("#setup").waitFor();
    await h.locator("#begin").click();
    const setHidden=(value,page=h)=>page.evaluate(value=>{
      Object.defineProperty(document,"hidden",{configurable:true,get:()=>value});
      document.dispatchEvent(new Event("visibilitychange"));
      dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage.getItem("arcade-save:laststand")).run.tick;
    },value);
    const tick=await setHidden(true);
    await h.waitForFunction(async()=>{
      const {music}=await import("/music.js");
      return music.ctx?.state==="suspended"&&music.want===null;
    });
    await h.waitForTimeout(650);
    assert.equal(await setHidden(true),tick);
    assert.equal(await setHidden(false),tick);
    await h.waitForFunction(async()=>{
      const {music}=await import("/music.js");
      return music.ctx?.state==="running"&&music.want==="laststand";
    });
    await h.waitForTimeout(650);
    assert.ok(await setHidden(false)>tick);
    await h.locator("#pause").click();
    const pausedTick=await setHidden(true);await setHidden(false);
    await h.waitForTimeout(350);
    assert.equal(await setHidden(false),pausedTick);
    assert.equal(await h.evaluate(async()=> (await import('/music.js')).music.want),null);
    await hidden.context.close();
    console.log("PASS hidden simulation/audio suspension, timing and deliberate pause");
    // A retired completed save cannot launch v1 or silently disappear.
    const retired=await open({width:390,height:844},true);
    await retired.page.goto(origin+"/laststand/");await retired.page.locator("#setup").waitFor();
    const old=await retired.page.evaluate(()=>{
      const saved={version:1,run:{rules:1,config:{mode:"endless"},phase:"over",wave:3,score:1234},playerRun:{id:"original-credit"},submission:{id:"original-submission"}};
      localStorage.setItem("arcade-save:laststand",JSON.stringify(saved));return saved;
    });
    await retired.page.reload();await retired.page.locator("#setup").waitFor();
    assert.equal(await retired.page.locator("#resume").isVisible(),false);
    assert.match(await retired.page.locator("#retiredSave").textContent(),/retired rules/);
    assert.deepEqual(await retired.page.evaluate(()=>JSON.parse(localStorage.getItem("arcade-save:laststand"))),old);
    await retired.page.locator("#begin").click();
    assert.deepEqual(await retired.page.evaluate(()=>JSON.parse(localStorage.getItem("laststand:retired-run:v1"))),old);
    assert.equal(await retired.page.evaluate(()=>JSON.parse(localStorage.getItem("arcade-save:laststand")).run.rules),2);
    await retired.context.close();

    const incompatible=await open({width:1000,height:720});
    await incompatible.page.goto(origin+"/?game=laststand&challenge=2500&v=99");
    await incompatible.page.locator("#play").click();
    await incompatible.page.locator("#setup").waitFor();
    assert.match(await incompatible.page.locator("#challenge").textContent(),/unsupported rules version/i);
    assert.equal(await incompatible.page.locator("#mode").inputValue(),"survival");
    await incompatible.page.goto(origin+"/?game=laststand&challenge=2500");
    await incompatible.page.locator("#play").click();
    await incompatible.page.locator("#setup").waitFor();
    assert.match(await incompatible.page.locator("#challenge").textContent(),/unsupported rules version/i);
    await incompatible.context.close();
    console.log("PASS unsupported and unversioned retired challenges remain explicit across the shared menu launch");


    async function terminal(view,score=2000,playerRun=null){
      await view.goto(origin+"/laststand/");
      await view.locator("#setup").waitFor();
      await view.waitForFunction(()=>!!localStorage.getItem("arcade-profile-active"));
      await view.evaluate(async({score,playerRun})=>{
        const {Run,survivalConfig}=await import("/laststand/engine.mjs");
        const r=new Run(survivalConfig(0));r.phase="over";r.hp=0;r.score=score;
        localStorage.setItem("arcade-save:laststand",JSON.stringify({version:1,run:r.snapshot(),playerRun}));
        localStorage.setItem("pnp-name","REVIEW");
      },{score,playerRun});
      await view.reload();await view.locator("#resume").click();
    }
    const retries=await open({width:1000,height:720});
    await terminal(retries.page);
    for(let i=0;i<2;i++){
      retries.page.once("dialog",dialog=>dialog.accept());
      await retries.page.locator("#retry").click();
      await retries.page.waitForFunction(()=>!document.querySelector("#setup").open&&!document.querySelector("#result").open&&JSON.parse(localStorage.getItem("arcade-save:laststand"))?.run?.phase==="night");
      if(i===0){
        // Install the terminal fixture on the next document, after the live
        // run's pagehide persistence. Seeding it before reload races persist().
        await retries.page.evaluate(async()=>{
          const {Run,survivalConfig}=await import("/laststand/engine.mjs");
          const r=new Run(survivalConfig(0));r.phase="over";r.hp=0;r.score=2000;
          sessionStorage.setItem("test-terminal-fixture",JSON.stringify({version:1,run:r.snapshot(),playerRun:null}));
        });
        await retries.page.addInitScript(()=>{
          const fixture=sessionStorage.getItem("test-terminal-fixture");
          if(fixture){localStorage.setItem("arcade-save:laststand",fixture);sessionStorage.removeItem("test-terminal-fixture");}
        });
        await retries.page.reload();await retries.page.locator("#resume").click();
        await retries.page.locator("#result").waitFor({state:"visible"});
      }
    }
    await retries.context.close();
    const retained=await open({width:390,height:844},true);
    const rp=retained.page;
    await terminal(rp);
    await rp.evaluate(()=>Object.defineProperty(navigator,"share",{configurable:true,value:async item=>{window.lastShared=item.url;}}));
    await rp.locator("#share").click();
    await rp.waitForFunction(()=>window.lastShared);
    assert.equal(new URL(await rp.evaluate(()=>window.lastShared)).searchParams.get("v"),"2");
    await rp.locator("#leaderboard").click();
    await retained.context.setOffline(true);
    await rp.locator("#entrySave").click();
    await rp.waitForFunction(()=>document.querySelector("#entryInfo").textContent.includes("COULD NOT SAVE"));
    const offlineId=await rp.evaluate(()=>JSON.parse(localStorage.getItem("arcade-save:laststand")).submission.id);
    await retained.context.setOffline(false);
    await rp.locator("#entrySkip").click();await rp.waitForURL("**/?game=laststand*");
    assert.equal(await rp.evaluate(()=>JSON.parse(localStorage.getItem("arcade-save:laststand")).submission.id),offlineId);
    await rp.goto(origin+"/laststand/");await rp.locator("#resume").click();
    rp.once("dialog",dialog=>dialog.dismiss());await rp.locator("#discard").click();
    assert.equal(await rp.evaluate(()=>JSON.parse(localStorage.getItem("arcade-save:laststand")).submission.id),offlineId);
    rp.once("dialog",dialog=>dialog.accept());await rp.locator("#discard").click();
    await rp.waitForURL("**/?game=laststand*");
    assert.equal(await rp.evaluate(()=>localStorage.getItem("arcade-save:laststand")),null);
    await retained.context.close();
    console.log("PASS offline publication, retained result, versioned sharing and explicit discard");

    const rejected=await open({width:844,height:390},true);
    const jp=rejected.page;
    await terminal(jp,0);
    await jp.route("**/api/scores",route=>route.request().method()==="POST"
      ?route.fulfill({status:409,contentType:"application/json",body:JSON.stringify({error:"Submission ID already used."})})
      :route.continue());
    await jp.locator("#leaderboard").click();await jp.locator("#entrySave").click();
    await jp.waitForFunction(()=>document.querySelector("#entryInfo").textContent.includes("COULD NOT SAVE"));
    const rejectedId=await jp.evaluate(()=>JSON.parse(localStorage.getItem("arcade-save:laststand")).submission.id);
    await jp.unroute("**/api/scores");
    await jp.locator("#entrySave").click();await jp.waitForURL("**/?game=laststand*");
    assert.equal(await jp.evaluate(()=>localStorage.getItem("arcade-save:laststand")),null);
    assert.match(await jp.locator("#arcadeMsg").textContent(),/DOES NOT QUALIFY/);
    assert.ok(rejectedId);
    await rejected.context.close();
    console.log("PASS submission collision retained; definitive rejection cleared");

    const changed=await open({width:1000,height:720});
    const cp=changed.page;
    const originalCredit={id:"01234567-89ab-cdef-0123-456789abcdef",owner:"abcdef01-2345-6789-abcd-ef0123456789",seconds:30};
    await terminal(cp,2300,originalCredit);
    assert.deepEqual(await cp.evaluate(()=>JSON.parse(localStorage.getItem("arcade-save:laststand")).playerRun),originalCredit);
    let wrongOwnerPosts=0;
    await cp.route("**/api/scores",route=>{
      if(route.request().method()==="POST")wrongOwnerPosts++;
      return route.continue();
    });
    await cp.locator("#leaderboard").click();await cp.locator("#entrySave").click();
    await cp.waitForFunction(()=>document.querySelector("#entryInfo").textContent.includes("COULD NOT SAVE"));
    assert.equal(wrongOwnerPosts,1);
    assert.deepEqual(await cp.evaluate(()=>JSON.parse(localStorage.getItem("arcade-save:laststand")).playerRun),originalCredit);
    await changed.context.close();
    console.log("PASS original credit identity survives unrelated profile and prevents publication");

    // An unfinished restore must not let the observer replace its credit owner.
    const unfinished=await open({width:1000,height:720});
    const up=unfinished.page;
    await up.goto(origin+"/laststand/");await up.locator("#setup").waitFor();
    await up.waitForFunction(()=>!!localStorage.getItem("arcade-profile-active"));
    await up.evaluate(async playerRun=>{
      const {Run,survivalConfig}=await import("/laststand/engine.mjs");
      const r=new Run(survivalConfig(0));r.structures=[];r.hp=1;r.score=8300;r.freeze=60;
      r.spawned=1;r.nextId=2;
      r.enemies=[{id:1,kind:"walker",tile:r.objective,to:r.objective,progress:0,x:r.objective%13,y:Math.floor(r.objective/13),hp:50,max:50,cd:0,angle:0}];
      localStorage.setItem("arcade-save:laststand",JSON.stringify({version:1,run:r.snapshot(),playerRun}));
      localStorage.setItem("pnp-name","REVIEW");
    },originalCredit);
    await up.reload();
    let unrelatedCredits=0;
    await up.route("**/api/players/credit",route=>{unrelatedCredits++;return route.continue();});
    await up.locator("#resume").click();
    await up.locator("#result").waitFor({timeout:30000});
    assert.deepEqual(await up.evaluate(()=>JSON.parse(localStorage.getItem("arcade-save:laststand")).playerRun),originalCredit);
    assert.equal(unrelatedCredits,0);
    const retainedId=await up.evaluate(()=>JSON.parse(localStorage.getItem("arcade-save:laststand")).submission.id);
    await up.locator("#leaderboard").click();await up.locator("#entrySave").click();
    await up.waitForFunction(()=>document.querySelector("#entryInfo").textContent.includes("COULD NOT SAVE"));
    await up.locator("#entrySkip").click();await up.waitForURL("**/?game=laststand*");
    await up.goto(origin+"/laststand/");await up.locator("#resume").click();
    const kept=await up.evaluate(()=>JSON.parse(localStorage.getItem("arcade-save:laststand")));
    assert.equal(kept.submission.id,retainedId);assert.deepEqual(kept.playerRun,originalCredit);
    assert.equal(unrelatedCredits,0);
    up.once("dialog",dialog=>dialog.accept());await up.locator("#discard").click();
    await up.waitForURL("**/?game=laststand*");
    await up.goto(origin+"/laststand/");await up.locator("#begin").click();
    await up.waitForFunction(()=>{
      const credit=JSON.parse(localStorage.getItem("arcade-save:laststand"))?.playerRun;
      return credit?.owner===localStorage.getItem("arcade-profile-active")&&credit?.id;
    });
    assert.notEqual(await up.evaluate(()=>JSON.parse(localStorage.getItem("arcade-save:laststand")).playerRun.id),originalCredit.id);
    await unfinished.context.close();
    console.log("PASS unfinished restore preserves original credit and prevents unrelated credit");

    // Local cache can still claim the original owner after the session is lost.
    const stale=await open({width:1000,height:720});
    const sp=stale.page;
    await sp.goto(origin+"/laststand/");await sp.locator("#setup").waitFor();
    await sp.waitForFunction(()=>!!localStorage.getItem("arcade-profile-active"));
    const staleCredit=await sp.evaluate(()=>({id:crypto.randomUUID(),owner:localStorage.getItem("arcade-profile-active"),seconds:0}));
    await terminal(sp,9000,staleCredit);
    let stalePosts=0;
    await sp.route("**/api/scores",async route=>{
      if(route.request().method()!=="POST")return route.continue();
      const data=route.request().postDataJSON();
      assert.equal(data.expectedOwner,staleCredit.owner);
      const prepared=await sp.evaluate(()=>JSON.parse(localStorage.getItem("arcade-save:laststand")).submission);
      assert.equal(prepared.owner,data.expectedOwner);assert.equal(prepared.id,data.submissionId);
      // The session disappears after durable preparation, before the server receives the POST.
      await stale.context.clearCookies();
      const response=await fetch(origin+"/api/scores",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
      assert.equal(response.status,403);stalePosts++;
      return route.fulfill({status:response.status,contentType:"application/json",body:await response.text()});
    });
    await sp.locator("#leaderboard").click();await sp.locator("#entrySave").click();
    await sp.waitForFunction(()=>document.querySelector("#entryInfo").textContent.includes("COULD NOT SAVE"));
    const stalePending=await sp.evaluate(()=>JSON.parse(localStorage.getItem("arcade-save:laststand")));
    assert.equal(stalePending.submission.owner,staleCredit.owner);
    assert.ok(stalePending.submission.id);assert.equal(stalePosts,1);
    await sp.reload();await sp.locator("#resume").click();
    assert.equal(await sp.evaluate(()=>JSON.parse(localStorage.getItem("arcade-save:laststand")).submission.id),stalePending.submission.id);
    const staleBoard=await (await fetch(origin+"/api/scores?game=laststand")).json();
    assert.ok(!staleBoard.scores.some(row=>row.id===stalePending.submission.id));
    await stale.context.close();
    console.log("PASS stale cached identity cannot publish or discard a durable result");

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
