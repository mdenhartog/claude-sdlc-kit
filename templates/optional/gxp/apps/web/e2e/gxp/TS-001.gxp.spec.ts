import { expect, test } from "./fixture";

test("TS-001 Landing page identifies the validated system", async ({ page, gxp }) => {
  await gxp.step("S1", async () => {
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);
    return `HTTP ${String(response?.status())}`;
  });

  const heading = await gxp.step("S2", async () => {
    const h1 = page.getByRole("heading", { level: 1 });
    await expect(h1).toBeVisible();
    return (await h1.textContent())?.trim() ?? "";
  });

  gxp.check("D1", heading);
});
