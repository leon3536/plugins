# Theming

This skill ships structure, motion, and build tooling. It ships no brand.
Colour, type, and canvas come from a token file the host supplies.

That separation is the whole point. It is what lets one storyboard engine serve
every brand you will ever build for, and it is why you must never paste a hex
code into `storyboard.css`, `storyboard.jsx`, or a deck.

---

## Getting the tokens

Work down this list. Stop at the first one that produces real values.

### 1. A brand skill in the session

If a skill exists for the company in question, invoke it and take the palette,
type scale, logo rules, and voice from there. A brand skill is the source of
truth and it usually knows things a palette does not: which colour is reserved
for emphasis, when the logo may sit on a dark field, how the wordmark is
spaced.

### 2. A design system in the project

Look for `design-system.md`, `brand.md`, a `tokens.css`, or an existing themed
HTML file with a `:root` block you can read. An earlier deliverable that already
matches the brand is often the fastest correct answer.

### 3. The source file's own theme

A `.pptx` is a zip. Its theme lives in `ppt/theme/theme1.xml`:

```
unzip -p deck.pptx ppt/theme/theme1.xml
```

| Theme entry | Token |
|---|---|
| `a:majorFont` | `--sb-font-head` |
| `a:minorFont` | `--sb-font` |
| `a:accent1` | `--sb-accent-light` and `--sb-accent-dark` |
| `a:accent2` | `--sb-action` |
| `a:dk1` | `--sb-ink` |
| `a:dk2` | `--sb-canvas-dark` base |
| `a:lt2` | `--sb-canvas-light` |

Accents almost always need a lightness shift for dark canvases. A brand blue
tuned for white paper is too dark on a deep canvas. **Lift it, do not saturate
it**: raise lightness and hold hue, or the brand colour becomes a different
colour.

A PDF gives you less. Sample the palette from a rendered page and treat the
result as a proposal to confirm, not as the brand.

### 4. Ask

If the first three come up empty, ask. One question covers it: which brand is
this for, and is there a palette, a deck template, or a site to match?

Only when that also comes up empty, build with `tokens.placeholder.css` and say
plainly that the output is unbranded. The build prints the same warning on
every run. Never invent a palette and present it as the brand.

---

## The token contract

Point `deck.config.json` at the host token file:

```json
{ "tokens": "../../brand/tokens.css" }
```

Every property is optional. `storyboard.css` carries a neutral fallback for
each, so a partial token file still renders. Define what your brand actually
specifies and leave the rest.

| Token | Used for |
|---|---|
| `--sb-font`, `--sb-mono` | Body type, and the mono used by kickers, chips, labels, and HUD |
| `--sb-font-head`, `--sb-head-weight` | Optional. Heading and stat face, and its weight. Default: `--sb-font` at 600 |
| `--sb-bg` | Page background behind everything |
| `--sb-canvas-deep` / `-dark` / `-light` / `-white` | The four slide canvases. Any background value, gradients included |
| `--sb-fg-dark`, `--sb-muted-dark`, `--sb-line-dark`, `--sb-accent-dark` | Foreground set on dark canvases |
| `--sb-fg-light`, `--sb-muted-light`, `--sb-line-light`, `--sb-accent-light` | Foreground set on light canvases |
| `--sb-surface`, `--sb-surface-line`, `--sb-ink`, `--sb-panel-head`, `--sb-elev`, `--sb-elev-hover`, `--sb-bullet` | Panels, which stay light on every canvas |
| `--sb-action`, `--sb-action-deep`, `--sb-action-fg` | The reserved emphasis colour, its darker pair, and text on it |
| `--sb-gradient`, `--sb-gradient-action`, `--sb-gradient-text` | Strips, the progress bar, underlines, gradient text |
| `--sb-chip-bg`, `--sb-chip-fg`, `--sb-chip-action-bg`, `--sb-chip-action-fg` | Chips |
| `--sb-chip-fg-light`, `--sb-chip-action-fg-dark` | Optional. Chip text on the canvas the main pair is too faint for. Default: the accent, and the action colour |
| `--sb-action-text-light` | Optional. Big numbers and the punch line on a light canvas. Default: `--sb-action-deep` |
| `--sb-ico` | Optional. Panel icons. Default: `--sb-accent-light` |
| `--sb-dot`, `--sb-dot-on`, `--sb-wm` | Dot rail and the hand-placed ghost numeral |
| `--sb-glow-1`, `--sb-glow-2`, `--sb-num` | Optional. The two background glows and the slide number. Default: the accent and action colours |
| `--sb-art-bg`, `--sb-art-fg` | Optional. The stage behind a moving drawing |

### Colour discipline

`--sb-action` is the emphasis colour. Reserve it for three things: the active
dot, the one number that matters, and the single call to action. Everything
else uses `--sb-accent`. Spend the action colour in a fourth place and the
emphasis is gone.

### Contrast

The usual failure is muted text on a deep canvas. Check `--sb-muted-dark`
against `--sb-canvas-deep` and `--sb-muted-light` against `--sb-canvas-light`,
both at 4.5:1. Panels are a fixed light surface on every canvas, so panel text
only needs checking once.

---

## When the host uses different names

Do not rename the host's tokens. Add an adapter that maps them:

```css
/* storyboard-adapter.css */
:root{
  --sb-font:         var(--brand-font-sans);
  --sb-accent-light: var(--brand-primary-600);
  --sb-accent-dark:  var(--brand-primary-300);
  --sb-action:       var(--brand-accent);
  --sb-canvas-light: var(--brand-surface-2);
}
```

Set `"tokens": "../assets/storyboard-adapter.css"` and `@import` the host file
at the top of it. One adapter is easier to fix than fifty renames, and it
survives the host's next brand update.

---

## Fonts

Leave `"fonts"` empty in the config for a genuinely offline file. A
`<link>` to a font CDN breaks the one property that makes this format useful:
that it opens from a USB stick on a plane.

Two ways to get real brand type into an offline file:

- **Name the family and fall back.** `--sb-font: "Founders Grotesk", system-ui,
  sans-serif`. Correct on machines that have it, sane everywhere else. Fine for
  an internal audience on managed laptops.
- **Build the font in.** Put a woff2 beside the token file and name it in an
  `@font-face` with a relative `url()`. The build inlines it. A variable Latin
  subset is roughly 30 to 45 kB. This is the default choice, because the deck
  then looks the same on every machine. Check that the licence allows it.

Never ship a webfont URL and call the file self-contained.

---

## Logos

The skill deliberately ships no logo handling, because a logo is the part of a
brand most easily got wrong: wrong lockup, wrong clear space, wrong colour on
the wrong field.

Get the asset from the brand skill or the brand's own files. Inline it as an
SVG, or as a `data:` URI if it must be a raster. Then place it yourself, once,
usually on the opening slide.

Do not redraw a wordmark by hand, and do not approximate one with type.

---

## Checking your work

```
node scripts/build.mjs      # warns if you are still on the placeholder
```

Then grep the built file for anything that should have been a token:

```
grep -oE "#[0-9a-fA-F]{3,8}" dist/index.html | sort -u | head -40
```

Every hex in that list should be traceable to the token file. Any hex that came
from a component or a slide is a bug: move it into the tokens, then reference
it.

## Type size for a room

The default scale suits a link read on a laptop. For a deck shown on a
projector, raise the scale in the token file. Use `html:root` so it beats the
skill's own `:root`, which loads later:

```css
html:root{
  --sb-body: clamp(15px, calc(1.55 * var(--sb-fit)), 31px);
  --sb-lead: clamp(17px, calc(1.95 * var(--sb-fit)), 38px);
}
```

Run `fit-check.mjs` again afterwards. Bigger type is the quickest way to
overload a slide.
