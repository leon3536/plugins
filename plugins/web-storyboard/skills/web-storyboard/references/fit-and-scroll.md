# Fit and scroll

How a storyboard sits correctly in a real browser window and scrolls without
jank. Read this before changing anything in `assets/storyboard.css`,
`assets/storyboard.js`, or `react/useStoryboard.js`.

The sizing model in part 1 is shared by both runtimes: it is pure CSS plus a
measure-and-scale pass that exists in each. The scroll rules in part 2 apply to
both. Part 3 describes the pinned walk, whose layout is CSS in both modes; only
the transform differs, and `references/motion.md` covers the GSAP side.

Where this document names a function in `storyboard.js`, React mode has the
same function in `react/useStoryboard.js` under the same name and with the same
contract. `buildSteps` is `useSteps().build`, and `fit` is `useFit()`.

---

## Part 1: sizing

### The viewport is not the screen

A deck is 16:9. A browser window almost never is. Tab strip, address bar, and
bookmarks bar take 90 to 130 pixels of height, so the page area ends up wider
than 16:9 on nearly every screen.

| Setup | Page area | Ratio |
|---|---|---|
| 1366x768 laptop, maximised | 1366x625 | 2.19 |
| 1440x900 MacBook Air, maximised | 1440x757 | 1.90 |
| 1512x982 MacBook 14, maximised | 1512x832 | 1.82 |
| 1920x1080, maximised | 1920x955 | 2.01 |
| 1920x1080, fullscreen | 1920x1080 | 1.78 |
| 1920x1200 16:10, fullscreen | 1920x1200 | 1.60 |
| 3840x2160, maximised | 1920x1015 at 2x DPR | 1.89 |

Two conclusions follow.

**Height is usually the binding constraint.** Anything sized off `vw` alone
overflows on a windowed browser. That is the single most common failure.

**16:10 is the opposite problem.** At 1.60 the width binds instead, so a layout
tuned only for height leaves dead air at top and bottom. You need one scale
that responds to both.

### The fit unit

```css
:root{ --sb-fit: min(1vw, 1.7778vh); }
```

Read it as one percent of the short side of the largest 16:9 box that fits in
the viewport.

- On a true 16:9 viewport, `1vw` and `1.7778vh` are equal.
- Taller than 16:9, including 16:10, the height term is smaller and wins. The
  slide shrinks to fit the height, and the extra width becomes side margin.
- Wider than 16:9, which is every windowed browser, the height term wins again.

Size everything in fit units. Clamp both ends in pixels so small laptops stay
legible and 4K does not blow up:

```css
--sb-h2: clamp(26px, calc(4.0 * var(--sb-fit)), 58px);
```

The scale in `storyboard.css` covers h1, h2, h3, lead, body, micro, and stat.
Add to it rather than writing raw `vw` or fixed `px` anywhere in a slide.

To design against a different aspect, change one number. 16:10 native is
`min(1vw, 1.6vh)`. Widescreen 21:9 is `min(1vw, 2.37vh)`.

### Three layers of defence

1. **The fit unit** keeps proportions constant across viewports.
2. **A content budget** keeps slides from being too full in the first place.
3. **Runtime fit scaling** catches whatever still overflows.

Layer 3 is a safety net. `storyboard.js` measures each `.sb-inner` against the
slide's safe area and applies a `scale()` down to a floor of 0.72, then warns in
the console below 0.82. A slide that lands at 78 percent is not a sizing bug. It
is an editing problem. Cut two bullets.

### Content budgets that hold at 1366x625

Measured against the tightest common viewport, the windowed 1366 laptop.

| Slide type | Budget |
|---|---|
| Title | h1 up to 7 words, one lead line up to 24 words, two chips |
| Standard | One h2 up to 12 words, one lead up to 30 words, one grid |
| Panel grid | 3 or 4 panels. Title up to 4 words, body up to 24 words each |
| 5-up grid | Title plus one number per panel. No prose. |
| Big number | One stat, one caption, one row of three sub-stats |
| Walk panel | One h2, one lead, up to 4 list items |
| Table | 6 rows visible. Anything longer belongs in the appendix. |

A grid deeper than one level breaks these budgets. Do not nest `.sb-grid`
inside `.sb-grid` more than once.

### Safe area

`.sb-slide` pads `6 fit units` vertically and `5` horizontally, which is close
to a PowerPoint content placeholder inset. `.sb-inner` caps at 1480px so text
lines do not run to 200 characters on a wide monitor. Use `.sb-wide` at 1720px
only for tables and timelines. Use `.sb-narrow` at 1080px for text-only slides.

### Fullscreen

Fullscreen is the only way to get a true 16:9 viewport in a browser. The
runtime binds `f` to it and the hint says so. Tell the presenter. It removes
the chrome height problem entirely and is the mode to rehearse in.

---

## Part 2: smooth scrolling

Scroll jank has a small number of causes. All of them are avoidable.

### Rule 1: one owner for scroll animation

Never set `html { scroll-behavior: smooth }` while also animating scroll from
JavaScript. The browser's native smoothing and the script's tween fight, and
the result is a visible stutter at the end of every jump. `storyboard.css`
keeps `scroll-behavior: auto` on purpose and the runtime owns the animation.

The runtime tweens with `requestAnimationFrame` and easeInOutCubic, scaling
duration with distance and capping it at 900ms. It cancels on wheel or touch,
so a user who grabs the scrollbar mid-jump takes over immediately.

### Rule 2: animate transform and opacity, nothing else

Those two are composited on the GPU. Everything else forces layout or paint on
a scroll frame. Never animate `top`, `height`, `width`, `margin`, `box-shadow`,
or `filter` in response to scroll. If a design needs a growing bar, animate
`transform: scaleX()` on a full-width element, not `width`.

Set `will-change: transform` on the handful of elements that actually move,
such as the walk track. Remove it when the animation finishes. The runtime
clears it on revealed elements by setting `will-change: auto` in the `.sb-in`
state. Leaving `will-change` on dozens of elements costs more memory than it
saves in frames.

### Rule 3: never clip an ancestor of a sticky element

`position: sticky` stops working if any ancestor between it and the scroll
container has `overflow` set to anything other than `visible`. This is the
silent killer of pinned sections. There is no error. The element simply scrolls
away.

Two consequences baked into the CSS:

- `body` uses `overflow-x: clip`, not `overflow-x: hidden`. `clip` does not
  create a scroll container, so sticky still works.
- `.sb-slide` sets `overflow: clip`, but `.sb-walk` explicitly resets it to
  `visible` because it contains the sticky viewport.

A `transform`, `filter`, or `perspective` on an ancestor also breaks sticky, by
creating a new containing block. That is why the runtime skips fit scaling on
walk slides. Scaling `.sb-inner` there would unpin the whole section.

There is a third way to break it, and it is new. Chromium now applies
`justify-self` to block-level boxes, and `justify-self: auto` resolves against
the parent's `justify-items`. `.sb-slide` sets `place-items: center` for its
grid layout, so a block child of a walk slide inherited `center`, shrink-wrapped
to max-content, and centred itself. The sticky viewport became as wide as the
whole track. The pin still looked correct because the element stuck, but
`track.scrollWidth - vp.clientWidth` was zero, so the track never moved, and
the oversized box pushed a horizontal scrollbar onto every viewport.

This cost an hour to find because nothing errors. The fixes are in the CSS and
`smoke.mjs` asserts both are still present:

```css
.sb-walk{ place-items: normal; }              /* stop the leak at the source */
.sb-walk-vp{ width: 100%; justify-self: stretch; }
.sb-walk-track{ width: 100%; }
```

The general lesson: alignment properties set on a slide-level container can
reach further than the layout mode you set them for. Reset them on any child
that establishes its own layout.

### Rule 4: measure after fonts load

Every scroll target is a pixel offset. Web fonts change line heights when they
swap in, every offset shifts, and the deck lands half a slide off. The runtime
recomputes on `document.fonts.ready`, on `load`, on debounced `resize`, on
`orientationchange`, and on `fullscreenchange`.

If you add images, give them explicit `width` and `height` attributes so they
reserve space before they decode. An unsized image is the same bug as an
unloaded font.

### Rule 5: throttle scroll work to one frame

The runtime uses a single passive `scroll` listener that sets a flag and does
all its work inside one `requestAnimationFrame`. Never add a second unthrottled
scroll listener. Never call `getBoundingClientRect` in a loop outside that
frame.

Reveals do not use the scroll handler at all. They use `IntersectionObserver`,
which the browser evaluates off the main thread budget. Prefer it for anything
that only needs to fire on enter.

### Rule 6: do not combine CSS scroll-snap with pinned sections

`scroll-snap-type` fights sticky pinning and produces a section that jitters
between two snap points. If you want snapping, snap the step targets in JS
instead, which is what the arrow keys already do. If a deck has no pinned walk,
`scroll-snap-type: y proximity` on the scroll container is safe, but test it in
Safari before shipping.

### Rule 7: reduced motion is a real mode, not a courtesy

`prefers-reduced-motion: reduce` turns off reveals, parallax, and counter
animation, and makes jumps instant. The deck must still be fully readable and
fully navigable. Test it. A reveal that never fires leaves an invisible slide,
which is the worst possible failure.

### Rule 8: the deck may not be in the DOM when the runtime starts

A hand-written deck is parsed before the runtime runs. A React deck is not.
React commits on a later task, so a one-shot init finds an empty document,
returns early, and the page ends up with slides but no chrome and no keyboard
control. Nothing errors, which is what makes it expensive to diagnose.

Each mode handles it differently, and both must stay intact:

- **HTML mode.** If `start()` finds no slides it watches for mutations and
  starts once the deck appears, giving up after ten seconds. That observer also
  covers a deck injected by anything else on the page.
- **React mode.** `<Storyboard>` calls `refresh()` inside a
  `requestAnimationFrame` after mount, which is the deterministic path: by then
  the tree has committed and every slide is measurable. Remove that and the dot
  rail is empty and the arrow keys do nothing.

The same rule applies to any deck whose slides arrive later, from fetched data
or a route change. Call `refresh()` from `useDeck()` after the render commits;
nothing else recomputes the pixel offsets the step model depends on.

---

## Part 3: how the pinned walk works

A horizontal sequence with no library and no pin spacer.

```
section.sb-walk            height = N * 100svh, overflow visible
  div.sb-walk-vp           position sticky, top 0, height 100svh, overflow hidden
    div.sb-walk-track      display flex, transform driven by scroll
      div.sb-walk-panel    flex 0 0 100vw
```

The section is N screens tall, so scrolling through it takes N screens of
scroll. The viewport sticks to the top for that whole distance. The runtime
computes progress from the section's position and translates the track by
`progress * (trackWidth - viewportWidth)`.

Why sticky rather than a pinning library: the layout is correct before any
JavaScript runs, there is no injected spacer to desynchronise on resize, and
under 920px the whole thing degrades to a vertical stack with one media query.

Arrow keys step through the walk one panel at a time because `buildSteps()`
emits a scroll target per panel, not per section. That is what makes it present
like slides while reading like a page.

Two constraints:

- Panels must be `100vw` wide. A different width needs the same change in the
  step maths.
- Four panels is the practical maximum. Six screens of scroll for one idea
  starts to feel like a hostage situation.

---

## Debugging

| Symptom | Cause | Fix |
|---|---|---|
| Walk scrolls away instead of pinning | A clipped ancestor | Check `overflow` on every parent of `.sb-walk-vp`. `hidden` breaks it, `visible` is required |
| Walk pins but never moves sideways | Track width equals viewport width | Panels are not `flex: 0 0 100vw`, the track has `flex-wrap`, or the `place-items` reset on `.sb-walk` was removed. See Rule 3 |
| Horizontal scrollbar on every viewport, walk also dead | The alignment leak in Rule 3 | Restore `place-items:normal` on `.sb-walk` and the explicit widths |
| Slides render but no dots, no keyboard, no HUD | The deck arrived after the runtime started | React or async deck. HTML mode: confirm the boot observer in `storyboard.js`. React mode: confirm `<Storyboard>` still calls `refresh()` on the frame after mount. See Rule 8 |
| Nothing renders at all, no error you can trace | An explicit `undefined` in a GSAP config | ScrollTrigger skipped its default and threw on `.split` inside minified code. See references/motion.md |
| Both a dot rail and a second dot rail | Both runtimes inlined | The build separates them by mode. `smoke.mjs` asserts it. Check `deck.config.json` |
| Stutter at the end of every arrow-key jump | Two scroll owners | Remove `scroll-behavior: smooth` from CSS |
| Deck lands half a slide off | Offsets measured before fonts loaded | Confirm the `document.fonts.ready` refresh is still wired |
| Slide content clipped at the bottom | Content over budget | Check the console warning, then cut. Do not lower `FIT_FLOOR` |
| Content shrinks oddly on one slide only | Fit scaling hit a tall element | Add `body.sb-debug` and look at the outlined box |
| Horizontal scrollbar appears | An element wider than 100vw, usually a decorative blob | Blobs need `.sb-blob`, which the slide clips |
| Reveals never fire | Reduced motion, or IntersectionObserver missing | Both fall back to visible. If not, the fallback branch was removed |
| Janky parallax on a trackpad | Too many parallax layers | Two per slide is the ceiling. They are decoration |
| Fine in Chrome, jumpy in Safari | `100vh` used instead of `100svh` | Use the `svh` value with a `vh` fallback line above it |
