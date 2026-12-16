import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { once } from "node:events";
import { demo } from "./demo.ts";
const server = demo(true);
await once(server, "listening");
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROME });
  const p = await browser.newPage({
    viewport: { width: 375, height: 800 },
    isMobile: true,
    hasTouch: true,
  });
  p.setDefaultTimeout(6000);
  const errors = [];
  p.on("pageerror", (err) => errors.push(err.message));
  await p.goto("http://127.0.0.1:4174");
  await p.tap("#new");
  await p.fill("[name=title]", "آزمون مرورگر");
  await p.fill("#date", "2028-05-20");
  await p.tap("#add");
  await p.fill("#date", "2028-05-21");
  await p.tap(".full");
  await p.waitForSelector("#grid");
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= 375),
  );
  const cell = p.locator('[data-i="0"]');
  await cell.tap();
  assert.equal(await cell.getAttribute("aria-pressed"), "true");
  await p.tap("#save");
  await p.waitForSelector("#toast");
  await p.tap("summary");
  const url = await p.inputValue("details input");
  await p.goto(url);
  await p.waitForSelector("#grid");
  assert.equal(await cell.getAttribute("aria-pressed"), "true");
  await Promise.all([
    p.waitForEvent("load"),
    p.selectOption("header select", "d1"),
  ]);
  await p.waitForSelector("#grid");
  assert.equal(await cell.getAttribute("aria-pressed"), "false");
  await p.tap("#drag");
  await cell.evaluate((b) => b.scrollIntoView({ block: "center" }));
  const a = await cell.boundingBox();
  const cdp = await p.context().newCDPSession(p);
  for (const [type, y] of [
    ["touchStart", 10],
    ["touchMove", 35],
    ["touchMove", 65],
    ["touchMove", 73],
    ["touchEnd", 0],
  ])
    await cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: y ? [{ x: a.x + 20, y: a.y + y }] : [],
    });
  await p.waitForFunction(
    () => document.querySelectorAll("[aria-pressed=true]").length === 2,
  );
  await p.tap("#save");
  await p.waitForSelector("#toast");
  assert.match(await cell.innerText(), /۲/);
  await p.tap("#back");
  await p.waitForSelector("#new");
  const desktop = await browser.newPage();
  desktop.setDefaultTimeout(6000);
  desktop.on("pageerror", (e) => errors.push(e.message));
  await desktop.goto(url);
  await desktop.waitForSelector("#grid");
  await desktop
    .locator('[data-i="3"]')
    .evaluate((b) => b.scrollIntoView({ block: "center" }));
  const from = await desktop.locator('[data-i="1"]').boundingBox(),
    to = await desktop.locator('[data-i="5"]').boundingBox();
  await desktop.mouse.move(from.x + 10, from.y + 10);
  await desktop.mouse.down();
  await desktop.mouse.move(to.x + 10, to.y + 10);
  await desktop.mouse.up();
  assert.equal(await desktop.locator("[aria-pressed=true]").count(), 4);
  assert.deepEqual(errors, []);
  console.log(
    "PASS: create, mobile layout, tap, save, invite, switch identity, touch drag, overlap, back and desktop mouse drag",
  );
} finally {
  await browser?.close();
  server.close();
}
