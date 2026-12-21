# plugins

Plugins for Claude. There is one so far.

## web-storyboard

Turns a deck, a document, or an outline into a single HTML file that scrolls
like a page and presents like a deck. The file needs no server and no network,
so it opens from disk.

![A slide in edit mode](docs/web-storyboard-edit.jpg)

Every slide has three translucent buttons in the top right corner:

| Button | Key | What it does |
|---|---|---|
| Edit | `e` | Change any text on the slide in place. |
| Full screen | `f` | Present from this slide. |
| Notes | `n` | Read or write speaker notes, in a panel or in a separate window for a second screen. |

![Speaker notes](docs/web-storyboard-notes.jpg)

To try it, download
[`dist/index.html`](plugins/web-storyboard/skills/web-storyboard/dist/index.html)
and open it in a browser. It is the worked example, built with placeholder
colours.

### Good to know

- **Edits stay in your browser** until you press Save file. That writes a new
  HTML file with the edits in it, and that is the copy to share.
- **Editing changes words, not layout.** To add or reorder slides, ask Claude to
  change the deck and rebuild it.
- **Speaker notes are inside the file.** Anyone you send it to can read them.
- **It ships no brand.** Claude takes colours and type from your brand skill,
  token file, or source deck, and asks when there is none.

### Install

In Claude Code:

```
claude plugin marketplace add leon3536/plugins
claude plugin install web-storyboard@leon3536-plugins
```

Then ask for what you want, for example "turn this deck into a web storyboard".

To use only the skill, copy the folder
`plugins/web-storyboard/skills/web-storyboard`.

### Build a deck by hand

Needs Node.js.

```
cd plugins/web-storyboard/skills/web-storyboard
npm install
node scripts/build.mjs                 # writes dist/index.html
```

Edit `deck/app.jsx` for the content and `deck/deck.config.json` for the title,
the brand tokens, and which buttons appear. Checks:

```
npx playwright install chromium        # once
node scripts/smoke.mjs                 # structure, and that the file is self-contained
node scripts/fit-check.mjs             # every slide fits at seven screen sizes
node scripts/tools-check.mjs           # edit, save, notes, and full screen work
```

`SKILL.md` is the guide Claude follows. The `references` folder has the detail.

### Changes in 2.1.0

Found by converting a real 34-slide PowerPoint deck.

- A deck can live outside the skill folder: `import ... from "web-storyboard"`
  and pass its config path to every script.
- Images and fonts imported by a deck are inlined into the file.
- Headings can use their own typeface and weight: `--sb-font-head` and
  `--sb-head-weight`.
- A panel placed straight after a heading now has space above it.

### Changes in 2.0.0

- New: edit, full screen, and notes buttons on every slide, and a check for them.
- New: speaker notes on slides and walk panels, icons on panels.
- Updated: React 19.3, GSAP 3.15.1, esbuild 0.28, Lucide 1.94.
- Fixed: slide titles rendered at 16px because a broken comment in the CSS
  swallowed the title size.
- Fixed: the accent bar and background shapes sat on top of the text in React
  decks.
- Fixed: chips, key caps, and big numbers were hard to read on some backgrounds,
  and the slide counter named the wrong slide at the start of a walk.
- Now needs Chrome 111, Safari 16.4, Firefox 113, or later.

### Third-party code

Built files include React (MIT), GSAP and @gsap/react
([GSAP standard licence](https://gsap.com/standard-license)), and Lucide icons
(ISC).
