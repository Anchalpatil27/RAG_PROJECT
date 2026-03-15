import { readFile } from "./import.js";
import { workspace } from "./workspace.js";
import { offline, register } from "./offline.js";
import "./style.css";
import { openDB } from "idb";
import {
  createElement,
  Network,
  ChartNoAxesCombined,
  Layers,
  Plus,
  BookOpen,
  MessagesSquare,
  FileText,
  CloudUpload,
  Settings2,
  ArrowUp,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  X,
  Paperclip,
  ShieldCheck,
  PanelLeft,
  History,
  Trash2,
  Landmark,
  GraduationCap,
  Wallet,
  Library,
  Copy,
  Search,
  FileUp,
  StopCircle,
  Info,
  Sparkles,
  Sun,
  Moon,
  MessageSquare,
} from "lucide";
import { parse, paint } from "./pdf.js";
import { rank, focus, followUp } from "./search.js";
const icons = {
  Network,
  ChartNoAxesCombined,
  Layers,
  Plus,
  BookOpen,
  MessagesSquare,
  FileText,
  CloudUpload,
  Settings2,
  ArrowUp,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  X,
  Paperclip,
  ShieldCheck,
  PanelLeft,
  History,
  Trash2,
  Landmark,
  GraduationCap,
  Wallet,
  Library,
  Copy,
  Search,
  FileUp,
  StopCircle,
  Info,
  Sparkles,
  Sun,
  Moon,
  MessageSquare,
};
const icon = (name, size = 18) =>
  createElement(icons[name], {
    width: size,
    height: size,
    "stroke-width": 1.8,
    "aria-hidden": true,
  }).outerHTML;
const $ = (s) => document.querySelector(s);
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const id = () => crypto.randomUUID();
const base = new URL(".", document.baseURI).href;
const examples = [
  ["handbook", "College Handbook"],
  ["academic-guide", "Academic Guide"],
  ["student-services", "Student Services"],
];
const presets = [
  [
    "GraduationCap",
    "Academics",
    "What is the minimum attendance required for exams?",
    "What is the attendance requirement?",
  ],
  [
    "Wallet",
    "Fees",
    "How much is the hostel fee?",
    "How much is the hostel fee?",
  ],
  [
    "BookOpen",
    "Library",
    "What are the library opening hours?",
    "When is the library open?",
  ],
  [
    "Landmark",
    "Financial aid",
    "How do I apply for a scholarship?",
    "How do I apply for a scholarship?",
  ],
];
let storage,
  docs = [],
  chats = [],
  active = null,
  scope = "all",
  view = "home",
  worker,
  job,
  timeout,
  flash,
  uploading = false,
  ready = false;
let ai = true;
const fileButton = (action, label, name, style = "") =>
  `<button class="square ${style}" data-act="${action}" title="${label}" aria-label="${label}">${icon(name)}</button>`;
const newButton = `<button class="primary new" data-act="new">${icon("Plus", 20)} New chat</button>`;
const sidebar = `<aside><div class="brand"><button class="wordmark" data-act="new"><img src="./logo.svg" alt="">Campus<span>IQ</span></button>${fileButton("panel", "Close sidebar", "PanelLeft", "closePanel")}</div>
${newButton}
<nav><button data-act="library">${icon("Library", 19)} Document library <span class="count" id="docCount">0</span></button>
<button data-act="history">${icon("History", 19)} Chat history</button><button data-act="study">${icon("Layers")} Study Studio</button>
<button data-act="graph">${icon("Network")} Knowledge Graph</button>
<button data-act="lab">${icon("ChartNoAxesCombined")} RAG Lab</button></nav>
<div class="scroll"><section><div class="overline">Documents</div><div id="sources"></div>
<button class="upload" data-act="upload">${icon("CloudUpload", 19)} Upload files</button></section>
<section id="recent"></section></div>
<div class="asideEnd"><button data-act="settings">${icon("Settings2")} Settings</button>
<button data-act="about">${icon("Info")} About CampusIQ</button></div></aside>`;
const composer = `<form id="composer"><textarea rows="2" id="ask" autocomplete="off" placeholder="Ask a question about your documents..." maxlength="650" aria-label="Ask a question"></textarea>
<div class="formControls"><div class="inline">${fileButton("upload", "Attach files", "Paperclip")}
<span class="divider"></span><label class="scope">${icon("BookOpen", 17)}<span id="scopeText">All documents</span>${icon("ChevronDown", 14)}<select id="scope" aria-label="Search in"></select></label></div>
<button class="send" type="submit" aria-label="Send question">${icon("ArrowUp", 22)}</button></div></form>`;
$("#app").innerHTML =
  `${sidebar}<button id="shade" aria-label="Dismiss sidebar" data-act="panel"></button>
<main><header><div class="inline">${fileButton("panel", "Toggle sidebar", "PanelLeft", "openPanel")}<div id="pageTitle"></div></div>
<div class="inline">${fileButton("theme", "Switch theme", "Moon")}<span class="divider"></span><button id="privacy" data-act="about">${icon("ShieldCheck", 17)}<span>Private workspace</span></button></div></header>
<div id="stage"><div id="feed"></div><div id="entry">${composer}<div id="suggestions"></div></div>
<footer>CampusIQ can make mistakes. Check the cited pages for important details.</footer></div>
</main><input hidden id="files" type="file" accept=".pdf,.docx,.pptx,.md,.txt,.jpg,.jpeg,.png,.webp" multiple>
<dialog id="modal"></dialog><div role="status" id="notice" hidden></div>`;
const modal = $("#modal");
document.querySelector("#composer [data-act=upload]").type = "button";
function notify(text) {
  clearTimeout(flash);
  $("#notice").textContent = text;
  $("#notice").hidden = false;
  flash = setTimeout(() => ($("#notice").hidden = true), 4800);
}
function closeMobile() {
  document.body.classList.remove("menu");
}
function chat() {
  return chats.find((c) => c.id === active);
}
const getDoc = (key) => docs.find((d) => d.id === key);
function docBtn(doc, full = false) {
  return `<div class="doc"><button data-open="${doc.id}"><span class="pdf">${icon("FileText", 18)}</span><span class="docName"><b>${esc(doc.name)}</b><small>${doc.pages} page${doc.pages === 1 ? "" : "s"} · ${doc.sample ? "Sample" : "Uploaded"}</small></span></button>
 ${full ? (doc.sample ? fileButton("preview:" + doc.id, "Open document", "ChevronRight") : fileButton("delete:" + doc.id, "Remove document", "Trash2")) : ""}</div>`;
}
function sidebarRefresh() {
  $("#docCount").textContent = docs.length;
  $("#sources").innerHTML = ready
    ? docs.map((d) => docBtn(d)).join("")
    : "<p>Opening samples…</p>";
  $("#recent").innerHTML = chats.length
    ? `<div class="overline">Recent chats</div>${chats
        .slice(0, 5)
        .map((c) => chatBtn(c))
        .join("")}`
    : "";
  if (!getDoc(scope)) scope = "all";
  $("#scope").innerHTML =
    '<option value="all">All documents</option>' +
    docs.map((d) => `<option value="${d.id}">${esc(d.name)}</option>`).join("");
  $("#scope").value = scope;
  $("#scopeText").textContent = getDoc(scope)?.name || "All documents";
}
function chatBtn(c, full = false) {
  return `<div class="chatRow ${active === c.id ? "selected" : ""}"><button data-chat="${c.id}">${icon("MessageSquare", 16)}<span>${esc(c.messages[0].question)}</span></button>${full ? fileButton("remove:" + c.id, "Delete conversation", "Trash2") : ""}</div>`;
}
function suggestions() {
  const choices =
    scope === "all" || !getDoc(scope)
      ? presets
      : Array.from(getDoc(scope)?.chunks || [])
          .slice(0, 4)
          .map((chunk, i) => {
            const excerpt = chunk.text.slice(0, 75);
            const topic = excerpt
              .split(/[.:?!]/)[0]
              .split(" ")
              .slice(0, 7)
              .join(" ");
            const question =
              chunk.lines[0].length <= 46
                ? "What does the document say about " +
                  chunk.lines[0].replace(/[:.?]+$/, "") +
                  "?"
                : "Find this passage: " + topic;
            return ["BookOpen", "Page " + chunk.page, question, question];
          });
  $("#suggestions").innerHTML = choices.length
    ? `<div class="suggestHeading">${icon("Sparkles", 16)} Suggested questions</div><div class="cards">${choices.map(([sym, label, q, title], i) => `<button class="suggest c${i}" data-question="${esc(q)}"><span class="symbol">${icon(sym, 19)}</span><span>${esc(title)}</span>${icon("ArrowUpRight", 16)}</button>`).join("")}</div>`
    : "";
}
function sourceCard(s, i, m) {
  return `<button class="cite" data-match="${m}:${i}"><span class="inline"><b class="ref">${i + 1}</b><b>${esc(getDoc(s.doc)?.name || "Document")}</b><span>p. ${s.page}</span></span><span class="relevance">${Math.round(100 * s.score)}% match ${icon("ArrowUpRight", 15)}</span><span class="snippet">${esc(s.text)}</span></button>`;
}
function messages() {
  const c = chat();
  if (!c) return;
  $("#feed").innerHTML =
    '<div class="thread">' +
    c.messages
      .map(
        (m, i) => `
 <div class="question">${esc(m.question)}</div>
 <article><div class="answerHead"><img src="./logo.svg" alt=""> CampusIQ <small>${esc(m.label || "")}</small>
 ${m.answer ? fileButton("copy:" + i, "Copy answer", "Copy") : ""}</div>
 ${m.parts?.length ? `<div class="answer">${m.parts.map((p, n) => `<div>${esc(p.text)} <button class="ref" data-match="${i}:${n}">${n + 1}</button></div>`).join("")}<strong>${esc(m.derived || "")}</strong>${m.trace.unmatched.map((q) => "<p>No matching passage for “" + esc(q) + "”.</p>").join("")}</div>` : m.answer ? `<div class="answer">${esc(m.answer)} ${m.matches?.length ? `<button class="ref" data-match="${i}:0" title="Open source page">1</button>` : ""}</div>` : ""}
 ${m.pending ? `<p class="pending" aria-live="polite"><i></i><span>${esc(m.status)}</span></p>` : ""}
 ${m.matches?.length ? `<div class="evidence"><div class="overline">Source passages · ${esc(m.method)}</div>${m.matches.map((s, n) => sourceCard(s, n, i)).join("")}</div>` : ""}${m.trace ? `<button class="inspect" data-act="trace:${i}">${icon("ChartNoAxesCombined", 16)} Inspect pipeline · ${Math.round(m.trace.total)} ms</button>` : ""}</article>`,
      )
      .join("") +
    "</div>";
}
function scrollLast() {
  requestAnimationFrame(() => {
    const q = $("#feed .question:last-of-type");
    if (q)
      $("#feed").scrollTop +=
        q.getBoundingClientRect().top -
        $("#feed").getBoundingClientRect().top -
        24;
  });
}
function render() {
  const c = chat();
  view = c ? "chat" : "home";
  $("#stage").className = view;
  $("#pageTitle").innerHTML = c
    ? '<span class="truncate">' + esc(c.messages[0].question) + "</span>"
    : '<span class="headerTitle">AI assistant</span>';
  if (c) {
    messages();
    $("#suggestions").replaceChildren();
  } else {
    $("#feed").innerHTML =
      `<div class="hero"><img src="./campus.svg" alt=""><h1>Ask Campus<span>IQ</span></h1><p>Get answers from your campus documents, with sources you can check.</p></div>`;
    suggestions();
  }
  sidebarRefresh();
  $(".send").innerHTML = job ? icon("StopCircle", 22) : icon("ArrowUp", 23);
  $(".send").setAttribute("aria-label", job ? "Stop answer" : "Send question");
  $("#ask").placeholder = c
    ? "Ask another question…"
    : "Ask about attendance, fees, scholarships…";
  $("#ask").disabled = !!job;
  $("#scope").disabled = !!job;
  $("#stage").scrollTop = 0;
  if (c) scrollLast();
}
function popup(title, content, css = "") {
  modal.className = css;
  modal.innerHTML = `<div class="modalTitle"><h2>${esc(title)}</h2>${fileButton("close", "Close", "X")}</div><div class="modalBody">${content}</div>`;
  if (!modal.open) modal.showModal();
}
function library() {
  popup(
    "Document library",
    `<p>Open a file to preview it or ask a question. Sample documents contain illustrative policies.</p><div class="libraryList">${docs.map((d) => docBtn(d, true)).join("")}</div>
 <button class="upload drop" data-act="upload">${icon("FileUp", 21)} Upload or drop files here</button><p class="fine">PDF, DOCX, PPTX, TXT, Markdown, PNG, JPG or WebP · 15 MB per file · 120 pages including up to 12 scanned pages. English OCR. Files stay in this browser.</p>`,
  );
}
function historyView() {
  popup(
    "Chat history",
    chats.length
      ? `<label class="search">${icon("Search")}<input id="filter" aria-label="Search chats" placeholder="Search conversations"></label><div id="results"></div>`
      : "<p>No chats yet. Ask a question to start your first conversation.</p>",
  );
  if (chats.length) {
    const search = () => {
      const val = $("#filter").value.trim().toLowerCase();
      $("#results").innerHTML =
        chats
          .filter((c) =>
            c.messages.some((m) => m.question.toLowerCase().includes(val)),
          )
          .map((c) => chatBtn(c, true))
          .join("") || "<p>No matches.</p>";
    };
    $("#filter").oninput = search;
    search();
  }
}
function settings() {
  popup(
    "Settings",
    `<h3>Answer mode</h3><label class="option"><input type="checkbox" id="useAi" ${ai ? "checked" : ""}> Generate a short answer with FLAN-T5</label>
 <p>Turn this off to show the closest passage directly. Semantic search uses MiniLM with keyword matching. The first AI question can download about 140 MB of browser models and runtime files.</p>
 <h3>Local data</h3><p>${storage ? "Uploads and conversations are stored in this browser until you remove them." : "Browser storage unavailable. This session is temporary."}</p>
 <button class="quiet" data-act="clear">Clear chat history</button>`,
  );
  offline($(".modalBody"));
  $("#useAi").onchange = async (e) => {
    ai = e.target.checked;
    await save("ai", ai);
  };
}
function about() {
  popup(
    "About CampusIQ",
    `<p>CampusIQ 2.0 combines BM25 and semantic search to find evidence across documents. Open a citation to check the highlighted text on the original page.</p>
 <h3>Private by design</h3><p>Files, questions, and generated answers stay on this device. Model files load from this site. Anyone using this browser profile can see saved chats. Remove private files on shared devices.</p>
 <h3>What does a match mean?</h3><p>A match score combines semantic similarity and keyword overlap. Ranks are fused separately. Match scores do not measure accuracy. If the model is unavailable, CampusIQ can still search for keywords and quote source text.</p>
 <p>Use the three sample PDFs for a demo. They are fictional and do not represent official college policies. Scans, tables and complex layouts may not extract accurately.</p>
 <a class="external" href="https://github.com/Anchalpatil27/RAG_PROJECT" target="_blank" rel="noopener">Project on GitHub ↗</a> · <a class="external" href="./NOTICE.txt" target="_blank" rel="noopener">Model and software credits ↗</a>`,
  );
}
let previewId = 0;
async function preview(doc, page = 1, match = null) {
  if (!doc) return notify("This source is no longer in your library.");
  const current = ++previewId;
  popup(
    doc.name,
    `<div class="pdfbar"><button class="square" id="back" aria-label="Previous page" ${page === 1 ? "disabled" : ""}>${icon("ChevronLeft")}</button> Page ${page} of ${doc.pages} <button class="square" id="next" aria-label="Next page" ${page === doc.pages ? "disabled" : ""}>${icon("ChevronRight")}</button>
 <button class="quiet" id="choose">${icon("MessagesSquare", 16)} Ask this file</button></div>
 <div class="paper"><canvas aria-label="PDF page ${page}"></canvas></div>
 ${match ? `<button id="excerpt" class="quote">Matched passage · p. ${match.page}<br>${esc(match.text)}</button>` : ""}`,
    "preview",
  );
  $("#back").onclick = () => preview(doc, page - 1, match);
  $("#next").onclick = () => preview(doc, page + 1, match);
  if (match) $("#excerpt").onclick = () => preview(doc, match.page, match);
  $("#choose").onclick = () => {
    modal.close();
    if (job)
      return notify("Finish or stop the answer before changing documents.");
    scope = doc.id;
    sidebarRefresh();
    if (!active) suggestions();
    $("#ask").focus();
  };
  try {
    if (doc.type) {
      $(".paper").innerHTML =
        '<div class="reading">' +
        doc.chunks
          .filter((c) => c.page === page)
          .map(
            (c) =>
              '<p class="' +
              (match?.page === page && c.text === match.text ? "marked" : "") +
              '">' +
              esc(c.text) +
              "</p>",
          )
          .join("") +
        "</div>";
      $(".marked")?.scrollIntoView({ block: "center" });
      return;
    }
    const canvas = $("canvas");
    await paint(canvas, doc, page, match);
    if (match?.page === page && current === previewId && $(".paper")) {
      $(".paper").scrollTop =
        Number(canvas.dataset.focus) * canvas.clientHeight - 60;
    }
  } catch {
    if (current === previewId && $(".paper"))
      $(".paper").textContent = "This page could not be rendered.";
  }
}
async function save(key, value) {
  if (!storage) return;
  try {
    await storage.put("local", value, key);
  } catch {
    notify("Storage is full. The latest changes may only last for this tab.");
  }
}
async function init() {
  try {
    storage = await openDB("campus-iq", 1, {
      upgrade(db) {
        db.createObjectStore("local");
      },
    });
    chats = (await storage.get("local", "chats")) || [];
    ai = (await storage.get("local", "ai")) ?? true;
  } catch {
    storage = null;
  }
  const uploads = (await storage?.get("local", "docs")) || [];
  const samples = await Promise.allSettled(
    examples.map(async ([key, name]) => {
      const res = await fetch("./examples/" + key + ".pdf");
      if (!res.ok) throw Error("Could not open " + name);
      const bytes = await res.arrayBuffer();
      return {
        id: key,
        name,
        sample: true,
        bytes,
        ...(await parse(bytes, true)),
      };
    }),
  );
  docs = [
    ...samples.filter((a) => a.status === "fulfilled").map((a) => a.value),
    ...uploads,
  ];
  if (samples.some((s) => s.status === "rejected"))
    notify("Some sample PDFs could not load. Reload or add your own.");
  register();
  ready = true;
  sidebarRefresh();
}
function stopModel() {
  worker?.terminate();
  worker = null;
  clearTimeout(timeout);
}
function finish(answer = "", cancelled = false) {
  if (!job) return;
  clearTimeout(timeout);
  const m = job;
  job = null;
  m.pending = false;
  m.label = cancelled
    ? "Stopped"
    : answer
      ? "Generated · FLAN-T5"
      : m.matches?.length
        ? "Source excerpt"
        : "";
  m.answer = cancelled
    ? "Answer stopped."
    : answer ||
      (m.matches?.length
        ? focus(m.matches[0], m.question)
        : "I couldn’t find a relevant passage. Try a different question or add a document that covers this topic.");
  if (m.parts?.length) {
    m.answer = [
      ...m.parts.map((p) => p.text),
      m.derived,
      ...m.trace.unmatched.map((q) => "No matching passage for “" + q + "”."),
    ]
      .filter(Boolean)
      .join("\n");
    if (m.parts.length > 1)
      m.label = m.trace.accepted ? "FLAN-T5 + sources" : "Source comparison";
  }
  render();
  save("chats", chats);
}
function ask(question) {
  if (!ready || uploading)
    return notify("Wait for the library to finish opening.");
  if (job) return;
  if (!question.trim()) {
    $("#ask").focus();
    return;
  }
  const chunks = docs
    .filter((d) => scope === "all" || scope === d.id)
    .flatMap((d) => d.chunks.map((c) => ({ ...c, doc: d.id })));
  if (!chunks.length) return notify("Upload a file to begin.");
  const c = chat() || { id: id(), messages: [] };
  chats = [c, ...chats.filter((v) => v !== c)];
  active = c.id;
  c.scope = scope;
  const query = followUp(question, c.messages.at(-1), scope);
  job = {
    scope,
    question: question.trim(),
    status: "Preparing local search…",
    pending: true,
  };
  c.messages.push(job);
  $("#ask").value = "";
  $("#ask").style.height = "";
  render();
  const current = job;
  const fallback = () => {
    if (job !== current) return;
    stopModel();
    if (!job.matches) {
      job.matches = rank(chunks, query);
      job.method = "Keyword fallback";
    }
    finish();
  };
  timeout = setTimeout(fallback, 90000);
  try {
    worker ??= new Worker(new URL("./model.worker.js", import.meta.url), {
      type: "module",
    });
    worker.onerror = fallback;
    worker.onmessage = ({ data }) => {
      if (job !== current) return;
      if (data.matches) {
        job.matches = data.matches;
        job.method = data.method;
        messages();
      }
      if (data.message) {
        job.status = data.message;
        $(".pending span").textContent = data.message;
      }
      if (data.error) return fallback();
      if (data.done) {
        Object.assign(job, {
          trace: data.trace,
          parts: data.parts,
          derived: data.derived,
        });
        finish(data.answer);
      }
    };
    worker.postMessage({ base, chunks, query, generate: ai });
  } catch {
    fallback();
  }
}
async function upload(files) {
  if (job || uploading || !ready)
    return notify("Wait for the current task to finish.");
  if (!files.length) return;
  modal.close();
  uploading = true;
  const errors = [];
  let count = 0;
  for (const file of files) {
    try {
      if (!file.size || file.size > 15 * 1024 ** 2)
        throw Error("Select a non-empty file under 15 MB.");
      if (docs.length >= 15)
        throw Error("Remove an uploaded file to make space.");
      notify("Reading " + file.name + "…");
      const bytes = await file.arrayBuffer();
      const hash = Array.from(
        new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
        (x) => x.toString(16).padStart(2, "0"),
      ).join("");
      if (docs.some((d) => d.id === hash))
        throw Error("Already in the library.");
      const data = await readFile(file, bytes, notify);
      if (data.chunks.length > 700)
        throw Error("Split this document into smaller files.");
      if (
        docs.reduce((n, d) => n + d.chunks.length, 0) + data.chunks.length >
        1200
      )
        throw Error("Too many passages. Remove another file first.");
      docs.push({
        id: hash,
        name: file.name.replace(/\.[^.]+$/, ""),
        bytes,
        ...data,
      });
      count++;
    } catch (e) {
      errors.push(
        file.name +
          " — " +
          (e.name === "PasswordException"
            ? "Unlock this PDF first."
            : e.message),
      );
    }
  }
  uploading = false;
  await save(
    "docs",
    docs.filter((d) => !d.sample),
  );
  scope = "all";
  sidebarRefresh();
  if (!active) suggestions();
  if (count === 1 && files.length === 1) {
    scope = docs.at(-1).id;
    sidebarRefresh();
    if (!active) suggestions();
  }
  if (errors.length)
    popup(
      "Upload report",
      "<p>" +
        count +
        " added.</p>" +
        errors.map((s) => "<p>" + esc(s) + "</p>").join(""),
    );
  else {
    modal.close();
    $("#ask").focus();
  }
  notify(count + " file" + (count === 1 ? "" : "s") + " added");
}
function confirmation(title, body, action) {
  popup(
    title,
    `<p>${esc(body)}</p><div class="buttons"><button class="quiet" data-act="close">Cancel</button><button id="confirm" class="primary">Confirm</button></div>`,
  );
  $("#confirm").onclick = async () => {
    modal.close();
    await action();
    if (!chat()) active = null;
    await save("chats", chats);
    render();
  };
}
function theme(dark) {
  document.documentElement.classList.toggle("dark", dark);
  $("[data-act=theme]").innerHTML = icon(dark ? "Sun" : "Moon");
}
$("#composer").onsubmit = (e) => {
  e.preventDefault();
  if (job) {
    stopModel();
    finish("", true);
  } else ask($("#ask").value);
};
$("#ask").onkeydown = (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    $("#composer").requestSubmit();
  }
};
$("#ask").oninput = (e) => {
  e.target.style.height = "auto";
  e.target.style.height = Math.min(e.target.scrollHeight, 148) + "px";
};
$("#scope").onchange = (e) => {
  scope = e.target.value;
  sidebarRefresh();
  if (!active) suggestions();
};
$("#files").onchange = (e) => {
  const files = [...e.target.files];
  e.target.value = "";
  upload(files);
};
document.addEventListener("dragover", (e) => e.preventDefault());
document.addEventListener("drop", (e) => {
  e.preventDefault();
  upload([...e.dataTransfer.files]);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeMobile();
});
document.addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const { open, match, question, act, chat: chatId } = b.dataset;
  if (act === "panel") {
    document.body.classList.toggle(
      matchMedia("(max-width:800px)").matches ? "menu" : "collapsed",
    );
    return;
  }
  closeMobile();
  if (match) {
    const [m, n] = match.split(":");
    const s = chat().messages[m].matches[n];
    return preview(getDoc(s.doc), s.page, s);
  }
  if (open) return preview(getDoc(open));
  if (question) return ask(question);
  if (act === "close") return modal.close();
  if (act === "theme") {
    theme(!document.documentElement.classList.contains("dark"));
    return;
  }
  if (act === "about") return about();
  if (act === "upload") return $("#files").click();
  if (act === "library" && !uploading) return library();
  if (act?.startsWith("copy:")) {
    try {
      await navigator.clipboard.writeText(
        chat().messages[act.split(":")[1]].answer,
      );
      notify("Answer copied");
    } catch {
      notify("Select the answer to copy it manually.");
    }
    return;
  }
  if (!act && !chatId) return;
  if (job || uploading || !ready)
    return notify("Wait for the current task or stop the answer first.");
  if (chatId || act === "new") {
    modal.close();
    active = chatId || null;
    scope = chat()?.scope || "all";
    $("#ask").value = "";
    $("#ask").style.height = "";
    render();
    $("#ask").focus();
    return;
  }
  const [cmd, k] = act.split(":");
  if (["study", "lab", "graph", "trace"].includes(cmd)) {
    stopModel();
    return workspace({
      cmd,
      trace: chat()?.messages[k]?.trace || chat()?.messages.at(-1)?.trace,
      docs,
      scope,
      base,
      ai,
      modal,
      popup,
      esc,
      preview,
      tryQuery: (q) => {
        modal.close();
        scope = "all";
        active = null;
        ask(q);
      },
    });
  }
  if (cmd === "preview") return preview(getDoc(k));
  if (act === "history") return historyView();
  if (act === "settings") return settings();
  if (act === "clear")
    confirmation(
      "Clear chat history?",
      "This deletes all saved conversations from this browser.",
      () => {
        chats = [];
      },
    );
  if (cmd === "remove")
    confirmation(
      "Delete conversation?",
      "This removes the selected chat from this browser.",
      () => {
        chats = chats.filter((c) => c.id !== k);
      },
    );
  if (cmd === "delete" && !uploading)
    confirmation(
      "Remove document?",
      "This also removes chats containing citations to this document.",
      async () => {
        stopModel();
        docs = docs.filter((d) => d.id !== k);
        chats = chats.filter(
          (c) =>
            !c.messages.some(
              (m) =>
                m.matches?.some((s) => s.doc === k) ||
                m.trace?.facets.some((f) =>
                  f.candidates.some((x) => x.doc === k),
                ),
            ),
        );
        if (scope === k) {
          scope = "all";
          $("#ask").value = "";
        }
        await save(
          "docs",
          docs.filter((d) => !d.sample),
        );
      },
    );
});
render();
init().catch(() =>
  notify("Could not initialize the library. Please reload the page."),
);
