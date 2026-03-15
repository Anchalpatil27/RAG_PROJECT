import test from "node:test";
import assert from "node:assert/strict";
import {
  search,
  buildIndex,
  splitQuery,
  combine,
  comparison,
} from "../src/hybrid.js";
import { makeDeck, concepts } from "../src/study.js";
import { benchmark, metrics } from "../src/benchmark.js";
const chunks = [
  "Hostel fee: 50,000 per year",
  "Tuition fee: 80,000 per year",
].map((text, i) => ({
  text,
  lines: [text],
  doc: "sample" + i,
  vector: i ? [0, 1] : [1, 0],
}));
test("Fusion uses independent lexical and vector ranks", () => {
  const r = search(buildIndex(chunks), "hostel fee", [0, 1]);
  const a = r.candidates.find((c) => c.i === 0);
  assert.equal(a.wordRank, 1);
  assert.equal(r.candidates.find((c) => c.i === 1).vectorRank, 1);
  assert.equal(a.rrf, 1 / 11);
});
test("Multi-part questions retain separate fields on one page", () => {
  const q = "Compare hostel fee and tuition fee";
  const field = { i: 1, text: "Fees", lines: chunks.map((c) => c.text) };
  const r = combine(
    [q, ...splitQuery(q)].map((query) => ({ query, matches: [field] })),
    q,
  );
  assert.equal(r.count, 2);
  assert.match(comparison(field.lines, q), /30,000/);
  assert.match(comparison(field.lines, "combined"), /130,000/);
  assert.equal(comparison([field.lines[0], "80,000 per month"], q), "");
});
test("Study targets and graph links can be traced to sources", () => {
  const cards = makeDeck(chunks);
  assert.equal(cards.length, 2);
  for (const c of cards)
    assert.ok(c.fact.includes(c.answer) && c.choices.includes(c.answer));
  assert.equal(
    concepts(chunks.map((c) => ({ ...c, text: "annual " + c.text })))[0].docs
      .size,
    2,
  );
});
test("Benchmark has unique prompts and handles misses", () => {
  assert.equal(new Set(benchmark.map((x) => x.query)).size, 100);
  const m = metrics([
    { rank: 2, ms: 3 },
    { rank: 0, ms: 5 },
  ]);
  assert.equal(m.mrr, 0.25);
  assert.equal(m.latency, 4);
  assert.equal(m.recall, 0.5);
});
