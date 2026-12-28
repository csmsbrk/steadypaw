// The style half of the appeal model. It must match ml/steadypaw/appeal_features.py line for line.

export type AppealModel = {
  style_names: string[];
  style_mean: number[];
  style_sd: number[];
  embedding_weights: number[];
  style_weights: number[];
  style_only_weights: number[];
  lexicon: Record<string, number>;
  max_tokens: number;
  clear_gap: number;
};

const YOU = new Set(["you", "your"]);
const FIRST = new Set(["i", "my", "me", "we", "our"]);
const THIRD = new Set(["he", "his", "she", "her", "him"]);
const POINTING = new Set(["this", "these", "that"]);
const ASKING = new Set(["how", "why", "what", "who", "when"]);

const count = (text: string, mark: string) => text.split(mark).length - 1;
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

export function styleFeatures(text: string, lexicon: Record<string, number>): number[] {
  const words = text.match(/[A-Za-z']+/g) ?? [];
  const lower = words.map((w) => w.toLowerCase());
  const tone = lower.map((w) => (Object.hasOwn(lexicon, w) ? lexicon[w] : 0));
  const n = Math.max(words.length, 1);
  const has = (group: Set<string>) => Number(lower.some((w) => group.has(w)));
  const length = [...text].length; // Python counts characters, not UTF-16 units.
  const upper = (w: string) => /[A-Z]/.test(w) && !/[a-z]/.test(w);
  return [
    length,
    length ** 2 / 100,
    words.length,
    sum(words.map((w) => w.length)) / n,
    Number(text.includes("?")),
    Number(text.includes("!")),
    Number(/[0-9]/.test(text)),
    Number(text.includes('"') || text.includes("\u201c")),
    Number(text.includes("...")),
    count(text, "."),
    count(text, ","),
    tone.filter((t) => t > 0).length,
    tone.filter((t) => t < 0).length,
    sum(tone),
    has(YOU),
    has(FIRST),
    has(THIRD),
    has(POINTING),
    has(ASKING),
    words.filter((w) => upper(w) && w.length > 1).length,
    words.filter((w) => /[A-Z]/.test(w[0])).length / n,
  ];
}

export function scaledStyle(text: string, model: AppealModel): number[] {
  return styleFeatures(text, model.lexicon).map((v, i) => (v - model.style_mean[i]) / model.style_sd[i]);
}

export const dot = (a: ArrayLike<number>, b: number[]) => {
  let total = 0;
  for (let i = 0; i < b.length; i++) total += a[i] * b[i];
  return total;
};
