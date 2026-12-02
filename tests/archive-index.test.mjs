import test from "node:test";
import assert from "node:assert/strict";
import { ArchiveIndexStore, buildArchiveIndex, searchArchiveIndex } from "../lib/archive-index.ts";

const row=(id,title,media="Berlingske",extra={})=>({id,title,canonical_url:"https://berlingske.dk/danmark/"+id,media,category:"Danmark",teaser:"",published_at:"2026-11-01T12:00:00Z",...extra});
const base=[row(8,"Virksomhed øger omsætningen"),row(7,"Dagens quiz: test din viden"),row(6,"ChatGPT lancerer teknologi","DR"),row(4,"Aarhus borgmester", "Berlingske",{person_match:true}),row(3,"Dansk togtrafik"),row(1,"Bank øger resultatet","Børsen")];
const special=[row(9,"Aarhus borgmester historisk", "DR",{person_match:true,anders_only:true}),base[3]];
const read=async(topics,offset,asOf,count)=>{const all=topics.length?special:base;return {rows:all.slice(offset,offset+3),...(count?{totalMatches:all.length}:{})}};
const options={pageSize:2,pause:async()=>{}};

test("read-only index classifies across stored categories, removes quizzes and preserves OR/AND filters",async()=>{
  const index=await buildArchiveIndex(read,"2026-11-29T12:00:00Z",options);
  assert.deepEqual(searchArchiveIndex(index,["Erhverv"],["Berlingske"],0,40).rows.map(r=>r.id),[8]);
  const combined=searchArchiveIndex(index,["Erhverv","AI/Tech"],["Berlingske","DR"],0,1);
  assert.equal(combined.totalMatches,2);assert.deepEqual(combined.rows.map(r=>r.id),[8,6]);
  assert.deepEqual(searchArchiveIndex(index,[],[],0,40).rows.map(r=>r.id),[8,6,4,3,1]);
  assert.deepEqual(searchArchiveIndex(index,["ANDERS W."],[],0,40).rows.map(r=>r.id),[9,4]);
  assert.deepEqual(searchArchiveIndex(index,["Aarhus"],[],0,40).rows.map(r=>r.id),[4]);
  assert.equal(searchArchiveIndex(index,["Erhverv"],[],1,1).totalMatches,2);
  assert.deepEqual(searchArchiveIndex(index,["Erhverv"],[],1,1).rows.map(r=>r.id),[1]);
});
test("incomplete scan is never published",async()=>{
  await assert.rejects(buildArchiveIndex(async(t,o,a,count)=>({rows:[],totalMatches:4}),"s",options),/Incomplete/);
  await assert.rejects(buildArchiveIndex(read,"s",{...options,maxRows:2}),/exceeds/);
  await assert.rejects(buildArchiveIndex(read,"s",{...options,maxBytes:1}),/exceeds/);
});
test("repeated IDs and changing counts are rejected",async()=>{
  await assert.rejects(buildArchiveIndex(async(t,o,a,count)=>({rows:[base[0],base[0],base[1]],totalMatches:4}),"s",options),/changed/);
  let calls=0;
  await assert.rejects(buildArchiveIndex(async(t,o,a,count)=>{
    const page=await read(t,o,a,count);if(count&&++calls===2)page.totalMatches++;return page;
  },"s",options),/changed/);
});

test("incremental head refresh reads a bounded prefix, reuses unchanged classifications and detects historical content edits",async()=>{
  let data=Array.from({length:100},(_,i)=>row(100-i,"Dansk nyhed "+(100-i)));
  let calls=0;
  const reader=async(t,o,a,count)=>{calls++;const all=t.length?[]:data;return {rows:all.slice(o,o+3),...(count?{totalMatches:all.length}:{})}};
  const opts={...options,headRows:4,maxHeadRows:12,auditRows:4};
  const initial=await buildArchiveIndex(reader,"first",opts);
  const fullCalls=calls;calls=0;
  const old=initial.rows.find(r=>r.id===80);
  data=[row(101,"Ny virksomhed"),...data.map(r=>r.id===100?{...r,title:"ChatGPT nyhed"}:r.id===96?{...r,title:"Bank ændrer regnskab"}:r)];
  const next=await buildArchiveIndex(reader,"second",{...opts,previous:initial});
  assert.equal(next.stats.mode,"incremental");
  assert.equal(next.stats.reclassified,3);
  assert.equal(next.rows.length,101);
  assert.ok(calls<fullCalls/2);
  assert.equal(next.rows.find(r=>r.id===100).category,"AI/Tech");
  assert.equal(next.rows.find(r=>r.id===96).category,"Erhverv");
  assert.equal(next.rows.find(r=>r.id===80),old);
  assert.equal(initial.rows.find(r=>r.id===100).category,"Danmark");
  assert.equal(next.auditOffset,8);
  const unchanged=await buildArchiveIndex(reader,"third",{...opts,previous:next});
  assert.equal(unchanged.stats.reclassified,0);
  assert.equal(unchanged.auditOffset,12);
});
test("historical insert/delete forces full reconciliation when count or sampled structure changes",async()=>{
  let data=Array.from({length:30},(_,i)=>row(30-i,"Dansk nyhed "+(30-i)));
  const reader=async(t,o,a,count)=>{const all=t.length?[]:data;return {rows:all.slice(o,o+3),...(count?{totalMatches:all.length}:{})}};
  const opts={...options,headRows:4,maxHeadRows:8,auditRows:4};
  const initial=await buildArchiveIndex(reader,"first",opts);
  data=data.filter(r=>r.id!==10);
  const updated=await buildArchiveIndex(reader,"second",{...opts,previous:initial});
  assert.equal(updated.stats.mode,"full");
  assert.equal(updated.rows.length,29);
  assert.ok(!updated.rows.some(r=>r.id===10));
  const reconciled=await buildArchiveIndex(reader,"third",{...opts,previous:updated,fullIntervalMs:0});
  assert.equal(reconciled.stats.mode,"full");
  assert.equal(reconciled.stats.reclassified,0);
});
test("an excluded record changing into an editorial article is reclassified",async()=>{
  let data=[...base];
  const reader=async(t,o,a,count)=>{const all=t.length?[]:data;return {rows:all.slice(o,o+3),...(count?{totalMatches:all.length}:{})}};
  const opts={...options,headRows:2,maxHeadRows:6,auditRows:2};
  const initial=await buildArchiveIndex(reader,"first",opts);
  assert.ok(!initial.rows.some(r=>r.id===7));
  data=data.map(r=>r.id===7?{...r,title:"Virksomhed køber fabrik"}:r);
  const updated=await buildArchiveIndex(reader,"second",{...opts,previous:initial});
  assert.equal(updated.rows.find(r=>r.id===7).category,"Erhverv");
  assert.equal(updated.stats.reclassified,1);
});

test("live head metadata changes do not abort full or incremental builds",async()=>{
  let generation=0, headReads=0;
  const reader=async(t,o,a,count)=>{
    if(t.length)return {rows:[],...(count?{totalMatches:0}:{})};
    if(o===0&&count&&++headReads%2===0)generation++;
    const data=base.map((r,i)=>i===0?{...r,teaser:"Updated content "+generation}:r);
    return {rows:data.slice(o,o+3),...(count?{totalMatches:data.length}:{})};
  };
  const opts={...options,headRows:2,maxHeadRows:6,auditRows:2};
  const initial=await buildArchiveIndex(reader,"first",opts);
  assert.equal(initial.rows.find(r=>r.id===8).teaser,"Updated content 1");
  const next=await buildArchiveIndex(reader,"second",{...opts,previous:initial});
  assert.equal(next.stats.mode,"incremental");
  assert.equal(next.rows.find(r=>r.id===8).teaser,"Updated content 2");
  assert.equal(initial.rows.find(r=>r.id===8).teaser,"Updated content 1");
});
test("transient page read is retried and persistent failure includes safe location",async()=>{
  let attempts=0;
  const reader=async(t,o,a,c)=>{
    if(!t.length&&o===2&&attempts++===0)throw new Error("temporary");
    return read(t,o,a,c);
  };
  const index=await buildArchiveIndex(reader,"s",options);
  assert.equal(index.rows.length,6);
  assert.equal(attempts,2);
  await assert.rejects(buildArchiveIndex(async()=>{throw new Error("sensitive details")},"s",options),/stream=0 offset=0 code=unavailable/);
});


test("store refreshes on its own timer, retains a usable snapshot and reports refresh mode",async()=>{
  let now=Date.parse("2026-12-01T10:00:00Z");
  const scheduled=[], builds=[];
  const store=new ArchiveIndexStore({
    now:()=>now,
    schedule:(callback,delay)=>scheduled.push({callback,delay}),
    build:async(reader,asOf,opts)=>{
      builds.push(asOf);
      return buildArchiveIndex(reader,asOf,{...opts,...options,headRows:2,maxHeadRows:6,auditRows:2});
    }
  });
  assert.equal(store.diagnostics().state,"cold");
  const first=store.warm(read);
  assert.equal(store.diagnostics().state,"building");
  assert.equal(store.warm(read),first);
  await first;
  const old=store.current();
  assert.equal(store.diagnostics().mode,"full");
  assert.equal(scheduled.length,1);
  assert.equal(scheduled[0].delay,180000);
  now+=scheduled[0].delay;
  scheduled.shift().callback();
  assert.equal(store.diagnostics().state,"refreshing");
  assert.equal(store.current(),old);
  await store.warm(read);
  assert.equal(builds.length,2);
  assert.equal(store.diagnostics().mode,"incremental");
  assert.notEqual(store.current().asOf,old.asOf);
  assert.equal(store.get(old.asOf),old);
  assert.equal(scheduled.length,1);
});
test("store retries failed builds automatically and exposes only a safe failure category",async()=>{
  let now=Date.parse("2026-12-01T10:00:00Z"), attempts=0;
  const scheduled=[];
  const store=new ArchiveIndexStore({
    now:()=>now, schedule:(callback,delay)=>scheduled.push({callback,delay}),
    build:async(reader,asOf,opts)=>{
      if(++attempts===1)throw new Error("Archive index build exceeded deadline");
      return buildArchiveIndex(reader,asOf,{...opts,...options});
    }
  });
  await store.warm(read);
  assert.deepEqual(store.diagnostics(),{state:"retrying",failure:"deadline",mode:"none"});
  assert.equal(scheduled.length,1);
  assert.equal(scheduled[0].delay,120000);
  now+=scheduled[0].delay;
  scheduled.shift().callback();
  await store.warm(read);
  assert.deepEqual(store.diagnostics(),{state:"ready",failure:"none",mode:"full"});
  assert.equal(attempts,2);
  assert.equal(scheduled.length,1);
});


test("publisher partition reconciliation rebuilds only the publisher with a late insertion",async()=>{
  let data=Array.from({length:60},(_,i)=>row(120-i,"Dansk nyhed "+i,"Berlingske"))
    .concat(Array.from({length:60},(_,i)=>row(60-i,"Dansk nyhed "+i,"DR")));
  const calls=[];
  const reader=async(t,o,a,count,media=[])=>{
    calls.push({media:media[0],offset:o});
    const all=t.length?[]:data.filter(r=>!media.length||media.includes(r.media));
    return {rows:all.slice(o,o+3),...(count?{totalMatches:all.length}:{})};
  };
  const opts={...options,mediaPartitions:["Berlingske","DR"],headRows:4,maxHeadRows:8,auditRows:4};
  const initial=await buildArchiveIndex(reader,"first",opts);
  assert.equal(initial.rows.length,120);
  assert.equal(initial.stats.fullPartitions,2);
  const old=initial.rows.find(r=>r.id===15);
  data.splice(40,0,row(121,"Historisk tilføjelse","Berlingske"));
  data=data.map(r=>r.id===60?{...r,title:"ChatGPT nyhed"}:r);
  calls.length=0;
  const next=await buildArchiveIndex(reader,"second",{...opts,previous:initial});
  assert.equal(next.stats.mode,"incremental");
  assert.equal(next.stats.fullPartitions,1);
  assert.equal(next.stats.incrementalPartitions,1);
  assert.equal(next.stats.fallback,"prefix");
  assert.equal(next.rows.length,121);
  assert.equal(next.rows.find(r=>r.id===15),old);
  assert.equal(next.rows.find(r=>r.id===60).category,"AI/Tech");
  assert.equal(searchArchiveIndex(next,[],["DR"],0,100).totalMatches,60);
  assert.equal(searchArchiveIndex(next,[],["Berlingske"],0,100).totalMatches,61);
  assert.ok(calls.filter(c=>c.media==="DR").every(c=>c.offset<10));
  assert.equal(initial.rows.length,120);
  const third=await buildArchiveIndex(reader,"third",{...opts,previous:next});
  assert.equal(third.stats.fullPartitions,0);
  assert.equal(third.stats.incrementalPartitions,2);
  assert.equal(third.stats.fallback,"none");
  assert.ok(third.stats.read<next.stats.read);
});
test("publisher partitions reject wrong-media rows and preserve special person visibility",async()=>{
  const opts={...options,mediaPartitions:["DR","Berlingske","Børsen"]};
  const reader=async(t,o,a,count,media=[])=>{
    const all=t.length?special:base.filter(r=>media.includes(r.media));
    return {rows:all.slice(o,o+3),...(count?{totalMatches:all.length}:{})};
  };
  const index=await buildArchiveIndex(reader,"first",opts);
  assert.deepEqual(searchArchiveIndex(index,[],[],0,40).rows.map(r=>r.id),[8,6,4,3,1]);
  assert.deepEqual(searchArchiveIndex(index,["ANDERS W."],[],0,40).rows.map(r=>r.id),[9,4]);
  await assert.rejects(buildArchiveIndex(async(t,o,a,count,media)=>({rows:[row(4,"Dansk nyhed","DR")],totalMatches:1}),"s",{...opts,mediaPartitions:["Berlingske"]}),/Invalid archive index page/);
});

test("complete archive audits headline variants across page boundaries without changing raw cursor or category visibility",async()=>{
 const later=row(8,"Nye datacentre kan ikke få adgang til det pressede danske elnet","Berlingske",{published_at:"2026-11-30T11:43:00Z",teaser:"Energinet oplyser at det danske elnet ikke kan tilslutte nye datacentre."});
 const earlier=row(6,"Nye datacentre kan ikke få adgang til det danske elnet","Berlingske",{published_at:"2026-11-30T11:29:00Z",teaser:"Energinet oplyser at det danske elnet ikke kan tilslutte nye datacentre."});
 const separate=row(4,"Udskældte datacentre kan give uventet hånd til CO2-fangst","Berlingske",{published_at:"2026-11-30T08:47:00Z"});
 const person={...earlier,id:5,person_match:true,published_at:"2026-11-30T11:28:00Z"};
 const data=[later,row(7,"Bank ændrer regnskab","Børsen",{published_at:"2026-11-30T11:35:00Z"}),earlier,person,separate];
 const reader=async(t,o,a,c)=>{const all=t.length?[]:data;return {rows:all.slice(o,o+3),...(c?{totalMatches:all.length}:{})}};
 const index=await buildArchiveIndex(reader,"s",options);
 assert.deepEqual([...index.publisherVersionHidden],["6"]);
 assert.equal(searchArchiveIndex(index,[],[],0,2).totalMatches,5);
 assert.equal(searchArchiveIndex(index,[],[],2,2).rows[0].id,6);
 assert.ok(!index.publisherVersionHidden.has("4"));
 assert.ok(!index.publisherVersionHidden.has("5"));
});
