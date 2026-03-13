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
async function run({ base, chunks, query, generate, mode = "chat" }) {
  env.localModelPath = base + "models/";
  env.backends.onnx.wasm.wasmPaths = base + "runtime/";
  let dense = true,
    encoded = chunks;
  try {
    encoded = await embed(chunks);
  } catch {
    dense = false;
  }
  const index = buildIndex(encoded);
  const facets = splitQuery(query);
  const queries = facets.length > 1 ? [query, ...facets] : [query];
  let vecs = [];
  if (dense)
    try {
      vecs = await encode(queries);
    } catch {
      dense = false;
    }
  const results = queries.map((q, i) => ({
    ...search(index, q, vecs[i]),
    query: q,
  }));
  const { matches, count } = combine(results, query);
  const method = dense ? "Semantic + BM25" : "BM25 fallback";
  const trace = {
    query,
    dimensions: vecs[0]?.length || 0,
    size: chunks.length,
    facets: [],
  };
  self.postMessage({ matches, method });
  const parts = [];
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
        text = grounded(draft, source);
        const nums = source.match(/\d[\d,]*/g) || [];
        if (nums.length > 1 && !nums.every((n) => text.includes(n))) text = "";
        if (
          !source.toLowerCase().includes(text.toLowerCase().replace(/[.]$/, ""))
        )
          text = "";
      } catch {
        generate = false;
      }
    parts.push({ text: text || evidence(m, m.facet), generated: !!text });
  }
  const derived = comparison(
    matches.slice(0, count).map((m) => focus(m, m.facet)),
    query,
  );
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
