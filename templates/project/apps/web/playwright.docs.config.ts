import { defineConfig, devices } from "@playwright/test";

// Documentation media (skill `documentation` and `tutorial`): screenshots for the user guide and the
// tutorial video. Runs against the prod-like stack (docker compose --profile prod-like) with demo data.
export default defineConfig({
  testDir: "./e2e/docs",
  testMatch: "**/*.docs.spec.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  outputDir: "../../docs/tutorials/videos/.playwright-output",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:8080",
    colorScheme: "light",
  },
  projects: [
    { name: "screenshots", testMatch: "**/!(tutorial).docs.spec.ts", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    {
      name: "tutorial",
      testMatch: "**/tutorial*.docs.spec.ts",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 720 }, video: { mode: "on", size: { width: 1280, height: 720 } } },
    },
  ],
});
