---
name: web-storyboard
description: Build a scroll-native web storyboard from a deck, a document, or an outline. Produces one self-contained HTML file that scrolls like a page and presents like a deck, with edit, full screen, and speaker notes buttons on every slide. Use when collateral needs to be a link rather than a file, when a presentation needs motion a pptx cannot carry, or when someone asks to turn a deck, PDF, one-pager, or report into a web version, a scrollytelling page, or an interactive story. React and GSAP, static output, no server. Ships no brand values of its own. It reads colour and type from a brand skill or token file, and asks for one when none is supplied.
---

# Web storyboard

Turn source material into one HTML file that scrolls like a story and steps
like a deck. Arrow keys advance, including through the sub-steps of a pinned
sequence. Every slide carries three translucent buttons: edit in place, full
screen, and speaker notes. The output is static: no server, no network at
runtime, opens from disk.

**Check first:** `references/polish.md` must exist in this skill's folder. If it
does not, only SKILL.md was updated and the rest is an older version. Say so,
and get the full folder from https://github.com/leon3536/plugins
(`plugins/web-storyboard/skills/web-storyboard`) before building.

## Before anything else: get the brand

**This skill ships no colours and no fonts.** Its gradients and textures are
mixed from the host's own colours. Every visual value resolves through a `--sb-*` custom property supplied by the host. That is what
makes one storyboard engine work for any brand, and it is not negotiable.

Before building, resolve tokens in this order:

1. **A brand skill in the session.** If one exists for the relevant company,
   invoke it and take the palette, type, and logo rules from there.
2. **A token file or design system in the project.** A `design-system.md`,
   `brand.md`, or an existing themed HTML file whose `:root` block you can read.
3. **The source file itself.** A `.pptx` carries its theme in
   `ppt/theme/theme1.xml`. See `references/theming.md` for the mapping.
4. **Ask.** If none of the above is available, ask which brand this is for and
   whether there is a palette, a deck template, or a site to match.

Only after all four come up empty, build with
`assets/tokens.placeholder.css` and say plainly that the output is unbranded
and needs a token file before anyone sees it. The build prints the same
warning. Never invent a palette and present it as the brand.

## The level of finish

Work at high effort on the look by default. Do not wait to be asked. Read
`references/polish.md` before writing the first slide. In short:

- Gradients, shading, soft texture, and a slide number watermark are on by
  default. Leave them on unless the brand forbids them.
- Tune the palette so one colour leads and the rest support it.
- Build the fonts into the file.
- Give any slide that explains something a drawing that moves, and make the
  motion be the explanation.
- Screenshot every slide and look at it before handing the deck over.

## When to use it, and when not to

Use it when the deliverable needs to be a link, when the argument has a
sequence that benefits from motion, or when a static export loses the point.

Do not use it when the audience needs to restructure the deck (edit mode changes
words, not layout), when it will be presented offline from a stranger's laptop, or when the content is a document
in disguise. Twenty dense slides is a report; scrolling will not rescue it.

Both can exist. Write the content once and render it twice: the deck file is
the leave-behind, the storyboard is the link. State which one is the
deliverable, or you will produce two half-finished artifacts.

## Quick start

```
npm install          # versions are in package.json
node scripts/build.mjs          # writes dist/index.html
```

Edit `deck/app.jsx`. It is a complete worked example that uses every primitive
the library ships, so building and opening it once shows you the whole surface.
Point `deck/deck.config.json` at the host's token file before you ship.

The zero-dependency escape hatch, for when npm is unavailable or the deck is
five static slides:

```
node scripts/build.mjs --config deck/deck.html.config.json
```

That mode reads hand-written markup from `deck/slides.html`, needs no packages
at all, and produces a 117 kB file instead of 449 kB. Both modes emit the same
class names, so the same scripts verify either one and switching modes never
means rewriting a deck.

### Keep the deck outside the skill folder

A deck can live in any folder. Give it its own `deck.config.json`, whose paths
are relative to that file, and import from the package name:

```
import { Slide, Grid, Panel } from "web-storyboard";
import photo from "./photo.jpg";      // inlined as a data URI

node scripts/build.mjs --config /path/to/deck.config.json
node scripts/smoke.mjs /path/to/deck.config.json
node scripts/fit-check.mjs /path/to/deck.config.json
node scripts/tools-check.mjs /path/to/deck.config.json
```

Do this for any real deck, so that updating the skill never overwrites it.

## The model

One file. No network at runtime.

| Path | What it is |
|---|---|
| `react/storyboard.jsx` | The component library. Emits the DOM contract, holds no brand values. |
| `react/motion.js` | GSAP primitives: reveal, stagger, counter, parallax, walk, hero pin, glide. |
| `react/useStoryboard.js` | Fit scaling, the step model, keyboard control, the refresh triggers. |
| `assets/storyboard.css` | Layout, canvases, the fluid scale, polish. Every value is a token. |
| `assets/storyboard.js` | The vanilla runtime. HTML mode only. |
| `assets/tools.js` | The edit, full screen, and notes buttons. Both modes. |
| `assets/template.html` | The shell, with marker comments the build fills. |
| `scripts/build.mjs` | Inlines everything into `dist/index.html`. |

Read `references/react-api.md` for the component and hook reference,
`references/motion.md` for the animation catalog and when each move earns its
place.

## Building from a source file

Map the source, do not port it. Extract the argument first, then choose slides.
A twenty-slide deck becomes ten to twelve storyboard slides, because scrolling
already does what half of those slides were doing.

| Source element | Storyboard equivalent |
|---|---|
| Title slide | `<Slide canvas="deep">`, one heading, one lead, two chips |
| Section divider | A canvas change. Deep to light reads as a chapter break. |
| Agenda slide | Delete it. The dot rail and the HUD are the agenda. |
| Four-box layout | `<Grid cols={4}>` of `<Panel>` |
| Build animation across slides | One `<Walk>` with a panel per build step |
| Big-number slide | `<Stat>` with a value that ticks up |
| Architecture diagram | `<Flow>`, or inline SVG in a `<Panel>`. Never a raster. |
| Dense table | `<Table>`, six rows visible, the rest to an appendix |
| Speaker notes | `notes` on `<Slide>`, `<Walk>`, or `<WalkPanel>`. Carry them over. |
| Appendix | Keep it, after the close. |

`references/from-source.md` has the extraction procedure per format: pptx, pdf,
docx, and markdown.

## The authoring contract

Both runtimes read these and nothing else.

| Markup | Meaning |
|---|---|
| `section.sb-slide[data-title]` | One slide. The title feeds the dot rail and HUD. |
| `.sb-inner` | The content box. Fit scaling protects it. Every slide needs one. |
| `.sb-c-deep` `.sb-c-dark` `.sb-c-light` `.sb-c-white` | Canvas. Rebinds foreground tokens locally. |
| `.sb-slide.sb-walk` | Pinned horizontal sequence. Needs `.sb-walk-vp > .sb-walk-track > .sb-walk-panel`. |
| `aside.sb-notes` | Speaker notes for the slide or walk panel it sits in. Never shown on the slide. |
| `[data-sb-edit="off"]` | Lock this element against edit mode. |
| `body[data-sb-tools="off"]` | No slide buttons. Set it with `tools` in the config. |
| `body[data-sb-fit="off"]` | Disable fit scaling. |
| `body[data-sb-chrome="off"]` | Drop the progress bar, dots, HUD, and hint. |
| `body.sb-debug` | Outline the content box and flag any slide that got shrunk. |

Full recipes with markup are in `references/authoring.md`.

## The three slide buttons

On by default. `"tools"` in `deck.config.json` takes `true`, `false`, or a list
such as `["fullscreen", "notes"]`. Read `references/tools.md` before changing
them, or when someone sends back a deck they edited.

Tell the person these three things when you hand a deck over:

- **Edits stay in their browser** until they press Save file. That writes a new
  HTML file, and that copy is the one to share.
- **Notes are in the file.** Anyone with the link can read them. Leave them out
  of a copy that goes to an audience.
- **To rebuild after they have edited,** you need their saved file. Its edits
  are JSON in `#sb-edits`. Fold them into the source first, or they are lost.

## Icons

`<Panel icon={Rocket}>` takes any SVG icon component. The example uses
`lucide-react`, and only the icons imported are bundled.

## Verify, in this order

```
node scripts/build.mjs        # must report the mode and a plausible size
node scripts/smoke.mjs        # DOM contract, offline check, no double runtime
node scripts/fit-check.mjs    # real Chromium at seven viewport sizes
node scripts/tools-check.mjs  # edits, saves, reopens, notes, full screen
```

```
npx playwright install chromium    # once, for fit-check and tools-check
```

If a Chromium already exists that playwright did not download, point
`SB_CHROMIUM` at the binary rather than fetching a second copy.

`fit-check.mjs` is the only check that sees layout. It reports a fill
percentage per slide per viewport, fails on horizontal overflow, on a broken
walk pin, on a missing dot rail, and on arrow keys that do not advance.

Read its two numbers as a pair:

- **Anything scaled below 82%** is an overloaded slide. Cut content. Do not
  shrink type to hide it, and never lower the fit floor.
- **Anything under 38% fill** is a slide with nothing on it. Add a point, add
  the figure that sizes it, or merge it with its neighbour. Bookends are
  exempt: a title slide is supposed to breathe.

No script replaces one pass in a real browser. Open `dist/index.html`,
scroll it once, then press `f` and step it with the arrow keys.

## Rules that are not style opinions

These come from failures that cost hours to diagnose. `references/motion.md`
and `references/fit-and-scroll.md` explain each one.

- **Never pass an explicit `undefined` into a GSAP config.** GSAP merges its
  defaults with `if (!(key in vars))`, so `toggleActions: cond ? "x" : undefined`
  leaves the key present and the default skipped, and ScrollTrigger throws
  inside minified code with a useless stack. Build the object conditionally.
- **Sticky does the pinning, not `pin: true`.** Sticky lays out correctly
  before JS runs and has no pin-spacer to desynchronise on resize.
- **Never clip an ancestor of a sticky element.** `overflow: hidden` anywhere
  above it kills the pin silently. `body` uses `overflow-x: clip` for exactly
  this reason.
- **Never set `scroll-behavior: smooth`** while the runtime tweens scroll. Two
  scroll owners stutter at the end of every jump.
- **Measure after fonts load.** Every scroll target is a pixel offset. Without
  the `document.fonts.ready` refresh the deck lands half a slide off.
- **Give images explicit width and height.** An unsized image is the same bug
  as an unloaded font.
- **Reduced motion is a mode, not a courtesy.** A reveal that never fires
  leaves an invisible slide, which is the worst failure available.

## Before shipping

- Tokens point at the host brand's file, not the placeholder. The build warns.
- Every slide has a `data-title`. A blank one leaves a hole in the dot rail.
- Every slide looked at in a screenshot, against the list in `references/polish.md`.
- One heading per slide. `smoke.mjs` warns when there are more.
- `fit-check.mjs` clean at 1366x625 and 1920x1200, the two hostile extremes.
- The file opens from disk with the network off.
- Reduced motion honoured, and the deck still reads complete with it on.
- Print to PDF gives one slide per page. It is a fallback, not the deliverable.
- Say which artifact is the deliverable if a deck file also exists.

## References

| File | Read it when |
|---|---|
| `references/react-api.md` | Writing a deck. Every component, prop, and hook. |
| `references/polish.md` | Every deck, before the first slide. Palette, texture, fonts, moving drawings. |
| `references/motion.md` | Choosing or tuning a move. The catalog and the budget. |
| `references/tools.md` | The slide buttons: editing, saving, notes, bringing edits back. |
| `references/authoring.md` | Structuring the argument, canvas rhythm, content budgets. |
| `references/fit-and-scroll.md` | Sizing, viewports, smooth scrolling, debugging a dead pin. |
| `references/theming.md` | Wiring a brand in, or deriving tokens from a pptx theme. |
| `references/from-source.md` | Extracting content from pptx, pdf, docx, or markdown. |
| `references/integration.md` | Grafting this into an existing skill that owns the brand. |
