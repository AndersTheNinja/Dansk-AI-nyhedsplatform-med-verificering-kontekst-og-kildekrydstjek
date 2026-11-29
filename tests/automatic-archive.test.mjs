import test from "node:test";
import assert from "node:assert/strict";
import { loadCompleteArchive } from "../lib/archive-pagination.ts";

test("automatic archive walks past 500 and through an empty page without scrolling", async () => {
  const controller = new AbortController();
  const calls = [];
  const found = [];
  const asOf = "2026-11-29T16:00:00.000Z";
  await loadCompleteArchive({
    initialOffset: 0, signal: controller.signal,
    async read(offset, frozen) {
      calls.push(offset);
      if (offset) assert.equal(frozen, asOf);
      const nextOffset = offset >= 640 ? null : offset + (offset === 0 ? 40 : 200);
      return { asOf, nextOffset, stories: offset === 240 ? [] : [offset] };
    },
    onPage(page) { found.push(...page.stories); },
    pause: async () => {}
  });
  assert.deepEqual(calls, [0, 40, 240, 440, 640]);
  assert.deepEqual(found, [0, 40, 440, 640]);
});

test("changed filter aborts without appending an obsolete page", async () => {
  const controller = new AbortController();
  let appended = false;
  await loadCompleteArchive({
    initialOffset: 0, signal: controller.signal,
    async read() { controller.abort(); return { asOf: "snapshot", nextOffset: 40 }; },
    onPage() { appended = true; }, pause: async () => {}
  });
  assert.equal(appended, false);
});

test("retry resumes at saved offset and rejects a stuck cursor", async () => {
  const controller = new AbortController();
  await assert.rejects(loadCompleteArchive({
    initialOffset: 240, initialAsOf: "snapshot", signal: controller.signal,
    async read(offset, asOf) { assert.equal(offset, 240); assert.equal(asOf, "snapshot"); return { asOf, nextOffset: 240 }; },
    onPage() { assert.fail("Invalid page must not be appended"); }, pause: async () => {}
  }), /Invalid archive cursor/);
});
