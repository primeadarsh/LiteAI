import { chromium } from "playwright-core";
import { preview } from "vite";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
const server = await preview({
  preview: { host: "127.0.0.1", port: 4173, strictPort: true },
});
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_PATH,
  headless: true,
});
try {
  await mkdir(".tools", { recursive: true });
  await mkdir("docs", { recursive: true });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:4173");
  for (const [width, height] of [
    [1200, 780],
    [1366, 768],
    [760, 540],
  ]) {
    await page.setViewportSize({ width, height });
    await page.getByPlaceholder("Ask anything...").waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.evaluate(() => document.body.scrollWidth), width);
    if (width < 930)
      await page.locator(".shell.rail").waitFor({ timeout: 3000 });
    await page
      .getByPlaceholder("Ask anything...")
      .click({ trial: true, timeout: 3000 });
    assert.ok(
      await page.getByPlaceholder("Ask anything...").evaluate((e) => {
        const r = e.getBoundingClientRect();
        return document.elementFromPoint(r.x + 5, r.y + 5) === e;
      }),
    );
    await page.screenshot({
      path:
        width === 1200 ? ".tools/workspace.png" : ".tools/" + width + ".png",
    });
    await page.getByTitle("Settings", { exact: true }).click();
    await page.getByRole("combobox").selectOption("Light");
    await page.keyboard.press("Escape");
    await page.getByText("Explain", { exact: true }).click();
    assert.match(await page.locator("textarea").inputValue(), /Explain/);
    await page.reload();
    await page.getByPlaceholder("Ask anything...").waitFor();
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => resolve(true)),
          ),
        ),
    );
  }
  assert.deepEqual(errors, []);
  console.log("Production UI smoke passed at 3 window sizes");
} finally {
  await browser.close();
  server.httpServer.close();
}
