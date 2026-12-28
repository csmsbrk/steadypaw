// Puts the model files in public/models. The language model is checked against fixed hashes first.
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile } from "node:fs/promises";

const out = new URL("../public/models/", import.meta.url);
const models = new URL("../../models/", import.meta.url);
const hashes = {
  "minilm.onnx": "afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1",
  "tokenizer.json": "da0e79933b9ed51798a3ae27893d3c5fa4a201126cef75586296df9b4d2c62a0",
};

await mkdir(out, { recursive: true });
for (const [name, hash] of Object.entries(hashes)) {
  const source = new URL(`minilm/${name}`, models);
  if (createHash("sha256").update(await readFile(source)).digest("hex") !== hash) throw new Error(`${name} does not match its expected hash`);
  await copyFile(source, new URL(name, out));
}
await copyFile(new URL("appeal.json", models), new URL("appeal.json", out));
const ort = new URL("../node_modules/onnxruntime-web/dist/", import.meta.url);
for (const name of ["ort-wasm-simd-threaded.wasm", "ort-wasm-simd-threaded.mjs"]) await copyFile(new URL(name, ort), new URL(name, out));
