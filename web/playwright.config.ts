import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

const installed = "/opt/pw-browsers/chromium";
const launchOptions = existsSync(installed) ? { executablePath: installed } : {};
// Needs a build (npm run build) and the local Supabase running.
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: 3,
  timeout: 45_000,
  expect: { timeout: 15_000 }, // a hosted database can be on the other side of the world
  use: { baseURL: "http://127.0.0.1:3000", actionTimeout: 10_000, launchOptions },
  webServer: { command: "python3 -m http.server 3000 --bind 127.0.0.1 -d out", url: "http://127.0.0.1:3000", reuseExistingServer: true, stdout: "ignore", stderr: "ignore" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], launchOptions } },
    { name: "phone", use: { ...devices["Pixel 7"], launchOptions } },
  ],
});
