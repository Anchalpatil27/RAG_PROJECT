import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const hash = createHash("sha256");
const files = [];
for (const item of readdirSync("dist", {
  recursive: true,
  withFileTypes: true,
})) {
  if (!item.isFile() || item.name === "sw.js") continue;
  const path = item.parentPath + "/" + item.name,
    bytes = readFileSync(path);
  const url = "./" + path.split("dist/").at(-1);
  hash.update(url).update(bytes);
  files.push([url, bytes.length]);
}
const sw = readFileSync("tools/sw.js", "utf8");
writeFileSync(
  "dist/sw.js",
  "const files=" +
    JSON.stringify(files) +
    ',version="' +
    hash.update(sw).digest("hex").slice(0, 16) +
    '";\n' +
    sw,
);
