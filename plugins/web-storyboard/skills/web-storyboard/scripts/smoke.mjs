#!/usr/bin/env node
/* ============================================================================
   smoke.mjs — headless sanity check on the built file.

   Verifies the DOM contract, the deck chrome, and that the file is genuinely
   self-contained. It cannot verify layout. Run fit-check.mjs for that.

   npm install happy-dom
   node scripts/smoke.mjs
   ========================================================================== */

import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SKILL = resolve(HERE, "..");
const cfgPath = process.argv[2] || join(SKILL, "deck", "deck.config.json");
const cfg = JSON.parse(readFileSync(cfgPath, "utf8"));
const file = resolve(dirname(cfgPath), cfg.out || "../dist/index.html");

if (!existsSync(file)) { console.error(`[smoke] no build at ${file}. Run the build first.`); process.exit(1); }
const html = readFileSync(file, "utf8");

let Window;
try { ({ Window } = await import("happy-dom")); }
catch { console.error("[smoke] needs happy-dom. Run: npm install happy-dom"); process.exit(1); }
/* jsdom hangs on scroll-driven code. happy-dom is the one that finishes. */

const fails = [];
const warns = [];
const check = (ok, msg) => { if (!ok) fails.push(msg); };

const win = new Window({
  url: "https://local.test/",
  width: 1440,
  height: 810,
  settings: { disableJavaScriptFileLoading: true, disableCSSFileLoading: true },
});
const errs = [];
win.addEventListener("error", (e) => errs.push(e.message || String(e)));

/* happy-dom has no canvas drawing and no SVG transform lists, and GSAP and
   canvas illustrations use both. Without these stand-ins, every deck with a
   drawing would report errors that no browser has. */
const anything = () => new Proxy(function () {}, {
  get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === "data" ? [] : anything()),
  apply: () => anything(),
  set: () => true,
});
win.HTMLCanvasElement.prototype.getContext = () => anything();
Object.defineProperty(win.SVGElement.prototype, "transform", {
  configurable: true,
  get: () => ({ baseVal: { numberOfItems: 0, consolidate: () => null } }),
});

/* Write the shell without scripts, then eval each inline script in order.
   happy-dom 14 executed scripts written through document.write. happy-dom 20
   does not, and fails silently, which reads as "the runtime is broken" rather
   than "the test harness changed". Evaluating explicitly works on both and
   surfaces syntax errors instead of swallowing them. */
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
win.document.write(html.replace(/<script>[\s\S]*?<\/script>/g, ""));
for (const s of scripts) {
  if (!s.trim()) continue;
  try { win.eval(s); } catch (e) { errs.push("script: " + e.message); }
}
await new Promise((r) => setTimeout(r, 400));

const d = win.document;
const slides = [...d.querySelectorAll(".sb-slide")];
const walks = [...d.querySelectorAll(".sb-walk")];
const walkPanels = [...d.querySelectorAll(".sb-walk-panel")];
const expect = cfg.expect || {};

check(errs.length === 0, `runtime errors: ${errs.join(" | ")}`);

/* happy-dom does not drive React's scheduler, so a JSX build renders nothing
   here even though it renders correctly in a browser. Verified in Chromium.
   Do the static checks, say plainly that the DOM ones were skipped, and send
   the caller to fit-check.mjs rather than reporting a false failure. */
const jsxMode = cfg.mode !== "html";   /* react is the default mode */
const domTestable = !(jsxMode && slides.length === 0);

if (!domTestable) {
  warns.push("react mode: happy-dom cannot drive React's scheduler, so DOM assertions were skipped. fit-check.mjs covers them in real Chromium.");
  check(/createRoot|__reactContainer|react/i.test(html), "react build contains no React bundle. The esbuild step produced nothing.");
  check(/id=["']sb-root/.test(html), "react build has no #sb-root mount point");
} else {
  check(slides.length > 0, "no .sb-slide sections found");
  if (expect.slides) check(slides.length === expect.slides, `expected ${expect.slides} slides, found ${slides.length}`);
  if (expect.walkPanels) check(walkPanels.length === expect.walkPanels, `expected ${expect.walkPanels} walk panels, found ${walkPanels.length}`);

  /* The dot rail is built from React state that settles on an animation frame.
     happy-dom renders the tree but does not reliably run that frame, so a zero
     here in react mode is a harness artifact, not a broken deck. fit-check.mjs
     asserts it for real in Chromium. In html mode the runtime builds the rail
     synchronously, so it is a genuine failure there. */
  const dotCount = d.querySelectorAll(".sb-dots button").length;
  if (dotCount !== slides.length) {
    const msg = `dot rail has ${dotCount} dots for ${slides.length} slides`;
    if (jsxMode) warns.push(msg + " (react mode: verified by fit-check.mjs instead)");
    else fails.push(msg);
  }

  slides.forEach((s, i) => {
    if (!s.getAttribute("data-title")) fails.push(`slide ${i + 1} has no data-title, so the dot rail and HUD are blank`);
    if (!s.classList.contains("sb-walk") && !s.querySelector(".sb-inner"))
      fails.push(`slide ${i + 1} has no .sb-inner, so fit-to-viewport cannot protect it`);
  });

  /* tools.js adds these itself, so they exist only if it mounted. */
  if (cfg.tools !== false && !Array.isArray(cfg.tools)) slides.forEach((s, i) => {
    const n = s.querySelectorAll(".sb-tools [data-sb-tool]").length;
    if (n !== 3 && !jsxMode) fails.push(`slide ${i + 1} has ${n} tool buttons, expected 3`);
  });

  /* One h2 per slide keeps the deck readable and the fit scaler honest. */
  slides.forEach((s, i) => {
    const heads = s.querySelectorAll("h1, h2").length;
    if (heads > 1 && !s.classList.contains("sb-walk")) warns.push(`slide ${i + 1} has ${heads} headings. One idea per slide.`);
  });

  walks.forEach((w, i) => {
    const n = w.querySelectorAll(".sb-walk-panel").length;
    if (!w.querySelector(".sb-walk-vp > .sb-walk-track")) fails.push(`walk ${i + 1} is missing .sb-walk-vp > .sb-walk-track, so the pin will not work`);
    if (n < 2) fails.push(`walk ${i + 1} has ${n} panels. A walk needs at least two.`);
  });
}

/* The pin dies silently if either of these regresses. Both are static. */
check(/\.sb-walk\{[^}]*place-items:\s*normal/s.test(html),
  "the place-items:normal reset on .sb-walk is gone. Chromium will shrink-wrap the sticky viewport and the pin will stop moving.");
check(/\.sb-walk-vp\{[^}]*width:\s*100%/s.test(html),
  "the explicit width on .sb-walk-vp is gone. The walk track can no longer compute its scroll distance.");

/* Both runtimes in one file means two dot rails, two progress bars, and two
   keyboard handlers fighting over every arrow press. The build separates them;
   this is the assertion that says so. */
const hasVanilla = /Storyboard\s*=\s*\{[\s\S]{0,400}goToSlide/.test(html);
const hasReact = /createRoot|__reactContainer/.test(html);
check(!(hasVanilla && hasReact), "both the vanilla runtime and the React bundle are inlined. The deck will render two sets of chrome.");

/* A comment that swallows the first declaration after it is invisible in review
   and silently turns every title into 16px body text. It shipped once. */
check(/\*\/\s*--sb-h1:/.test(html), "--sb-h1 does not directly follow a closed comment in storyboard.css. The title size is not being set.");
check(html.includes("SBTools"), "tools.js is not in the build. Slides will have no edit, full screen, or notes buttons.");
check(/<script type="application\/json" id="sb-edits">/.test(html), "the #sb-edits block is gone from template.html. Saved files will lose their edits.");

/* Self-contained means self-contained. A CDN reference breaks the offline demo. */
const externals = [...html.matchAll(/<(?:script|link|img)[^>]+(?:src|href)="(https?:\/\/[^"]+)"/g)].map((m) => m[1]);
if (externals.length) warns.push(`loads ${externals.length} external file(s): ${externals.slice(0, 3).join(", ")}`);

check(/scroll-behavior:\s*auto/.test(html), "CSS scroll-behavior is not auto. Native smooth scroll fights the runtime and stutters.");
check(/overflow-x:\s*clip/.test(html), "body overflow-x should be clip. hidden breaks position:sticky and the walk stops pinning.");

console.log(JSON.stringify({
  file, slides: slides.length, walks: walks.length, walkPanels: walkPanels.length,
  dots: d.querySelectorAll(".sb-dots button").length, sizeKb: +(html.length / 1024).toFixed(0),
}, null, 2));

warns.forEach((w) => console.warn("  warn  " + w));
fails.forEach((f) => console.error("  FAIL  " + f));
console.log(fails.length ? "SMOKE FAIL" : "SMOKE OK");
process.exit(fails.length ? 1 : 0);
