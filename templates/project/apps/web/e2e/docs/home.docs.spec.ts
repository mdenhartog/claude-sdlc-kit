import { test } from "@playwright/test";
import { shot } from "./media";

// One spec per feature: walk through the feature with demo data and take the screenshots its user-guide page shows.
test("user guide: the start page", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("heading", { level: 1 }).waitFor();

  await shot(page, "home", "start-page");
});
