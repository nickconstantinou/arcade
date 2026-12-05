// Focused independent browser regressions for the #18 review.
const assert = require("node:assert/strict");
const {spawn} = require("node:child_process");
const {mkdtempSync,rmSync} = require("node:fs");
const {tmpdir} = require("node:os");
const {join} = require("node:path");
const {createServer} = require("node:net");
const {chromium} = require("playwright");

(async()=>{
 const dir=mkdtempSync(join(tmpdir(),"arcade-review-"));
 const probe=createServer();await new Promise(resolve=>probe.listen(0,"127.0.0.1",resolve));
 const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
 const origin="http://127.0.0.1:"+port;
 const server=spawn("python3",["server.py"],{env:{...process.env,DATA_DIR:dir,BIND_HOST:"127.0.0.1",PORT:String(port)},stdio:"inherit"});
 let browser;const failures=[];
 try{
  for(let i=0;i<100;i++){try{if((await fetch(origin+"/api/scores")).ok)break;}catch{} if(i===99)throw Error("server did not start");await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
  async function device(viewport={width:390,height:844}){
   const context=await browser.newContext({viewport,isMobile:true,hasTouch:true,serviceWorkers:"block"});
   const page=await context.newPage();await page.goto(origin);await page.locator(".home-game").first().waitFor();
   return {page,context};
  }
  async function check(name,fn){try{await fn();console.log("PASS "+name);}catch(e){failures.push(name);console.error("FAIL "+name+": "+e.stack);}}
  await check("shared save discovery for newly registered game",async()=>{
   const {page,context}=await device();
   try{
    await page.evaluate(async()=>{
     const {GAMES}=await import("/arcade.js");
     const {setupPlayers}=await import("/players.js");
     const {saveGame}=await import("/saved-game.js");
     const future={id:"futuregame",name:"FUTURE GAME",url:"/future/?mode=campaign#play",tag:"TEST"};
     saveGame(future.id,{round:3});
     saveGame("laststand",{run:{rules:1,wave:2,phase:"day",score:100}});
     localStorage.setItem("potion-progress",JSON.stringify({version:1,level:2,score:100,submitted:0}));
     setupPlayers([...GAMES,future]);
    });
    const link=page.getByRole("link",{name:/FUTURE GAME/});
    assert.match(await link.textContent(),/Saved run/);
    assert.match(await page.getByRole("link",{name:/LAST STAND/}).textContent(),/Saved run/);
    assert.match(await page.getByRole("link",{name:/POTION POUR/}).textContent(),/Saved run/);
    await page.getByRole("link",{name:/LAST STAND/}).click();
    assert.match(await page.locator("#play").textContent(),/RESUME WAVE 2/);
    assert.ok(await page.locator("#newRun").isVisible());
   }finally{await context.close();}
  });
  await check("direct rematch and explicit saved-run choice",async()=>{
   const alice=await device(),bob=await device({width:844,height:390});
   try{
    for(const [dev,name] of [[alice,"Alice"],[bob,"Bob"]]){
     await dev.page.locator("#homeName").click();await dev.page.locator("#playerPanel input").fill(name);
     await dev.page.getByRole("button",{name:"Save name",exact:true}).click();
     await dev.page.locator("#playersDialog").waitFor({state:"hidden"});
    }
    for(const [dev,name,score] of [[alice,"Alice",100],[bob,"Bob",90]]){
     assert.equal(await dev.page.evaluate(async({name,score})=>(await fetch("/api/scores",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({game:"regrummy",name,score,submissionId:crypto.randomUUID()})})).status,{name,score}),200);
    }
    await alice.page.reload();await alice.page.getByText("Crown lost · REGIMENTAL RUMMY · NEW").waitFor();
    const rematch=alice.page.getByRole("link",{name:"Rematch",exact:true});
    assert.equal(await rematch.getAttribute("href"),"/rummy/?challenge=90#play");
    await rematch.click();
    await alice.page.waitForURL("**/rummy/?challenge=90#play");
    await alice.page.goto(origin);
    await alice.page.getByText("Crown lost · REGIMENTAL RUMMY · NEW").waitFor();
    await alice.page.evaluate(()=>localStorage.setItem("arcade-save:regrummy",JSON.stringify({version:1,round:3})));
    await alice.page.getByRole("link",{name:"Rematch",exact:true}).click();
    await alice.page.waitForURL("**/?game=regrummy&challenge=90");
    assert.match(await alice.page.locator("#play").textContent(),/RESUME ROUND 3/);
    assert.ok(await alice.page.locator("#newRun").isVisible());
    alice.page.once("dialog",dialog=>dialog.dismiss());
    await alice.page.locator("#newRun").click();
    assert.equal(JSON.parse(await alice.page.evaluate(()=>localStorage.getItem("arcade-save:regrummy"))).round,3);
   }finally{await alice.context.close();await bob.context.close();}
  });
  await check("launch parameters survive legacy game startup and menu return",async()=>{
   const {page,context}=await device({width:844,height:390});
   try{
    await page.goto(origin+"/box/?challenge=90#play");
    await page.waitForURL(url=>url.pathname==="/box/" && url.searchParams.get("challenge")==="90" && !url.hash);
    await page.reload();
    await page.waitForURL(url=>url.pathname==="/" && url.searchParams.get("game")==="shutbox" && url.searchParams.get("challenge")==="90");
    assert.match(await page.locator("#arcadeMsg").textContent(),/BEAT 90/);
    await page.goto(origin+"/?game=dinopinball&challenge=900&table=2");
    await page.locator("#menuToggle").click();
    assert.equal(await page.getByRole("combobox",{name:"Table"}).inputValue(),"2");
    await page.locator("#closeMenu").click();
    await page.locator("#play").click();
    await page.waitForURL(url=>url.pathname==="/pinball/" && url.searchParams.get("challenge")==="900" && url.searchParams.get("table")==="2");
    const {parameters, target} = await page.evaluate(async()=>{
     const {challengeURL,challengeTarget}=await import("/arcade.js");
     const url=challengeURL("/future/?mode=campaign#play",42);
     return {parameters:url.pathname+url.search+url.hash,target:challengeTarget(url.search)};
    });
    assert.equal(parameters,"/future/?mode=campaign&challenge=42#play");
    assert.equal(target,42);
   }finally{await context.close();}
  });
  await check("client score qualification matches canonical cutoff and own best",async()=>{
   const {page,context}=await device();
   try{
    const decisions=await page.evaluate(async()=>{
     const {qualifies}=await import("/arcade.js");
     return [
      qualifies(Object.assign([{score:200}],{ownScore:150}),150),
      qualifies(Object.assign([{score:200}],{ownScore:150}),151),
      qualifies(Object.assign([{score:20}],{ownScore:100}),100,true),
      qualifies(Object.assign([{score:20}],{ownScore:100}),99,true),
      qualifies(Array.from({length:10},()=>({score:100})),100),
      qualifies(Array.from({length:10},()=>({score:100})),100,true),
     ];
    });
    assert.deepEqual(decisions,[false,true,false,true,false,false]);
   }finally{await context.close();}
  });
 }finally{await browser?.close();server.kill();await new Promise(resolve=>server.once("exit",resolve));rmSync(dir,{recursive:true,force:true});}
 if(failures.length)throw Error("Review regressions failed: "+failures.join(", "));
})().catch(e=>{console.error(e);process.exitCode=1;});
