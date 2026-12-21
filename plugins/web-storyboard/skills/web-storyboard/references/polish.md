# Polish

The default for every deck, not an extra to offer. A storyboard that is only
correct and tidy is a draft. Finish it to this level before showing it.

## What the skill does for you

| Layer | How it works | Change it |
|---|---|---|
| Two soft glows | Built from the accent and action colours, in a new place on each slide | `--sb-glow-1`, `--sb-glow-2`, `--sb-glow-amt` |
| Line texture | Rotates: contour lines, silk, dots, arcs. Fades out toward the text | `texture="silk"` on a slide, or `"none"` |
| Film grain | One small tile, stops gradients from banding on a projector | `--sb-grain: none` |
| Slide number | A large faded numeral, bottom right, from a CSS counter | `--sb-num`, `<Storyboard numbers={false}>` |
| Lit panels | Tint from the icon colour, lit top edge, two-layer shadow | `--sb-tint-amt`, `--sb-edge` |
| Moving arrows | A pulse travels along every `<Arrow>` | |

In the config, `"numbers": false` and `"texture": false` turn those off for the
whole deck.

## What you still have to do

**Tune the palette before writing slides.** Brand colours are often four
saturated hues of equal weight, and using them equally looks like a toy.

- One colour leads (canvas tint, glows, bars), one is the accent, one supports,
  and one is kept for the thing to act on.
- Shift them toward each other in lightness and warmth. Keep the hues
  recognisable, and say that you retuned them.
- Canvases are gradients within one hue, never flat black or flat white.
- For a multi-coloured drawing, take every colour from one ramp in order.
  Never pick at random.
- Red text on a pink block reads as an error. Do not use it for a takeaway.

**Build the fonts into the file.** A deck set in fonts from the reader's machine
is a different deck on each machine, and you will only have checked yours. Put
woff2 files beside the token file and name them in `@font-face`; the build
inlines them. The latin variable fonts from Fontsource are 30 to 45 kB each.
Keep a system fallback for scripts the font lacks. Skip this only when the
brand fixes a font that cannot be embedded.

**Draw the idea, and make it move.** See below.

## Illustrations

Any slide that explains how something works gets a drawing, and the drawing
moves. Aim for one on at least half of the slides. A row of icons is not an
illustration.

The motion has to be the explanation:

| The idea | Decoration | Explanation |
|---|---|---|
| Training turns dials | Dials spin | Each wrong guess turns every dial a little, the error falls, then they lock |
| One model is faster | A pulsing bolt | Two lanes of dots moving at the true ratio |
| Context is limited | A glowing box | Messages slide through a window and fade once outside it |

Rules:

- Draw to scale when the drawing shows a number.
- Loop for three to nine seconds, and hold the finished state for about two so
  a presenter can point at it.
- Put it on a dark `<Art>` stage. It holds the same on every canvas.
- No more than three moving things on a slide, unless they are one row.
- Animate transform and opacity, or SVG attributes in a small drawing.

```jsx
import { Art, useLoop, gsap } from "web-storyboard";

function Merge() {
  const ref = useLoop((tl, el) => {
    const q = gsap.utils.selector(el);
    tl.fromTo(q(".a"), { x: -60 }, { x: 0, duration: 0.8 })
      .addLabel("done")
      .to({}, { duration: 2 });
  }, { still: "done" });
  return <Art ref={ref}><svg viewBox="0 0 240 112">...</svg></Art>;
}
```

`useLoop` plays only while the drawing is on screen, and shows the `still`
frame under reduced motion and in print. Choose the frame that makes the point.
For an SVG shape that turns or scales, pass `transformOrigin: "50% 50%"`, or it
swings around its corner. In HTML mode, write the loop as a CSS animation.

## Look at it

The scripts cannot judge any of this. Screenshot every slide and look:

- Does any slide look like the plain version of the others?
- Is every colour from the palette, and does one of them lead?
- Is any text sitting on busy texture or on the slide number?
- Catch each loop mid-way and at the end. Has any part drifted off its place?
- Turn on reduced motion. Does each drawing still make its point?
