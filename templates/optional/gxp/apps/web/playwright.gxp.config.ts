import { defineConfig, devices } from "@playwright/test";

// GAMP 5 evidence runs (skill gamp5-validation). One run id for the main process and all workers.
process.env.GXP_RUN_ID ??= `${new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z")}`;

export default defineConfig({
  testDir: "./e2e/gxp",
  testMatch: "**/*.gxp.spec.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0, // the first execution is the record; a failure becomes a deviation, never a silent re-run
  forbidOnly: true,
  reporter: [["list"], ["./e2e/gxp/reporter.ts"]],
  outputDir: "../../validation/evidence/.playwright-output",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:8080",
    trace: "on",
    video: "on",
    screenshot: "off",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
});
