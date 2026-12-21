/* ============================================================================
   storyboard.jsx — the component library.

   Every component here emits the class names in the DOM contract and nothing
   else. That contract is shared with the zero-dependency HTML mode, which is
   why a deck can be authored either way and verified by the same scripts.

   No component in this file contains a colour, a font, a gradient, or any
   other brand value. Everything visual resolves through a --sb-* custom
   property defined in the host's token file. If you find yourself adding a
   hex code here, you are in the wrong file: see references/theming.md.

   Usage:

     import { Storyboard, Slide, Panel, Grid, Stat } from "./storyboard.jsx";

     <Storyboard title="Q3 readout">
       <Slide canvas="deep" title="Claim"> ... </Slide>
     </Storyboard>
   ========================================================================== */

import { Children, createContext, isValidElement, useContext, useEffect, useMemo, useRef } from "react";
import { useGSAP } from "@gsap/react";
import {
  registerGsap,
  reveal as doReveal,
  revealGroup,
  countUp,
  parallax as doParallax,
  walk as doWalk,
  loop as doLoop,
  gsap,
} from "./motion.js";
import { useStoryboard } from "./useStoryboard.js";

registerGsap();

const Ctx = createContext(null);

/** Read the deck state from inside any component. */
export const useDeck = () => useContext(Ctx);

const cx = (...parts) => parts.filter(Boolean).join(" ");

/* ------------------------------------------------------------- reveal hook
   Returns a ref. Attach it to the element you want to animate in.

   `on` accepts true, false, or an options object, so a component can expose
   one `reveal` prop that covers "yes", "no", and "yes but later".
   -------------------------------------------------------------------------- */

export function useRevealRef(on = true, extra = {}) {
  const ref = useRef(null);
  const opts = useMemo(
    () => (typeof on === "object" && on !== null ? { ...extra, ...on } : extra),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(on), JSON.stringify(extra)]
  );
  useGSAP(
    () => {
      if (!on || !ref.current) return;
      doReveal(ref.current, opts);
    },
    { dependencies: [on, opts], scope: ref }
  );
  return ref;
}

/**
 * An illustration that loops while it is on screen. Returns a ref for the
 * element that holds the drawing.
 *
 *   const ref = useLoop((tl, el) => {
 *     tl.to(el.querySelectorAll("circle"), { y: -8, stagger: 0.1 });
 *   }, { still: 0.5 });
 *
 * Paused off screen. Under reduced motion it shows the `still` frame.
 */
export function useLoop(build, opts = {}, deps = []) {
  const ref = useRef(null);
  useGSAP(
    () => {
      const l = doLoop(ref.current, build, opts);
      return () => l && l.kill();
    },
    { dependencies: deps, scope: ref }
  );
  return ref;
}

/** A lit stage for a drawing. Decorative unless it is given a `label`. */
export function Art({ children, label, className, style, ref }) {
  const a11y = label ? { role: "img", "aria-label": label } : { "aria-hidden": true };
  return (
    <div ref={ref} className={cx("sb-art", className)} style={style} data-sb-edit="off" {...a11y}>
      {children}
    </div>
  );
}

/* ================================================================== root === */

/**
 * The deck shell. Owns the chrome, the keyboard model, and fit scaling.
 *
 * @param {string}  title     document title, also the HUD fallback
 * @param {boolean} chrome    progress bar, dot rail, HUD, hint. Default true.
 * @param {boolean} fit       fit-to-viewport scaling. Default true.
 * @param {string}  hint      the first-run hint text
 * @param {boolean|Array<"edit"|"fullscreen"|"notes">} tools  the buttons on
 *                            every slide. Default all three.
 * @param {boolean} numbers   the slide number watermark. Default true.
 */
export function Storyboard({
  children,
  title,
  chrome = true,
  fit = true,
  tools = true,
  numbers = true,
  hint = "scroll, or ↓ ↑ to step · f for fullscreen · e to edit · n for notes",
}) {
  const deck = useStoryboard({ fit, keyboard: true, tools });

  useEffect(() => {
    if (title) document.title = title;
  }, [title]);

  useEffect(() => {
    if (!numbers) document.body.dataset.sbNumbers = "off";
  }, [numbers]);

  /* A JSX deck commits after the first paint, so nothing measurable exists
     when the hooks first run. One refresh on the next frame is the
     deterministic fix; without it the dot rail is empty and the arrow keys
     do nothing, with no error anywhere. */
  useEffect(() => {
    const id = requestAnimationFrame(() => deck.refresh());
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* No wrapping <main> here. The template already provides #sb-root as the
     mount point, and nesting a second landmark inside it is both invalid and
     a duplicate for screen readers. Chrome is position:fixed, so it renders
     correctly from anywhere in the tree. */
  return (
    <Ctx value={deck}>
      {chrome && <Progress />}
      {children}
      {chrome && (
        <>
          <Dots />
          <Hud />
          <Hint>{hint}</Hint>
        </>
      )}
    </Ctx>
  );
}

/* ================================================================ slides === */

/**
 * One slide.
 *
 * @param {"deep"|"dark"|"light"|"white"} canvas
 * @param {string} title  feeds the dot rail and the HUD. Required in practice:
 *                        a missing title leaves a hole in the navigation.
 * @param {"wide"|"narrow"} width
 * @param {"topo"|"silk"|"dots"|"arcs"|"none"} texture  default: rotates by position
 * @param {string|ReactNode} notes  speaker notes. In a string, a blank line
 *                                  starts a new paragraph.
 *
 * <Rail>, <Watermark>, and <Blob> written as direct children are placed on the
 * slide itself. Inside .sb-inner they would be positioned against the content
 * box and land on top of the text.
 */
export function Slide({ children, canvas, title, width, texture, notes, className, ...rest }) {
  const kids = Children.toArray(children);
  const isDecor = (c) => isValidElement(c) && DECOR.has(c.type);
  return (
    <section
      className={cx("sb-slide", canvas && `sb-c-${canvas}`, texture && `sb-tex-${texture}`, className)}
      data-title={title}
      {...rest}
    >
      {kids.filter(isDecor)}
      <div className={cx("sb-inner", width && `sb-${width}`)}>{kids.filter((c) => !isDecor(c))}</div>
      <Notes>{notes}</Notes>
    </section>
  );
}

/** Never shown on the slide. The notes button reads it from here. */
function Notes({ children }) {
  return children ? <aside className="sb-notes" hidden>{children}</aside> : null;
}

/**
 * A pinned horizontal sequence. Replaces a build animation spread across
 * several deck slides.
 *
 * The section is N screens tall and its viewport is sticky, so the pin is
 * correct before any JavaScript runs. GSAP only supplies the transform.
 *
 * One per deck. Four panels is the ceiling: six screens of scroll for one
 * idea stops feeling like a build and starts feeling like a hostage
 * situation.
 */
export function Walk({ children, canvas, title, texture, snap = false, notes, className }) {
  const section = useRef(null);
  const vp = useRef(null);
  const track = useRef(null);
  const panels = Array.isArray(children) ? children.length : 1;

  useGSAP(
    () => {
      if (section.current) section.current.style.setProperty("--sb-steps", panels);
      doWalk({
        section: section.current,
        viewport: vp.current,
        track: track.current,
        panels,
        snap,
      });
    },
    { dependencies: [panels, snap], scope: section }
  );

  return (
    <section
      ref={section}
      className={cx("sb-slide", "sb-walk", canvas && `sb-c-${canvas}`, texture && `sb-tex-${texture}`, className)}
      data-title={title}
    >
      <div ref={vp} className="sb-walk-vp">
        <div ref={track} className="sb-walk-track">
          {children}
        </div>
      </div>
      <Notes>{notes}</Notes>
    </section>
  );
}

/**
 * One panel of a walk.
 *
 * Do not put reveals on anything inside a walk panel. The panel is already
 * being revealed by sliding into view, and a second animation on top of a
 * scrubbed transform reads as a glitch.
 */
export function WalkPanel({ children, ghost, progress, notes }) {
  return (
    <div className="sb-walk-panel">
      {ghost && (
        <div className="sb-walk-ghost" aria-hidden="true">
          {ghost}
        </div>
      )}
      <div className="sb-inner">
        {children}
        {progress && <div className="sb-walk-prog">{progress}</div>}
      </div>
      <Notes>{notes}</Notes>
    </div>
  );
}

/* =============================================================== content === */

export function Kicker({ children, reveal = true }) {
  return (
    <div ref={useRevealRef(reveal)} className="sb-kicker">
      {children}
    </div>
  );
}

export function Title({ children, reveal = true, as: As = "h1" }) {
  return <As ref={useRevealRef(reveal)}>{children}</As>;
}

export function Head({ children, reveal = true }) {
  return <h2 ref={useRevealRef(reveal)}>{children}</h2>;
}

export function Lead({ children, reveal = true }) {
  return (
    <p ref={useRevealRef(reveal)} className="sb-lead">
      {children}
    </p>
  );
}

export function Note({ children, reveal = true }) {
  return (
    <p ref={useRevealRef(reveal)} className="sb-note">
      {children}
    </p>
  );
}

export function Caption({ children, reveal = false }) {
  return (
    <span ref={useRevealRef(reveal)} className="sb-caption">
      {children}
    </span>
  );
}

/** The one line per deck that says what to do about it. */
export function Punch({ children, reveal = true }) {
  return (
    <p ref={useRevealRef(reveal)} className="sb-punch">
      {children}
    </p>
  );
}

/**
 * Gradient text. Spend it on one phrase per deck, usually inside the title.
 * Gradient on a whole heading turns a headline into a logo.
 */
export function Grad({ children }) {
  return <span className="sb-grad">{children}</span>;
}

export function Kbd({ children }) {
  return <span className="sb-kbd">{children}</span>;
}

export function Chips({ children, reveal = true }) {
  return (
    <div ref={useRevealRef(reveal)} className="sb-chips">
      {children}
    </div>
  );
}

export function Chip({ children, action = false }) {
  return <span className={cx("sb-chip", action && "sb-chip-action")}>{children}</span>;
}

export function Label({ children }) {
  return <div className="sb-label">{children}</div>;
}

/* ================================================================= grids === */

/**
 * @param {2|3|4|5|"23"|"32"} cols  column shape. "23" and "32" are the
 *                                  asymmetric pairs, for a wide panel beside
 *                                  a narrow one.
 * @param {boolean} reveal          stagger the children in as a wave
 */
export function Grid({ children, cols = 3, reveal = true, className }) {
  const ref = useRef(null);
  useGSAP(
    () => {
      if (reveal && ref.current) revealGroup(ref.current);
    },
    { dependencies: [reveal], scope: ref }
  );
  return (
    <div ref={ref} className={cx("sb-grid", `sb-g${cols}`, className)}>
      {children}
    </div>
  );
}

/**
 * @param {boolean|"action"} strip  coloured cap on the panel. Use the action
 *                                  variant once, on the panel that matters.
 * @param {Component} icon          an SVG icon component, such as one from
 *                                  lucide-react. Decorative, so not announced.
 */
export function Panel({ children, strip = false, flat = false, icon: Icon, className }) {
  return (
    <div className={cx("sb-panel", flat && "sb-panel-flat", className)}>
      {strip && <div className={cx("sb-strip", strip === "action" && "sb-strip-action")} />}
      {Icon && <span className="sb-ico" aria-hidden="true"><Icon /></span>}
      {children}
    </div>
  );
}

export function List({ children }) {
  return <ul className="sb-list">{children}</ul>;
}

export function Item({ children, lead }) {
  return (
    <li>
      {lead && <b>{lead}</b>} {children}
    </li>
  );
}

/* ================================================================= stats === */

/**
 * A number that ticks up once, on entry.
 *
 * Caption every illustrative figure with where it came from. A senior
 * audience checks the arithmetic before it checks the argument.
 */
export function Stat({ value, prefix = "", suffix = "", decimals = 0, animate = true }) {
  const ref = useRef(null);
  useGSAP(
    () => {
      if (!ref.current) return;
      if (!animate) {
        ref.current.textContent =
          prefix + (decimals ? value.toFixed(decimals) : value.toLocaleString("en-US")) + suffix;
        return;
      }
      countUp(ref.current, value, { prefix, suffix, decimals });
    },
    { dependencies: [value, prefix, suffix, decimals, animate], scope: ref }
  );
  return <span ref={ref} className="sb-stat" />;
}

export function StatRow({ children, reveal = true }) {
  const ref = useRef(null);
  useGSAP(
    () => {
      if (reveal && ref.current) revealGroup(ref.current, { rotateX: 0, y: 30 });
    },
    { dependencies: [reveal], scope: ref }
  );
  return (
    <div ref={ref} className="sb-statrow">
      {children}
    </div>
  );
}

export function Mid({ children }) {
  return <span className="sb-mid">{children}</span>;
}

/* ================================================================ polish === */

/** Fading hairline. A seam between two ideas on one slide, not a border. */
export function Rule() {
  return <hr className="sb-rule" />;
}

/**
 * Gradient underline under a phrase. The restrained sibling of <Grad>: it
 * marks a phrase without turning the whole headline into a logo. Prefer it
 * when the heading is already long.
 */
export function Underline({ children }) {
  return <span className="sb-underline">{children}</span>;
}

/** One pull quote per deck. A second turns the deck into a testimonial page. */
export function Quote({ children, cite, reveal = true }) {
  return (
    <blockquote ref={useRevealRef(reveal)} className="sb-quote">
      {children}
      {cite && <cite>{cite}</cite>}
    </blockquote>
  );
}

/**
 * A table, scrolling inside its own box so a wide one never pushes a
 * horizontal scrollbar onto the page.
 *
 * @param {string[]} head  column headings
 * @param {Array<Array<*>>} rows
 * @param {number[]} numeric  indexes of columns to right-align with tabular figures
 *
 * Six visible rows is the budget. A longer table is an appendix, and a
 * storyboard is the wrong shape for it either way.
 */
export function Table({ head = [], rows = [], numeric = [], reveal = true }) {
  return (
    <div ref={useRevealRef(reveal)} className="sb-tablewrap">
      <table className="sb-table">
        {head.length > 0 && (
          <thead>
            <tr>
              {head.map((h, i) => (
                <th key={i} className={numeric.includes(i) ? "sb-num" : undefined}>{h}</th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j} className={numeric.includes(j) ? "sb-num" : undefined}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * A proportion you can read at a glance, with no chart library.
 *
 * Animates scaleX rather than width, so it costs nothing on a scroll frame.
 *
 * @param {number} value 0 to 1
 */
export function Meter({ value = 0, action = false, label }) {
  const ref = useRef(null);
  const v = Math.max(0, Math.min(1, value));
  useGSAP(
    () => {
      const bar = ref.current && ref.current.firstChild;
      if (!bar) return;
      gsap.fromTo(
        bar,
        { scaleX: 0 },
        {
          scaleX: v,
          duration: 0.9,
          ease: "power3.out",
          scrollTrigger: { trigger: ref.current, start: "top 88%", once: true },
        }
      );
    },
    { dependencies: [v], scope: ref }
  );
  return (
    <div
      ref={ref}
      className={cx("sb-meter", action && "sb-meter-action")}
      role="img"
      aria-label={label || `${Math.round(v * 100)} percent`}
    >
      <i />
    </div>
  );
}

/** A small round number, for a step or a rank. */
export function Badge({ children }) {
  return <span className="sb-badge">{children}</span>;
}

/**
 * A framed image or inline SVG.
 *
 * Always pass width and height on an <img> inside this. An unsized image
 * reserves no space until it decodes, and every scroll offset below it shifts
 * when it arrives, which is the same class of bug as an unloaded font.
 *
 * Never a raster of a diagram. It will be the one blurry thing on a 4K screen.
 */
export function Figure({ children, caption, reveal = true }) {
  return (
    <figure>
      <div ref={useRevealRef(reveal)} className="sb-figure">
        {children}
      </div>
      {caption && <figcaption className="sb-caption">{caption}</figcaption>}
    </figure>
  );
}

/* ================================================================== flow === */

export function Flow({ children, reveal = true }) {
  return (
    <div ref={useRevealRef(reveal)} className="sb-flow">
      {children}
    </div>
  );
}

export function FlowCol({ children }) {
  return <div className="sb-flow-col">{children}</div>;
}

export function FlowBox({ children }) {
  return <div className="sb-flow-box">{children}</div>;
}

export function Arrow() {
  return (
    <div className="sb-arrow" aria-hidden="true">
      &rarr;
    </div>
  );
}

/* =========================================================== decoration ===
   Two decorative layers per slide, maximum. They are seasoning. A third
   costs frames on a trackpad and buys nothing the eye can name.
   ========================================================================== */

/** A blurred field of colour. Clipped by the slide, so it cannot cause a scrollbar. */
export function Blob({ size = 640, x = "-130px", y = "-110px", tint, speed = 0.35 }) {
  const ref = useRef(null);
  useGSAP(
    () => {
      if (speed && ref.current) doParallax(ref.current, speed);
    },
    { dependencies: [speed], scope: ref }
  );
  return (
    <div
      ref={ref}
      className="sb-blob"
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        left: x,
        top: y,
        background: tint || "color-mix(in srgb, var(--sb-accent) 28%, transparent)",
      }}
    />
  );
}

/** The ghost numeral in the corner. Orientation, not decoration. */
export function Watermark({ children, speed = 0.2 }) {
  const ref = useRef(null);
  useGSAP(
    () => {
      if (speed && ref.current) doParallax(ref.current, speed);
    },
    { dependencies: [speed], scope: ref }
  );
  return (
    <div ref={ref} className="sb-wm" aria-hidden="true">
      {children}
    </div>
  );
}

/** A vertical accent bar down the left edge. Use on the opening slide only. */
export function Rail() {
  return <span className="sb-rail" aria-hidden="true" />;
}

/* What <Slide> lifts out of .sb-inner and onto the slide itself. */
const DECOR = new Set([Blob, Watermark, Rail]);

/* ================================================================ chrome === */

function Progress() {
  const ref = useRef(null);
  useGSAP(() => {
    if (!ref.current) return;
    gsap.fromTo(
      ref.current,
      { scaleX: 0 },
      {
        scaleX: 1,
        ease: "none",
        scrollTrigger: { trigger: document.body, start: "top top", end: "bottom bottom", scrub: 0.2 },
      }
    );
  }, {});
  return <div ref={ref} className="sb-progress" aria-hidden="true" />;
}

function Dots() {
  const { titles, active, goToSlide } = useDeck();
  return (
    <nav className="sb-dots" aria-label="Slide navigation">
      {titles.map((t, i) => (
        <button
          key={i}
          className={i === active ? "sb-on" : undefined}
          title={t}
          aria-label={`Go to: ${t}`}
          aria-current={i === active ? "true" : undefined}
          onClick={() => goToSlide(i)}
        />
      ))}
    </nav>
  );
}

function Hud() {
  const { counter, titles, active } = useDeck();
  return (
    <div className="sb-hud" aria-hidden="true">
      <span className="sb-ct">{counter}</span>
      &nbsp;&nbsp;
      <span className="sb-tt">{titles[active] || ""}</span>
    </div>
  );
}

function Hint({ children }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const hide = () => {
      el.style.opacity = 0;
    };
    el.addEventListener("click", hide);
    const t = setTimeout(hide, 7000);
    return () => {
      el.removeEventListener("click", hide);
      clearTimeout(t);
    };
  }, []);
  return (
    <div ref={ref} className="sb-hint" role="note">
      {children}
    </div>
  );
}

export { Progress, Dots, Hud, Hint, gsap };
