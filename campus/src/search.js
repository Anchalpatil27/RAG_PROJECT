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

