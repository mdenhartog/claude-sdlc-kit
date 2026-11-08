import { test } from "@playwright/test";
import { caption, saveVideo } from "./media";

// The application tutorial. Extend the storyboard when features are finished (skill `tutorial`):
// one caption per step, only real user actions, demo data only.
test("tutorial: application tour", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("heading", { level: 1 }).waitFor();
  await caption(page, "This is the start page.");

  await saveVideo(page, "application-tour");
});
