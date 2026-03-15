import * as pdfjs from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { passages } from "./search.js";
pdfjs.GlobalWorkerOptions.workerSrc = worker;
const runtime = new URL("./runtime/", document.baseURI).href;
function open(bytes) {
  return pdfjs.getDocument({
    data: new Uint8Array(bytes.slice(0)),
    isEvalSupported: false,
    standardFontDataUrl: runtime + "standard_fonts/",
    cMapUrl: runtime + "cmaps/",
    cMapPacked: true,
    wasmUrl: runtime + "wasm/",
    maxImageSize: 16000000,
  }).promise;
}
export async function parse(bytes, example = false, ocr) {
  const pdf = await open(bytes);
  try {
    if (pdf.numPages > 120)
      throw Error("Choose a shorter PDF (120 pages maximum).");
    const chunks = [];
    let scans = 0;
    for (let i = 1; i <= pdf.numPages; i++) {
      const pg = await pdf.getPage(i);
      const { items } = await pg.getTextContent();
      const rows = [];
      for (const item of items) {
        if (!item.str?.trim()) continue;
        const [, , , , x, y] = item.transform;
        const last = rows.at(-1);
        if (last && Math.abs(last.box[1] - y) < 2 && x >= last.box[0]) {
          last.text += " " + item.str.trim();
          last.box[2] = Math.max(last.box[2], x + item.width - last.box[0]);
        } else
          rows.push({
            text: item.str.trim(),
            box: [x, y, item.width, Math.abs(item.height) || 12],
          });
      }
      if (!rows.length && ocr) {
        if (++scans > 12)
          throw Error("Split this file into at most 12 scanned pages.");
        rows.push(...(await ocr.page(pg, i)));
      }
      chunks.push(...passages(rows, i, example));
      pg.cleanup();
      if (chunks.length > 700)
        throw Error(
          "This document has too much text. Split it into smaller PDFs.",
        );
    }
    if (!chunks.length) throw Error("No readable text found.");
    return { pages: pdf.numPages, chunks };
  } finally {
    await pdf.destroy();
  }
}
export async function paint(canvas, doc, page, match) {
  const pdf = await open(doc.bytes);
  try {
    const pg = await pdf.getPage(page);
    const viewport = pg.getViewport({
      scale: 1200 / pg.getViewport({ scale: 1 }).width,
    });
    if (viewport.height > 8000) throw Error("Page is too tall for preview.");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext("2d");
    await pg.render({ canvasContext: ctx, viewport }).promise;
    if (match?.page === page) {
      ctx.globalCompositeOperation = "multiply";
      ctx.fillStyle = "rgba(255,217,61,.55)";
      for (const [x, y, w, h] of match.boxes) {
        const [left, bottom, right, top] = viewport.convertToViewportRectangle([
          x - 2,
          y - h * 0.22,
          x + w + 2,
          y + h,
        ]);
        canvas.dataset.focus ??= String(Math.min(top, bottom) / canvas.height);
        ctx.fillRect(left, top, right - left, bottom - top);
      }
    }
  } finally {
    await pdf.destroy();
  }
}
