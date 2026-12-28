// What the coach says about a set of scores. It never says more than the evidence supports.
import { type AppealModel, scaledStyle } from "./style";

export const MAX_LENGTH = 200;
const MALAY = new Set(
  "dan yang untuk saya kami kita tolong bantu kucing anjing dia ini itu dengan tidak sudah ada rumah perlu sakit makan makanan rawatan anak sila boleh telah dalam kepada adalah akan masih hari bulan selamatkan".split(" "),
);
const ENGLISH = new Set("the a an is are was has have to of in for and with this that he she it his her they we you your our can help needs need".split(" "));

/** A plain message when the text can't be judged fairly, or null when it can. */
export function checkText(text: string): string | null {
  const t = text.trim();
  if (!t) return "Write something here first.";
  const letters = t.match(/\p{L}/gu)?.length ?? 0;
  const latin = t.match(/\p{Script=Latin}/gu)?.length ?? 0;
  const words = t.toLowerCase().match(/[a-z']+/g) ?? [];
  const malay = words.filter((w) => MALAY.has(w)).length;
  const english = words.filter((w) => ENGLISH.has(w)).length;
  if ((letters > 0 && latin / letters < 0.8) || (malay >= 2 && malay > english))
    return "The coach learned from English only, so it can't judge this one fairly.";
  if (t.length > MAX_LENGTH) return `Keep it under ${MAX_LENGTH} characters. The coach is for the opening line.`;
  if (t.length < 15 || words.length < 3) return "Make this a little longer, at least one full sentence.";
  return null;
}

const BAIT = /you won'?t believe|will (shock|amaze|blow)|what happen(s|ed) next|this one (trick|thing)|the reason will|wait (un)?till? you see/i;
export const soundsLikeBait = (text: string) => BAIT.test(text);

export type Verdict = "clear" | "close" | "rough";

export function judge(scores: number[], clearGap: number, mode: "full" | "style") {
  const order = scores.map((_, i) => i).sort((a, b) => scores[b] - scores[a]);
  const gap = scores[order[0]] - scores[order[1]];
  const verdict: Verdict = mode === "style" ? "rough" : gap >= clearGap ? "clear" : "close";
  return { order, verdict };
}

const THEMES: [names: string[], helped: string, hurt: string][] = [
  [["characters", "characters_squared", "words", "word_length"], "Its length suits a first line", "Its length counts against it"],
  [["positive_words", "negative_words", "tone"], "The emotional tone draws people in", "The emotional tone counts against it"],
  [["question"], "Asking a question helps", "The question mark counts against it"],
  [["exclamation", "all_caps_words", "capitalised_share"], "Calm capitals and punctuation help", "Capitals or exclamation marks count against it"],
  [["you", "first_person", "third_person"], "Who it talks about helps", "Who it talks about counts against it"],
  [["digit"], "A specific number helps", "The number counts against it"],
  [["this_these", "question_words", "ellipsis", "quote"], "It leaves people curious", "It gives less reason to read on"],
];

/** The style reasons that set this version apart from the others. The wording itself can't be explained this way. */
export function reasons(texts: string[], which: number, model: AppealModel): { text: string; good: boolean }[] {
  const parts = texts.map((t) => scaledStyle(t, model).map((v, i) => v * model.style_weights[i]));
  return THEMES.map(([names, helped, hurt]) => {
    const share = (row: number[]) => names.reduce((s, n) => s + row[model.style_names.indexOf(n)], 0);
    const others = parts.filter((_, i) => i !== which);
    const effect = share(parts[which]) - others.reduce((s, row) => s + share(row), 0) / others.length;
    return { text: effect > 0 ? helped : hurt, good: effect > 0, size: Math.abs(effect) };
  })
    .filter((r) => r.size >= 0.03)
    .sort((a, b) => b.size - a.size)
    .slice(0, 2)
    .map(({ text, good }) => ({ text, good }));
}
