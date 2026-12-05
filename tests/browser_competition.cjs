// Run with Playwright installed outside the production application:
 // NODE_PATH=/path/to/node_modules node tests/browser_competition.cjs
const assert = require("node:assert/strict");
const {spawn} = require("node:child_process");
const {mkdtempSync, rmSync} = require("node:fs");
const {tmpdir} = require("node:os");
const {join} = require("node:path");
const {createServer} = require("node:net");
const {chromium} = require("playwright");

async function main() {
  const temp = mkdtempSync(join(tmpdir(),"arcade-competition-"));
  const probe = createServer();
  await new Promise(resolve=>probe.listen(0,"127.0.0.1",resolve));
  const port = probe.address().port;
  await new Promise(resolve=>probe.close(resolve));
  const origin = "http://127.0.0.1:"+port;
  const server = spawn("python3",["server.py"],{env:{...process.env,DATA_DIR:temp,BIND_HOST:"127.0.0.1",PORT:String(port)},stdio:"inherit"});
  let browser;
  try {
    for(let i=0;i<100;i++){
      try {if((await fetch(origin+"/api/scores")).ok)break;} catch {}
      if(i===99)throw Error("Server did not start");
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    browser = await chromium.launch({headless:true,args:["--no-sandbox"]});
    const errors = [];
    async function device(viewport = {width:390,height:844}, serviceWorkers = "block") {
      const context = await browser.newContext({viewport,isMobile:true,hasTouch:true,serviceWorkers});
      await context.addInitScript(()=>Object.defineProperty(navigator,"share",{value:async data=>{window.sharedChallenge=data;},configurable:true}));
      const page = await context.newPage();
      page.on("pageerror",error=>errors.push(error.message));
      await page.goto(origin);
      await page.locator("#homeGames .home-game").first().waitFor();
      assert.equal(await page.locator("#playersDialog").evaluate(node=>node.open),false);
      return {context,page};
    }
    async function named(page,name) {
      await page.locator("#homeName").click();
      await page.locator("#playerPanel input").fill(name);
      await page.getByRole("button",{name:"Save name",exact:true}).click();
      await page.waitForFunction(value=>document.querySelector("#homeWelcome").textContent.includes(value),name);
      await page.locator("#playersDialog").waitFor({state:"hidden"});
    }
    async function score(page,name,score) {
      const status = await page.evaluate(async ({name,score})=>
        (await fetch("/api/scores",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({game:"regrummy",name,score,submissionId:crypto.randomUUID()})})).status,
      {name,score});
      assert.equal(status,200);
    }
    const alice = await device();
    const bob = await device({width:844,height:390});
    await named(alice.page,"Alice");
    await named(bob.page,"Bob");
    assert.ok(await bob.page.locator("#home").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await score(alice.page,"Alice",100);
    await score(bob.page,"Bob",90);
    await alice.page.reload();
    await alice.page.getByText("Crown lost · REGIMENTAL RUMMY · NEW").waitFor();
    await alice.page.getByRole("button",{name:"Share challenge"}).click();
    const shared = await alice.page.evaluate(()=>window.sharedChallenge);
    assert.equal(shared.url,origin+"/?game=regrummy&challenge=90");
    const second = await device();
    await named(second.page,"Alice");
    await second.page.getByText("Crown lost · REGIMENTAL RUMMY · NEW").waitFor();
    await second.page.getByRole("button",{name:"Mark read",exact:true}).click();
    await second.page.getByText("Crown lost · REGIMENTAL RUMMY",{exact:true}).waitFor();
    await alice.page.reload();
    await alice.page.locator("#homeNotificationTitle").waitFor();
    await alice.page.waitForFunction(()=>document.querySelector("#homeNotificationTitle").textContent==="Notifications");
    await alice.page.locator("#homeNotificationTitle").click();
    await alice.page.evaluate(()=>localStorage.setItem("arcade-save:regrummy",JSON.stringify({version:1,round:3})));
    await alice.page.getByRole("link",{name:"Rematch",exact:true}).click();
    await alice.page.locator("#play").waitFor();
    assert.match(await alice.page.locator("#play").textContent(),/RESUME ROUND 3/);
    assert.match(await alice.page.locator("#arcadeMsg").textContent(),/BEAT 90/);
    assert.equal(await alice.page.locator("#newRun").isVisible(),true);
    assert.equal(JSON.parse(await alice.page.evaluate(()=>localStorage.getItem("arcade-save:regrummy"))).round,3);
    await alice.page.getByRole("link",{name:"Arcade home",exact:true}).click();
    await alice.page.locator("#homeNotificationTitle").waitFor();
    await alice.page.locator("#homeNotificationTitle").click();
    await alice.page.getByRole("button",{name:"Dismiss",exact:true}).click();
    await alice.page.getByText("No new rival activity.").waitFor();
    await second.page.reload();
    await second.page.waitForFunction(()=>document.querySelector("#homeNotificationTitle").textContent==="Notifications");
    await second.page.locator("#homeNotificationTitle").click();
    await second.page.getByText("No new rival activity.").waitFor();

    const guest = await device();
    await guest.page.goto(shared.url);
    await guest.page.locator("#play").waitFor();
    assert.equal(await guest.page.locator("#playersDialog").evaluate(node=>node.open),false);
    await guest.page.locator("#play").click();
    await guest.page.waitForURL("**/rummy/?challenge=90#play");
    assert.equal(new URL(guest.page.url()).searchParams.get("challenge"),"90");

    await guest.context.route("**/api/players/**",route=>route.abort());
    await guest.page.goto(origin);
    await guest.page.getByText("Competition is temporarily offline.").waitFor();
    assert.ok(await guest.page.locator(".home-game").count()>=19);
    await guest.page.getByRole("link",{name:/SHUT THE BOX/}).click();
    await guest.page.locator("#play").waitFor();

    const offline = await device({width:390,height:844},"allow");
    await offline.page.waitForFunction(()=>!!navigator.serviceWorker.controller,{},{timeout:60000});
    await offline.context.setOffline(true);
    await offline.page.goto(origin);
    await offline.page.locator(".home-game").first().waitFor();
    assert.ok(await offline.page.locator(".home-game").count()>=19);
    assert.equal(await offline.page.locator("#playersDialog").evaluate(node=>node.open),false);
    assert.deepEqual(errors,[]);
    console.log("Competitive homepage browser qualification passed.");
  } finally {
    await browser?.close();
    server.kill();
    await new Promise(resolve=>server.once("exit",resolve));
    rmSync(temp,{recursive:true,force:true});
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
