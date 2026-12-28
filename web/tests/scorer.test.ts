import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { dot, scaledStyle, styleFeatures } from "../lib/style";
import { checkText, judge } from "../lib/coach";

const read = (name: string) => JSON.parse(readFileSync(new URL(`../../models/${name}`, import.meta.url), "utf8"));
const model = read("appeal.json");

test("style scores match the training code", () => {
  for (const { text, style_only } of read("appeal_parity.json"))
    expect(dot(scaledStyle(text, model), model.style_only_weights)).toBeCloseTo(style_only, 6);
});

test("odd words and emoji don't break the style features", () => {
  const f = styleFeatures("constructor __proto__ 🐶", model.lexicon);
  expect(f.every(Number.isFinite)).toBe(true);
  expect(f[0]).toBe(23); // an emoji is one character, as in Python
});

test("text the model can't judge gets a message, not a score", () => {
  expect(checkText("Milo has waited 214 days for a home.")).toBeNull();
  expect(checkText("  ")).toMatch(/Write/);
  expect(checkText("Help Milo")).toMatch(/longer/);
  expect(checkText("a ".repeat(150))).toMatch(/200/);
  expect(checkText("Tolong bantu kucing ini, dia perlu rawatan dan makanan.")).toMatch(/English/);
  expect(checkText("小狗已经等了二百一十四天，请帮帮它。")).toMatch(/English/);
  expect(checkText("Suri dan Milo need your help with food this month.")).toBeNull();
});

test("a winner is named only when the gap is past the line set in training", () => {
  expect(judge([0.1, 0.35], 0.2, "full")).toMatchObject({ order: [1, 0], verdict: "clear" });
  expect(judge([0.1, 0.25], 0.2, "full").verdict).toBe("close");
  expect(judge([0.1, 0.9], 0.2, "style").verdict).toBe("rough");
});
