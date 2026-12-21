# React API

Every component and hook, with the prop that actually matters called out.
Import everything from `react/storyboard.jsx`.

```jsx
import { createRoot } from "react-dom/client";
import { Storyboard, Slide, Head, Lead, Grid, Panel } from "../react/storyboard.jsx";

function Deck() {
  return (
    <Storyboard title="Q3 readout">
      <Slide canvas="deep" title="Claim">
        <Head>One idea, stated as a claim.</Head>
        <Lead>Two supporting sentences. No more.</Lead>
      </Slide>
    </Storyboard>
  );
}

createRoot(document.getElementById("sb-root")).render(<Deck />);
```

`#sb-root` already exists in the template. Do not add another `<main>`.

---

## Root

### `<Storyboard>`

The shell. Owns the chrome, the keyboard model, and fit scaling.

| Prop | Default | Notes |
|---|---|---|
| `title` | — | Sets `document.title`. |
| `chrome` | `true` | Progress bar, dot rail, HUD, hint. Turn off for an embed. |
| `fit` | `true` | Fit-to-viewport scaling. Turn off only to debug. |
| `tools` | `true` | The buttons on every slide. `false`, or a list of `"edit"`, `"fullscreen"`, `"notes"`. See `tools.md`. |
| `hint` | keyboard hint | The dismissable first-run note, bottom right. |

### `useDeck()`

Read deck state from any descendant.

```jsx
const { active, total, titles, canvas, counter, goToSlide, step, refresh, reduced } = useDeck();
```

Use it for a custom navigation component. `refresh()` recomputes fit, the step
model, and every ScrollTrigger, in that order; call it after you change slide
content at runtime.

---

## Slides

### `<Slide>`

| Prop | Values | Notes |
|---|---|---|
| `title` | string | **Required in practice.** Feeds the dot rail and the HUD. A missing one leaves a hole in the navigation and fails `fit-check`. |
| `canvas` | `"deep"` `"dark"` `"light"` `"white"` | Rebinds the foreground tokens locally, so nothing inside needs a per-canvas override. |
| `notes` | string or JSX | Speaker notes. A blank line in a string starts a paragraph. Also on `<Walk>` and `<WalkPanel>`. |
| `width` | `"wide"` `"narrow"` | 1720px for tables and timelines, 1080px for text-only. Default 1480px. |

Alternate canvases. Two light slides in a row look like an accident. Open and
close on the same canvas so the deck feels bounded.

### `<Walk>` and `<WalkPanel>`

The pinned horizontal sequence. Replaces a build animation spread across
several slides.

```jsx
<Walk canvas="deep" title="The sequence">
  {STEPS.map((s, i) => (
    <WalkPanel key={s.tag} ghost={s.tag} progress={`${i + 1} / ${STEPS.length}`}>
      <h2>{s.head}</h2>
      <p className="sb-lead">{s.lead}</p>
    </WalkPanel>
  ))}
</Walk>
```

| Prop | Default | Notes |
|---|---|---|
| `snap` | `false` | ScrollTrigger snap. Leave off when the deck is presented: it tweens scroll after scrolling stops and tugs against the arrow-key glide. |
| `ghost` | — | The oversized numeral behind a panel. |
| `progress` | — | The "2 / 4" line under the content. |

One walk per deck. Two make it feel like a gimmick. Four panels is the ceiling:
six screens of scroll for one idea stops feeling like a build.

**Never put a reveal inside a walk panel.** The panel is already being revealed
by sliding in, and a second animation on top of a scrubbed transform reads as a
glitch. Use plain `<h2>` and `<p className="sb-lead">` there rather than
`<Head>` and `<Lead>`, or pass `reveal={false}`.

---

## Content

Every component below takes `reveal`, which accepts `true`, `false`, or an
options object forwarded to the reveal primitive:

```jsx
<Lead reveal={{ delay: 0.15, y: 20 }}>Arrives slightly later, from closer in.</Lead>
```

| Component | Renders | Use for |
|---|---|---|
| `<Kicker>` | `.sb-kicker` | The small mono line above a heading. Sets context in three words. |
| `<Title>` | `h1` | Slide one only. Pass `as="h2"` to demote. |
| `<Head>` | `h2` | Every other slide. One per slide. |
| `<Lead>` | `.sb-lead` | The supporting sentence. Caps at 54ch on purpose. |
| `<Note>` | `.sb-note` | Smaller body text, 74ch. For an aside under a grid. |
| `<Caption>` | `.sb-caption` | Provenance under a figure. Defaults to `reveal={false}`. |
| `<Punch>` | `.sb-punch` | The one line per deck that says what to do about it. |
| `<Grad>` | gradient text | One phrase per deck. A whole gradient heading reads as a logo. |
| `<Underline>` | gradient underline | The restrained alternative. Prefer it on a long heading. |
| `<Kbd>` | `.sb-kbd` | A key name, for the closing navigation slide. |
| `<Label>` | `.sb-label` | A mono heading inside a panel. |
| `<Chips>` / `<Chip>` | `.sb-chips` | Status, dates, tags. `<Chip action>` for the emphasis variant. |
| `<Badge>` | `.sb-badge` | A round step or rank number. |

---

## Layout

### `<Grid>`

```jsx
<Grid cols={4}>{items.map(i => <Panel key={i.id}>…</Panel>)}</Grid>
```

`cols` takes `2` `3` `4` `5`, or `"23"` and `"32"` for the asymmetric pairs.
Children stagger in as a wave automatically; pass `reveal={false}` when the
children animate themselves.

Do not nest a grid inside a grid more than one level. It breaks the content
budgets and produces text too small to read.

### `<Panel>`

| Prop | Notes |
|---|---|
| `strip` | `true` for the accent cap, `"action"` for the emphasis one. Use the action variant once, on the panel that matters. |
| `icon` | An SVG icon component, such as one from `lucide-react`. Decorative, so it is hidden from screen readers. |
| `flat` | Drops the shadow. For a panel that is a container, not a card. |

Panels stay a light surface on every canvas. One surface treatment means one
shadow and no per-canvas overrides.

### `<List>` and `<Item>`

```jsx
<List>
  <Item lead="The claim.">The consequence, stated plainly.</Item>
</List>
```

### `<Flow>`, `<FlowCol>`, `<FlowBox>`, `<Arrow>`

A three-stage architecture row. For anything more precise, write inline SVG
inside a `<Panel>` and give it `width:100%; height:auto`. Never a raster image
of a diagram: it will be the one blurry thing on a 4K screen.

### `<Table>`

```jsx
<Table
  head={["Workflow", "Hours", "Owner"]}
  rows={[["Intake", "1,200", "Ops"]]}
  numeric={[1]}
/>
```

`numeric` right-aligns those columns and gives them tabular figures. The table
scrolls inside its own box, so a wide one never pushes a page scrollbar. Six
visible rows is the budget.

### `<Figure>`

Frames an image or inline SVG, with an optional caption. Always pass explicit
`width` and `height` on an `<img>` inside it: an unsized image reserves no
space until it decodes, and every scroll offset below it shifts when it lands.

---

## Numbers

### `<Stat>`

```jsx
<Stat value={9000} suffix=" hrs" />
<Caption>a year, across three workflows. Source: the intake log.</Caption>
```

`prefix`, `suffix`, `decimals`, and `animate={false}` are supported. The
counter runs once on entry and prints the final value immediately under reduced
motion.

Caption every illustrative number with its provenance. A senior audience checks
the arithmetic before it checks the argument.

### `<StatRow>` and `<Mid>`

Three columns of `<Mid>` plus `<Caption>`, to break one headline figure into
its parts.

### `<Meter>`

```jsx
<Meter value={0.78} label="78 percent carried over cleanly" />
```

A proportion readable at a glance, with no chart library. `value` is 0 to 1.
Pass `action` for the emphasis gradient. Always pass `label`: the bar is
`role="img"` and the number is not otherwise announced.

---

## Decoration

Two decorative layers per slide, maximum. A third costs frames on a trackpad
and buys nothing the eye can name.

| Component | Notes |
|---|---|
| `<Blob>` | A blurred colour field. `size`, `x`, `y`, `tint`, `speed`. Clipped by the slide, so it cannot cause a scrollbar. |
| `<Watermark>` | A hand-placed numeral. It replaces the automatic slide number on that slide. |
| `<Rail>` | A vertical accent bar down the left edge. Opening slide only. |
| `<Rule>` | A hairline that fades at both ends. A seam between two ideas on one slide. |
| `<Quote>` | One pull quote per deck. Takes `cite`. |

Write `<Blob>`, `<Watermark>`, and `<Rail>` as direct children of `<Slide>`. It
places them on the slide itself; wrapped in anything else they are positioned
against the content and land on the text.

`<Blob>` and `<Watermark>` drift with `speed`; pass `speed={0}` to hold them
still.

---

## Hooks

### `useRevealRef(on, extra)`

The escape hatch for an element the library does not wrap.

```jsx
function Custom() {
  const ref = useRevealRef(true, { y: 24, delay: 0.1 });
  return <div ref={ref} className="my-thing">…</div>;
}
```

### `useFit(enabled)` and `useSteps()`

Exported from `react/useStoryboard.js` for a custom shell. `useFit` returns the
measure-and-scale function; `useSteps` returns `{ steps, build }`. You rarely
need either directly: `<Storyboard>` wires both.

---

### `useLoop(build, options, deps)` and `<Art>`

A drawing that loops while it is on screen. `build(tl, el)` fills a repeating
GSAP timeline, and the hook returns a ref for the element that holds the
drawing. `<Art>` is a lit stage for it.

| Option | Default | Meaning |
|---|---|---|
| `still` | `1` | Frame for reduced motion and print: a label, a time in seconds above 1, or a 0 to 1 share |
| `repeatDelay` | `0.6` | Pause between loops, in seconds |
| `threshold` | `0.15` | Share of the drawing that must be visible to play |

`<Art label="...">` announces the drawing to screen readers. Without a label it
is treated as decoration. Text inside is locked against edit mode. Examples and
rules are in `polish.md`.

## Cleanup and dynamic decks

Every animation is created inside `useGSAP`, so unmounting a component kills
its tweens and ScrollTriggers automatically. Do not call `killAll()` from a
component: it kills every trigger on the page, including the ones belonging to
siblings that are still mounted.

If slides arrive asynchronously, from fetched data or a route change, call
`refresh()` from `useDeck()` after the render commits. Nothing else recomputes
the pixel offsets the step model depends on.
