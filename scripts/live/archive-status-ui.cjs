const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const origin = "https://øl.dk";
(async () => {
  const browser = await chromium.launch({headless:true});
  fs.mkdirSync("live-ui-artifacts",{recursive:true});
  try {
    for(const profile of [{name:"desktop",viewport:{width:1440,height:900}},{name:"mobile",viewport:{width:390,height:844},isMobile:true,hasTouch:true}]){
      const {name,...options}=profile;
      const context=await browser.newContext(options);
      const page=await context.newPage();
      page.setDefaultTimeout(45000);
      try {
        let release;
        let gate=new Promise(resolve=>{release=resolve;});
        await page.route(/\/api\/news(?:\?|$)/,async route=>{
          if(gate) await gate;
          await route.continue();
        });
        const bars="progress, [role=progressbar], .newsLoadingProgressTrack, .newsLoadingProgressBar, .archiveProgress, .archiveProgressText";
        let releaseArchive;
        let archiveGate=new Promise(resolve=>{releaseArchive=resolve;});
        await page.route(/\/api\/news\/archive(?:\?|$)/,async route=>{
          if(archiveGate) await archiveGate;
          await route.continue();
        });
        async function assertArchiveLoading(phase) {
          const status=page.locator(".filterFeedback .archiveStatus");
          await status.waitFor();
          await page.getByText("Henter nyheder…",{exact:true}).waitFor();
          assert.equal(await page.locator(bars).count(),0,phase+": progress indicator remains");
          assert.ok(!/%|indlæst\./.test(await status.innerText()),phase+": legacy progress text remains");
          await page.screenshot({path:"live-ui-artifacts/"+name+"-"+phase+".png"});
          console.log("LIVE ARCHIVE LOADING PASS",JSON.stringify({name,phase,progressBarCount:0}));
        }
        try {
          await page.goto(origin,{waitUntil:"domcontentloaded",timeout:60000});
          await page.locator(".newsLoadingState").waitFor({timeout:45000});
          assert.ok(await page.locator(".newsLoadingBrandLogo").isVisible());
          assert.equal(await page.locator(".newsLoadingProgressTrack .newsLoadingProgressBar").count(),1,"Startup animation missing");
          assert.equal(await page.locator("progress,[role=progressbar],.archiveProgress,.archiveProgressText").count(),0);
          await page.screenshot({path:"live-ui-artifacts/"+name+"-cold.png"});
          console.log("LIVE COLD PASS",JSON.stringify({name,startupProgressBarCount:1,logoVisible:true}));
        } finally {release();gate=null;}
        try { await assertArchiveLoading("first-archive-request"); }
        finally { releaseArchive(); archiveGate=null; }
        const status=page.locator(".filterFeedback .archiveStatus");
        await status.getByText(/^\d[\d.\s]* fundet\.$/).waitFor({timeout:90000});
        assert.equal(await page.locator(bars+", .archiveProgressText").count(),0);
        const text=await status.innerText();
        const summary=page.locator(".storyList .aiSummaryText").first();
        await summary.waitFor();
        const ratio=await summary.evaluate(el=>{const c=getComputedStyle(el);return parseFloat(c.lineHeight)/parseFloat(c.fontSize);});
        assert.ok(Math.abs(ratio-(name==="mobile"?1.45:1.27))<0.02,"Unexpected summary line height: "+ratio);
        console.log("LIVE SPACING PASS",JSON.stringify({name,ratio}));
        assert.ok(!/%|indlæst\./.test(text),"Legacy progress text still present");
        await page.locator(".storyList .storyRow h2").first().waitFor();
        await page.getByRole("button",{name:"Vis flere nyheder fra arkivet"}).waitFor();
        await page.screenshot({path:"live-ui-artifacts/"+name+".png",fullPage:false});
        archiveGate=new Promise(resolve=>{releaseArchive=resolve;});
        try {
          await page.getByRole("button",{name:"Vis flere nyheder fra arkivet"}).click();
          await assertArchiveLoading("next-archive-page");
        } finally {releaseArchive();archiveGate=null;}
        await page.getByText("Henter nyheder…",{exact:true}).waitFor({state:"hidden",timeout:90000});
        console.log("LIVE UI PASS",JSON.stringify({name,url:page.url(),status:text,progressBarCount:0,headlineVisible:true,moreButtonVisible:true}));
      } catch(error) {
        console.error("LIVE UI FAIL",name,String(error));
        await page.screenshot({path:"live-ui-artifacts/"+name+"-failure.png"}).catch(()=>{});
        throw error;
      } finally {await context.close();}
    }
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
