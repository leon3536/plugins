# Web storyboard

Give Claude a deck, a document, or an outline. Get back a single HTML file that
scrolls like a page and presents like a deck.

**[Download the example](https://github.com/leon3536/plugins/raw/main/plugins/web-storyboard/skills/web-storyboard/dist/index.html)**
(save the link, then open the file in a browser). It uses placeholder colours.

## Three buttons on every slide

| Button | Key | What it does |
|---|---|---|
| Edit | `e` | Change any text on the slide in place. |
| Full screen | `f` | Present from this slide. |
| Notes | `n` | Read or write speaker notes, in a panel or in a separate window. |

| Edit | Notes |
|---|---|
| ![A slide in edit mode](../../docs/web-storyboard-edit.jpg) | ![The speaker notes panel](../../docs/web-storyboard-notes.jpg) |

The arrow keys move through the slides, and so does scrolling.

## The look

Every deck gets gradients, soft line textures, slide number watermarks, and
panels with light and depth, all built from your own colours. Claude also draws
moving illustrations for slides that explain something. They pause off screen,
and hold still for anyone whose device asks for less motion.

## Good to know

- **Edits stay in your browser until you press Save file.** That writes a new
  HTML file with the edits in it. Share that copy.
- **Editing changes words, not layout.** To add or reorder slides, ask Claude.
- **Speaker notes are inside the file.** Anyone you send it to can read them.
- **It ships no brand.** Claude reads your brand skill, token file, or source
  deck, and asks when there is none.
- **Browsers:** Chrome 111, Safari 16.4, Firefox 113, or later. The automatic
  checks run in Chrome only.

## Install

```
claude plugin marketplace add leon3536/plugins
claude plugin install web-storyboard@leon3536-plugins
```

To use the skill without the plugin, copy the folder `skills/web-storyboard`.

## Build a deck by hand

Needs Node.js.

```
cd skills/web-storyboard
npm install
node scripts/build.mjs                 # writes dist/index.html
```

Edit `deck/app.jsx` for the content. Edit `deck/deck.config.json` for the title,
the brand tokens, and which buttons appear. Then check it:

```
npx playwright install chromium        # once
node scripts/smoke.mjs                 # structure, and that the file is self-contained
node scripts/fit-check.mjs             # every slide fits at seven screen sizes
node scripts/tools-check.mjs           # edit, save, notes, and full screen work
```

[SKILL.md](skills/web-storyboard/SKILL.md) is the guide Claude follows, and
[references](skills/web-storyboard/references) has the detail. Version history
is in the [changelog](CHANGELOG.md).

## Third-party code

Built files include React (MIT), GSAP and @gsap/react
([GSAP standard licence](https://gsap.com/standard-license)), and Lucide icons
(ISC).
