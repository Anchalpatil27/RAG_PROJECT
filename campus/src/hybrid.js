// BM25 uses repeated tokens for term frequency. Only the query is deduplicated.
function tokens(text) {
  return (
    text
      .toLowerCase()
      .match(/[\p{L}\d]+/gu)
      ?.map((x) => (x.length > 3 ? x.replace(/s$/, "") : x)) || []
  );
}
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
