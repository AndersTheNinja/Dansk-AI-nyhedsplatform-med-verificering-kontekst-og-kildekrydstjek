import test from "node:test";
import assert from "node:assert/strict";
import { mentionsAndersWinnerskjold, isAndersWinnerskjoldStory } from "../lib/stories.ts";

test("Anders W. topic recognizes explicit and unambiguous mayor references", () => {
  for (const text of ["Anders Winnerskjold", "Aarhus' borgmester", "borgmesteren i Aarhus", "Aarhusborgmesteren", "borgmester Anders W."]) {
    assert.equal(mentionsAndersWinnerskjold(text), true, text);
  }
  for (const text of ["Anders W. spiller fodbold", "borgmesteren i Odense", "Aarhus får ny park"]) {
    assert.equal(mentionsAndersWinnerskjold(text), false, text);
  }
});
test("historical topic matching honors stored mentions, summary and publisher URL", () => {
  const base = {title:"En nyhed", summary:"En kort tekst", publishedAt:"2026-01-01T12:00:00Z",sources:[{label:"DR",url:"https://dr.dk/nyheder/byplan"}]};
  assert.equal(isAndersWinnerskjoldStory(base),false);
  assert.equal(isAndersWinnerskjoldStory({...base,mentions:["anders-winnerskjold"]}),true);
  assert.equal(isAndersWinnerskjoldStory({...base,aiSummary:"Aarhus' borgmester udtaler sig."}),true);
  assert.equal(isAndersWinnerskjoldStory({...base,sources:[{label:"DR",url:"https://dr.dk/nyheder/anders-winnerskjold"}]}),true);
});
