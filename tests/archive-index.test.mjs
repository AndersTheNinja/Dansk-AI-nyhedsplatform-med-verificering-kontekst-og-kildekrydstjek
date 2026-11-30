import test from "node:test";
import assert from "node:assert/strict";
import { buildArchiveIndex, searchArchiveIndex } from "../lib/archive-index.ts";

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
