// Only run with the 0.1.2+ test-profile aware release binary.
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { existsSync, readFileSync, mkdtempSync, mkdirSync } from "node:fs";
import { resolve, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
const exe = resolve("src-tauri/target/release/liteai.exe"),
  out = "docs/0.1.2/";
mkdirSync(out, { recursive: true });
async function launch(test) {
  const dir = mkdtempSync(resolve(".tools/live-")),
    start = performance.now();
  const proc = spawn(exe, [], {
    windowsHide: true,
    env: {
      ...process.env,
      LITEAI_UI_TEST: "1",
      WEBVIEW2_USER_DATA_FOLDER: dir,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: "--remote-debugging-port=0",
    },
  });
  let page, browser;
  try {
    let port;
    for (let i = 0; i < 120 && !port; i++) {
      await delay(200);
      if (proc.exitCode !== null) throw Error("Exited " + proc.exitCode);
      for (const folder of [dir, join(dir, "EBWebView")]) {
        const file = join(folder, "DevToolsActivePort");
        if (existsSync(file))
          port = Number(readFileSync(file, "utf8").split("\n")[0]);
      }
    }
    assert.ok(port);
    browser = await chromium.connectOverCDP("http://127.0.0.1:" + port);
    for (let i = 0; i < 60 && !page; i++) {
      await delay(200);
      page = browser
        .contexts()[0]
        ?.pages()
        .find((p) => p.url().includes("tauri.localhost"));
    }
    assert.ok(page);
    page.setDefaultTimeout(25000);
    await page.setViewportSize({ width: 1366, height: 768 });
    page.on("pageerror", (e) => console.log("UI error", e.message));
    page.on("dialog", async (d) => {
      if (/cloud|provider/i.test(d.message())) return d.dismiss();
      await d.accept();
    });
    await page.getByLabel("Message", { exact: true }).waitFor();
    console.log(
      "Visible composer via test harness",
      Math.round(performance.now() - start),
      "ms",
    );
    await delay(1200);
    if (await page.getByText("Get started", { exact: true }).isVisible()) {
      await page.screenshot({ path: "docs/0.1.2/onboarding.png" });
      await page.getByText("Explore without setup").click();
    }
    await test(page, proc.pid);
  } catch (e) {
    if (page) {
      console.log((await page.locator("body").innerText()).slice(-450));
      await page.screenshot({ path: ".tools/failure.png" }).catch(() => {});
    }
    throw e;
  } finally {
    if (page) {
      await page.keyboard.press("Escape").catch(() => {});
      await delay(200);
      await page
        .getByTitle("Close", { exact: true })
        .click({ timeout: 3000 })
        .catch(() => {});
    }
    await delay(1800);
    if (browser) await browser.close().catch(() => {});
    if (proc.exitCode === null) {
      await delay(2000);
      if (proc.exitCode === null) {
        proc.kill();
        console.log("Forced test window close");
      }
    }
  }
}

const title = (p, t) => p.getByTitle(t, { exact: true });
const snap = async (p, id) => {
  await delay(250);
  await p.screenshot({ path: out + id + ".png" });
  console.log(id);
};
const model = "qwen2.5:1.5b";
await launch(async (p) => {
  assert.ok(
    existsSync(
      join(
        process.env.LOCALAPPDATA,
        "com.primeadarsh.liteai.ui-test-012",
        "liteai.db",
      ),
    ),
  );
  const click = (t) => title(p, t).click();
  const close = () => click("Close dialog");
  await click("New chat");
  await p.locator("header .picker").click();
  await snap(p, "chooser");
  await p
    .locator("section.card")
    .filter({ hasText: model })
    .getByText("Use model")
    .first()
    .click();
  await p.locator("dialog[open]").waitFor({ state: "hidden" });
  assert.equal(await p.locator("header .picker").innerText(), model);
  await snap(p, "desktop");
  for (const name of [
    "Search",
    "Models",
    "Documents",
    "Performance",
    "Settings",
    "Connection details",
  ]) {
    await click(name);
    await p.locator("dialog[open]").waitFor();
    await snap(p, name.toLowerCase().replace(" ", "-"));
    if (name === "Settings") {
      for (const mode of ["Comfortable", "Spacious", "Compact"]) {
        await p.getByText(mode, { exact: true }).click();
        assert.equal(
          await p.locator(".shell").getAttribute("data-density"),
          mode,
        );
      }
      await p.getByText("Cloud", { exact: true }).click();
      await snap(p, "cloud");
    }
    await close();
  }
  for (const name of ["Compare", "Prompts"]) {
    await click("Search");
    await p.locator("dialog .result").filter({ hasText: name }).first().click();
    await snap(p, name.toLowerCase());
    await close();
  }
  await click("Settings");
  await p.getByText("Setup", { exact: true }).click();
  await p.getByText("Get started", { exact: true }).click();
  await snap(p, "hardware");
  await close();
  await click("Toggle performance panel");
  await snap(p, "inspector");
  await click("Close performance panel");
  const c = await p.context().newCDPSession(p);
  for (const [w, h] of [
    [1024, 600],
    [1280, 720],
    [1366, 768],
    [1920, 1080],
  ])
    for (const scale of [1, 1.25, 1.5]) {
      const width = Math.floor(w / scale),
        height = Math.floor(h / scale);
      await c.send("Emulation.setDeviceMetricsOverride", {
        width,
        height,
        deviceScaleFactor: scale,
        mobile: false,
      });
      await delay(250);
      const layout = await p.evaluate(() => [
        innerWidth,
        innerHeight,
        devicePixelRatio,
        document.body.scrollWidth,
        ...[
          ".send",
          ".composer",
          "header .close",
          ".starters",
          "aside button[title=Settings]",
        ].map((s) => {
          const r = document.querySelector(s).getBoundingClientRect();
          return (
            r.left >= 0 &&
            r.right <= innerWidth + 1 &&
            r.bottom <= innerHeight + 1 &&
            r.top >= 0
          );
        }),
      ]);
      console.log(w, h, scale, layout.join(" "));
      assert.deepEqual(layout, [
        width,
        height,
        scale,
        width,
        true,
        true,
        true,
        true,
        true,
      ]);
      if (w === 1024 && scale === 1.5) await snap(p, "small");
    }
  await c.send("Emulation.clearDeviceMetricsOverride");
  await p.setViewportSize({ width: 1366, height: 768 });
  if (await p.locator(".rail").count()) await click("Toggle sidebar");
  await click("Settings");
  await p
    .locator("label")
    .filter({ hasText: "Offline mode ·" })
    .locator("input")
    .setChecked(true);
  await p.keyboard.press("Escape");
  await delay(500);
  await p.context().setOffline(true);
  console.log("Offline mode and WebView network isolation enabled");
  const send = async (text) => {
    await p.getByLabel("Message", { exact: true }).fill(text);
    await click("Send");
  };
  await send(
    "Write a Python function to square a number. Use a fenced python code block and one short sentence.",
  );
  await p.locator(".reply").first().waitFor();
  await title(p, "Retry").first().waitFor({ timeout: 120000 });
  await snap(p, "chat");
  await click("Conversation options");
  await snap(p, "conversation");
  await close();
  await send(
    "List 100 distinct programming exercises with detailed steps for each.",
  );
  const stream = p.locator(".reply").last().locator(".streaming");
  await stream.waitFor({ timeout: 60000 });
  const first = await stream.innerText();
  await delay(1200);
  assert.ok((await stream.innerText()).length > first.length);
  await click("Stop");
  await p.locator(".reply .actions").filter({ hasText: "Stopped" }).waitFor();
  await snap(p, "stopped");
  await p.context().setOffline(false);
  await click("Settings");
  await p
    .locator("label")
    .filter({ hasText: "Offline mode ·" })
    .locator("input")
    .setChecked(false);
  await p.keyboard.press("Escape");
  await delay(1000);
});
await launch(async (p) => {
  await p.locator(".reply .actions").filter({ hasText: "Stopped" }).waitFor();
  console.log("Restored after restart");
});
