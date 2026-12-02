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
        await page.goto(origin,{waitUntil:"domcontentloaded",timeout:60000});
        const status=page.locator(".filterFeedback .archiveStatus");
        await status.getByText(/^\d[\d.\s]* fundet\.$/).waitFor({timeout:90000});
        assert.equal(await page.locator(".filterFeedback progress, .filterFeedback [role=progressbar], .archiveProgressText").count(),0);
        const text=await status.innerText();
        assert.ok(!/%|indlæst\./.test(text),"Legacy progress text still present");
        await page.locator(".storyList .storyRow h2").first().waitFor();
        await page.getByRole("button",{name:"Vis flere nyheder fra arkivet"}).waitFor();
        await page.screenshot({path:"live-ui-artifacts/"+name+".png",fullPage:false});
        console.log("LIVE UI PASS",JSON.stringify({name,url:page.url(),status:text,progressBarCount:0,headlineVisible:true,moreButtonVisible:true}));
      } catch(error) {
        console.error("LIVE UI FAIL",name,String(error));
        await page.screenshot({path:"live-ui-artifacts/"+name+"-failure.png"}).catch(()=>{});
        throw error;
      } finally {await context.close();}
    }
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
