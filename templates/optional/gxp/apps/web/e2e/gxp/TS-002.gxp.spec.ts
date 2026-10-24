import { expect, test } from "./fixture";

test("TS-002 Displayed records are protected by security headers", async ({ page, gxp }) => {
  let headers: Record<string, string> = {};

  await gxp.step("S1", async () => {
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);
    headers = response?.headers() ?? {};
    return `HTTP ${String(response?.status())}`;
  });

  await gxp.step("S2", () => {
    const names = ["content-security-policy", "x-content-type-options", "referrer-policy"];
    const missing = names.filter((name) => headers[name] === undefined);
    expect(missing).toEqual([]);
    return Promise.resolve(names.map((name) => `${name}: ${headers[name] ?? "(missing)"}`).join("\n"));
  });

  gxp.check("D1", headers["content-security-policy"] ?? "");
  gxp.check("D2", headers["content-security-policy"] ?? "");
  gxp.check("D3", headers["x-content-type-options"] ?? "");
  gxp.check("D4", headers["referrer-policy"] ?? "");
});
