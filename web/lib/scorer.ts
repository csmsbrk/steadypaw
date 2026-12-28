// Scores appeal wording in the visitor's browser. The text never leaves the device.
import { Tokenizer } from "@huggingface/tokenizers";
import type { InferenceSession } from "onnxruntime-web/wasm";
import { type AppealModel, dot, scaledStyle } from "./style";

export type Scorer = {
  /** "full" uses the language model. "style" is the fallback when it can't load. */
  mode: "full" | "style";
  model: AppealModel;
  score(text: string): Promise<number>;
};

async function get(path: string) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response;
}

export async function loadScorer(base = "/models/"): Promise<Scorer> {
  const model = (await (await get(`${base}appeal.json`)).json()) as AppealModel;
  try {
    const [ort, tokenizerJson, weights] = await Promise.all([
      import("onnxruntime-web/wasm"),
      get(`${base}tokenizer.json`).then((r) => r.json()),
      get(`${base}minilm.onnx`).then((r) => r.arrayBuffer()),
    ]);
    ort.env.wasm.wasmPaths = new URL(base, location.href).href;
    ort.env.wasm.numThreads = 1;
    const session = await ort.InferenceSession.create(weights, { executionProviders: ["wasm"] });
    const tokenizer = new Tokenizer(tokenizerJson, {});
    return { mode: "full", model, score: (text) => fullScore(text, model, session, tokenizer, ort.Tensor) };
  } catch (error) {
    console.warn("Language model unavailable, using style only", error);
    return { mode: "style", model, score: async (text) => dot(scaledStyle(text, model), model.style_only_weights) };
  }
}

export function tokenIds(text: string, tokenizer: Tokenizer, max: number): number[] {
  const { ids } = tokenizer.encode(text);
  // Keep the closing marker when a long text is cut, as the training code does.
  return ids.length > max ? [...ids.slice(0, max - 1), ids[ids.length - 1]] : ids;
}

async function fullScore(
  text: string,
  model: AppealModel,
  session: InferenceSession,
  tokenizer: Tokenizer,
  Tensor: typeof import("onnxruntime-web/wasm").Tensor,
) {
  const ids = tokenIds(text, tokenizer, model.max_tokens);
  const n = ids.length;
  const tensor = (values: number[]) => new Tensor("int64", BigInt64Array.from(values, BigInt), [1, n]);
  const output = await session.run({
    input_ids: tensor(ids),
    attention_mask: tensor(ids.map(() => 1)),
    token_type_ids: tensor(ids.map(() => 0)),
  });
  const hidden = output[session.outputNames[0]].data as Float32Array;
  const size = hidden.length / n;
  const mean = new Float64Array(size);
  for (let t = 0; t < n; t++) for (let j = 0; j < size; j++) mean[j] += hidden[t * size + j] / n;
  const norm = Math.hypot(...mean);
  return dot(mean.map((v) => v / norm), model.embedding_weights) + dot(scaledStyle(text, model), model.style_weights);
}
