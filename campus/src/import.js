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
