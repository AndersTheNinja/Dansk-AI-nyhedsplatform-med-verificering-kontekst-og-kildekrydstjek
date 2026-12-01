import test from "node:test";
import assert from "node:assert/strict";
import {setTimeout as delay} from "node:timers/promises";
const origin="https://oel-dk-web-production.up.railway.app";
async function query(params){
 const start=performance.now();
 const response=await fetch(origin+"/api/news/archive?"+new URLSearchParams(params),{signal:AbortSignal.timeout(20000),cache:"no-store"});
 assert.equal(response.status,200);
 const data=await response.json();
 assert.ok(Array.isArray(data.stories));
 console.log("LIVE",JSON.stringify({params,mode:data.databaseMode,count:data.totalMatches,returned:data.stories.length,asOf:data.asOf,nextOffset:data.nextOffset,ms:Math.round(performance.now()-start)}));
 return data;
}
const filters={topic:"Erhverv",media:"Berlingske"};
test("production read-only archive smoke and refresh", {timeout: 660000}, async()=>{
 let initial;
 for(let i=0;i<20;i++){
   try{const d=await query(filters);if(d.databaseMode==="application"){initial=d;break;}}
   catch(e){console.log("LIVE attempt",i,String(e));}
   await delay(20000);
 }
 assert.ok(initial,"No application index available within bounded polling");
 assert.ok(initial.totalMatches>=100,"Unexpectedly low Berlingske business count");
 assert.ok(initial.nextOffset>0);
 const second=await query({...filters,offset:String(initial.nextOffset),asOf:initial.asOf,snapshotMode:"application"});
 assert.equal(second.databaseMode,"application");
 assert.equal(second.totalMatches,initial.totalMatches);
 const ids=new Set(initial.stories.map(s=>s.id));
 assert.ok(second.stories.length>0);
 assert.ok(second.stories.every(s=>!ids.has(s.id)));
 for(const p of [{topic:"AI/Tech"},{topic:"Aarhus",media:"Stiften.dk"},{topic:"Danmark",media:"DR"}]){
  const d=await query(p);assert.equal(d.databaseMode,"application");assert.ok(d.totalMatches>0);
  assert.ok(d.stories.every(s=>s.category===p.topic&&(!p.media||s.sourceLabel===p.media)));
 }
 let updated;
 for(let i=0;i<12;i++){
  await delay(20000);
  const d=await query(filters);
  assert.equal(d.databaseMode,"application");
  if(d.asOf!==initial.asOf){updated=d;break;}
 }
 assert.ok(updated,"No refreshed snapshot observed");
 console.log("LIVE PASS: application index, counts, filters, pagination, refreshed snapshot");
});
