# Changelog

## 2.1.0

A richer default look, moving drawings, and fixes found by converting a real
34-slide PowerPoint deck.

- New: gradients, soft glows, line textures, film grain, and a large slide
  number behind every slide. On by default, built from your own colours.
- New: panels, tables, chips, and takeaways have light and depth. Arrows carry
  a moving pulse.
- New: `useLoop` and `<Art>` for drawings that move while they are on screen,
  and hold still for people who ask for less motion.
- New: `references/polish.md`, the level of finish Claude works to by default.
- Fonts and pictures named in a token file are built into the deck.
- A deck can live outside the skill folder: `import ... from "web-storyboard"`
  and pass its config path to every script.
- Images and fonts imported by a deck are inlined into the file.
- Headings can use their own typeface and weight: `--sb-font-head` and
  `--sb-head-weight`.
- A panel placed straight after a heading now has space above it.
- Fixed: editing a title so that it wrapped onto fewer lines scrolled the deck
  and cut off the buttons.

## 2.0.0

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
