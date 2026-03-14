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
