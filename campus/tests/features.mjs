import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { zipSync, strToU8 } from "fflate";
export async function testFeatures(page, ask, shot) {
  const click = (s) => page.click(s),
    close = () => page.keyboard.press("Escape");
  const nav = (key) => click("[data-act=" + key + "]");
  await close();
  await click(".openPanel");
  await nav("graph");
  await click("#topic1");
  assert.ok(await page.locator(".map path").count());
  assert.equal(
    await page.evaluate(
      () =>
        document.querySelector("dialog").scrollWidth <=
        document.querySelector("dialog").clientWidth,
    ),
    true,
  );
  await click("[data-source]");
  await close();
  await page.setViewportSize({ width: 1440, height: 920 });
  await nav("settings");
  await page.check("#useAi");
  await page.waitForFunction(() =>
    document.querySelector("#download")?.innerText.startsWith("Download"),
  );
  await click("#download");
  await page.waitForFunction(
    () => document.querySelector("#download")?.innerText === "Ready offline",
    null,
    { timeout: 60000 },
  );
  await close();
  await page.context().setOffline(true);
  await page.reload();
  await page.waitForSelector("#sources .doc");
  const answer = await ask(
    "How much is the hostel fee and when is the library open?",
  );
  assert.match(answer, /50,000/);
  assert.match(answer, /10 PM/);
  assert.equal(await page.locator(".answer .ref").count(), 2);
  await click(".inspect");
  await click("#step2");
  assert.match(await page.innerText("#ranks"), /BM25 #/);
  await shot("pipeline");
  await click("#eval");
  await click("#run");
  await page.waitForSelector("#metrics", { timeout: 60000 });
  assert.equal(await page.locator("#cases details").count(), 100);
  console.log(
    await page.innerText("#metrics"),
    await page.innerText(".scores"),
  );
  await shot("lab");
  await close();
  await nav("study");
  await click("#deck");
  await page.waitForSelector("#flip", { timeout: 60000 });
  console.log(await page.innerText("dialog"));
  await click("#flip");
  await click("#advance");
  await click("#quiz");
  await click("#opt0");
  await page.waitForSelector("#advance");
  await close();
  const png = Buffer.from(
    await page.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 1100;
      c.height = 220;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, 1100, 220);
      ctx.fillStyle = "black";
      ctx.font = "44px Arial";
      ctx.fillText("The astronomy club meets in Cedar Hall.", 38, 118);
      return c.toDataURL().split(",")[1];
    }),
    "base64",
  );
  const pdf = await PDFDocument.create();
  pdf.addPage([1100, 220]).drawImage(await pdf.embedPng(png));
  const office = (name, path, text) => ({
    name,
    mimeType: "application/zip",
    buffer: Buffer.from(
      zipSync({
        [path]: strToU8(
          '<root xmlns:w="urn:test"><w:p><w:r><w:t>' +
            text +
            "</w:t></w:r></w:p></root>",
        ),
      }),
    ),
  });
  const files = [
    {
      name: "scan.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(await pdf.save()),
    },
    { name: "image.png", mimeType: "image/png", buffer: png },
    office(
      "slides.pptx",
      "ppt/slides/slide1.xml",
      "Lecture notes about circuits.",
    ),
    office(
      "word.docx",
      "word/document.xml",
      "The chess club meets in Oak Hall.",
    ),
    ...["txt", "md"].map((ext) => ({
      name: "notes." + ext,
      mimeType: "text/plain",
      buffer: Buffer.from("Notes about the " + ext + " format."),
    })),
  ];
  await page.setInputFiles("#files", files);
  await page.waitForFunction(
    () =>
      document.querySelector("#docCount").innerText === "10" ||
      document.querySelector("dialog").open,
    null,
    { timeout: 45000 },
  );
  assert.equal(
    await page.innerText("#docCount"),
    "10",
    await page.innerText("dialog"),
  );
  await page.selectOption("#scope", { label: "scan" });
  assert.match(await ask("Where does the astronomy club meet?"), /Cedar Hall/);
  await page.locator(".cite").last().click();
  await page.waitForSelector("canvas[data-focus]");
  await close();
  await page.selectOption("#scope", { label: "word" });
  assert.match(await ask("Where does the chess club meet?"), /Oak Hall/);
  await page.locator(".cite").last().click();
  await page.waitForSelector(".marked");
  console.log(
    "Offline models, comparison, graph, study, pipeline, evaluation, OCR and imports passed.",
  );
}
