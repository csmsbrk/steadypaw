// Records the demo: drives the real app, and holds each step until its line of voiceover has finished.
// Usage: DISPLAY=:9 node record.mjs <work folder>. The site must be served at 127.0.0.1:3066 with stage.html beside it.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
const { chromium } = createRequire(new URL("../web/", import.meta.url))("@playwright/test");

const work = process.argv[2];
const script = Object.fromEntries(JSON.parse(readFileSync(new URL("script.json", import.meta.url))).map(([k, c]) => [k, c]));
const lengths = JSON.parse(readFileSync(`${work}/audio/lengths.json`));
const results = JSON.parse(readFileSync(new URL("../docs/results/appeal.json", import.meta.url))).holdout.scores;
const waits = JSON.parse(readFileSync(new URL("../docs/results/longwait.json", import.meta.url)));

const browser = await chromium.launch({
  executablePath: "/opt/pw-browsers/chromium", headless: false, ignoreDefaultArgs: ["--enable-automation"],
  args: ["--kiosk", "--force-device-scale-factor=1.5", "--window-size=1280,720", "--window-position=0,0", "--hide-scrollbars", "--disable-infobars", "--no-first-run"],
});
const page = await (await browser.newContext({ viewport: null })).newPage();
const devtools = await page.context().newCDPSession(page);
const { windowId } = await devtools.send("Browser.getWindowForTarget");
await devtools.send("Browser.setWindowBounds", { windowId, bounds: { windowState: "fullscreen" } });
await page.goto("http://127.0.0.1:3066/stage.html");
const app = page.frameLocator("iframe");
const frame = () => page.frame("app");
await app.getByRole("heading", { level: 1, name: /402/ }).waitFor();
const bill = await (await browser.newContext()).newPage();
await bill.setViewportSize({ width: 420, height: 560 });
await bill.setContent(`<body style="font:20px sans-serif;padding:30px"><h2>SAMPLE BILL</h2><p>Made up for this demo</p><hr><p>Second vaccine</p><p>Biscuit</p><h1>RM85.00</h1>`);
const billImage = await bill.screenshot();
await bill.close();
await page.bringToFront();
await page.waitForTimeout(1200);
const size = await page.evaluate(() => [innerWidth, innerHeight]);
if (size.join() !== "1280,720") throw new Error(`The window is ${size}, not full screen`);

const camera = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "x11grab", "-draw_mouse", "0", "-framerate", "30", "-video_size", "1920x1080", "-i", process.env.DISPLAY,
  "-c:v", "libx264", "-preset", "ultrafast", "-crf", "10", "-pix_fmt", "yuv444p", `${work}/screen.mkv`], { stdio: ["pipe", "inherit", "inherit"] });
process.on("exit", () => camera.kill("SIGKILL")); // never leave a recorder behind if a step fails
await page.waitForTimeout(1500);
const began = Date.now();
await page.evaluate(() => { document.body.style.background = "#14304e"; });
const times = [];

const wait = (ms) => page.waitForTimeout(ms);
async function line(name, action = async () => {}) {
  const at = Date.now();
  times.push([name, (at - began) / 1000]);
  await page.evaluate((t) => { document.querySelector("#caption").textContent = t; }, script[name]);
  await action();
  await wait(Math.max(0, lengths[name] * 1000 + 450 - (Date.now() - at)));
}
async function point(target) {
  await target.evaluate((e) => {
    const r = e.getBoundingClientRect();
    if (r.top < 60 || r.bottom > innerHeight - 40) e.scrollIntoView({ behavior: "smooth", block: "center" });
  });
  await wait(450);
  const b = await target.boundingBox();
  await page.evaluate(([x, y]) => { document.querySelector("#cursor").style.transform = `translate(${x}px, ${y}px)`; }, [b.x + Math.min(b.width / 2, 120), b.y + b.height / 2]);
  await wait(620);
}
async function click(target) {
  await point(target);
  await page.evaluate(() => document.querySelector("#cursor").classList.add("down"));
  await target.click();
  await wait(130);
  await page.evaluate(() => document.querySelector("#cursor").classList.remove("down"));
}
const type = async (target, text, delay = 28) => { await click(target); await target.pressSequentially(text, { delay }); };
const scroll = (top) => frame().evaluate((y) => scrollTo({ top: y, behavior: "smooth" }), top);
const show = (target, block = "start") => target.evaluate((e, b) => e.scrollIntoView({ behavior: "smooth", block: b }), block);
const slide = (html) => page.evaluate((h) => {
  const s = document.querySelector("#slide");
  if (h) s.innerHTML = h;
  s.classList.toggle("on", !!h);
  document.querySelector("#cursor").style.opacity = h ? 0 : 1;
}, html);
const bars = (title, note, rows, max) => `<h1>${title}</h1><div>${rows.map(([n, v, us]) => `<div class="row ${us ? "us" : ""}">${n}<span><i style="width:${(v / max) * 620}px"></i><b>${Math.round(v * 100)}%</b></span></div>`).join("")}</div><small>${note}</small>`;
const view = async (role) => { const s = app.getByLabel("View as"); await point(s); await s.selectOption({ label: role }); };

await line("open1");
await line("open2", () => scroll(330));
await line("open3", () => wait(3500).then(() => scroll(0)));
await line("open4", () => point(app.getByRole("link", { name: "Appeal coach" })));

await line("coach1", async () => {
  await click(app.getByRole("link", { name: "Appeal coach" }));
  await type(app.getByLabel("Version 1", { exact: true }), "Please donate to help our shelter dogs.", 16);
  await type(app.getByLabel("Version 2", { exact: true }), "Biscuit waits by the gate every evening, hoping someone will stop.", 16);
});
await line("coach2", async () => {
  await click(app.getByRole("button", { name: "Compare versions" }));
  await app.getByRole("heading", { name: "Version 2 is the clearer winner" }).waitFor({ timeout: 30000 });
  await show(app.locator(".result"), "center");
});
await line("coach3", () => slide(bars("The coach is right on 73% of clear winners", "5,140 unseen headline pairs. A coin flip gets 50%. Data: Upworthy Research Archive (CC BY 4.0).",
  [["Most words", results["most words"].clear_accuracy], ["Style only", results["style only"].clear_accuracy], ["SteadyPaw", results["embeddings and style"].clear_accuracy, true]], 0.85)));
await line("coach4", () => slide(""));

await line("claim1", async () => {
  await click(app.getByRole("button", { name: "View as rescuer to publish" }));
  const who = app.getByRole("combobox", { name: /^For/ });
  await point(who);
  await who.selectOption({ label: "Biscuit" });
  await click(app.getByLabel("Everything here is true"));
  await click(app.getByRole("button", { name: /^Publish/ }));
  await app.getByText("Published.").waitFor();
  await wait(600);
});
await line("claim2", async () => {
  await click(app.getByRole("link", { name: "go to your animals" }));
  const biscuit = app.getByRole("listitem").filter({ has: page.frameLocator("iframe").getByRole("heading", { name: "Biscuit" }) });
  await click(biscuit.getByRole("button", { name: "Claim a cost" }));
  await type(biscuit.getByLabel("What was it for?"), "Second vaccine");
  await type(biscuit.getByLabel("Amount in ringgit"), "85");
  await biscuit.getByLabel("Photo of the bill").setInputFiles({ name: "sample-bill.png", mimeType: "image/png", buffer: billImage });
  await click(biscuit.getByRole("button", { name: "Send claim" }));
  await biscuit.getByText("Waiting for review").waitFor();
  await wait(700);
});

await line("review1", async () => {
  await scroll(0);
  await view("Operator");
  await app.getByRole("heading", { name: "Bruno: Leg pin surgery" }).waitFor();
  await click(app.getByRole("button", { name: "Rank again" }));
  await app.getByRole("heading", { name: "Biscuit: Second vaccine" }).waitFor();
});
const top = Object.fromEntries(Object.entries(waits.models).map(([k, v]) => [k, v.top_10_percent]));
await line("review2", () => slide(bars("64% of the model's top 10% really did wait over 100 days", "Of the 10% ranked highest, the share not adopted within 100 days. Tested on 14,993 PetFinder.my listings.",
  [["Any listing", waits.base_rate], ["Oldest first", top["oldest first"]], ["SteadyPaw", top["LightGBM, animal facts"], true]], 0.75)));
await line("review3", () => slide(`<h1>What the ranking model sees</h1><div class="sum"><div><b>Used</b>Age, breed, colour, size,<br>fur, health, vaccines, state</div><div><b>Left out on purpose</b>Photos, videos, wording,<br>name, fee, number of listings</div></div><small>A rescuer could change the ones left out to move an animal up the queue.</small>`));
await line("review4", async () => {
  await slide("");
  await show(app.getByText(/This receipt looks like the one for/).first(), "center");
  await wait(2100);
  const milo = app.getByRole("listitem").filter({ has: page.frameLocator("iframe").getByRole("heading", { name: /^Milo/ }) });
  await click(milo.getByRole("button", { name: "Approve RM125" }));
  await app.getByText("RM1,690.79 is ready to use").waitFor();
  await wait(500);
});

await line("give1", async () => {
  await scroll(0);
  await view("Supporter");
  await app.getByRole("heading", { level: 1, name: /402/ }).waitFor();
  await click(app.getByRole("link", { name: /^Give RM15/ }));
  await app.getByText("Goes to care").waitFor();
});
await line("give2", async () => {
  await click(app.getByText("Every month", { exact: true }));
  await wait(1500);
  await click(app.getByText("Every 3 months"));
  await wait(900);
});
await line("give3", async () => {
  await click(app.getByRole("button", { name: "Give RM45" }));
  await app.getByRole("heading", { name: /RM45 is in the fund/ }).waitFor();
  await wait(700);
  await click(app.getByRole("link", { name: "See it in the ledger" }));
  await app.getByText("RM1,733.50 ready to use").waitFor();
  await wait(2200);
});

await line("cost1", () => slide(`<h1>What it costs to run</h1><div class="sum"><div><b>RM0</b>inference: models run in the<br>browser and the database</div><div><b>RM0</b>hosting, on free plans</div><div><b>US$25</b>a month after that,<br>in total</div></div>`));
await line("cost2", () => slide(`<h1>What it might raise, per 1,000 monthly users</h1><div class="sum"><div><b>RM150</b>given: 1% give RM15</div><div><b>RM16</b>card fees</div><div><b>RM134</b>left for care each month</div></div><small>Planning assumption, not a forecast. There's no PetFinder.my donation data to check it against.</small>`));
await line("end", () => slide(`<div class="brand"><span class="mark"><i></i><i></i><i></i><i></i></span>SteadyPaw</div><h1 style="font-size:34px">steadypaw-2d2.pages.dev</h1><small>A PetFinder.my AI Fur Good contest entry, not an official PetFinder.my service. AI voiceover.</small>`));
await wait(900);
const finish = (Date.now() - began) / 1000;
camera.stdin.write("q");
await new Promise((r) => camera.on("close", r));
await browser.close();
writeFileSync(`${work}/times.json`, JSON.stringify({ times, finish }));
console.log("length", finish.toFixed(1), times.map(([n, t]) => `${n}@${t.toFixed(1)}`).join(" "));
