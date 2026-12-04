// Deterministic browser regression: no live databases, publishers or AI calls.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const origin = process.env.OEL_TEST_URL || "http://127.0.0.1:3100";
const summary = Array.from({length: 20}, (_, i) => "Prøveord" + i + " er en sætning.").join(" ");
const story = (id, category, sourceLabel, host, title, minute, extra = {}) => ({
  id, category, sourceLabel, title, published: "I dag",
  publishedAt: "2026-11-27T12:" + minute + ":00Z", publishedDate: "13:" + minute + " · 27. nov.",
  summary: summary.replaceAll("Prøveord", id.replace(/[^a-z0-9]/gi,"")+"ord"), aiSummary: summary.replaceAll("Prøveord", id.replace(/[^a-z0-9]/gi,"")+"ord"), why: "Test", verification: "confirmed", verificationText: "Test",
  neutrality: {wording:100,wordingNote:"",wordingExamples:[],sources:100,sourcesNote:"",sourcesExamples:[]},
  sources: [{label: sourceLabel, url: "https://" + host + "/nyheder/" + id}], ...extra
});
const stories = [
  story("ai", "AI/Tech", "DR", "dr.dk", "Test af ny computerteknologi", "45"),
  story("business", "Erhverv", "Børsen", "borsen.dk", "Test af nyt erhvervsprojekt", "44"),
  story("dk", "Danmark", "TV 2", "tv2.dk", "Test af dansk togtrafik", "43"),
  story("aarhus", "Aarhus", "DR", "dr.dk", "Test af ny park i Aarhus", "42"),
  story("quiet-ai", "AI/Tech", "Berlingske", "berlingske.dk", "Test af ny digital løsning", "41")
];
const archived = story("mayor", "Aarhus", "Politiken", "politiken.dk", "Anders Winnerskjold omtaler historisk byplan", "01", {publishedAt:"2026-10-01T12:01:00Z",archiveOnly:true,aiSummary:undefined,andersOnly:true});
const titles = stories.map(s => s.title);
const asOf = "2026-11-29T12:00:00Z";
const older = Array.from({length:40}, (_, i) => story("old-"+i, "AI/Tech", "Berlingske", "berlingske.dk", "Historisk teknologinyhed "+i, "00", {
  publishedAt: new Date(Date.UTC(2026, 9, 31-i, 12)).toISOString(), archiveOnly:true, aiSummary:undefined
}));
function archiveResponse(params, paged) {
  const topics = params.getAll("topic"), media = params.getAll("media");
  const offset = Number(params.get("offset") || 0);
  const label = s => s.sourceLabel === "TV 2" ? "TV2.dk" : s.sourceLabel;
  const selected = [...stories, ...(topics.includes("ANDERS W.") ? [archived] : []), ...(paged ? older : [])].filter(s =>
    (!topics.length || topics.includes(s.category) || (topics.includes("ANDERS W.") && s.id==="mayor")) &&
    (!media.length || media.includes(label(s))));
  if (offset > 0) assert.equal(params.get("asOf"),asOf,"pagination preserves snapshot");
  const count = selected.length;
  return {stories:selected.slice(offset,offset+40),asOf,totalMatches:count,nextOffset:offset+40<count?offset+40:null};
}
async function rows(page, expected) {
  try { await page.waitForFunction(expected => {
    const status = document.querySelector(".filterFeedback [role=status]")?.textContent || "";
    return !status.toLowerCase().includes("søger") && !status.includes("kunne ikke hentes") && JSON.stringify([...document.querySelectorAll(".storyList .storyRow h2")].map(e => e.textContent)) === JSON.stringify(expected);
  }, expected, {timeout:10000}); } catch(error) { console.error("Rows expected:",expected,"actual:",await page.locator(".storyList .storyRow h2").allTextContents(),"status:",await page.locator(".filterFeedback").allTextContents()); throw error; }
}
async function pressed(button, value) {
  assert.equal(await button.getAttribute("aria-pressed"), String(value));
}
(async () => {
  const browser = await chromium.launch({headless:true});
  try {
    for (const profile of [{name:"desktop",viewport:{width:1440,height:900}}, {name:"mobile",viewport:{width:390,height:844},isMobile:true,hasTouch:true}]) {
      const {name,...options} = profile;
      const context = await browser.newContext(options);
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      try {
        let paged = false;
        let releaseInitial;
        let initialGate = new Promise(resolve => { releaseInitial = resolve; });
        let releaseFirstPage;
        let firstPageGate;
        const archiveRequests = [];
        await page.route("**/*", async route => {
          const url = new URL(route.request().url());
          if (url.origin !== origin) return route.abort();
          if (!url.pathname.startsWith("/api/")) return route.continue();
          if (url.pathname === "/api/news/archive") {
            archiveRequests.push(url.searchParams.toString());
            if (firstPageGate && url.searchParams.getAll("media").join() === "Berlingske" && !url.searchParams.has("topic")) await firstPageGate;
            return route.fulfill({json:archiveResponse(url.searchParams,paged)});
          }
          if (url.pathname === "/api/news" && initialGate) await initialGate;
          const payload = url.pathname === "/api/news" ? {stories,totalCount:15000,availableStories:stories.length}
            : url.pathname === "/api/news/anders" ? {stories:[archived],totalCount:1}
            : url.pathname === "/api/news/stats" ? {media:[{source:"DR",last24h:2,total:20}]}
            : url.pathname === "/api/access" ? {subscriptionRequired:false}
            : url.pathname === "/api/article-image" ? {imageUrl:null}
            : {};
          return route.fulfill({json:payload});
        });
        await page.goto(origin, {waitUntil:"domcontentloaded"});
        try {
          await page.locator(".newsLoadingState").waitFor();
          assert.equal(await page.locator(".newsLoadingProgressTrack .newsLoadingProgressBar").count(),1,"cold-start retains branded progress bar");
          assert.equal(await page.locator("progress, [role=progressbar], .archiveProgress, .archiveProgressText").count(),0,"no archive progress bar during startup");
          assert.ok(await page.locator(".newsLoadingBrandLogo").isVisible());
        } finally { releaseInitial(); initialGate = undefined; }
        await rows(page,titles);
        assert.equal(await page.locator("progress, [role=progressbar], .newsLoadingProgressTrack, .newsLoadingProgressBar").count(),0,"loaded archive must not show progress bars");
        const category = label => page.locator(".filterBar").getByRole("button",{name:label,exact:true});
        const media = page.locator(".mediaFilter button");
        for (const [label,index] of [["AI/Tech",0],["Erhverv",1],["Danmark",2],["Aarhus",3]]) {
          if (name==="mobile" && label==="Danmark") {
            // Existing compact layout hides Danmark on screens <=560px.
            assert.equal(await page.locator('.filterBar [data-category="Danmark"]').isVisible(), false);
            continue;
          }
          await category(label).click();
          await rows(page,label==="AI/Tech"?[titles[0],titles[4]]:[titles[index]]);
          await pressed(category(label),true);
          await category(label).click();
          await rows(page,titles);
          await pressed(category("Alle emner"),true);
        }
        const mediaButtons = [["Berlingske",[titles[4]]],["Børsen",[titles[1]]],["DR",[titles[0],titles[3]]],[name==="mobile"?"TV2":"TV2.dk",[titles[2]]]];
        const mediaButton = label => media.filter({has:page.locator(name==="mobile"?".mediaLabelMobile":".mediaLabelDesktop",{hasText:new RegExp("^"+label.replace(".","\\.")+"$")})});
        for(const [label,expected] of mediaButtons) {
          const button = mediaButton(label);
          if (label === "Berlingske") firstPageGate = new Promise(resolve => { releaseFirstPage = resolve; });
          await button.click();
          if (label === "Berlingske") {
            await page.getByText(/Viser tilgængelige nyheder/).waitFor();
            await page.waitForFunction(expected => JSON.stringify([...document.querySelectorAll(".storyList .storyRow h2")].map(e=>e.textContent)) === JSON.stringify(expected), expected, {timeout:3000});
            await pressed(button,true);
            releaseFirstPage(); firstPageGate = undefined;
          }
          await rows(page,expected);
          await pressed(button,true);
          await page.locator(".mediaFilter").getByRole("button",{name:"Alle medier",exact:true}).click();
          await rows(page,titles);
        }
        await category("AI/Tech").click();
        await mediaButton("Berlingske").click();
        await rows(page,[titles[4]]);
        await mediaButton("DR").click();
        await rows(page,[titles[0],titles[4]]);
        await category("Aarhus").click();
        await rows(page,[titles[0],titles[3],titles[4]]);
        await category("Alle emner").click();
        await rows(page,[titles[0],titles[3],titles[4]]);
        await page.getByRole("button",{name:"Nulstil alle filtre"}).click();
        await rows(page,titles);
        await category("AI/Tech").click();
        await mediaButton("Børsen").click();
        await rows(page,[]);
        await page.getByText("Ingen nyheder matcher dine valg i arkivet.").waitFor();
        await page.getByRole("button",{name:"Nulstil alle filtre"}).click();
        await rows(page,titles);
        const mayor = page.locator(".filterBar").getByRole("button",{name:"ANDERS W. (1)",exact:true});
        await mayor.click();
        await rows(page,[archived.title]);
        await pressed(mayor,true);
        await category("Alle emner").click();
        await rows(page,titles);
        const card = page.locator(".storyRow").first();
        const text = card.locator(".aiSummaryText");
        const countWords = async () => (await text.innerText()).trim().split(/\s+/).length;
        const summaryLineRatio = () => text.evaluate(el => {const css=getComputedStyle(el);return parseFloat(css.lineHeight)/parseFloat(css.fontSize);});
        const expectedLineRatio=name==="mobile"?1.45:1.27;
        assert.ok(Math.abs(await summaryLineRatio()-expectedLineRatio)<0.02,"summary line height must match viewport");
        const headlineStyle=await card.locator("h2").evaluate(el=>({font:getComputedStyle(el).fontSize,line:getComputedStyle(el).lineHeight}));
        assert.equal(await countWords(),name==="mobile"?35:65);
        const headline = card.locator("h2");
        await headline.click();
        await page.waitForFunction(() => document.querySelector(".storyRow h2")?.getAttribute("aria-expanded")==="true");
        assert.equal(await countWords(),summary.split(/\s+/).length);
        assert.ok(Math.abs(await summaryLineRatio()-expectedLineRatio)<0.02,"expanded summary keeps same line spacing");
        assert.deepEqual(await card.locator("h2").evaluate(el=>({font:getComputedStyle(el).fontSize,line:getComputedStyle(el).lineHeight})),headlineStyle,"headline style unchanged by expansion");
        await headline.press("Enter");
        await page.waitForFunction(() => document.querySelector(".storyRow h2")?.getAttribute("aria-expanded")==="false");
        assert.equal(await card.locator("a.readMore").getAttribute("target"),"_blank");
        assert.equal(await card.locator("a.readMore").getAttribute("href"),stories[0].sources[0].url);
        await page.reload({waitUntil:"domcontentloaded"});
        await rows(page,titles);
        await pressed(category("Alle emner"),true);
        assert.ok(archiveRequests.some(q => {
          const p = new URLSearchParams(q);
          return p.getAll("topic").includes("AI/Tech") && p.getAll("media").includes("Berlingske");
        }), "combined filter must query archive");
        paged = true;
        const beforeArchive = archiveRequests.length;
        await page.reload({waitUntil:"domcontentloaded"});
        const moreArchive = page.getByRole("button",{name:"Vis flere nyheder fra arkivet"});
        await page.getByText("45 fundet.",{exact:true}).waitFor();
        await moreArchive.waitFor();
        assert.equal(await page.getByRole("progressbar",{name:"Fremdrift for arkivindlæsning"}).count(),0);
        assert.equal(await page.locator(".archiveStatus").getByText(/%|indlæst\./).count(),0);
        await page.waitForTimeout(850);
        assert.ok(!archiveRequests.slice(beforeArchive).some(q => Number(new URLSearchParams(q).get("offset")) > 0),"idle visitor must not fetch later pages");
        await page.getByRole("button",{name:"Vis flere nyheder fra arkivet"}).click();
        await page.getByText("45 fundet.",{exact:true}).waitFor();
        await moreArchive.waitFor({state:"hidden"});
        await page.getByText("Henter nyheder…",{exact:true}).waitFor({state:"hidden"});
        assert.equal(await page.getByRole("progressbar",{name:"Fremdrift for arkivindlæsning"}).count(),0);
        assert.ok(archiveRequests.slice(beforeArchive).some(q => new URLSearchParams(q).get("offset")==="40"),"explicit demand must fetch next archive page");
        await page.locator(".archiveChunk").last().scrollIntoViewIfNeeded();
        await rows(page,[...titles,...older.map(s=>s.title)]);
        await mediaButton("DR").click();
        await rows(page,[titles[0],titles[3]]);
        const beforeCached = archiveRequests.length;
        await page.locator(".mediaFilter").getByRole("button",{name:"Alle medier",exact:true}).click();
        await page.getByText("45 fundet.",{exact:true}).waitFor();
        await moreArchive.waitFor({state:"hidden"});
        await page.waitForTimeout(500);
        assert.equal(archiveRequests.length,beforeCached,"returning to cached filter must not fetch again");
        console.log("PASS",name,"instant local preview, combined filters, no idle archive drain, on-demand pagination, cached return, summary, links and reload");
      } catch(error) {
        fs.mkdirSync("regression-artifacts",{recursive:true});
        await page.screenshot({path:"regression-artifacts/"+name+".png",fullPage:true}).catch(()=>{});
        throw error;
      } finally { await context.close(); }
    }
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
