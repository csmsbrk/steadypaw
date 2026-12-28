// Puts the model files in public/models. They are downloaded, not committed, and checked against fixed hashes.
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";

const out = new URL("../public/models/", import.meta.url);
const hub = "https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/751bff37182d3f1213fa05d7196b954e230abad9/";
const files = {
  "minilm.onnx": ["onnx/model_quantized.onnx", "afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1"],
  "tokenizer.json": ["tokenizer.json", "da0e79933b9ed51798a3ae27893d3c5fa4a201126cef75586296df9b4d2c62a0"],
};
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");

await mkdir(out, { recursive: true });
for (const [name, [remote, hash]] of Object.entries(files)) {
  const target = new URL(name, out);
  const have = await readFile(target).then(sha, () => null);
  if (have === hash) continue;
  const response = await fetch(hub + remote);
  if (!response.ok) throw new Error(`${name}: ${response.status} from the model host`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (sha(bytes) !== hash) throw new Error(`${name} does not match its expected hash`);
  await writeFile(target, bytes);
}
await copyFile(new URL("../../models/appeal.json", import.meta.url), new URL("appeal.json", out));
const ort = new URL("../node_modules/onnxruntime-web/dist/", import.meta.url);
for (const name of ["ort-wasm-simd-threaded.wasm", "ort-wasm-simd-threaded.mjs"]) await copyFile(new URL(name, ort), new URL(name, out));
