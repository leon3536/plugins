/* ============================================================================
   app.jsx — the worked example. Replace its content, keep its shape.

   Every primitive the library ships is used at least once below, so this file
   doubles as the reference deck: build it, open it, and you have seen
   everything the skill can do.

   Note what is NOT in this file: no hex codes, no font names, no gradients.
   Every visual decision resolves through a token. That is what lets the same
   deck render in any brand by swapping one CSS file.
   ========================================================================== */

import { createRoot } from "react-dom/client";
import { FileCode, Hammer, Handshake, Monitor, Pencil, Presentation, Ruler, ScanEye, FileText, Palette } from "lucide-react";
import {
  Storyboard, Slide, Walk, WalkPanel,
  Kicker, Title, Head, Lead, Note, Caption, Punch, Grad, Kbd,
  Chips, Chip, Label,
  Grid, Panel, List, Item,
  Stat, StatRow, Mid,
  Flow, FlowCol, FlowBox, Arrow,
  Blob, Rail, Art, useLoop, gsap,
  Underline, Quote, Table, Meter, Badge,
} from "../react/storyboard.jsx";

/* Content lives as data where it is repetitive. A four-panel grid written as
   four hand-copied blocks drifts out of sync the first time you edit it. */
const PILLARS = [
  { icon: FileCode, head: "One file", body: "Structure, motion, and content inline. No build server, no CDN, no runtime fetch." },
  { icon: Handshake, head: "One contract", body: "React and plain HTML emit the same class names, so the same scripts verify both." },
  { icon: Ruler, head: "One scale", body: "A single fluid unit holds proportions from a 1366 laptop to a 16:10 monitor." },
  { icon: Palette, head: "No brand", body: "Every colour and font resolves through a token the host supplies." },
];

const STEPS = [
  { tag: "01", head: "Read the source.", lead: "Pull the argument out of the deck or the document. Not the slides, the argument.", notes: "Example: a 20 page readout usually has one claim and three reasons." },
  { tag: "02", head: "Cut it to ten beats.", lead: "A twenty-slide deck is ten storyboard slides. Scrolling merges the builds." },
  { tag: "03", head: "Pick the canvases.", lead: "Alternate them. A canvas change is what replaces a section divider." },
  { tag: "04", head: "Verify at the extremes.", lead: "1366x625 and 1920x1200 are the two hostile viewports. Clean there, clean anywhere." },
];

/* A moving drawing. It loops only while it is on screen, and `still` names the
   frame to show when the viewer has asked for less motion. */
function Gather() {
  const ref = useLoop((tl, el) => {
    const q = gsap.utils.selector(el);
    tl.fromTo(q(".card"), { x: (i) => (i - 2) * 72, y: (i) => Math.abs(i - 2) * 9, rotation: (i) => (i - 2) * 7, opacity: 0, transformOrigin: "50% 50%" }, { opacity: 1, duration: 0.4, stagger: 0.08 })
      .to(q(".card"), { x: 0, y: 0, rotation: 0, duration: 0.9, ease: "power3.inOut", stagger: 0.07 }, "+=.7")
      .fromTo(q(".glow"), { opacity: 0, scale: 0.7, transformOrigin: "50% 50%" }, { opacity: 0.5, scale: 1, duration: 0.5 }, "-=.3")
      .addLabel("done")
      .to({}, { duration: 1.8 })
      .to(q(".card, .glow"), { opacity: 0, duration: 0.3 });
  }, { still: "done" });
  return (
    <Art ref={ref} style={{ aspectRatio: "420/170" }}>
      <svg viewBox="0 0 420 170">
        <circle className="glow" cx="210" cy="85" r="78" fill="var(--sb-action)" opacity="0" />
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i} className="card">
            <rect x="162" y="54" width="96" height="62" rx="9" fill="var(--sb-surface)" stroke="var(--sb-surface-line)" />
            <rect x="173" y="66" width="46" height="7" rx="3.5" fill="var(--sb-accent-light)" />
            <rect x="173" y="81" width="72" height="5" rx="2.5" fill="var(--sb-surface-line)" />
            <rect x="173" y="93" width="58" height="5" rx="2.5" fill="var(--sb-surface-line)" />
          </g>
        ))}
      </svg>
    </Art>
  );
}

function Deck() {
  return (
    <Storyboard title="Web Storyboard">

      {/* ---- 1. Claim. Open on the deepest canvas, close on it too. ------- */}
      <Slide
        canvas="deep"
        title="Claim"
        notes={`Say the claim, then stop. The slide holds the wording, so there is no need to read it out.

Press E now and change a word in the title. That is the fastest way to show what is different about this format.`}
      >
        <Rail />
        <Blob size={640} x="-130px" y="-110px" />
        <Kicker>Web storyboard</Kicker>
        <Title>
          A deck that needs a link, <Grad>not a file</Grad>
        </Title>
        <Lead>
          One HTML file. It scrolls like a page for the reader and steps like a deck for
          the presenter. Same content, one artifact, two ways to consume it.
        </Lead>
        <Chips>
          <Chip>React</Chip>
          <Chip>GSAP</Chip>
          <Chip action>Static output</Chip>
        </Chips>
      </Slide>

      {/* ---- 2. Problem, sized by a number ------------------------------- */}
      <Slide canvas="light" title="The problem" notes="Ask who has been sent a deck export and could not tell what order to read it in.">
        <Kicker>Why this exists</Kicker>
        <Head>A slide export loses the part that carried the argument.</Head>
        <Lead>
          A build animation flattens. A sequence becomes four near-identical slides.
          The reader gets a file to download instead of a page to open.
        </Lead>
        <Grid cols={4}>
          {PILLARS.map((p) => (
            <Panel key={p.head} icon={p.icon}>
              <h3>{p.head}</h3>
              <p>{p.body}</p>
            </Panel>
          ))}
        </Grid>
      </Slide>

      {/* ---- 3. Prize, as one figure that ticks up ------------------------ */}
      <Slide canvas="dark" title="The prize" width="narrow">
        <Kicker>What changes</Kicker>
        <Head>The deck stops being a file people lose.</Head>
        <Grid cols={2} reveal={false}>
          <div>
            <Stat value={1} suffix=" file" />
            <Note>Self-contained. Opens from disk with the network off. Prints to PDF as a fallback.</Note>
          </div>
          <Gather />
        </Grid>
        <StatRow>
          <div>
            <Mid>Zero</Mid>
            <Caption>runtime dependencies in the built output</Caption>
          </div>
          <div>
            <Mid>7 viewports</Mid>
            <Caption>checked in real Chromium before it ships</Caption>
          </div>
          <div>
            <Mid>2 modes</Mid>
            <Caption>React by default, plain HTML when npm is not an option</Caption>
          </div>
        </StatRow>
      </Slide>

      {/* ---- 4. The walk. One per deck, four panels maximum. -------------- */}
      <Walk canvas="deep" title="How to build one" notes="Each panel is one arrow press. Let a panel settle before talking over it.">
        {STEPS.map((s, i) => (
          <WalkPanel key={s.tag} progress={`${i + 1} / ${STEPS.length} · keep scrolling`} notes={s.notes}>
            <Chips reveal={false}>
              <Chip action>{s.tag}</Chip>
            </Chips>
            <h2>{s.head}</h2>
            <p className="sb-lead">{s.lead}</p>
          </WalkPanel>
        ))}
      </Walk>

      {/* ---- 5. How it fits together ------------------------------------- */}
      <Slide canvas="white" title="Architecture">
        <Kicker>One contract, two runtimes</Kicker>
        <Head>The markup is the interface.</Head>
        <Flow>
          <FlowCol>
            <FlowBox>Source deck or document</FlowBox>
            <FlowBox>Content model</FlowBox>
          </FlowCol>
          <Arrow />
          <FlowCol>
            <FlowBox><b>DOM contract</b></FlowBox>
            <FlowBox>storyboard.css</FlowBox>
          </FlowCol>
          <Arrow />
          <FlowCol>
            <FlowBox>React + GSAP</FlowBox>
            <FlowBox>or zero-dependency runtime</FlowBox>
          </FlowCol>
        </Flow>
        <Note>
          Both runtimes read the same class names, so one set of scripts verifies either
          one. Swapping runtimes never means rewriting a deck.
        </Note>
      </Slide>

      {/* ---- 6. Sizing, the thing everyone gets wrong --------------------- */}
      <Slide canvas="light" title="Sizing">
        <Kicker>The unglamorous half</Kicker>
        <Head>A browser viewport is never 16:9 unless it is fullscreen.</Head>
        <Grid cols="23">
          <Panel>
            <Label>The fit unit</Label>
            <List>
              <Item lead="min(1vw, 1.7778vh).">
                One percent of the short side of the largest 16:9 box that fits.
              </Item>
              <Item lead="Height usually binds.">
                Window chrome eats 90 to 130 pixels, so most windows are wider than 16:9.
              </Item>
              <Item lead="16:10 is the opposite.">
                Width binds instead. One unit has to answer both.
              </Item>
              <Item lead="Then a safety net.">
                Any slide still overflowing is scaled down, and warns in the console.
              </Item>
            </List>
          </Panel>
          <Panel flat>
            <Label>Content budget at 1366x625</Label>
            <List>
              <Item lead="Title.">Seven words, one lead line, two chips.</Item>
              <Item lead="Standard.">One heading, one lead, one grid.</Item>
              <Item lead="Grid.">Three or four panels. Never five with prose.</Item>
              <Item lead="Table.">Six rows visible. The rest is an appendix.</Item>
            </List>
          </Panel>
        </Grid>
      </Slide>

      {/* ---- 7. Density. Table, meter, and quote in one place. ----------- */}
      <Slide canvas="light" title="Density" width="wide">
        <Kicker>What survives the crossing</Kicker>
        <Head>
          Not everything in a deck has a <Underline>web equivalent</Underline>.
        </Head>
        <Table
          head={["Deck element", "Storyboard equivalent", "Fidelity"]}
          rows={[
            ["Title slide", "Deep canvas, one lead line, two chips", "Full"],
            ["Section divider", "A canvas change", "Full"],
            ["Build across four slides", "One pinned walk", "Better"],
            ["Speaker notes", "The notes button, or a second window", "Full"],
          ]}
        />
        <Grid cols={2} reveal={false}>
          <div>
            <Label><Badge>1</Badge>&nbsp; Carried over cleanly</Label>
            <Meter value={0.78} label="78 percent carried over cleanly" />
            <Caption>Most of a deck maps one to one. The mapping table is in the reference.</Caption>
          </div>
          <div>
            <Label><Badge>2</Badge>&nbsp; Needs rewriting</Label>
            <Meter value={0.22} action label="22 percent needs rewriting" />
            <Caption>Click-through builds, and slides that repeat each other to fake motion.</Caption>
          </div>
        </Grid>
        <Quote cite="references/from-source.md">
          Map the deck, do not port it. Scrolling already does what half of those
          slides were doing.
        </Quote>
      </Slide>

      {/* ---- 7. Risk, named out loud ------------------------------------- */}
      <Slide canvas="dark" title="When not to use it">
        <Kicker>Named, not saved for questions</Kicker>
        <Head>Three cases where the file beats the link.</Head>
        <Grid cols={3}>
          <Panel icon={Pencil}>
            <h3>They need to rework it</h3>
            <p>Edit mode changes words, not layout. To add or reorder slides, ship the deck file.</p>
          </Panel>
          <Panel icon={Monitor}>
            <h3>Someone else&rsquo;s laptop, offline, on a projector</h3>
            <p>It works from disk, but only if the file is actually on that disk.</p>
          </Panel>
          <Panel icon={FileText}>
            <h3>It is a document in disguise</h3>
            <p>Twenty dense slides is a report. Scrolling will not save it.</p>
          </Panel>
        </Grid>
        <Punch>Both can exist. Write the content once, render it twice.</Punch>
      </Slide>

      {/* ---- 8. Measure --------------------------------------------------- */}
      <Slide canvas="white" title="Verify">
        <Kicker>Before it ships</Kicker>
        <Head>Four checks, in this order.</Head>
        <Grid cols={4}>
          <Panel icon={Hammer}>
            <h3>build</h3>
            <p>Reports the mode and the size. A missing marker fails loudly instead of shipping an empty deck.</p>
          </Panel>
          <Panel icon={ScanEye}>
            <h3>smoke</h3>
            <p>DOM contract, chrome, and that the file is genuinely self-contained.</p>
          </Panel>
          <Panel icon={Presentation}>
            <h3>fit-check</h3>
            <p>Real Chromium at seven viewports. The only check that sees layout.</p>
          </Panel>
          <Panel icon={Pencil}>
            <h3>tools-check</h3>
            <p>Edits a slide, saves the file, and opens the copy to see the edit is in it.</p>
          </Panel>
        </Grid>
        <Note>
          None of them replaces one pass in a real browser. Open it, scroll it once, press{" "}
          <Kbd>f</Kbd> and step it with the arrow keys.
        </Note>
      </Slide>

      {/* ---- 9. Close. Same canvas as the open, so the deck feels bounded. */}
      <Slide canvas="deep" title="Navigating">
        <Kicker>How to read this</Kicker>
        <Head>Scroll it, or drive it.</Head>
        <Grid cols={2}>
          <Panel>
            <Label>Caveats</Label>
            <List>
              <Item lead="Notes travel with the file.">Anyone with the link can open them. Keep private remarks out.</Item>
              <Item lead="Edits are local.">They stay in your browser until you save the file and share that copy.</Item>
              <Item lead="No slide numbers as references.">Use the titles in the rail instead.</Item>
            </List>
          </Panel>
          <Panel>
            <Label>Controls</Label>
            <List>
              <Item lead="Step.">
                <Kbd>&darr;</Kbd> <Kbd>&uarr;</Kbd> <Kbd>space</Kbd> move one beat, including inside the walk.
              </Item>
              <Item lead="Jump.">
                <Kbd>Home</Kbd> <Kbd>End</Kbd>, or click a dot on the right.
              </Item>
              <Item lead="Present.">
                <Kbd>f</Kbd> for fullscreen. It is the only true 16:9 a browser gives you.
              </Item>
              <Item lead="Change.">
                <Kbd>e</Kbd> edits the slide in place, <Kbd>n</Kbd> opens its notes.
              </Item>
            </List>
          </Panel>
        </Grid>
      </Slide>

    </Storyboard>
  );
}

createRoot(document.getElementById("sb-root")).render(<Deck />);
