import {
  mkdirSync,
  copyFileSync,
  existsSync,
  renameSync,
  statSync,
  cpSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { samples } from "./samples.mjs";

const models = [
  [
    "all-MiniLM-L6-v2",
    "751bff37182d3f1213fa05d7196b954e230abad9",
    ["onnx/model_quantized.onnx"],
  ],
  [
    "flan-t5-small",
    "311454e83bc784267fd7eef5940ee854144abbec",
    [
      "generation_config.json",
      "onnx/encoder_model_quantized.onnx",
      "onnx/decoder_model_merged_quantized.onnx",
    ],
  ],
];
for (const [model, revision, files] of models) {
  const folder = "public/models/Xenova/" + model;
  mkdirSync(folder + "/onnx", { recursive: true });
  for (const file of [
    "config.json",
    "tokenizer.json",
    "tokenizer_config.json",
    ...files,
  ]) {
    const path = folder + "/" + file;
    if (existsSync(path) && statSync(path).size > 0) continue;
    console.log("Preparing", model, file);
    execFileSync(
      "curl",
      [
        "--retry",
        "3",
        "--max-time",
        "200",
        "-fsSL",
        "https://huggingface.co/Xenova/" +
          model +
          "/resolve/" +
          revision +
          "/" +
          file,
        "-o",
        path + ".partial",
      ],
      { stdio: "inherit" },
    );
    renameSync(path + ".partial", path);
  }
}
mkdirSync("public/runtime", { recursive: true });
for (const suffix of [".jsep", ""]) {
  for (const ext of ["mjs", "wasm"]) {
    const f = "ort-wasm-simd-threaded" + suffix + "." + ext;
    copyFileSync(
      "node_modules/onnxruntime-web/dist/" + f,
      "public/runtime/" + f,
    );
  }
}
for (const dir of ["standard_fonts", "cmaps", "wasm"])
  cpSync("node_modules/pdfjs-dist/" + dir, "public/runtime/" + dir, {
    recursive: true,
  });
await samples();
mkdirSync("public/runtime/ocr", { recursive: true });
for (const path of [
  "tesseract.js/dist/worker.min.js",
  "tesseract.js-core/tesseract-core-lstm.wasm.js",
  "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
]) {
  copyFileSync(
    "node_modules/" + path,
    "public/runtime/ocr/" + path.split("/").pop(),
  );
}
