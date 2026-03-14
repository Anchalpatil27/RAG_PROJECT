import { metrics, benchmark } from "./benchmark.js";
let results;
const $ = (s) => document.querySelector(s);
const button = (id, text, active = false) =>
  '<button id="' +
  id +
  '" class="' +
  (active ? "primary" : "quiet") +
  '">' +
  text +
  "</button>";
const percent = (n) => (100 * n).toFixed(1) + "%";
export function workspace({
  cmd,
  docs,
  scope,
  modal,
  popup,
  esc,
  preview,
  base,
  ai,
  trace,
  tryQuery,
}) {
  const chunks = docs.flatMap((d) =>
    d.chunks.map((c) => ({ ...c, doc: d.id })),
  );
  const doc = (id) => docs.find((d) => d.id === id);
  const label = (c) => esc(doc(c.doc)?.name || "Removed") + " · p. " + c.page;
  const open = (c) => preview(doc(c.doc), c.page, c);
  let worker;
  const show = (title, body) => {
    popup(title, body, "workspace");
    modal.scrollTop = 0;
  };
  function run(mode, list, done) {
    show(
      mode === "study" ? "Study Studio" : "RAG Lab",
      '<p id="progress" role="status">Preparing local models…</p><p>Close to cancel.</p>',
    );
    worker = new Worker(new URL("./model.worker.js", import.meta.url), {
      type: "module",
    });
    const stop = () => {
      worker.terminate();
      modal.removeEventListener("close", stop);
    };
    modal.addEventListener("close", stop);
    const fail = (msg) => {
      stop();
      $("#progress").textContent = msg;
    };
    worker.onerror = () => fail("Could not load the worker. Reload to retry.");
    worker.onmessage = ({ data }) => {
      if (data.error) return fail(data.error);
      if (data.message) $("#progress").textContent = data.message;
      if (data.done) {
        stop();
        done(data);
      }
    };
    worker.postMessage({ mode, chunks: list, base, generate: ai });
  }
  function lab(inspect) {
    show(
      "RAG Lab",
      '<div class="tools">' +
        button("eval", "Evaluation", !inspect) +
        button("pipeline", "Query pipeline", inspect) +
        '</div><div id="report"></div>',
    );
    $("#eval").onclick = () => lab(false);
    $("#pipeline").onclick = () => lab(true);
    const report = $("#report");
    if (inspect) {
      if (!trace) {
        report.innerHTML =
          "<p>Ask a question to see retrieval scores, timings and source checks.</p>" +
          button("example", "Try a two-part question");
        $("#example").onclick = () =>
          tryQuery("How much is the hostel fee and when is the library open?");
        return;
      }
      const stages = Object.entries(trace.times);
      report.innerHTML =
        "<h3>" +
        esc(trace.query) +
        "</h3><p>" +
        trace.size +
        " passages · " +
        trace.dimensions +
        " vector dimensions · " +
        trace.total.toFixed(1) +
        " ms total</p>" +
        stages
          .map(
            ([name, ms], i) =>
              '<button class="stage" id="step' +
              i +
              '">' +
              name +
              '<meter min="0" max="' +
              Math.max(trace.total, 1) +
              '" value="' +
              ms +
              '"></meter>' +
              ms.toFixed(2) +
              " ms</button>",
          )
          .join("") +
        '<div id="ranks"></div>';
      function display(key) {
        const attr =
          key === "BM25" ? "bm25" : key === "Cosine" ? "semantic" : "rrf";
        document
          .querySelectorAll(".stage")
          .forEach((el, i) =>
            el.setAttribute("aria-pressed", key === stages[i][0]),
          );
        $("#ranks").innerHTML =
          "<h3>" +
          key +
          "</h3><p>" +
          {
            "Passage index":
              "Token counts and local passage vectors. Cached vectors are reused.",
            "Query embedding":
              "MiniLM encodes the question and its individual parts.",
            BM25: "Keyword scores account for term rarity and passage length.",
            Cosine: "Dot product of normalized MiniLM embeddings.",
            Fusion:
              "Reciprocal rank fusion with weights 1 for keywords and 1.15 for vectors, k = 10.",
            Generation: "FLAN-T5 drafts answers when enabled and available.",
            "Grounding checks":
              trace.accepted +
              " drafts accepted after source checks. Other matches use excerpts.",
          }[key] +
          "</p>Top fusion candidates ordered by " +
          attr +
          trace.facets
            .map(
              (f) =>
                "<h3>" +
                esc(f.query) +
                "</h3>" +
                [...f.candidates]
                  .sort((a, b) => b[attr] - a[attr])
                  .map(
                    (c) =>
                      '<div class="row"><b>' +
                      label(c) +
                      " · " +
                      c[attr].toFixed(4) +
                      "</b>" +
                      esc(c.excerpt) +
                      "<small>BM25 #" +
                      (c.wordRank || "–") +
                      " · Vector #" +
                      (c.vectorRank || "–") +
                      " · Fusion " +
                      c.rrf.toFixed(4) +
                      "</small></div>",
                  )
                  .join(""),
            )
            .join("");
      }
      stages.forEach(
        ([key], i) => ($("#step" + i).onclick = () => display(key)),
      );
      display("Fusion");
      return;
    }
    report.innerHTML =
      "<p>Test " +
      benchmark.length +
      " labeled questions across three sample PDFs. Each question has one target passage. Scores measure retrieval, not answer accuracy.</p>" +
      button("run", results ? "Run again" : "Run benchmark", true);
    $("#run").onclick = () => {
      const samples = chunks.filter((c) => doc(c.doc).sample);
      if (docs.filter((d) => d.sample).length !== 3)
        return show("RAG Lab", "Reload with all samples available.");
      run("evaluate", samples, ({ rows }) => {
        results = rows;
        lab(false);
      });
    };
    if (!results) return;
    const a = metrics(results),
      b = metrics(results.map((r) => ({ ...r, rank: r.baseline })));
    report.insertAdjacentHTML(
      "beforeend",
      '<h3 id="metrics">Hybrid vs BM25 · ' +
        a.latency.toFixed(1) +
        ' ms per hybrid query</h3><div class="scores"><b>Metric</b><b>Hybrid</b><b>BM25</b>' +
        Object.entries({
          first: "Top 1",
          precision: "Precision@3",
          recall: "Recall@3",
          mrr: "MRR@3",
        })
          .map(
            ([k, title]) =>
              "<span>" +
              title +
              "</span>" +
              [a, b]
                .map((m) => "<strong>" + percent(m[k]) + "</strong>")
                .join(""),
          )
          .join("") +
        '</div><p>Mean time includes query embedding and search after indexing. Precision is capped at 33.3% with one labeled target.</p><label><input type="checkbox" id="miss"> Hybrid misses only</label><div id="cases"></div>',
    );
    const filter = () =>
      ($("#cases").innerHTML =
        results
          .filter((r) => !$("#miss").checked || !r.rank)
          .map(
            (r) =>
              '<details class="row"><summary>' +
              esc(r.query) +
              " · #" +
              (r.rank || "miss") +
              "</summary>Expected " +
              esc(r.heading) +
              " · " +
              label(r) +
              "<br>First result · " +
              esc(r.top) +
              "</details>",
          )
          .join("") || "No misses");
    $("#miss").onchange = filter;
    filter();
  }
  lab(cmd === "trace");
}
