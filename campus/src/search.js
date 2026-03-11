// Rows keep PDF coordinates. Chunks never cross a page boundary.
export function passages(rows, page, example = false) {
  const out = [];
  let group = [];
  function flush() {
    if (!group.length) return;
    out.push({
      page,
      text: group.map((row) => row.text).join(" "),
      boxes: group.map((row) => row.box),
      lines: group.map((row) => row.text),
    });
    group = [];
  }
  for (const row of rows) {
    if (
      example &&
      (/^CampusIQ\s+\/|^Illustrative campus policies|^COLLEGE HANDBOOK$/.test(
        row.text,
      ) ||
        row.box[3] > 24)
    )
      continue;
    const prev = group.at(-1);
    if (
      prev &&
      (/:$/.test(row.text) ||
        prev.box[1] - row.box[1] > Math.max(30, prev.box[3] * 2.25))
    )
      flush();
    for (let i = 0; i < row.text.length; i += 480) {
      const part = { text: row.text.slice(i, i + 480), box: row.box };
      if (
        group.reduce((n, r) => n + r.text.length + 1, 0) + part.text.length >
        650
      ) {
        const tail = group.at(-1);
        flush();
        if (tail && tail.text.length < 120) group.push(tail);
      }
      group.push(part);
    }
  }
  flush();
  return out;
}

const stop = new Set(
  "a am an the or of to as on at are is do does i my you your can could please would should about what where which when how why who it this in for and have much me tell show from with be get need required need there any by may more has that".split(
    " ",
  ),
);
export function terms(s) {
  return [
    ...new Set(
      s
        .toLowerCase()
        .match(/[\p{L}\d]+/gu)
        ?.filter((t) => !stop.has(t))
        .map((t) => (t.length > 3 ? t.replace(/s$/, "") : t)) || [],
    ),
  ];
}
export function rank(chunks, question, queryVector) {
  const keys = terms(question);
  const frequencies = new Map(keys.map((k) => [k, 0]));
  const bag = chunks.map((c) => new Set(terms(c.text)));
  for (const set of bag)
    for (const k of keys)
      if (set.has(k)) frequencies.set(k, frequencies.get(k) + 1);
  const weight = (k) =>
    Math.log(1 + (chunks.length + 1) / (frequencies.get(k) + 1));
  const total = keys.reduce((s, k) => s + weight(k), 0) || 1;
  return chunks
    .map((c, i) => {
      const lexical =
        keys.reduce((s, k) => s + (bag[i].has(k) ? weight(k) : 0), 0) / total;
      const semantic =
        queryVector && c.vector
          ? c.vector.reduce((s, v, j) => s + v * queryVector[j], 0)
          : 0;
      const score = queryVector
        ? Math.max(0, semantic) * 0.68 + lexical * 0.32
        : lexical;
      return { ...c, score, lexical, semantic };
    })
    .sort((a, b) => b.score - a.score)
    .filter((c) =>
      queryVector
        ? c.score >= 0.3 && (c.semantic >= 0.38 || c.lexical >= 0.5)
        : c.lexical >= 0.45,
    )
    .slice(0, 3);
}
export function grounded(answer, context) {
  const clean = answer.trim().replace(/^(answer:|<pad>)\s*/i, "");
  const tokens = terms(clean);
  const source = new Set(terms(context));
  // Reject unsupported figures, new content words, and degenerate generations.
  if (
    !tokens.length ||
    clean.length > 400 ||
    tokens.some((t) => !source.has(t)) ||
    /(.{4,})\1\1/i.test(clean)
  )
    return "";
  if ((clean.match(/\d[\d,.]*\d|\d/g) || []).some((n) => !context.includes(n)))
    return "";
  return clean;
}

// Keep labels attached to their values when a retrieved passage is a table.
export function focus(chunk, query) {
  const lines = chunk.lines || [];
  const fields = lines.filter((line) => /^[^:]{1,60}:\s+\S/.test(line));
  if (fields.length < 2) return chunk.text;
  const keys = terms(query);
  const labels = fields.map((line) => terms(line.split(":")[0]));
  const specific = keys.filter(
    (k) => !labels.every((label) => label.includes(k)),
  );
  const selected = fields.filter((_, i) =>
    labels[i].some((k) => specific.includes(k)),
  );
  return selected.length === 1 ? selected[0] : chunk.text;
}

export function followUp(question, previous, scope) {
  if (!previous || previous.scope !== scope || !previous.matches?.length)
    return question;
  const q = question.trim();
  if (
    !/^(what about|how about|and |what if|when does it|where is it|is it|can i do that|what are (its|their)|how (do|can) i (apply|register)\??$)/i.test(
      q,
    )
  )
    return q;
  const topic = terms(previous.question).slice(0, 6).join(" ");
  return q + " (" + topic + ")";
}
