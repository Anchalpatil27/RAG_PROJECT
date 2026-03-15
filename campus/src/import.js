import { unzipSync } from "fflate";
import { passages } from "./search.js";
import { parse } from "./pdf.js";
export function scanner(progress) {
  let worker;
  const path = new URL("./runtime/ocr/", document.baseURI).href;
  return {
    async read(canvas, viewport) {
      const { createWorker } = await import("tesseract.js");
      worker ??= await createWorker("eng", 1, {
        workerPath: path + "worker.min.js",
        corePath: path + "tesseract-core-lstm.wasm.js",
        langPath: path.slice(0, -1),
        workerBlobURL: false,
        cacheMethod: "none",
      });
      const { data } = await worker.recognize(
        canvas,
        {},
        { text: true, blocks: true },
      );
      const rows = [];
      for (const block of data.blocks || [])
        for (const p of block.paragraphs)
          for (const line of p.lines) {
            const { x0, y0, x1, y1 } = line.bbox;
            const [a, b] = viewport
              ? viewport.convertToPdfPoint(x0, y1)
              : [x0, -y1];
            const [x, y] = viewport
              ? viewport.convertToPdfPoint(x1, y0)
              : [x1, -y0];
            rows.push({
              text: line.text.trim(),
              box: [
                Math.min(a, x),
                Math.min(b, y),
                Math.abs(x - a),
                Math.abs(y - b),
              ],
            });
          }
      return rows;
    },
    async page(pg, i) {
      progress("Reading scanned page " + i + " with English OCR…");
      const { width, height } = pg.getViewport({ scale: 1 });
      const viewport = pg.getViewport({
        scale: 1800 / Math.max(width, height),
      });
      const canvas = document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await pg.render({ canvasContext: canvas.getContext("2d"), viewport })
        .promise;
      return this.read(canvas, viewport);
    },
    close: () => worker?.terminate(),
  };
}
function office(bytes, slides) {
  let total = 0;
  const items = unzipSync(new Uint8Array(bytes), {
    filter: (f) => {
      if (
        !(slides
          ? /^ppt\/slides\/slide\d+\.xml$/.test(f.name)
          : f.name === "word/document.xml")
      )
        return false;
      if ((total += f.originalSize) > 8000000)
        throw Error("Office document is too large.");
      return true;
    },
  });
  return Object.keys(items)
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
    .map((k) => {
      const xml = new TextDecoder().decode(items[k]);
      if (/<!DOCTYPE/i.test(xml)) throw Error("Unsupported XML.");
      const dom = new DOMParser().parseFromString(xml, "application/xml");
      return [...dom.getElementsByTagNameNS("*", "p")]
        .map((p) =>
          [...p.getElementsByTagNameNS("*", "t")]
            .map((t) => t.textContent)
            .join(""),
        )
        .join("\n");
    });
}
export async function readFile(file, bytes, progress) {
  const type = file.name.split(".").pop().toLowerCase();
  const ocr = scanner(progress);
  try {
    if (type === "pdf") return await parse(bytes, false, ocr);
    let pages;
    if (["jpg", "jpeg", "png", "webp"].includes(type)) {
      progress("Reading image with English OCR…");
      const bitmap = await createImageBitmap(file);
      try {
        if (bitmap.width * bitmap.height > 16000000)
          throw Error("Choose an image under 16 megapixels.");
        const canvas = document.createElement("canvas");
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        canvas.getContext("2d").drawImage(bitmap, 0, 0);
        pages = [(await ocr.read(canvas)).map((r) => r.text).join("\n")];
      } finally {
        bitmap.close();
      }
    } else if (["docx", "pptx"].includes(type))
      pages = office(bytes, type === "pptx");
    else if (["md", "txt"].includes(type))
      pages = [new TextDecoder().decode(bytes)];
    else throw Error("Choose a supported document or image.");
    if (pages.reduce((n, p) => n + p.length, 0) > 288000)
      throw Error("Split this document into shorter files.");
    if (type !== "pptx")
      pages =
        pages.join("\n").match(/[\s\S]{1,2400}(?:\s|$)|[\s\S]{1,2400}/g) || [];
    if (pages.length > 120)
      throw Error("Split this document into shorter files.");
    const chunks = pages.flatMap((p, i) =>
      passages(
        p
          .split(/\n/)
          .map((s) => s.trim())
          .filter(Boolean)
          .map((text, j) => ({ text, box: [0, -40 * j, 1, 12] })),
        i + 1,
      ),
    );
    if (!chunks.length) throw Error("No readable text found.");
    return { pages: pages.length, chunks, type };
  } finally {
    await ocr.close();
  }
}
