# Authoring a storyboard

The editorial half: how to shape the argument, pace the canvases, and budget
what goes on a slide. Read this before you write anything.

The markup below is HTML mode. In React mode every recipe has a component that
emits exactly the same DOM, so the structure and the rules are identical and
only the syntax changes. `references/react-api.md` is the component reference;
each recipe names its React equivalent.

Nothing in this file is a style preference. The budgets come from measuring
real slides at 1366x625, and the canvas and colour rules come from decks that
looked wrong and had to be diagnosed.

---

## The arc

A storyboard is read in one pass, top to bottom. It has an argument, not an
agenda. Ten to twelve slides is the range. Twenty is a document.

A shape that works:

1. **Claim.** The argument in one line. Something a reader could disagree with.
2. **Problem.** What is true today, with the number that sizes it.
3. **Prize.** What changes, as one figure that ticks up.
4. **Walk.** The sequence that carries the reasoning. Pinned, horizontal.
5. **How.** Architecture, build approach, or plan.
6. **Risk.** Named, with mitigations. Never saved for questions.
7. **Measure.** The metric, and the first move.
8. **Close.** Caveats out loud, plus how to navigate the file.

Cut any slide that exists only to set up the next one. Scrolling does that work.

## Canvas rhythm

Four canvases: `sb-c-deep`, `sb-c-dark`, `sb-c-light`, `sb-c-white`.

Alternate. A canvas change reads as a chapter break, which is what replaces
section dividers. Two light slides in a row look like an accident. Open and
close on the same canvas so the deck feels bounded.

Panels stay a light surface on every canvas. One surface treatment means one
shadow and no per-canvas overrides.

## Colour discipline

`--sb-action` is the emphasis colour. Reserve it for three things: the active
dot, the one number that matters, and the single call to action. Everything
else uses the accent. Spend the action colour in a fourth place and the
emphasis is gone.

---

## Recipes

### Title

React: `<Slide canvas="deep">` with `<Rail>`, `<Blob>`, `<Kicker>`, `<Title>`, `<Lead>`, `<Chips>`.


```html
<section class="sb-slide sb-c-deep" data-title="Title">
  <span class="sb-rail" aria-hidden="true"></span>
  <div class="sb-blob" data-parallax="0.35" aria-hidden="true"
       style="width:640px;height:640px;background:rgba(147,168,255,.30);left:-130px;top:-110px"></div>
  <div class="sb-inner">
    <div class="sb-kicker" data-reveal>Programme &middot; Readout</div>
    <h1 data-reveal>The claim, in <span class="sb-grad">seven words</span></h1>
    <p class="sb-lead" data-reveal>One sentence that states the argument.</p>
    <div class="sb-chips" data-reveal>
      <span class="sb-chip">Working draft</span>
    </div>
  </div>
</section>
```

The glows, texture, and slide number are automatic. On top of them, two
decorative layers maximum: `.sb-wm` is a hand-placed numeral that replaces the
automatic one, `.sb-blob` is a
blurred colour field. Both are clipped by the slide, so neither can cause a
horizontal scrollbar.

### Panel grid

React: `<Grid cols={4}>` of `<Panel strip>`. The stagger is automatic.


```html
<section class="sb-slide sb-c-light" data-title="The problem">
  <div class="sb-inner">
    <div class="sb-kicker" data-reveal>Straight from the brief</div>
    <h2 data-reveal>State it in one line.</h2>
    <div class="sb-grid sb-g4">
      <div class="sb-panel" data-reveal>
        <h3>Workflow</h3>
        <p>What it costs today. One number, sourced.</p>
      </div>
      <!-- three more -->
    </div>
  </div>
</section>
```

Grid classes: `sb-g2` through `sb-g5`, plus `sb-g23` (1.3fr 1fr) and `sb-g32`
(1fr 1.25fr) for an asymmetric pair. Panels in a grid stagger their reveal
automatically, 70ms apart.

Add `<div class="sb-strip"></div>` as a panel's first child for a coloured cap.
`sb-strip-action` uses the emphasis gradient. Use it once, on the panel that
matters.

### Big number

React: `<Stat value={9000} suffix=" hrs" />` then `<Caption>`.


```html
<span class="sb-stat" data-count="9000" data-suffix=" hrs" data-reveal></span>
<span class="sb-caption" data-reveal>a year, across three workflows.</span>
```

`data-prefix`, `data-suffix`, and `data-decimals` are supported. The counter
runs once on enter and prints the final value immediately under reduced motion.

Follow it with `.sb-statrow`, three columns of `.sb-mid` plus `.sb-caption`, to
break one headline figure into its parts.

Caption every illustrative number with its provenance. A senior audience checks
the arithmetic before it checks the argument.

### Pinned walk

React: `<Walk>` with a `<WalkPanel>` per step. The step count is set for you.


```html
<section class="sb-slide sb-walk sb-c-deep" data-title="The walk">
  <div class="sb-walk-vp">
    <div class="sb-walk-track">
      <div class="sb-walk-panel">
        <div class="sb-walk-ghost" aria-hidden="true">P1</div>
        <div class="sb-inner">
          <div class="sb-chips"><span class="sb-chip sb-chip-action">P1</span></div>
          <h2>The claim for this step.</h2>
          <p class="sb-lead">One supporting line.</p>
          <div class="sb-walk-prog">1 / 4 &middot; keep scrolling</div>
        </div>
      </div>
      <!-- three more panels -->
    </div>
  </div>
</section>
```

This replaces a pptx build animation across four slides. The runtime sets
`--sb-steps` from the panel count, so the section height follows automatically.

Use one walk per deck, for the sequence that carries the argument. Two walks
make the deck feel like a gimmick. Four panels is the ceiling.

Do not put `data-reveal` on anything inside a walk panel. The panel is already
revealed by sliding in.

### Flow diagram

React: `<Flow>` of `<FlowCol>` and `<FlowBox>`, separated by `<Arrow>`.


```html
<div class="sb-flow" data-reveal>
  <div class="sb-flow-col">
    <div class="sb-flow-box">Signal in</div>
    <div class="sb-flow-box">Usage trends</div>
  </div>
  <div class="sb-arrow" aria-hidden="true">&rarr;</div>
  <div class="sb-flow-col">
    <div class="sb-flow-box"><b>The substrate</b></div>
  </div>
</div>
```

Good for three-stage architecture. For anything more precise, write inline SVG
inside a `.sb-panel` and give it `width:100%; height:auto`. Never a raster
image of a diagram. It will be the one blurry thing on a 4K screen.

### Lists inside panels

React: `<List>` of `<Item lead="The item.">`.


```html
<ul class="sb-list">
  <li><b>The item.</b> The consequence, stated plainly.</li>
</ul>
```

`.sb-list` on a dark canvas needs `style="color:var(--sb-muted)"` because list
text defaults to the panel's ink colour.

### Closing slide

Two panels. Caveats on the left, navigation help on the right. Tell the reader
that arrows step and `f` goes fullscreen. Most people will only scroll, and
that is fine, but the person presenting needs to know.

---

## Accessibility

- Every slide needs `data-title`. It is the dot rail's accessible name.
- Decorative layers take `aria-hidden="true"`. Blobs, ghost numerals, rails,
  arrows.
- Do not rely on colour alone for priority. `P1` says it, the action colour reinforces
  it.
- Reveals must never gate meaning. Under reduced motion everything is visible
  from the start, and that has to be a complete deck.
- Contrast: muted text on a deep canvas is the usual failure. Check the pairing
  in the host tokens, not here.

---

## Two renderings, one content

When the same content ships as a pptx and a storyboard, write the content once
in markdown, then render twice. Keep the source of truth outside both.

What does not survive the crossing:

- Slide numbers as references. Use `data-title` instead.
- Dense tables. Six rows visible, the rest to an appendix.
- Anything that depends on a click-through build other than the walk.

What only the web version can do: counters, the pinned walk, live navigation,
and a link that is always current. If the deck uses none of these, ship the
pptx and skip the storyboard.
