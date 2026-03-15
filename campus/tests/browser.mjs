import { PDFDocument } from "pdf-lib";
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { statSync, createReadStream } from "node:fs";
import { extname, resolve } from "node:path";
import { once } from "node:events";
import assert from "node:assert/strict";
const server = createServer((req, res) => {
  const path = decodeURIComponent(
    new URL(req.url, "http://localhost").pathname,
  );
  const f = resolve("dist", path.slice("/RAG_PROJECT/".length) || "index.html");
  if (
    !path.startsWith("/RAG_PROJECT/") ||
    !f.startsWith(resolve("dist") + "/") ||
    !statSync(f, { throwIfNoEntry: false })?.isFile()
  ) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.writeHead(200, {
    "Content-Type":
      {
        ".html": "text/html",
        ".css": "text/css",
        ".js": "text/javascript",
        ".mjs": "text/javascript",
        ".svg": "image/svg+xml",
        ".wasm": "application/wasm",
        ".json": "application/json",
        ".pdf": "application/pdf",
      }[extname(f)] || "application/octet-stream",
    "Content-Length": statSync(f).size,
  });
  createReadStream(f).pipe(res);
}).listen(0, "127.0.0.1");
await once(server, "listening");
const url = "http://127.0.0.1:" + server.address().port + "/RAG_PROJECT/";
let browser;
try {
  browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 920 },
  });
  const errors = [];
  page.on("pageerror", (err) => {
    errors.push(err);
    console.error(err);
  });
  page.on("console", (m) => {
    if (m.type() !== "debug") console.log(m.text().slice(0, 210));
  });
  page.on("request", (req) => {
    if (
      !req.url().startsWith(url) &&
      !req.url().startsWith("blob:") &&
      !req.url().startsWith("data:")
    )
      errors.push(req.url());
  });
  page.on("response", (res) => {
    if (res.status() >= 400) console.error(res.url(), res.status());
  });
  page.setDefaultTimeout(15000);
  await page.goto(url);
  await page.waitForSelector("#sources .doc");
  await page.evaluate(() => document.fonts.ready);
  const shot = async (name) => {
    if (process.env.SHOTS)
      await page.screenshot({ path: process.env.SHOTS + "/" + name + ".png" });
  };
  await shot("home");
  console.log(
    await page.innerText("#sources"),
    await page.innerText("#notice"),
  );
  assert.equal(await page.locator("#sources .doc").count(), 3);
  await page.setViewportSize({ width: 390, height: 844 });
  await shot("mobile");
  await page.setViewportSize({ width: 1440, height: 920 });
  const ask = async (query) => {
    await page.fill("#ask", query);
    await page.click(".send");
    await page.waitForSelector(".pending", {
      state: "detached",
      timeout: 50000,
    });
    const answer = await page.locator(".answer").last().innerText();
    console.log(
      query,
      answer,
      await page.locator("article:last-child .answerHead").innerText(),
    );
    return answer;
  };
  assert.match(await ask("How much is the hostel fee?"), /50,000/);
  assert.match(await page.innerText(".answerHead"), /FLAN-T5/);
  assert.match(await page.innerText(".evidence"), /Semantic/i);
  await shot("chat");
  await page.click(".cite");
  await page.waitForFunction(
    () => document.querySelector("canvas")?.width > 500,
  );
  await page.waitForTimeout(300);
  await shot("preview");
  await page.keyboard.press("Escape");
  assert.match(
    await ask("What is the minimum attendance required for exams?"),
    /75%/,
  );
  assert.match(await ask("When is the library open?"), /10 PM/);
  assert.match(
    await ask("How do I apply for a scholarship?"),
    /financial aid/i,
  );
  assert.match(await ask("What is the capital of France?"), /couldn’t find/);
  const fixture = async (name, text) => {
    const doc = await PDFDocument.create();
    doc.addPage().drawText("Orientation for new students");
    doc.addPage().drawText(text, { x: 60, y: 500, size: 12 });
    return {
      name,
      mimeType: "application/pdf",
      buffer: Buffer.from(await doc.save()),
    };
  };
  await page.click("[data-act=new]");
  await page.setInputFiles("#files", [
    await fixture(
      "Robotics.pdf",
      "The robotics club meets in Orion Hall on Thursdays.",
    ),
    await fixture(
      "Art.pdf",
      "Art workshops meet on Wednesday in the Blue Studio.",
    ),
  ]);
  await page.waitForFunction(
    () => document.querySelector("#docCount").innerText === "5",
  );
  await page.selectOption("#scope", { label: "Robotics" });
  assert.match(await ask("Where does the robotics club meet?"), /Orion/);
  await page.click(".cite");
  await page.waitForSelector("canvas[data-focus]");
  assert.match(await page.innerText(".pdfbar"), /Page 2 of 2/);
  await page.click("#back");
  await page.waitForFunction(
    () => document.querySelector("canvas").width === 1200,
  );
  assert.match(await page.innerText(".pdfbar"), /Page 1 of 2/);
  await page.keyboard.press("Escape");
  await page.reload();
  await page.waitForFunction(
    () => document.querySelector("#docCount").innerText === "5",
  );
  await page.click("[data-act=history]");
  await page.fill("#filter", "robotics");
  await page.click("#results [data-chat]");
  assert.match(await page.innerText(".answer"), /Orion/);
  await page.click("[data-act=library]");
  await page.locator('[data-act^="delete:"]').first().click();
  await page.click("#confirm");
  await page.waitForFunction(
    () => document.querySelector("#docCount").innerText === "4",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.click(".openPanel");
  await page.click("[data-act=settings]");
  await page.uncheck("#useAi");
  await page.keyboard.press("Escape");
  await page.click("[data-act=theme]");
  assert.match(await ask("Where do art workshops meet?"), /Blue Studio/);
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  await shot("dark");
  await page.click(".cite");
  await page.waitForSelector("canvas[data-focus]");
  await page.keyboard.press("Escape");
  await page.click(".openPanel");
  await page.click("[data-act=new]");
  await page.setInputFiles("#files", {
    name: "empty.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.alloc(0),
  });
  await page.waitForSelector("dialog[open]");
  assert.match(await page.innerText("dialog"), /non-empty/);
  console.log(
    "Mobile, custom PDFs, highlights, scope, history, deletion and errors passed.",
  );
  await (await import("./features.mjs")).testFeatures(page, ask, shot);
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  server.close();
}
