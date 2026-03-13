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
        
        '</div><div id="report"></div>',
    );
    $("#eval").onclick = () => lab(false);

    const report = $("#report");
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
  lab(false);
}
