// Draws the ad frame by frame. Usage: node ad.mjs <work folder> [stills], with the site folder served at 127.0.0.1:3066.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(new URL("../web/", import.meta.url))("@playwright/test");
const [work, stills] = process.argv.slice(2), FPS = 30, WORKERS = 4;
const lengths = JSON.parse(readFileSync(`${work}/ad-audio/lengths.json`));
const gaps = { a1: .55, a2: .8, a3a: .15, a3b: .25, a3c: .8, a4: .7, a5: 1.1, a6: 1.2, a7: .7, a8a: .15, a8b: .2, a8c: .95, a9: .8, a10: 2.6 };
let at = 1.1; const T = {};
for (const [k, gap] of Object.entries(gaps)) { T[k] = [at, at + lengths[k]]; at += lengths[k] + gap; }
const finish = Math.ceil(at * FPS) / FPS, frames = Math.round(finish * FPS);
writeFileSync(`${work}/ad-times.json`, JSON.stringify({ times: Object.entries(T).map(([k, [a]]) => [k, a]), finish }));
const folder = `${work}/${stills ? "stills" : "frames"}`; rmSync(folder, { recursive: true, force: true }); mkdirSync(folder);
const wanted = stills ? Object.entries(T).flatMap(([k, [a, b]]) => [b - .05]).concat(T.a2[0] + 1.3, T.a6[0] - .25, T.a5[0] + 1.6, finish - .3).sort((a, b) => a - b).map((t) => Math.round(t * FPS)) : [...Array(frames).keys()];
await Promise.all(Array.from({ length: WORKERS }, async (_, w) => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on("pageerror", (e) => { console.error(e); process.exit(1); });
  await page.goto("http://127.0.0.1:3066/ad.html"); await page.evaluate((T) => { window.T = T; return Promise.all([document.fonts.load("700 20px Bricolage"), document.fonts.load("600 20px Figtree")]); }, T);
  for (let i = w; i < wanted.length; i += WORKERS) {
    await page.evaluate((t) => window.render(t, window.T), wanted[i] / FPS);
    await page.screenshot({ path: `${folder}/${String(i).padStart(5, "0")}.jpg`, type: "jpeg", quality: 94 });
  }
  await browser.close();
}));
console.log("length", finish.toFixed(1), "frames", wanted.length);
