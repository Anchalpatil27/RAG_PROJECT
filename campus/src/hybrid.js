// BM25 uses repeated tokens for term frequency. Only the query is deduplicated.
import { terms, focus } from "./search.js";
function tokens(text) {
  return (
    text
      .toLowerCase()
      .match(/[\p{L}\d]+/gu)
      ?.map((x) => (x.length > 3 ? x.replace(/s$/, "") : x)) || []
  );
}
export const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
export function buildIndex(chunks) {
  const df = new Map();
  const rows = chunks.map((chunk, i) => {
    const words = tokens(chunk.text),
      counts = new Map();
    for (const word of words) counts.set(word, (counts.get(word) || 0) + 1);
    for (const word of counts.keys()) df.set(word, (df.get(word) || 0) + 1);
    return { i, counts, length: words.length, chunk };
  });
  const avg = rows.reduce((s, x) => s + x.length, 0) / rows.length || 1;
  return { rows, df, avg };
}
function order(rows, key, rank) {
  rows
    .filter((r) => r[key] > 0)
    .sort((a, b) => b[key] - a[key])
    .forEach((row, i) => (row[rank] = i + 1));
}
export function search(index, question, vector) {
  const start = performance.now();
  const { rows, df, avg } = index,
    keys = terms(question);
  const idf = keys.map((t) =>
    Math.log(
      1 + (rows.length - (df.get(t) || 0) + 0.5) / ((df.get(t) || 0) + 0.5),
    ),
  );
  const scores = rows.map(({ counts, length, i }) => {
    let bm25 = 0,
      hits = 0;
    keys.forEach((key, j) => {
      const tf = counts.get(key) || 0;
      if (tf) {
        hits++;
        bm25 +=
          (idf[j] * tf * 2.2) / (tf + 1.2 * (0.25 + (0.75 * length) / avg));
      }
    });
    return { i, bm25, coverage: hits / (keys.length || 1), semantic: 0 };
  });
  order(scores, "bm25", "wordRank");
  const lexical = performance.now();
  if (vector) {
    for (const s of scores)
      if (rows[s.i].chunk.vector)
        s.semantic = dot(rows[s.i].chunk.vector, vector);
    order(scores, "semantic", "vectorRank");
  }
  const dense = performance.now();
  for (const r of scores) {
    // Weighted reciprocal rank fusion. Small k gives the top ranks more influence in a small corpus.
    r.rrf =
      (r.wordRank ? 1 / (10 + r.wordRank) : 0) +
      (r.vectorRank ? 1.15 / (10 + r.vectorRank) : 0);
    r.score = vector?.length
      ? Math.max(0, r.semantic) * 0.68 + r.coverage * 0.32
      : r.coverage;
  }
  const top = scores.sort((a, b) => b.rrf - a.rrf || b.score - a.score);
  const eligible = top.filter((r) =>
    vector
      ? r.score >= 0.3 && (r.semantic >= 0.38 || r.coverage >= 0.5)
      : r.coverage >= 0.4,
  );
  function unpack(row) {
    const { vector, ...chunk } = rows[row.i].chunk;
    return { ...chunk, ...row };
  }
  return {
    matches: eligible.slice(0, 3).map(unpack),
    candidates: top.slice(0, 5),
    timings: {
      BM25: lexical - start,
      Cosine: dense - lexical,
      Fusion: performance.now() - dense,
    },
  };
}

export function splitQuery(question) {
  const parts = question
    .split(
      /\s+(?:and(?: also)?|versus|vs\.?|compared (?:to|with)|as well as)\s+|[;?]+\s+(?=[a-z])/i,
    )
    .map((x) => x.replace(/^(compare|contrast)\s+/i, "").trim())
    .filter((x) => terms(x).length);
  return parts.length > 1 ? parts.slice(0, 3) : [question];
}
export function combine(results, question) {
  const picks = [];
  const whole = results[0].matches;
  const add = (item, q, facet = false) => {
    if (
      !item ||
      picks.some(
        (p) =>
          p.i === item.i && (!facet || focus(item, p.facet) === focus(item, q)),
      )
    )
      return;
    picks.push({ ...item, facet: q });
  };
  if (results.length > 1)
    for (const r of results.slice(1)) add(r.matches[0], r.query, true);
  if (!picks.length) add(whole[0], question);
  if (
    picks.length < 2 &&
    /\b(compare|both|across|different|contrast|together|differences?)\b/i.test(
      question,
    )
  ) {
    add(
      whole.find((r) => r.doc !== picks[0]?.doc),
      question,
    );
  }
  const count = picks.length;
  for (const r of whole) if (picks.length < 3) add(r, question);
  return { matches: picks, count };
}
export function evidence(chunk, question) {
  const source = focus(chunk, question);
  const parts = source.split(/(?<=[.!?])\s+(?=[A-Z])/);
  if (parts.length <= 1 || source.length < 150) return source;
  const keys = terms(question);
  const best = parts.map(
    (p) => terms(p).filter((t) => keys.includes(t)).length,
  );
  const i = best.indexOf(Math.max(...best));
  return parts.slice(i, i + 2).join(" ");
}
// Only compare explicit, compatible recurring amounts. No conversions or guessed units.
export function comparison(texts, query) {
  if (
    texts.length !== 2 ||
    !/\b(total|combined|difference|more|less|cheaper|compare|together)\b/i.test(
      query,
    )
  )
    return "";
  const amounts = texts.map((t) => [
    ...t.matchAll(
      /(?<![\d.])([0-9][\d,]*(?:\.\d+)?)\s+(?:per|a)\s+(year|month|semester|week)\b/gi,
    ),
  ]);
  if (amounts.some((a) => a.length !== 1)) return "";
  const [[a], [b]] = amounts;
  if (
    a[2].toLowerCase() !== b[2].toLowerCase() ||
    texts.some((t) => /[$₹€£]|\b(?:USD|GBP|INR|EUR)\b/i.test(t))
  )
    return "";
  const x = Number(a[1].replaceAll(",", "")),
    y = Number(b[1].replaceAll(",", ""));
  const sum = /total|combined|together/i.test(query);
  return (
    (sum ? "Combined amount: " : "Absolute difference: ") +
    (sum ? x + y : Math.abs(x - y)).toLocaleString("en-US") +
    " per " +
    a[2] +
    "."
  );
}
