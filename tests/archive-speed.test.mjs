import test from "node:test";
import assert from "node:assert/strict";
import { archiveSnapshotTime, archivePageKey, ArchivePageCache, ArchiveReadGate, collectArchivePages } from "../lib/archive-speed.ts";

test("snapshot and cache key are shared only for equivalent filters and pages", () => {
  assert.equal(archiveSnapshotTime(16001), 15000);
  assert.equal(archiveSnapshotTime(29999), 15000);
  assert.notEqual(archiveSnapshotTime(30000), 15000);
  assert.equal(archivePageKey(["AI","DK"],["DR"],"snapshot",40,5),archivePageKey(["DK","AI"],["DR"],"snapshot",40,5));
  for(const args of [[["AI"],["DR"],"snapshot",40,5],[["AI","DK"],["DR"],"other",40,5],[["AI","DK"],["DR"],"snapshot",0,5],[["AI","DK"],["DR"],"snapshot",40,1]]) {
    assert.notEqual(archivePageKey(...args),archivePageKey(["AI","DK"],["DR"],"snapshot",40,5));
  }
});

test("concurrent requests share one producer, cache expires and failures aren't cached", async () => {
  let now=0,calls=0;
  const cache=new ArchivePageCache(100,10,5,3,()=>now);
  const load=async()=>({body:String(++calls),cacheable:true});
  const [a,b]=await Promise.all([cache.read("one",load),cache.read("one",load)]);
  assert.equal(a.body,b.body);assert.equal(calls,1);assert.equal(b.hit,true);
  assert.equal((await cache.read("one",load)).hit,true);
  now=11;assert.equal((await cache.read("one",load)).body,"2");
  await assert.rejects(cache.read("bad",async()=>{throw Error("failure")}));
  assert.equal((await cache.read("bad",load)).hit,false);
  await cache.read("degraded",async()=>({body:"fallback",cacheable:false}));
  assert.equal((await cache.read("degraded",load)).hit,false);
});

test("bounded cache evicts old entries and rejects excess unique in-flight requests", async () => {
  const cache=new ArchivePageCache(4,1000,2,1);
  const load=async()=>({body:"abc",cacheable:true});
  await cache.read("a",load);await cache.read("b",load);
  assert.equal((await cache.read("a",load)).hit,false);
  let release;
  const gate=new Promise(r=>{release=r});
  const pending=cache.read("c",async()=>{await gate;return {body:"ok",cacheable:true}});
  await assert.rejects(cache.read("d",load),/Archive busy/);
  release();await pending;
});

test("parallel pages preserve order and exact terminal cursor", async () => {
  const all=Array.from({length:137},(_,i)=>i);
  let active=0,max=0;
  const read=async offset=>{active++;max=Math.max(max,active);await Promise.resolve();active--;return all.slice(offset,offset+41)};
  const result=await collectArchivePages(all.slice(0,41),0,5,read);
  assert.deepEqual(result.collected,all);
  assert.equal(result.scanned,137);assert.equal(result.hasMore,false);assert.equal(max,2);
  const empty=await collectArchivePages([],0,5,()=>assert.fail("no extra lookup"));
  assert.equal(empty.scanned,0);assert.equal(empty.hasMore,false);
});

test("global read gate never exceeds two database reads and releases on error", async () => {
  const gate=new ArchiveReadGate(2);let active=0,max=0;
  const result=await Promise.allSettled(Array.from({length:12},(_,i)=>gate.run(async()=>{
    active++;max=Math.max(max,active);await Promise.resolve();active--;if(i===3)throw Error("test");return i;
  })));
  assert.equal(max,2);assert.equal(result.filter(x=>x.status==="fulfilled").length,11);
  assert.equal(await gate.run(async()=>42),42);
});
