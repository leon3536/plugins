# Grafting this into an existing skill

Use this when a skill already exists that owns a brand and produces decks, and
you want web output to be one of its modes rather than a separate tool.

This module brings structure, motion, and build tooling. It brings no colours,
no fonts, and no opinions about them. The token contract lives in
`theming.md`; read that first.

---

## What to keep and what to drop

Drop `assets/tokens.placeholder.css`. It exists so the module renders
standalone. The host skill's token file replaces it.

Keep everything else. Nothing in `storyboard.css`, `storyboard.jsx`,
`motion.js`, or `useStoryboard.js` contains a brand value.

## Where the files go

Two layouts work.

**Nested**, when you want the module to stay a unit and update cleanly:

```
host-skill/
  SKILL.md                    <- one section pointing at storyboard/SKILL.md
  assets/tokens.css           <- the host's existing tokens, unchanged
  storyboard/                 <- this folder, unchanged
    deck/deck.config.json     <- tokens: "../../assets/tokens.css"
```

**Merged**, when the host skill is the deck skill and web output is one of its
modes:

```
host-skill/
  SKILL.md                    <- add a "Web storyboard" section, link the refs
  assets/
    tokens.css                <- unchanged
    template.pptx             <- unchanged
    storyboard.css            <- from here
    storyboard.js             <- from here
    tools.js                  <- from here
    storyboard.template.html  <- from here, renamed
  react/                      <- from here, unchanged
  references/
    storyboard-authoring.md
    storyboard-motion.md
    storyboard-fit.md
  scripts/
    build-storyboard.mjs
    smoke-storyboard.mjs
    fit-check.mjs
```

Merged needs two edits in `build.mjs`: `SKILL` resolves one level up from
`scripts/`, and the template filename is hardcoded in the `read()` call. The
React files import each other by relative path, so keep `react/` intact as a
directory whichever layout you pick.

Nested is easier to maintain. Merged reads better to an agent following one
SKILL.md. Pick nested unless the host skill is small.

---

## Wiring into the host SKILL.md

Add a section, not a rewrite:

```markdown
## Web storyboard

For a link-shaped version of the deck, use `storyboard/SKILL.md`. Same content,
scroll-native rendering, one self-contained HTML file. It reads brand values
from `assets/tokens.css`, so it stays in sync with the deck template.

Build:  node storyboard/scripts/build.mjs
Verify: node storyboard/scripts/smoke.mjs, then storyboard/scripts/fit-check.mjs
```

Also state which output is the deliverable. A skill that produces two artifacts
with no ranking produces two half-finished artifacts.

---

## Dependency posture

HTML mode needs nothing. That is deliberate: a skill that requires an npm
install before it can produce anything fails at the worst possible moment.

Everything else is optional and named at the point of use.

| Mode | Needs |
|---|---|
| HTML build | nothing |
| React build | `esbuild`, `react`, `react-dom`, `gsap`, `@gsap/react`, `lucide-react` for the example |
| `smoke.mjs` | `happy-dom` |
| `fit-check.mjs`, `tools-check.mjs` | `playwright` plus a chromium download |

Do not list these as `optionalDependencies`. npm silently swallows a failed
optional install, so a broken `esbuild` reports identically to a missing one
and the two fixes are different.

If the host skill already bundles a headless browser for pptx rendering or PDF
export, reuse it. `fit-check.mjs` accepts `SB_CHROMIUM` as an executable path,
and its checks are a dozen lines of page evaluation that port easily to another
driver.

---

## Keeping the two renderings honest

The failure mode is a storyboard that drifts from the deck until they say
different things.

- Keep the content in one markdown source. Render both from it.
- When a number changes, change it in the source, then rebuild both.
- Do not let the storyboard grow slides the deck does not have.
- Run `smoke.mjs` inside whatever check the host skill already runs.
