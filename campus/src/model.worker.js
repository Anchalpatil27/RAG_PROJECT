import { env, pipeline } from "@huggingface/transformers";
import { focus, grounded } from "./search.js";
import {
  buildIndex,
  search,
  combine,
  comparison,
  evidence,
  splitQuery,
} from "./hybrid.js";
import { makeDeck } from "./study.js";
import { benchmark } from "./benchmark.js";
env.allowLocalModels = true;
env.allowRemoteModels = false;
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.proxy = false;
let embedder, generator;
const vectors = new Map();
const status = (message) => self.postMessage({ message });
const options = {
  dtype: "q8",
  device: "wasm",
  progress_callback: (e) => {
    if (e.status === "progress" && e.file.endsWith(".onnx") && e.total > 0)
      status("Loading local model · " + Math.round(e.progress) + "%");
  },
};
const now = () => performance.now();
async function encode(texts) {
  embedder ??= await pipeline(
    "feature-extraction",
    "Xenova/all-MiniLM-L6-v2",
    options,
  );
  return (await embedder(texts, { pooling: "mean", normalize: true })).tolist();
}
async function embed(chunks) {
  const missing = chunks.filter((c) => !vectors.has(c.text));
  for (let i = 0; i < missing.length; i += 8) {
    status("Indexing passages · " + (i + 1) + " / " + missing.length);
    const batch = missing.slice(i, i + 8);
    const rows = await encode(batch.map((c) => c.text));
    batch.forEach((c, j) => vectors.set(c.text, rows[j]));
  }
  return chunks.map((c) => ({ ...c, vector: vectors.get(c.text) }));
}
async function generateText(prompt) {
  generator ??= await pipeline(
    "text2text-generation",
    "Xenova/flan-t5-small",
    options,
  );
  const [result] = await generator(prompt, {
    max_new_tokens: 72,
    do_sample: false,
  });
  return result.generated_text;
}
async function evaluate(index) {
  const rows = [];
  for (const [i, item] of benchmark.entries()) {
    if (i % 5 === 0)
      status("Testing questions · " + (i + 1) + " / " + benchmark.length);
    const start = now();
    const [vec] = await encode([item.query]);
    const result = search(index, item.query, vec);
    const ms = now() - start;
    const baseline = search(index, item.query);
    const find = (list) =>
      list.findIndex(
        (m) =>
          m.doc === item.doc &&
          m.page === item.page &&
          m.text.startsWith(item.heading),
      ) + 1;
    rows.push({
      ...item,
      ms,
      rank: find(result.matches),
      baseline: find(baseline.matches),
      top: result.matches[0]?.text.slice(0, 95) || "No match",
    });
  }
  self.postMessage({ done: true, rows });
}
async function deck(chunks, generate) {
  const cards = makeDeck(chunks);
  let count = 0;
  if (generate) {
    for (const [i, card] of cards.entries()) {
      status("Drafting flashcards · " + (i + 1) + " / " + cards.length);
      try {
        const prompt =
          card.fact +
          '\n\nWrite a question about this passage whose answer is "' +
          card.answer +
          '".';
        const q = (await generateText(prompt)).trim();
        if (
          q.length >= 12 &&
          q.length <= 160 &&
          q.endsWith("?") &&
          !q.toLowerCase().includes(card.answer.toLowerCase()) &&
          q
            .split(/\s+/)
            .filter(
              (w) =>
                w.length > 4 &&
                card.fact.toLowerCase().includes(w.toLowerCase()),
            ).length >= 1
        ) {
          const check = await generateText(card.fact + "\n\n" + q);
          if (check.toLowerCase().includes(card.answer.toLowerCase())) {
            card.prompt = q;
            count++;
          }
        }
      } catch {
        break;
      }
    }
  }
  self.postMessage({ done: true, cards, count, semantic: !!chunks[0]?.vector });
}
async function run({ base, chunks, query, generate, mode = "chat" }) {
  env.localModelPath = base + "models/";
  env.backends.onnx.wasm.wasmPaths = base + "runtime/";
  const start = now();
  let dense = true,
    encoded = chunks;
  try {
    encoded = await embed(chunks);
  } catch {
    dense = false;
  }
  const index = buildIndex(encoded);
  const indexed = now();
  if (mode === "evaluate") {
    if (!dense)
      throw Error(
        "The semantic model is unavailable. Download models or reconnect and retry.",
      );
    return evaluate(index);
  }
  if (mode === "study") return deck(encoded, generate);
  const facets = splitQuery(query);
  const queries = facets.length > 1 ? [query, ...facets] : [query];
  let vecs = [];
  if (dense)
    try {
      vecs = await encode(queries);
    } catch {
      dense = false;
    }
  const stamp = now();
  const results = queries.map((q, i) => ({
    ...search(index, q, vecs[i]),
    query: q,
  }));
  const { matches, count } = combine(results, query);
  const method = dense ? "Semantic + BM25" : "BM25 fallback";
  const times = {
    "Passage index": indexed - start,
    "Query embedding": stamp - indexed,
  };
  for (const r of results)
    for (const [k, v] of Object.entries(r.timings))
      times[k] = (times[k] || 0) + v;
  const trace = {
    times,
    query,
    dimensions: vecs[0]?.length || 0,
    size: chunks.length,
    facets: results.map((r) => ({
      query: r.query,
      candidates: r.candidates.map((c) => ({
        ...c,
        doc: chunks[c.i].doc,
        page: chunks[c.i].page,
        excerpt: chunks[c.i].text.slice(0, 80),
      })),
    })),
  };
  self.postMessage({ matches, method });
  const parts = [];
  const before = now();
  let validation = 0;
  for (const [i, m] of matches.slice(0, count).entries()) {
    const source = focus(m, m.facet);
    let text = "";
    if (generate)
      try {
        status("Drafting answer · " + (i + 1) + " / " + count);
        const draft = await generateText(
          source +
            "\n\nAnswer this question from the passage above: " +
            m.facet,
        );
        const check = now();
        text = grounded(draft, source);
        const nums = source.match(/\d[\d,]*/g) || [];
        if (nums.length > 1 && !nums.every((n) => text.includes(n))) text = "";
        if (
          !source.toLowerCase().includes(text.toLowerCase().replace(/[.]$/, ""))
        )
          text = "";
        validation += now() - check;
      } catch {
        generate = false;
      }
    parts.push({ text: text || evidence(m, m.facet), generated: !!text });
  }
  times["Generation"] = Math.max(0, now() - before - validation);
  times["Grounding checks"] = validation;
  const derived = comparison(
    matches.slice(0, count).map((m) => focus(m, m.facet)),
    query,
  );
  trace.total = now() - start;
  trace.accepted = parts.filter((p) => p.generated).length;
  trace.unmatched = results
    .slice(1)
    .filter((r) => !r.matches.length)
    .map((r) => r.query);
  self.postMessage({
    done: true,
    trace,
    parts,
    derived,
    answer: parts[0]?.generated ? parts[0].text : "",
  });
}
self.onmessage = ({ data }) =>
  run(data).catch((err) =>
    self.postMessage({
      error: err.message || "Could not finish this operation.",
    }),
  );
