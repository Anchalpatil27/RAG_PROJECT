import { env, pipeline } from "@huggingface/transformers";
import { rank, grounded, focus } from "./search.js";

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
  progress_callback: (event) => {
    if (
      event.status === "progress" &&
      event.file.endsWith(".onnx") &&
      event.total > 0
    ) {
      status(
        "Loading local " +
          (event.file.startsWith("onnx/model_") ? "search" : "answer") +
          " model · " +
          Math.round(event.progress) +
          "%",
      );
    }
  },
};
async function retrieve(chunks, query) {
  status("Searching by meaning");
  embedder ??= await pipeline(
    "feature-extraction",
    "Xenova/all-MiniLM-L6-v2",
    options,
  );
  const encode = async (texts) =>
    (await embedder(texts, { pooling: "mean", normalize: true })).tolist();
  const missing = chunks.filter((c) => !vectors.has(c.text));
  for (let i = 0; i < missing.length; i += 8) {
    status("Indexing passages · " + (i + 1) + " / " + missing.length);
    const batch = missing.slice(i, i + 8);
    const rows = await encode(batch.map((c) => c.text));
    batch.forEach((c, j) => vectors.set(c.text, rows[j]));
  }
  const [vec] = await encode([query]);
  return rank(
    chunks.map((c) => ({ ...c, vector: vectors.get(c.text) })),
    query,
    vec,
  ).map(({ vector, ...c }) => c);
}
self.onmessage = async ({ data: { base, chunks, query, generate } }) => {
  env.localModelPath = base + "models/";
  env.backends.onnx.wasm.wasmPaths = base + "runtime/";
  let matches,
    method = "Semantic + keyword",
    answer = "";
  try {
    matches = await retrieve(chunks, query);
  } catch (error) {
    console.warn("Semantic model unavailable", error);
    matches = rank(chunks, query);
    method = "Keyword fallback";
  }
  self.postMessage({ matches, method });
  if (matches.length && generate) {
    try {
      status("Drafting an answer on this device");
      generator ??= await pipeline(
        "text2text-generation",
        "Xenova/flan-t5-small",
        options,
      );
      const source = focus(matches[0], query);
      const [result] = await generator(
        source + "\n\nAnswer this question from the passage above: " + query,
        { max_new_tokens: 72, do_sample: false },
      );
      answer = grounded(result.generated_text, source);
      // Don't shorten a multi-row numeric answer into an arbitrary single fact.
      if (
        (source.match(/\d[\d,]*/g) || []).length > 1 &&
        !source.match(/\d[\d,]*/g).every((n) => answer.includes(n))
      )
        answer = "";
    } catch (error) {
      console.warn("Using source text instead of generation", error);
    }
  }
  self.postMessage({ done: true, answer });
};
