# From source to storyboard

How to get content out of a deck, a document, or a PDF, and what to do with it
once you have it.

The failure this document exists to prevent: porting a file slide by slide. A
storyboard built that way is a worse version of the original, because it has
the same structure with less fidelity. Map the argument, not the slides.

---

## The procedure

1. **Extract the raw content.** Format-specific, below. Do this first and
   completely, before you think about design.
2. **Find the argument.** Write it as one sentence a reader could disagree
   with. If you cannot, the source has no argument and the storyboard will not
   invent one. Say so.
3. **Cut to ten to twelve beats.** Each beat is a claim, not a topic.
4. **Map each beat to a slide type.** Use the table below.
5. **Get the brand.** See `references/theming.md`. Do this before you write any
   markup, or you will write around a palette you do not have.
6. **Build, then verify.** `build` then `smoke` then `fit-check`.

Step 3 is where the value is. A twenty-slide deck becomes ten storyboard
slides, and the ten that survive are better than the twenty, because scrolling
already does what half of them were doing.

---

## Extraction by format

### pptx

Use the pptx skill if the session has one. It handles layouts, speaker notes,
grouped shapes, and tables properly.

Failing that, a `.pptx` is a zip:

```
unzip -o deck.pptx -d /tmp/deck
ls /tmp/deck/ppt/slides/            # slide1.xml, slide2.xml, ...
unzip -p deck.pptx ppt/theme/theme1.xml    # the palette and fonts
```

Slide text sits in `<a:t>` elements. Speaker notes are in
`ppt/notesSlides/`. Images are in `ppt/media/`.

Capture per slide: the title, the body text in order, any figure and its
caption, and the notes. The notes usually contain the argument the slide only
gestures at, which is exactly what a storyboard slide needs on its face.

### pdf

Use the pdf skill if the session has one.

A PDF of a deck is one slide per page and extracts reasonably. A PDF of a
document does not: reading order, columns, and footnotes all fight you. Read
the extracted text critically before building on it, and open the original to
check anything that looks garbled.

For a scanned PDF, OCR it first, then treat the result as a draft transcript,
not as source.

### docx

Use the docx skill if the session has one. Otherwise `.docx` is also a zip,
with the body in `word/document.xml`.

A document is the hardest source, because the temptation is to keep its
structure. A report's section headings are not slide titles: they are topics,
and a storyboard slide needs a claim. Rewrite every heading as a sentence with
a verb in it before deciding what survives.

### markdown or an outline

The easiest source and the best one. Read it, and go straight to step 2.

If you are writing the content yourself and it will also ship as a deck file,
keep the content in one markdown source and render both from it. Two hand-kept
copies drift the first time a number changes.

---

## The mapping

| Source element | Storyboard equivalent | Fidelity |
|---|---|---|
| Title slide | `<Slide canvas="deep">`, one heading, one lead, two chips | Full |
| Section divider | A canvas change. Deep to light reads as a chapter break. | Full |
| Agenda slide | Delete it. The dot rail and the HUD are the agenda. | Removed |
| Four-box layout | `<Grid cols={4}>` of `<Panel>` | Full |
| Two-column compare | `<Grid cols={2}>`, or `cols="23"` when one side dominates | Full |
| Build animation across slides | One `<Walk>`, a panel per build step | Better |
| Big-number slide | `<Stat>` with a counter | Better |
| Bar or share of total | `<Meter>` | Better |
| Architecture diagram | `<Flow>`, or inline SVG in a `<Panel>` | Full |
| Chart | Inline SVG. Never a raster: it is the one blurry thing on a 4K screen. | Full |
| Dense table | `<Table>`, six rows visible, the rest to an appendix | Partial |
| Quote or testimonial | `<Quote>` with `cite` | Full |
| Speaker notes | `notes` on the slide, shown by the notes button | Full |
| Slide numbers used as references | `data-title` instead. Rewrite the cross-references. | Lost |
| Click-through build other than the walk | Nothing. Fold it into one slide. | Lost |
| Appendix | Keep it, after the close. | Full |

---

## What to cut

- **Any slide that only sets up the next one.** Scrolling does that work.
- **Agenda, thank-you, and questions slides.** The rail is the agenda, and the
  file has no end-of-talk moment.
- **Repeated section headers.** A canvas change says it better.
- **Anything that existed because a slide had space left.** It will not have
  space left here.

## What to add

The web version can carry things the source could not, and skipping all of them
means you should have shipped the original file:

- **A counter** on the figure that sizes the problem.
- **A walk** for the sequence that carries the reasoning.
- **A live navigation model**: the rail, the HUD, arrow keys.
- **A closing slide that tells the reader how to drive it.** Most people will
  only scroll, which is fine, but the person presenting needs to know that
  arrows step and `f` goes fullscreen.

---

## Keeping two renderings honest

When the same content ships as both a deck file and a storyboard, the failure
mode is drift until the two say different things.

- Keep the content in one source. Render both from it.
- When a number changes, change it in the source, then rebuild both.
- Do not let the storyboard grow slides the deck does not have. If a slide
  earns its place, it belongs in both.
- Say which one is the deliverable. Two artifacts with no ranking become two
  half-finished artifacts.
