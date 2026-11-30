import test from "node:test";
import assert from "node:assert/strict";
import { FilterArchiveCache } from "../lib/filter-archive-cache.ts";
import { loadCompleteArchive } from "../lib/archive-pagination.ts";

test("exact filter cache keeps snapshot and cursor, isolates filters and expires", () => {
  let now = 0;
  const cache = new FilterArchiveCache(3, 10, 120, () => now);
  const page = {stories:[1,2], nextOffset:40, asOf:"snapshot", totalMatches:700};
  cache.set("media=Berlingske",page);
  assert.equal(cache.peek("media=Berlingske"),page);
  assert.equal(cache.get("media=Berlingske&topic=AI%2FTech"),undefined);
  assert.equal(cache.get("media=Berlingske").nextOffset,40);
  now=120;
  assert.equal(cache.peek("media=Berlingske"),undefined);
  assert.equal(cache.get("media=Berlingske"),undefined);
});

test("cache bounds rows and keys, rejects oversized results and evicts LRU", () => {
  const cache = new FilterArchiveCache(2, 5);
  cache.set("a",{stories:[1,2]}); cache.set("b",{stories:[3,4]});
  cache.get("a"); cache.set("c",{stories:[5,6]});
  assert.equal(cache.peek("b"),undefined);
  assert.ok(cache.peek("a")); assert.ok(cache.peek("c"));
  cache.set("a",{stories:[1,2,3,4,5,6]});
  assert.equal(cache.peek("a"),undefined);
});

test("one demand loads only one page and preserves deep cursor for next demand", async () => {
  const calls=[];
  const read = async (offset,asOf) => { calls.push([offset,asOf]); return {asOf:"snapshot",nextOffset:offset+200,stories:[]}; };
  let saved;
  const options={signal:new AbortController().signal,read,onPage:page=>{saved=page;},pause:async()=>assert.fail("No automatic next page")};
  await loadCompleteArchive({...options,initialOffset:0,maxPages:1});
  assert.deepEqual(calls,[[0,undefined]]);
  await loadCompleteArchive({...options,initialOffset:640,initialAsOf:saved.asOf,maxPages:1});
  assert.deepEqual(calls,[[0,undefined],[640,"snapshot"]]);
  assert.equal(saved.nextOffset,840);
});
