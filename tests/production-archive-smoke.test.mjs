import test from "node:test";
import assert from "node:assert/strict";
import {setTimeout as delay} from "node:timers/promises";
const origin="https://oel-dk-web-production.up.railway.app";
async function query(params){
 const start=performance.now();
 const response=await fetch(origin+"/api/news/archive?"+new URLSearchParams(params),{signal:AbortSignal.timeout(20000),cache:"no-store"});
 assert.equal(response.status,200);
 const data=await response.json();
 data.indexDiagnostics={state:response.headers.get("x-archive-index-state"),refresh:response.headers.get("x-archive-index-refresh"),failure:response.headers.get("x-archive-index-failure"),read:response.headers.get("x-archive-index-read"),reclassified:response.headers.get("x-archive-index-reclassified"),reused:response.headers.get("x-archive-index-reused"),fullPartitions:response.headers.get("x-archive-index-full-partitions"),incrementalPartitions:response.headers.get("x-archive-index-incremental-partitions"),fallback:response.headers.get("x-archive-index-fallback")};
 assert.ok(Array.isArray(data.stories));
 console.log("LIVE",JSON.stringify({params,mode:data.databaseMode,count:data.totalMatches,returned:data.stories.length,asOf:data.asOf,nextOffset:data.nextOffset,ms:Math.round(performance.now()-start),index:data.indexDiagnostics}));
 return data;
}
const filters={topic:"Erhverv",media:"Berlingske"};
test("production read-only archive smoke and refresh", {timeout: 1500000}, async()=>{
 let initial;
 for(let i=0;i<30;i++){
   try{
     const mediaOnly=await query({media:"Berlingske"});
     if(mediaOnly.databaseMode==="application" && mediaOnly.indexDiagnostics.read!==null){
       const d=await query(filters);
       if(d.databaseMode==="application" && d.indexDiagnostics.read!==null){initial=d;break;}
     }
   }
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
 // Exercise every media button against the new application index.
 for(const media of ["Altinget","Berlingske","Børsen","Computerworld","DR","Ingeniøren","Journalisten","MigogAarhus","Politiken","Stiften.dk","TechSavvy","TV2.dk","Version2","Y.dk","Jyllands-Posten"]){
  const d=await query({media});
  assert.equal(d.databaseMode,"application");
  assert.ok(Number.isInteger(d.totalMatches)&&d.totalMatches>=0);
  assert.ok(d.stories.every(s=>s.sourceLabel===media));
 }
 const all=await query({});
 assert.equal(all.databaseMode,"application");
 assert.ok(all.totalMatches>=initial.totalMatches);
 const page=await fetch(origin,{signal:AbortSignal.timeout(20000),cache:"no-store"});
 assert.equal(page.status,200);
 const stats=await fetch(origin+"/api/news/stats",{signal:AbortSignal.timeout(20000),cache:"no-store"});
 assert.equal(stats.status,200);
 assert.ok(await stats.json());
 for(const params of ["fast=1&limit=5","limit=500"]){
  for(let i=0;i<3;i++){
   const start=performance.now();
   const response=await fetch(origin+"/api/news?"+params,{signal:AbortSignal.timeout(25000),cache:"no-store"});
   assert.equal(response.status,200);
   const feed=await response.json();
   const ms=Math.round(performance.now()-start);
   console.log("LIVE FEED",JSON.stringify({params,attempt:i+1,ms,returned:feed.stories?.length,totalCount:feed.totalCount,generatedAt:feed.generatedAt,degraded:!!feed.degraded}));
   assert.ok(Array.isArray(feed.stories)&&feed.stories.length>=5);
   assert.ok(!feed.degraded);
   assert.ok(feed.stories.every(s=>typeof s.aiSummary==="string"&&s.aiSummary.trim().length>0&&!s.publisherExcerptFallback));
   assert.ok(Number.isFinite(Date.parse(feed.generatedAt)));
   if(params.includes("fast="))assert.equal(feed.stories.length,5);
  }
 }
 // The store should refresh even while this smoke test sends no archive traffic.
 console.log("LIVE IDLE START", JSON.stringify({asOf:initial.asOf,index:initial.indexDiagnostics}));
 await delay(240000);
 let updated;
 for(let i=0;i<18;i++){
  const d=await query(filters);
  if(d.databaseMode==="application" && d.asOf!==initial.asOf && d.indexDiagnostics.refresh==="incremental" && Number(d.indexDiagnostics.incrementalPartitions)>0 && Number(d.indexDiagnostics.read)>0 && Number(d.indexDiagnostics.read)<all.totalMatches && Number(d.indexDiagnostics.reused)>0){updated=d;break;}
  await delay(20000);
 }
 assert.ok(updated,"No refreshed incremental snapshot observed");
 assert.equal(updated.indexDiagnostics.failure,"none");
 assert.ok(Number(updated.indexDiagnostics.reclassified)<Number(updated.indexDiagnostics.read));
 assert.ok(Number(updated.indexDiagnostics.fullPartitions)<15);
 console.log("LIVE VERIFIED REDUCED READS",JSON.stringify({archiveTotal:all.totalMatches,read:Number(updated.indexDiagnostics.read),reused:Number(updated.indexDiagnostics.reused),reclassified:Number(updated.indexDiagnostics.reclassified),fullPartitions:Number(updated.indexDiagnostics.fullPartitions),incrementalPartitions:Number(updated.indexDiagnostics.incrementalPartitions)}));
 console.log("LIVE REFRESH",JSON.stringify({initial:initial.asOf,updated:updated.asOf,index:updated.indexDiagnostics}));
 console.log("LIVE PASS: application index, counts, filters, pagination, refreshed snapshot");
});
