import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { editorialCategory, isNonEditorial, classifyEditorialStory } from "../lib/editorial-classification.ts";
import { deduplicateNewsStories, repairNewsStories } from "../lib/news-quality.ts";
const fixtures = JSON.parse(readFileSync(new URL("./fixtures/editorial-cases.json",import.meta.url),"utf8"));
for (const [title,summary,url,fallback,excluded,category] of fixtures) {
  test("editorial: "+title, () => {
    assert.equal(isNonEditorial(title,summary,url),excluded);
    assert.equal(editorialCategory(title,summary,url,fallback),category);
    const story = {id:url,title,summary,category:fallback,sources:[{url,label:"fixture"}],verification:"unverified",sourceLabel:"fixture"};
    assert.equal(Boolean(classifyEditorialStory(story)),!excluded);
    assert.equal(deduplicateNewsStories([story]).length,excluded?0:1);
    assert.equal(repairNewsStories([story]).stories.length,excluded?0:1);
  });
}
