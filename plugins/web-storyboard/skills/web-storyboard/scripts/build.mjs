#!/usr/bin/env node
/* ============================================================================
   build.mjs — assemble one self-contained HTML file.

   Reads deck/deck.config.json, inlines the host's tokens, the structure CSS,
   the deck itself, and whichever runtime the mode needs. Writes dist/index.html.

   Two modes, one DOM contract:

     react  (default)  esbuild bundles deck/app.jsx with React and GSAP.
                       The components render the chrome themselves, so the
                       vanilla runtime is NOT inlined.
                       needs: esbuild react react-dom gsap @gsap/react
                              (lucide-react for the icons in the example)

     html   (escape)   deck/slides.html is inlined verbatim and driven by the
                       zero-dependency runtime in assets/storyboard.js.
                       needs: nothing at all.

   The output has no network dependencies in either mode. It opens from a file
   path, from a USB stick, on a plane.

   Flags:
     --config <path>   use a different config file
     --watch           rebuild on change
   ========================================================================== */

import { readFileSync, writeFileSync, mkdirSync, existsSync, watch } from "node:fs";
import { dirname, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SKILL = resolve(HERE, "..");

const argv = process.argv.slice(2);
const flag = (n) => argv.includes(n);
const opt = (n, d) => {
  const i = argv.indexOf(n);
  return i >= 0 ? argv[i + 1] : d;
};

const configPath = resolve(process.cwd(), opt("--config", join(SKILL, "deck", "deck.config.json")));
const DECK = dirname(configPath);

const read = (p) => readFileSync(p, "utf8");
const rel = (p) => resolve(DECK, p);

/* The chrome markup for HTML mode. React mode renders its own equivalent, and
   inlining both would give the reader two dot rails and two progress bars. */
const CHROME = `<div class="sb-progress" aria-hidden="true"></div>
<nav class="sb-dots" aria-label="Slide navigation"></nav>
<div class="sb-hud" aria-hidden="true"><span class="sb-ct">01 / 01</span>&nbsp;&nbsp;<span class="sb-tt"></span></div>
<div class="sb-hint" role="note">scroll, or &darr; &uarr; to step &middot; f for fullscreen &middot; e to edit &middot; n for notes</div>`;

/* A missing marker is a silent-failure trap: the build would "succeed" and
   ship a file with no slides in it. Fail loudly instead. */
function fill(html, marker, value) {
  const token = `<!--sb:${marker}-->`;
  if (!html.includes(token)) throw new Error(`template.html is missing the ${token} marker`);
  return html.replace(token, () => value);
}

/* Fonts and pictures named in a token or deck stylesheet go into the file. */
const MIME = { woff2: "font/woff2", woff: "font/woff", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", svg: "image/svg+xml" };
function inlineUrls(css, dir) {
  return css.replace(/url\((["']?)(?!data:|https?:|#)([^"')]+)\1\)/g, (all, q, path) => {
    const file = resolve(dir, path);
    const mime = MIME[path.split(".").pop().toLowerCase()];
    if (!mime) return all;
    if (!existsSync(file)) throw new Error(`a stylesheet names a file that is not there: ${file}`);
    return `url("data:${mime};base64,${readFileSync(file).toString("base64")}")`;
  });
}

async function bundleJsx(entry) {
  let esbuild;
  try {
    esbuild = await import("esbuild");
  } catch (e) {
    /* A half-installed esbuild reports the same "cannot find package" as a
       missing one, and the two fixes are different. Say both. */
    throw new Error(
      "react mode needs esbuild. Run:\n" +
        "  npm install esbuild react react-dom gsap @gsap/react lucide-react\n" +
        "If it is already installed, its postinstall probably failed. On Windows that\n" +
        "happens when node is not on PATH for npm. Reinstall with node on PATH.\n" +
        "underlying error: " + e.message
    );
  }
  const out = await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    format: "iife",
    minify: true,
    jsx: "automatic",
    /* The oldest browsers with color-mix(), which the CSS already needs. */
    target: ["chrome111", "safari16.4", "firefox113"],
    define: { "process.env.NODE_ENV": '"production"' },
    /* Images imported by a deck go into the file as data URLs, or the result
       would depend on files it does not carry. */
    loader: { ".jpg": "dataurl", ".jpeg": "dataurl", ".png": "dataurl", ".webp": "dataurl", ".gif": "dataurl", ".svg": "dataurl", ".woff2": "dataurl" },
    /* Lets a deck live outside this folder: import from "web-storyboard", and
       find React and GSAP in this folder's node_modules. */
    alias: { "web-storyboard": join(SKILL, "react", "storyboard.jsx") },
    nodePaths: [join(SKILL, "node_modules")],
    write: false,
    logLevel: "warning",
  });
  return out.outputFiles[0].text;
}

async function build() {
  const cfg = JSON.parse(read(configPath));
  const mode = cfg.mode === "html" ? "html" : "react";

  let html = read(join(SKILL, "assets", "template.html"));
  const css = read(join(SKILL, "assets", "textures.css")) + read(join(SKILL, "assets", "storyboard.css"));

  const tokensPath = rel(cfg.tokens || "../assets/tokens.placeholder.css");
  if (!existsSync(tokensPath)) throw new Error(`tokens file not found: ${tokensPath}`);
  const tokens = inlineUrls(read(tokensPath), dirname(tokensPath));
  if (tokensPath.endsWith("tokens.placeholder.css")) {
    console.warn(
      "[build] using PLACEHOLDER tokens. This deck has no brand. Point deck.config.json\n" +
        "        at the host brand's token file before shipping it to anyone."
    );
  }

  let slides = "";
  let bundle = "";
  let runtime = "";
  let chrome = "";

  if (mode === "html") {
    slides = read(rel(cfg.slides || "slides.html"));
    /* One script tag for both. tools.js copies the page before the runtime
       changes it, and a later tag would be missing from that copy. */
    runtime = read(join(SKILL, "assets", "tools.js")) + "\n" + read(join(SKILL, "assets", "storyboard.js"));
    chrome = CHROME;
  } else {
    bundle = await bundleJsx(rel(cfg.jsx || "app.jsx"));
  }

  const extra = cfg.extraCss ? inlineUrls(read(rel(cfg.extraCss)), dirname(rel(cfg.extraCss))) : "";

  /* Which of the three slide buttons to show: true, false, or a list. */
  let bodyAttrs = "";
  if (cfg.tools === false) bodyAttrs = ' data-sb-tools="off"';
  else if (Array.isArray(cfg.tools)) bodyAttrs = ` data-sb-tools="${cfg.tools.join(" ").replace(/[^a-z ]/g, "") || "off"}"`;

  if (cfg.numbers === false) bodyAttrs += ' data-sb-numbers="off"';
  if (cfg.texture === false) bodyAttrs += ' data-sb-texture="off"';

  /* Parsed and re-serialised so a broken file fails here, not in the browser.
     The escape stops any edited text from closing the script tag. */
  const edits = cfg.edits
    ? JSON.stringify(JSON.parse(read(rel(cfg.edits)))).replace(/</g, "\\u003c")
    : "";

  html = fill(html, "body-attrs", bodyAttrs);
  html = fill(html, "edits", edits);
  html = fill(html, "title", cfg.title || "Storyboard");
  html = fill(html, "description", (cfg.description || "").replace(/"/g, "&quot;"));
  html = fill(html, "fonts", cfg.fonts || "");
  html = fill(html, "tokens", tokens);
  html = fill(html, "css", css);
  html = fill(html, "extra-css", extra);
  html = fill(html, "chrome", chrome);
  html = fill(html, "slides", slides);
  html = fill(html, "bundle", bundle);
  html = fill(html, "runtime", runtime);

  const outPath = rel(cfg.out || "../dist/index.html");
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, html, "utf8");

  const kb = (html.length / 1024).toFixed(0);
  const count =
    mode === "html" ? (html.match(/<section[^>]*class="[^"]*sb-slide/g) || []).length : "jsx";
  console.log(`[build] ${outPath}  ${kb} kB  ${mode} mode  ${count} slides`);

  if (/<(script|link)[^>]+(src|href)="https?:/.test(html)) {
    console.warn("[build] this file loads something over the network. It will not work offline.");
  }
}

await build();

if (flag("--watch")) {
  console.log("[build] watching deck/, react/, and assets/");
  let t = null;
  const bump = () => {
    clearTimeout(t);
    t = setTimeout(() => build().catch((e) => console.error("[build]", e.message)), 140);
  };
  for (const d of [DECK, join(SKILL, "assets"), join(SKILL, "react")]) {
    if (existsSync(d)) watch(d, { recursive: true }, bump);
  }
}
