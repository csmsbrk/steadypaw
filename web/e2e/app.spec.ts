import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";

const view = async (page: Page, role: "Supporter" | "Rescuer" | "Operator") => {
  await expect(page.getByLabel("View as")).toBeEnabled();
  await page.getByLabel("View as").selectOption({ label: role });
};
const noSideways = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test.beforeEach(({ page }) => {
  page.on("pageerror", (e) => { throw e; });
});

test("a supporter gives, and it shows in the ledger", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Bruno has waited 402 days");
  await noSideways(page);
  await page.getByRole("link", { name: /^Drawing of Milo/ }).click();
  await expect(page.getByText("He sits by the gate each evening")).toBeVisible();
  await noSideways(page);
  await page.getByRole("link", { name: "Give to animals like Milo" }).click();
  await expect(page.getByText("RM2.29")).toBeVisible();
  await expect(page.getByText("RM42.71")).toBeVisible();
  await noSideways(page);
  await page.getByRole("button", { name: "Give RM45" }).dblclick();
  await expect(page.getByRole("heading", { name: /RM45 is in the fund/ })).toBeVisible();
  await expect(page.getByText("simulated payment")).toBeVisible();
  await page.getByRole("link", { name: "See it in the ledger" }).click();
  await expect(page.getByText("RM1,858.50 ready to use")).toBeVisible(); // RM1,815.79 plus one gift, not two
  await noSideways(page);
});

test("a custom amount is checked", async ({ page }) => {
  await page.goto("/give/");
  await page.getByText("Just once").click();
  await page.getByText("Other").click();
  await page.getByLabel("Amount in ringgit").fill("4.99");
  await expect(page.locator("form button.primary")).toBeDisabled();
  await page.getByLabel("Amount in ringgit").fill("rm 12.50");
  await expect(page.getByRole("button", { name: "Give RM12.50" })).toBeEnabled();
});

test("the coach ranks with the full model, matching training, and works without the database", async ({ page }) => {
  await page.route(/\/(auth|rest)\/v1\//, (r) => r.abort());
  await page.goto("/coach/");
  await page.getByRole("button", { name: "Compare versions" }).click();
  await expect(page.getByText("Write something here first.")).toHaveCount(2);
  const samples: { text: string; score: number }[] = JSON.parse(readFileSync(new URL("../../models/appeal_parity.json", import.meta.url), "utf8"));
  await page.getByRole("button", { name: "Add a version" }).click();
  await page.getByRole("button", { name: "Add a version" }).click();
  for (const [i, s] of samples.entries()) await page.getByLabel(`Version ${i + 1}`, { exact: true }).fill(s.text);
  await page.getByRole("button", { name: "Compare versions" }).click();
  await expect(page.getByRole("heading", { name: "Too close to call" })).toBeVisible({ timeout: 30_000 });
  const want = [...samples].sort((a, b) => b.score - a.score).map((s) => s.text);
  await expect(page.locator(".result > ol > li > .appeal")).toHaveText(want);
  await noSideways(page);
});

test("the coach falls back to a rough guide when the model can't load", async ({ page }) => {
  await page.route("**/minilm.onnx", (r) => r.abort());
  await page.goto("/coach/");
  await page.getByRole("button", { name: "Try an example" }).click();
  await page.getByRole("button", { name: "Compare versions" }).click();
  await expect(page.getByRole("heading", { name: "A rough guide only" })).toBeVisible();
});

test("a rescuer publishes, claims a cost, and an operator approves it", async ({ page }) => {
  await page.goto("/coach/");
  await page.getByRole("button", { name: "Try an example" }).click();
  await page.getByRole("button", { name: "Compare versions" }).click();
  await page.getByRole("button", { name: "View as rescuer to publish" }).click({ timeout: 30_000 });
  await page.getByRole("combobox", { name: /^For/ }).selectOption({ label: "Biscuit" });
  await page.getByLabel("Everything here is true").check();
  await page.getByRole("button", { name: /^Publish/ }).click();
  await expect(page.getByText("Published.")).toBeVisible();

  await page.getByRole("link", { name: "go to your animals" }).click();
  const biscuit = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Biscuit" }) });
  await biscuit.getByRole("button", { name: "Claim a cost" }).click();
  await biscuit.getByLabel("What was it for?").fill("Second vaccine");
  await biscuit.getByLabel("Amount in ringgit").fill("85");
  const png = await page.screenshot({ clip: { x: 0, y: 0, width: 200, height: 260 } });
  await biscuit.getByLabel("Photo of the bill").setInputFiles({ name: "bill.png", mimeType: "image/png", buffer: png });
  await biscuit.getByRole("button", { name: "Send claim" }).click();
  await expect(biscuit.getByText("Waiting for review")).toBeVisible();
  await noSideways(page);

  await view(page, "Operator");
  await expect(page.getByRole("heading", { name: "Review queue" })).toBeVisible();
  await expect(page.getByText("New since the last ranking.")).toBeVisible();
  await expect(page.getByText("This receipt looks like the one for Hitam")).toBeVisible();
  await expect(page.getByText("Sample rescue D isn't verified.")).toBeVisible();
  await noSideways(page);
  await page.getByRole("button", { name: "Rank again" }).click();
  await expect(page.getByRole("heading", { name: "Biscuit: Second vaccine" })).toBeVisible();
  const milo = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: /^Milo/ }) });
  await milo.getByRole("button", { name: "Hold" }).click();
  await expect(page.getByText("Please give a reason")).toBeVisible();
  await milo.getByRole("button", { name: "Approve RM125" }).click();
  await expect(page.getByText("RM1,690.79 is ready to use")).toBeVisible();

  await view(page, "Rescuer");
  const mine = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Milo" }) });
  await expect(mine.getByText("Paid", { exact: true })).toBeVisible();
});

test("a rescuer adds an animal, and other roles' screens stay closed", async ({ page }) => {
  await page.goto("/review/");
  await expect(page.getByText("This screen is for operators")).toBeVisible();
  await page.goto("/rescue/");
  await page.getByRole("button", { name: "View as rescuer" }).click();
  await page.getByRole("button", { name: "Add an animal" }).click();
  await page.getByLabel("Name").fill("Teh Tarik");
  await page.getByLabel("Dog or cat?").selectOption("Cat");
  await noSideways(page);
  await page.getByRole("button", { name: "Save animal" }).click();
  await expect(page.getByRole("heading", { name: "Teh Tarik" })).toBeVisible();
});

test("a returning visitor keeps their demo and role", async ({ page }) => {
  await page.goto("/");
  await view(page, "Rescuer");
  await expect(page.getByRole("heading", { name: "Your animals" })).toBeVisible();
  let demos = 0;
  page.on("request", (r) => { if (r.url().includes("start_demo")) demos++; });
  await page.reload();
  await expect(page.getByRole("heading", { name: "Your animals" })).toBeVisible();
  await expect(page.getByLabel("View as")).toHaveValue("rescuer");
  expect(demos).toBe(0);
});

test("the site says so when the server can't be reached", async ({ page }) => {
  await page.route(/\/(auth|rest)\/v1\//, (r) => r.abort());
  await page.goto("/");
  await expect(page.getByRole("alert").filter({ hasText: "We can't reach the server" })).toBeVisible({ timeout: 20_000 });
  await page.unroute(/\/(auth|rest)\/v1\//);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Bruno has waited 402 days");
});

test("a new visitor passes the bot check, and a returning one skips it", async ({ page }) => {
  const tokens: unknown[] = [];
  page.on("request", (r) => { if (r.url().includes("/auth/v1/signup")) tokens.push(r.postDataJSON()?.gotrue_meta_security?.captcha_token); });
  await page.goto("/");
  await expect(page.getByLabel("View as")).toBeEnabled();
  expect(tokens).toEqual([expect.stringMatching(/.{10,}/)]);
  await page.reload();
  await expect(page.getByLabel("View as")).toBeEnabled();
  expect(tokens).toHaveLength(1);
});

test("the site says so when the bot check can't load", async ({ page }) => {
  await page.route(/challenges\.cloudflare\.com/, (r) => r.abort());
  await page.goto("/");
  await expect(page.getByRole("alert").filter({ hasText: "The bot check couldn't load" })).toBeVisible();
  await page.unroute(/challenges\.cloudflare\.com/);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByLabel("View as")).toBeEnabled();
});
