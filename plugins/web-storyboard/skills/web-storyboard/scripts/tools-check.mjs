#!/usr/bin/env node
/* ============================================================================
   tools-check.mjs — do the three slide buttons actually work?

   Drives a built file in real Chromium: edits a slide, reloads, saves the
   file, opens the saved copy on its own, then checks notes and full screen.

   npm install playwright && npx playwright install chromium
   node scripts/tools-check.mjs [path/to/deck.config.json]

   Leaves the deck alone. The saved copy goes to a temp folder.
   ========================================================================== */

import { readFileSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve, join } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL, fileURLToPath } from "node:url";

const SKILL = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const cfgPath = resolve(process.argv[2] || join(SKILL, "deck", "deck.config.json"));
const cfg = JSON.parse(readFileSync(cfgPath, "utf8"));
const file = resolve(dirname(cfgPath), cfg.out || "../dist/index.html");
if (!existsSync(file)) { console.error(`[tools] no build at ${file}`); process.exit(1); }
if (cfg.tools === false || Array.isArray(cfg.tools)) {
  console.log("[tools] this deck hides some of the buttons, so there is nothing to check.");
  process.exit(0);
}

let chromium;
try { ({ chromium } = await import("playwright")); }
catch { console.error("[tools] needs playwright. Run: npm install playwright && npx playwright install chromium"); process.exit(1); }

let fails = 0;
const check = (ok, msg) => { console.log(`  ${ok ? "ok  " : "FAIL"} ${msg}`); if (!ok) fails++; };

const exe = process.env.SB_CHROMIUM;
const browser = await chromium.launch(exe ? { executablePath: exe } : {});
const tmp = mkdtempSync(join(tmpdir(), "sb-tools-"));
const context = await browser.newContext({ viewport: { width: 1440, height: 810 } });
/* The save dialog is outside the page and cannot be driven from here. Removing
   it exercises the download path, which writes the same bytes. */
await context.addInitScript(() => { delete window.showSaveFilePicker; });

async function open(path) {
  const page = await context.newPage();
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(e.message));
  await page.goto(pathToFileURL(path).href);
  await page.waitForTimeout(1200);
  return page;
}
const WORDS = "Edited <b>here</b> & kept";
const stepTo = (page, i) => page.evaluate((n) => {
  const s = document.querySelectorAll(".sb-slide")[n];
  window.scrollTo(0, s.getBoundingClientRect().top + window.scrollY);
}, i).then(() => page.waitForTimeout(500));

console.log(`[tools] ${file}`);
const page = await open(file);
const slides = page.locator(".sb-slide");
const count = await slides.count();

const perSlide = await slides.evaluateAll((all) => all.map((s) => s.querySelectorAll(".sb-tool").length));
check(perSlide.every((n) => n === 3), `three buttons on each of ${count} slides`);

/* ---- edit ---- */
const heading = slides.nth(1).locator("h1, h2").first();
await stepTo(page, 1);
const parked = await page.evaluate(() => scrollY);
const before = await heading.innerText();
await slides.nth(1).locator('[data-sb-tool="edit"]').click();
/* A mouse click, because locator.click() scrolls the page to its target. */
const box = await heading.boundingBox();
await page.mouse.click(box.x + 40, box.y + box.height / 2);
await page.keyboard.press("ControlOrMeta+A");
await page.keyboard.type(WORDS);
await page.waitForTimeout(600);
check((await heading.innerText()) === WORDS, "typing replaces the heading, and markup is typed as text");
const y = await page.evaluate(() => scrollY);
check(Math.abs(y - parked) < 5, "a title that gets shorter does not scroll the deck");
await page.keyboard.press("ArrowDown");
await page.keyboard.press("Space");
await page.waitForTimeout(600);
check(Math.abs((await page.evaluate(() => scrollY)) - y) < 5, "arrow and space move the caret, not the deck, while editing");
await page.keyboard.press("Backspace");
await page.keyboard.press("Escape");
check((await page.locator("[contenteditable]").count()) === 0, "Escape leaves edit mode");

await page.reload();
await page.waitForTimeout(1200);
check((await heading.innerText()).trim() === WORDS, "the edit is still there after a reload");

/* ---- counters: an edited figure must not be overwritten by its own animation ---- */
const statAt = await slides.evaluateAll((all) => all.findIndex((s) => s.querySelector("[data-sb-final]")));
if (statAt >= 0) {
  await stepTo(page, statAt);
  const stat = slides.nth(statAt).locator("[data-sb-final]").first();
  await slides.nth(statAt).locator('[data-sb-tool="edit"]').click();
  await stat.click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("42 ideas");
  await page.keyboard.press("Escape");
  await page.reload();
  await page.waitForTimeout(800);
  await stepTo(page, statAt);
  await page.waitForTimeout(1800);
  check((await stat.innerText()) === "42 ideas", "an edited number is not overwritten by its counter");
}

/* ---- notes ---- */
await stepTo(page, 1);
await slides.nth(1).locator('[data-sb-tool="notes"]').click();
const area = page.locator("#sb-notes-text");
check(await area.isVisible(), "the notes button opens the notes panel");
await area.fill("Pause here.");
await page.locator(".sb-sheet-head").click();
await page.keyboard.press("ArrowDown");
await page.waitForTimeout(1300);
check((await area.inputValue()) !== "Pause here.", "the notes follow the deck to the next slide");
const [pop] = await Promise.all([page.waitForEvent("popup"), page.getByRole("button", { name: "Separate window" }).click()]);
await pop.getByRole("button", { name: "Back" }).click();
await page.waitForTimeout(1300);
check((await pop.locator("#t").innerText()) === "Pause here.", "the separate window drives the deck and shows its notes");
await pop.close();

/* ---- save ---- */
await stepTo(page, 1);
await slides.nth(1).locator('[data-sb-tool="edit"]').click();
const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Save file" }).last().click()]);
const saved = join(tmp, "saved.html");
await dl.saveAs(saved);

/* ---- reset ---- */
await page.getByRole("button", { name: "Reset slide" }).click();
check((await heading.innerText()) === before, "Reset slide brings the original text back");
await page.getByRole("button", { name: "Undo" }).click();
check((await heading.innerText()).trim() === WORDS, "and that can be undone");
await page.keyboard.press("Escape");

/* ---- full screen keeps your place ---- */
const last = count - 1;
await stepTo(page, last);
await slides.nth(last).locator('[data-sb-tool="fullscreen"]').click();
await page.waitForTimeout(900);
check(await page.evaluate(() => !!document.fullscreenElement), "the full screen button enters full screen");
await page.evaluate(() => document.exitFullscreen());
await page.waitForTimeout(900);
const off = await slides.nth(last).evaluate((s) => Math.abs(s.getBoundingClientRect().top));
check(off < 5, "and the deck is on the same slide afterwards");

/* ---- the saved copy, opened in a browser that has never seen the deck ---- */
const context2 = await browser.newContext({ viewport: { width: 1440, height: 810 } });
const copy = await context2.newPage();
const copyErrors = [];
copy.on("pageerror", (e) => copyErrors.push(e.message));
await copy.goto(pathToFileURL(saved).href);
await copy.waitForTimeout(1200);
check((await copy.locator(".sb-slide").count()) === count, "the saved file has the same number of slides");
check((await copy.locator(".sb-tools").count()) === count, "and one set of buttons per slide");
check((await copy.locator(".sb-slide").nth(1).locator("h1, h2").first().innerText()).trim() === WORDS, "and the edited heading");
await copy.locator(".sb-slide").nth(1).locator('[data-sb-tool="notes"]').click();
check((await copy.locator("#sb-notes-text").inputValue()) === "Pause here.", "and the edited notes");

/* ---- an edit whose slide was since rewritten must not be applied ---- */
const stale = join(tmp, "stale.html");
writeFileSync(stale, readFileSync(saved, "utf8").replace(/("was":")(?=[^"]*")/g, "$1CHANGED "));
await copy.goto(pathToFileURL(stale).href);
await copy.waitForTimeout(1200);
check((await copy.locator(".sb-slide").nth(1).locator("h1, h2").first().innerText()) === before, "an edit to text that has since changed is skipped");

check(page.errors.length + copyErrors.length === 0, `no page errors ${[...page.errors, ...copyErrors].join(" | ")}`);
await browser.close();
rmSync(tmp, { recursive: true, force: true });
console.log(fails ? `TOOLS FAIL (${fails})` : "TOOLS OK");
process.exit(fails ? 1 : 0);
