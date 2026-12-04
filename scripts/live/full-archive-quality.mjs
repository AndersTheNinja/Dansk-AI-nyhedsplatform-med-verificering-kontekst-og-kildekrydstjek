import {setTimeout as delay} from "node:timers/promises";
import assert from "node:assert/strict";
import fs from "node:fs";
const origin="https://oel-dk-web-production.up.railway.app";
async function get(params){const r=await fetch(origin+"/api/news/archive?"+new URLSearchParams(params),{signal:AbortSignal.timeout(45000)});if(!r.ok)throw Error("HTTP "+r.status);return {data:await r.json(),checked:Number(r.headers.get("x-archive-publisher-versions-checked")),hidden:Number(r.headers.get("x-archive-publisher-versions-hidden"))};}
let first;
for(let i=0;i<30;i++){try{const x=await get({});if(x.data.databaseMode==="application"&&x.checked>0){first=x;break;}}catch(e){console.log(String(e));}await delay(10000);}
assert.ok(first,"Complete index unavailable");
const {asOf,totalMatches}=first.data;
let page=first.data, offset=0,pages=0,rows=[],ids=new Set(),repeatIds=[],groups=new Map();
const norm=s=>s.normalize("NFKC").toLocaleLowerCase("da-DK").replace(/[^\p{L}\p{N}]+/gu," ").trim();
const suspects={roundup:[],quiz:[],sponsor:[],duplicate:[]};
while(true){
 assert.equal(page.asOf,asOf);assert.equal(page.databaseMode,"application");assert.equal(page.totalMatches,totalMatches);
 pages++;
 for(const s of page.stories){if(ids.has(s.id))repeatIds.push(s.id);ids.add(s.id);const title=s.title||"",url=s.sources?.[0]?.url||"",summary=s.summary||"",item={id:s.id,title,media:s.sourceLabel,url,publishedAt:s.publishedAt};rows.push(item);
 if(/nyhedsoverblik|nyhedsoversigt|morgenoverblik|aftenoverblik|morgenbriefing|aftenbriefing|(?:dagens|ugens) (?:vigtigste )?nyheder/iu.test(title))suspects.roundup.push(item);
 if(/quiz|test din viden|vind en præmie|lodtrækning/iu.test(title+" "+url))suspects.quiz.push(item);
 if(/advertorial|annoncørbetalt|annoncoerbetalt|sponsoreret indhold|betalt partnerskab|^annonce\b/iu.test(title+" "+summary+" "+url))suspects.sponsor.push(item);
 const key=s.sourceLabel+"|"+norm(title);if(groups.has(key))suspects.duplicate.push({first:groups.get(key),second:item});else groups.set(key,item);
 }
 if(page.nextOffset===null)break;
 assert.ok(page.nextOffset>offset);offset=page.nextOffset;
 if(pages%10===0)console.log("SCAN PROGRESS",JSON.stringify({pages,offset,visible:rows.length,totalMatches}));
 await delay(150);page=(await get({offset:String(offset),asOf,snapshotMode:"application",batch:"5"})).data;
}
const report={asOf,totalMatches,indexChecked:first.checked,indexPublisherHidden:first.hidden,pages,visibleRows:rows.length,uniqueIds:ids.size,repeatIds,counts:Object.fromEntries(Object.entries(suspects).map(([k,v])=>[k,v.length])),suspects};
fs.writeFileSync("archive-quality-report.json",JSON.stringify(report,null,2));console.log("QUALITY COMPLETE",JSON.stringify({...report,suspects:undefined}));for(const [k,v] of Object.entries(suspects))console.log("CANDIDATES "+k,JSON.stringify(v.slice(0,30)));assert.equal(repeatIds.length,0);
