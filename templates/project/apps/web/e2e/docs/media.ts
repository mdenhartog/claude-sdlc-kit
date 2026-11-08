import path from "node:path";
import type { Page } from "@playwright/test";

const root = path.resolve(process.cwd(), "..", "..");

/** Save a screenshot for the user guide as docs/user-guide/images/<feature>-<step>.png. */
export async function shot(page: Page, feature: string, step: string): Promise<string> {
  const file = path.join(root, "docs", "user-guide", "images", `${feature}-${step}.png`);
  await page.screenshot({ path: file });
  return file;
}

/** Show a caption at the bottom of the page, so a recording explains itself without audio. */
export async function caption(page: Page, text: string, pauseMs = 2500): Promise<void> {
  await page.evaluate((message) => {
    const id = "docs-caption";
    document.getElementById(id)?.remove();
    const bar = document.createElement("div");
    bar.id = id;
    bar.textContent = message;
    bar.setAttribute("role", "presentation");
    bar.style.cssText = "position:fixed;left:0;right:0;bottom:0;z-index:2147483647;padding:14px 24px;background:rgba(0,0,0,.82);color:#fff;font:600 20px/1.3 system-ui,sans-serif;text-align:center";
    document.body.append(bar);
  }, text);
  await page.waitForTimeout(pauseMs);
}

/** Save the recording of this page as docs/tutorials/videos/<name>.webm (the page is closed first). */
export async function saveVideo(page: Page, name: string): Promise<void> {
  const video = page.video();
  await page.close();
  await video?.saveAs(path.join(root, "docs", "tutorials", "videos", `${name}.webm`));
}
