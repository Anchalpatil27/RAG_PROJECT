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
export async function parse(bytes, example = false) {
  const pdf = await open(bytes);
  try {
    if (pdf.numPages > 120)
      throw Error("Choose a shorter PDF (120 pages maximum).");
    const chunks = [];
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
      chunks.push(...passages(rows, i, example));
      pg.cleanup();
      if (chunks.length > 700)
        throw Error(
          "This document has too much text. Split it into smaller PDFs.",
        );
    }
    if (!chunks.length)
      throw Error("No selectable text found. Scanned PDFs need OCR first.");
    return { pages: pdf.numPages, chunks };
  } finally {
    await pdf.destroy();
  }
}
