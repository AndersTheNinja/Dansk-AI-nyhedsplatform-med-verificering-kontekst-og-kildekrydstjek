import test from "node:test";
import assert from "node:assert/strict";
import { selectAcrossPublishers } from "../lib/media-publishers.ts";

test("a quieter publisher/topic pair survives a busy feed", () => {
  const story = (id, label, category, time) => ({
    id, category, sourceLabel: label, sources: [{ label, url: "https://example.com/" + id }],
    publishedAt: new Date(time).toISOString()
  });
  const stories = [
    ...Array.from({ length: 20 }, (_, i) => story("b" + i, "Berlingske", "Danmark", 100000 - i)),
    story("ai", "Berlingske", "AI/Tech", 100),
    story("dr", "DR", "Danmark", 90),
    story("dr-ai", "DR", "AI/Tech", 80)
  ];
  const result = selectAcrossPublishers(stories, 8, 2);
  assert.equal(result.length, 8);
  assert.ok(result.some(s => s.id === "ai"));
  assert.ok(result.some(s => s.id === "dr-ai"));
  assert.deepEqual(result.map(s => s.id), selectAcrossPublishers(stories, 8, 2).map(s => s.id));
});
