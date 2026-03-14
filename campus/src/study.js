import { terms } from "./search.js";
import { dot } from "./hybrid.js";

const ignored = new Set(
  "student college campus must your their into that from also this each should through available with after before during page guide information sample apply time only other need have will when than make once such into need text provide required please school document".split(
    " ",
  ),
);
const keyWords = (text) =>
  terms(text).filter(
    (k) => k.length >= 4 && !ignored.has(k) && !/^\d+$/.test(k),
  );
export function concepts(chunks, limit = 12) {
  const map = new Map();
  for (const [i, c] of chunks.entries()) {
    const heading = keyWords(c.lines?.[0] || c.text).slice(0, 4);
    for (const k of keyWords(c.text)) {
      if (!map.has(k))
        map.set(k, { term: k, ids: [], docs: new Set(), title: 0 });
      const entry = map.get(k);
      entry.ids.push(i);
      entry.docs.add(c.doc);
      if (heading.includes(k)) entry.title++;
    }
  }
  const sorted = [...map.values()].sort(
    (a, b) => weight(b) - weight(a) || a.term.localeCompare(b.term),
  );
  function weight(e) {
    return 4 * e.docs.size + Math.min(e.ids.length, 6) + e.title * 2;
  }
  const out = [],
    seen = new Set();
  for (const v of sorted) {
    const signature = v.ids.join();
    if (seen.has(signature) && sorted.length > limit) continue;
    seen.add(signature);
    out.push(v);
    if (out.length >= limit) break;
  }
  return out;
}
function selectFact(chunk) {
  const lines = chunk.lines || [chunk.text];
  const start =
    lines[0].length < 38 && lines.length > 1 && !/[.?!]$/.test(lines[0])
      ? 1
      : 0;
  return (
    lines
      .slice(start)
      .join(" ")
      .split(/(?<=[.!?])\s+/)
      .find((x) => x.length > 18) || chunk.text
  );
}
export function makeDeck(chunks) {
  // Select distractors from semantically similar source passages.
  // Use numbers first for quantitative material, otherwise choose a salient term.
  const df = new Map();
  for (const c of chunks)
    for (const t of keyWords(c.text)) df.set(t, (df.get(t) || 0) + 1);
  const cards = [];
  for (const [i, c] of chunks.entries()) {
    const fact = selectFact(c);
    const candidates = [
      ...fact.matchAll(
        /\b\d+(?:,\d{3})*(?::\d+)?(?:%|\s(?:AM|PM|LPA))?|[\p{L}]{4,}/gu,
      ),
    ].filter(([w]) => /^\d/.test(w) || keyWords(w).length);
    const weight = ([w]) =>
      /^\d/.test(w)
        ? 100
        : (keyWords(c.lines?.[0] || "").includes(keyWords(w)[0]) ? 4 : 0) +
          Math.min(w.length, 12) * 0.2 +
          Math.log(1 + (df.get(keyWords(w)[0]) || 0));
    const chosen = candidates.sort((a, b) => weight(b) - weight(a))[0];
    if (!chosen) continue;
    const answer = chosen[0],
      question =
        fact.slice(0, chosen.index) +
        " _____ " +
        fact.slice(chosen.index + answer.length);
    if (cards.some((x) => x.question === question)) continue;
    cards.push({ i, answer, question, fact });
  }
  return cards.slice(0, 12).map((card) => {
    const v = chunks[card.i].vector;
    const others = cards
      .filter(
        (c) =>
          c !== card &&
          !card.fact.toLowerCase().includes(c.answer.toLowerCase()),
      )
      .map((c) => ({
        answer: c.answer,
        similarity:
          (v ? dot(v, chunks[c.i].vector) : 0) +
          Number(/^\d/.test(c.answer) === /^\d/.test(card.answer)) * 2,
      }))
      .sort((a, b) => b.similarity - a.similarity);
    const choices = [card.answer];
    for (const c of others)
      if (
        choices.length < 4 &&
        !choices.some((x) => x.toLowerCase() === c.answer.toLowerCase())
      )
        choices.push(c.answer);
    return { ...card, choices };
  });
}
