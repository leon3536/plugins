# Motion

The catalog of moves, what each one is for, and the rules that keep them from
costing frames. Everything here lives in `react/motion.js` and is usable
directly, outside React, on any DOM element.

---

## The budget

Motion is a finite resource. Spend it where it carries meaning and the deck
feels considered; spend it everywhere and the reader stops seeing any of it.

A ten-slide storyboard should contain, at most:

| Move | Budget |
|---|---|
| Reveals | Every slide. They are the baseline, not an effect. |
| Pinned walk | One per deck. |
| Counter | Two or three, on figures that carry the argument. |
| Parallax layer | Two per slide, on decoration only. |
| Hero pin | One, on the opening slide, or none. |
| Overshoot ease | One accent move in the whole deck. |

If a move does not answer "what does this help the reader understand", cut it.

---

## The easing vocabulary

One vocabulary across the deck. Mixing eases is the difference between a deck
that feels designed and one that feels assembled.

```js
import { EASE, DUR } from "../react/motion.js";
```

| Token | Value | For |
|---|---|---|
| `EASE.in` | `power3.out` | Content arriving. Decelerates hard, settles without a bounce. |
| `EASE.out` | `power2.in` | Something leaving, or a value falling. |
| `EASE.move` | `power2.inOut` | A jump between two resting states. Symmetric. |
| `EASE.scrub` | `none` | Scroll-linked. **Must be linear** or the scrub feels rubbery, because the reader's scroll is already the timing function. |
| `EASE.pop` | `back.out(1.6)` | One accent move per deck, at most. |

Durations: reveal 0.7s, counter 1.3s, glide 0.34s to 0.9s scaled by distance,
stagger 70ms between siblings.

---

## The moves

### `reveal(el, opts)`

Rise and fade on entry. The single most-used primitive.

```js
reveal(el);                                  // 38px rise, fires once
reveal(el, { y: 20, delay: 0.15 });          // closer in, slightly later
reveal(el, { replay: true });                // re-arms when scrolled back to
```

`once: true` is the default deliberately. Replaying every reveal makes a deck
feel twitchy when someone scrolls back hunting for a number. Use `replay` only
on a hero moment you want to re-fire.

The tween sets `will-change` on the way in and clears it on complete. Leaving
`will-change` on dozens of elements costs more memory than it saves frames.

### `revealGroup(container, opts)`

A row of panels arriving as a wave, 70ms apart, with a small X-axis tilt so the
wave reads as depth rather than as a slide.

Keep the tilt small. Past about 14 degrees the text edges alias on the way in
and the row looks cheap. `<Grid>` calls this for you.

### `countUp(el, to, opts)`

A number that ticks to its value once, on entry. `prefix`, `suffix`,
`decimals`, `locale`.

Two rules. Format inside the tween, not after it, or the thousands separators
pop in at the very end. And always render the final value under reduced motion:
a counter stuck at zero is a wrong number on screen.

### `parallax(el, speed, trigger)`

A decorative layer drifting against the scroll, scrubbed. `speed` around 0.2 is
a drift, 0.5 is obvious, above 0.6 is a distraction.

Decoration only. Never parallax anything the reader has to read: text moving at
a different rate from its container is hard to scan and reads as a rendering
bug.

### `walk({ section, viewport, track, panels, snap })`

The pinned horizontal sequence, and the one move that genuinely cannot be done
in a slide file.

**Sticky does the pinning. GSAP only supplies the transform.** The section is N
screens tall and the viewport inside it is `position: sticky`, so the layout is
correct before any JavaScript runs. ScrollTrigger scrubs `x` on the track
across that travel.

Why not ScrollTrigger's own `pin: true`: it wraps the section in a pin-spacer
whose height is measured at creation. Any later change to slide height, from a
font swap or a resize, desynchronises the spacer from the content and the
section drifts. Sticky has no spacer to desynchronise, and it degrades to a
vertical stack under 920px with one media query.

`snap` is off by default. ScrollTrigger's snap tweens the scroll position after
scrolling stops, which fights the arrow-key glide and produces a visible tug at
the end of every keypress. Turn it on only for a read-only piece with no
keyboard stepping.

### `heroPin({ section, content, layers })`

The opening title holds while its background layers separate. Once, on slide
one, or not at all. A second hero pin is a tic.

### `glideTo(y, opts)`

Deck-style jump between two scroll targets, via ScrollToPlugin.

Duration scales with distance and caps at 0.9s, so stepping one slide is snappy
and jumping to the appendix is not a slog. `autoKill` hands control back the
instant the reader touches the wheel mid-flight, which is what stops a jump
feeling like scroll-jacking.

---

## The GSAP trap that costs an hour

**Never pass an explicit `undefined` into a GSAP config object.**

GSAP merges its defaults with `if (!(key in vars))`, not with
`if (vars[key] === undefined)`. So this:

```js
scrollTrigger: {
  trigger: el,
  toggleActions: replay ? "play none none reverse" : undefined,   // WRONG
}
```

leaves `toggleActions` present with an undefined value, the default is skipped,
and ScrollTrigger later calls `.split(" ")` on undefined. It throws inside
minified code with a stack that points at nothing you wrote, and in React the
symptom is a page that renders zero components with no error you can trace.

Build the object instead:

```js
scrollTrigger: st({ trigger: el, start }, replay
  ? { toggleActions: "play none none reverse" }
  : { once: true }),
```

`motion.js` exposes an `st()` helper that strips undefined keys. The same trap
applies to `snap`, `end`, `ease`, and anything else you set conditionally.

---

## Performance rules

**Animate transform and opacity, nothing else.** Both are composited on the
GPU. Everything else forces layout or paint on a scroll frame. If a design
needs a growing bar, animate `transform: scaleX()` on a full-width element, not
`width`. That is exactly what `<Meter>` does.

**One throttled scroll listener.** The deck uses a single passive listener that
sets a flag and does all its work in one `requestAnimationFrame`. Never add a
second unthrottled one, and never call `getBoundingClientRect` in a loop
outside that frame.

**Prefer ScrollTrigger and IntersectionObserver over scroll handlers.** The
browser evaluates both off the main thread budget.

**`invalidateOnRefresh` on anything measured.** A trigger whose `end` is a
function of layout must recompute on resize, or the last panel of a walk
becomes unreachable after someone resizes the window.

---

## Reduced motion

`prefers-reduced-motion: reduce` is a real mode, not a courtesy. Every function
in `motion.js` checks it and renders the final state instead of animating to
it: reveals are visible, counters show their value, parallax holds still, the
walk stacks, and jumps are instant.

The deck must read complete with motion off. A reveal that never fires leaves
an invisible slide, which is the worst failure available. Test it: macOS System
Settings, Accessibility, Display, Reduce motion. Or in a check:

```js
const page = await browser.newPage({ reducedMotion: "reduce" });
```

Then assert that no content element sits below opacity 0.9.

---

## Adding a move

If you need something not in the catalog, add it to `motion.js` rather than
inline in a component. Three reasons: it gets the reduced-motion check, it gets
cleaned up by `useGSAP` the same way everything else does, and the next person
reading the deck source sees a named intent rather than a tween.

The shape to follow:

```js
export function myMove(el, opts = {}) {
  if (!el) return null;
  if (prefersReduced()) { gsap.set(el, { /* final state */ }); return null; }
  return gsap.fromTo(el, { /* from */ }, {
    /* to */
    ease: EASE.in,
    scrollTrigger: st({ trigger: el, start: "top 88%" }, { once: true }),
  });
}
```
