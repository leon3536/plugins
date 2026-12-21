#!/usr/bin/env node
/* ============================================================================
   fit-check.mjs — the check smoke.mjs cannot do: does every slide actually
   fit, at the viewport sizes a panel will use?

   Loads the built file in real Chromium at each viewport, then reports the
   fit scale the runtime had to apply per slide. Anything below 82% means the
   slide is overloaded. Cut content, do not shrink type.

   Viewports are real browser inner sizes, not screen sizes. A maximised
   window on a 1920x1080 display gives roughly 1920x955 once chrome is
   subtracted, which is wider than 16:9. Fullscreen gives the true 1920x1080.

   npm install -D playwright && npx playwright install chromium
   node scripts/fit-check.mjs [path/to/deck.config.json] [--shots]
   ========================================================================== */

import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, resolve, join } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SKILL = resolve(HERE, "..");
const given = process.argv.slice(2).find((a) => !a.startsWith("--"));
const cfgPath = resolve(given || join(SKILL, "deck", "deck.config.json"));
const cfg = JSON.parse(readFileSync(cfgPath, "utf8"));
const file = resolve(dirname(cfgPath), cfg.out || "../dist/index.html");
if (!existsSync(file)) { console.error(`[fit] no build at ${file}`); process.exit(1); }

let chromium;
try { ({ chromium } = await import("playwright")); }
catch {
  console.error("[fit] needs playwright. Run: npm install -D playwright && npx playwright install chromium");
  process.exit(1);
}

const VIEWPORTS = [
  { name: "1280x720   16:9  small laptop fullscreen", width: 1280, height: 720 },
  { name: "1366x625   2.19  1366 laptop, windowed", width: 1366, height: 625 },
  { name: "1440x810   16:9  MacBook fullscreen", width: 1440, height: 810 },
  { name: "1512x832   1.82  MacBook 14 windowed", width: 1512, height: 832 },
  { name: "1920x955   2.01  1080p maximised", width: 1920, height: 955 },
  { name: "1920x1080  16:9  1080p fullscreen", width: 1920, height: 1080 },
  { name: "1920x1200  16:10 fullscreen", width: 1920, height: 1200 },
];

const shots = process.argv.includes("--shots");
const shotDir = join(dirname(file), "shots");
if (shots) mkdirSync(shotDir, { recursive: true });

/* Some environments ship a Chromium that playwright did not download itself,
   and playwright refuses to use it unless told where it is. Point SB_CHROMIUM
   at the binary rather than re-downloading a second copy. */
const exe = process.env.SB_CHROMIUM;
const browser = await chromium.launch(exe ? { executablePath: exe } : {});
let worst = 1, problems = 0, thin = 0;

for (const vp of VIEWPORTS) {
  const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
  const warnings = [];
  page.on("console", (m) => { if (m.type() === "warning") warnings.push(m.text()); });
  await page.goto(pathToFileURL(file).href);
  await page.waitForTimeout(600);

  const rows = await page.evaluate(() => {
    return [...document.querySelectorAll(".sb-slide")].map((s, i) => {
      const inner = s.querySelector(".sb-inner");
      const cs = getComputedStyle(s);
      const avail = window.innerHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      const raw = inner ? inner.getBoundingClientRect().height / (parseFloat(inner.getAttribute("data-sb-scale")) / 100 || 1) : 0;
      const walk = s.classList.contains("sb-walk");
      return {
        n: i + 1,
        title: s.getAttribute("data-title") || "",
        scale: inner && !walk ? (inner.getAttribute("data-sb-scale") || "100%") : "n/a",
        /* A walk section is N screens tall, so measuring its content against
           one viewport is meaningless. Its panels each fill their own screen. */
        fill: walk ? null : avail > 0 ? Math.round((raw / avail) * 100) : 0,
        walk,
      };
    });
  });

  const overflowX = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);

  /* Deck chrome and keyboard control. Both depend on state that settles after
     the first paint, so this is the only place they can honestly be asserted. */
  const chrome = await page.evaluate(() => ({
    dots: document.querySelectorAll(".sb-dots button").length,
    slides: document.querySelectorAll(".sb-slide").length,
    hud: (document.querySelector(".sb-hud .sb-ct") || {}).textContent || "",
    progress: !!document.querySelector(".sb-progress"),
    untitled: [...document.querySelectorAll(".sb-slide")].filter((s) => !s.dataset.title).length,
  }));
  const stepped = await page.evaluate(async () => {
    const before = window.scrollY;
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    await new Promise((r) => setTimeout(r, 1000));
    const after = window.scrollY;
    window.scrollTo(0, 0);
    await new Promise((r) => setTimeout(r, 200));
    return after > before;
  });

  /* Verify the pin actually pins: scroll into the walk, confirm the track moved. */
  const walkOk = await page.evaluate(async () => {
    const w = document.querySelector(".sb-walk");
    if (!w) return "none";
    const track = w.querySelector(".sb-walk-track");
    const top = w.getBoundingClientRect().top + window.scrollY;
    window.scrollTo(0, top + (w.offsetHeight - window.innerHeight) * 0.5);
    await new Promise((r) => setTimeout(r, 250));
    const moved = /translate3d\(-\d/.test(getComputedStyle(track).transform) ||
      (getComputedStyle(track).transform !== "none" && !/matrix\(1, 0, 0, 1, 0, 0\)/.test(getComputedStyle(track).transform));
    const stuck = Math.abs(w.querySelector(".sb-walk-vp").getBoundingClientRect().top) < 2;
    window.scrollTo(0, 0);
    return moved && stuck ? "ok" : `moved=${moved} pinned=${stuck}`;
  });

  console.log("\n" + vp.name);
  console.log("  " + "slide".padEnd(28) + "fill   scale");
  for (const r of rows) {
    const sc = parseFloat(r.scale) / 100 || 1;
    if (!r.walk && sc < worst) worst = sc;
    const over = !r.walk && (sc < 0.82 || r.fill > 118);
    /* The failure nobody checks for. A slide at 30% fill is not "safe", it is
       a slide with nothing on it, and a run of them reads as padding.

       The bookends are exempt. A title and a closing slide are supposed to
       breathe, and flagging them trains you to ignore the warning. */
    const bookend = r.n === 1 || r.n === rows.length;
    const under = !r.walk && !bookend && r.fill !== null && r.fill < 38;
    if (over) problems++;
    if (under) thin++;
    const note = over ? "   <-- overloaded" : under ? "   <-- thin, add or merge" : "";
    console.log("  " + `${r.n}. ${r.title}`.slice(0, 27).padEnd(28) +
      String(r.walk ? "walk" : r.fill + "%").padEnd(7) + r.scale + note);
  }
  if (chrome.dots !== chrome.slides) {
    problems++;
    console.log(`  FAIL dot rail has ${chrome.dots} dots for ${chrome.slides} slides`);
  }
  if (chrome.untitled) { problems++; console.log(`  FAIL ${chrome.untitled} slide(s) have no data-title`); }
  if (!chrome.progress) { problems++; console.log("  FAIL no progress bar"); }
  if (!/\d+ \/ \d+/.test(chrome.hud)) { problems++; console.log(`  FAIL HUD counter reads "${chrome.hud}"`); }
  if (!stepped) { problems++; console.log("  FAIL ArrowDown did not advance the deck"); }
  if (overflowX) { problems++; console.log("  FAIL horizontal overflow at this viewport"); }
  if (walkOk !== "ok" && walkOk !== "none") { problems++; console.log("  FAIL walk pin: " + walkOk); }
  if (warnings.length) warnings.slice(0, 4).forEach((w) => console.log("  warn " + w));

  if (shots) await page.screenshot({ path: join(shotDir, `${vp.width}x${vp.height}.png`), fullPage: false });
  await page.close();
}

await browser.close();
console.log(`\nworst fit scale: ${Math.round(worst * 100)}%   problems: ${problems}   thin slides: ${thin}`);
if (thin) console.log("thin slides are a warning, not a failure. They still print as half-empty screens.");
if (shots) console.log(`screenshots: ${shotDir}`);
process.exit(problems ? 1 : 0);
