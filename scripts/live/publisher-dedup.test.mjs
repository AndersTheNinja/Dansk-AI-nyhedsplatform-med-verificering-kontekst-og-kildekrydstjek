import test from "node:test";
import assert from "node:assert/strict";
import {setTimeout as delay} from "node:timers/promises";
const origin="https://oel-dk-web-production.up.railway.app";
const exactCase=process.env.OEL_LIVE_EXACT_CASE!=="0";
async function query(params){
 const start=performance.now();
 const response=await fetch(origin+"/api/news/archive?"+new URLSearchParams(params),{signal:AbortSignal.timeout(25000),cache:"no-store"});
 if(!response.ok)throw Error("HTTP "+response.status);
 const data=await response.json();
 assert.ok(Array.isArray(data.stories));
 const checkedHeader=response.headers.get("x-archive-publisher-versions-checked");
 const hiddenHeader=response.headers.get("x-archive-publisher-versions-hidden");
 const checked=checkedHeader===null?NaN:Number(checkedHeader);
 const hidden=hiddenHeader===null?NaN:Number(hiddenHeader);
 const state=response.headers.get("x-archive-index-state");
 console.log("LIVE PAGE",JSON.stringify({params,mode:data.databaseMode,state,checked,hidden,total:data.totalMatches,returned:data.stories.length,ms:Math.round(performance.now()-start),nextOffset:data.nextOffset,asOf:data.asOf}));
 return {data,checked,hidden,state};
}
test("production read-only publisher-version audit and exact Berlingske screenshot case", {timeout: 650000}, async()=>{
 let whole;
 for(let i=0;i<25;i++){
  try{const x=await query({});if(x.data.databaseMode==="application" && x.checked>0 && ["ready","refreshing"].includes(x.state)){whole=x;break;}}catch(e){console.log("LIVE retry",String(e));}
  await delay(15000);
 }
 assert.ok(whole,"New production index with audit headers not ready");
 assert.ok(Number.isSafeInteger(whole.checked)&&Number.isSafeInteger(whole.data.totalMatches)&&whole.checked>=whole.data.totalMatches);
 assert.ok(Number.isInteger(whole.hidden)&&whole.hidden>=0&&whole.hidden<=whole.checked);
 console.log("LIVE AUDIT TOTAL",JSON.stringify({snapshot:whole.data.asOf,checked:whole.checked,hidden:whole.hidden,rawPublicTotal:whole.data.totalMatches}));
 const title=s=>s.normalize("NFKC").toLocaleLowerCase("da-DK").replace(/[^\p{L}\p{N}]+/gu," ").trim();
 const exact=new Set(["nye datacentre kan ikke få adgang til det pressede danske elnet","nye datacentre kan ikke få adgang til det danske elnet"]);
 const co2="udskældte datacentre kan give uventet hånd til co2 fangst";
 const start=await query({media:"Berlingske"});
 assert.equal(start.data.databaseMode,"application");
 assert.ok(start.checked>0);
 let page=start.data;
 const asOf=page.asOf;
 assert.ok(Number.isInteger(start.hidden)&&start.hidden>=0&&start.hidden<=start.checked);
 if(!exactCase){
  assert.ok(page.stories.length>0&&page.nextOffset!==null,"Expected populated Berlingske archive");
  const second=await query({media:"Berlingske",offset:String(page.nextOffset),asOf,snapshotMode:"application",batch:"1"});
  assert.equal(second.data.databaseMode,"application");
  assert.equal(second.data.asOf,asOf);
  const ids=[...page.stories,...second.data.stories].map(x=>x.id);
  assert.equal(new Set(ids).size,ids.length,"Duplicate IDs across pages");
  console.log("LIVE PASS: full snapshot audit and current Berlingske pagination; historical case available in manual run");
  return;
 }
 let seen=new Set(), hits=[], separate=[], reached=false, pages=0;
 const threshold=Date.parse("2026-11-30T00:00:00+01:00");
 const end=Date.parse("2026-12-01T00:00:00+01:00");
 for(let i=0;i<35;i++){
  pages++;
  assert.equal(page.asOf,asOf);
  for(const s of page.stories){
   assert.ok(!seen.has(s.id),"Repeated archive id");seen.add(s.id);
   if(Date.parse(s.publishedAt)>=threshold && Date.parse(s.publishedAt)<end && exact.has(title(s.title)))hits.push({id:s.id,title:s.title,publishedAt:s.publishedAt});
   if(Date.parse(s.publishedAt)>=threshold && Date.parse(s.publishedAt)<end && title(s.title)===co2)separate.push({id:s.id,title:s.title,publishedAt:s.publishedAt});
   if(Date.parse(s.publishedAt)<threshold)reached=true;
  }
  if(reached||page.nextOffset===null)break;
  const x=await query({media:"Berlingske",offset:String(page.nextOffset),asOf,snapshotMode:"application",batch:"5"});
  assert.equal(x.data.databaseMode,"application");
  page=x.data;
 }
 console.log("LIVE BERLINGSKE",JSON.stringify({pages,seen:seen.size,reached,hits,separate,snapshot:asOf}));
 assert.ok(reached||page.nextOffset===null,"Did not traverse screenshot date");
 assert.equal(hits.length,1,"Expected exactly one of the two headline variants");
 assert.equal(separate.length,1,"Independent CO2 story must remain");
 console.log("LIVE PASS: publisher-version snapshot audit and exact screenshot case");
});
// Isolated production check: never merge this network-dependent test into main.
