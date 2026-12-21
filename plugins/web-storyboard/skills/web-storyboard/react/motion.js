/* ============================================================================
   motion.js — the GSAP primitives, as named, reusable pieces.

   Every scroll-driven behaviour in a storyboard is one of the functions below.
   They take DOM elements and return GSAP objects. They know nothing about
   React, nothing about your components, and nothing about your brand.

   Design rules baked in here, all of them earned:

     1. Animate transform and opacity only. Both are composited. Anything else
        forces layout or paint on a scroll frame.
     2. `position: sticky` does the pinning, not ScrollTrigger's `pin: true`.
        Sticky lays out correctly before any JS runs, injects no pin-spacer,
        and cannot desynchronise on resize. GSAP drives the transform inside
        the pinned box. See references/fit-and-scroll.md, part 3.
     3. One scroll owner. Never set `scroll-behavior: smooth` in CSS while
        `glideTo` is tweening scroll. They fight and you get a stutter at the
        end of every jump.
     4. `invalidateOnRefresh` on anything whose end position is measured, so
        a resize or a font swap recomputes instead of drifting.
     5. Reduced motion is a real mode. Every function here checks it and
        renders the final state instead of animating to it.

   Requires: gsap, and gsap/ScrollTrigger + gsap/ScrollToPlugin.
   ========================================================================== */

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ScrollToPlugin } from "gsap/ScrollToPlugin";

let registered = false;

/** Register plugins once. Safe to call from every component. */
export function registerGsap() {
  if (registered) return;
  gsap.registerPlugin(ScrollTrigger, ScrollToPlugin);
  registered = true;
}

/** True when the viewer asked for less motion. Re-read live, not cached at import. */
export function prefersReduced() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/* ---------------------------------------------------------------- vocabulary
   One easing vocabulary across the whole deck. Mixing eases is the difference
   between a deck that feels designed and one that feels assembled.
   -------------------------------------------------------------------------- */

export const EASE = {
  /** Content arriving. Decelerates hard, settles without a bounce. */
  in: "power3.out",
  /** Something leaving, or a value falling. */
  out: "power2.in",
  /** A jump between two resting states. Symmetric. */
  move: "power2.inOut",
  /** Scroll-linked. Must be linear or the scrub feels rubbery. */
  scrub: "none",
  /** One accent move per deck, at most. Overshoots ~6%. */
  pop: "back.out(1.6)",
};

export const DUR = {
  reveal: 0.7,
  count: 1.3,
  glideMin: 0.34,
  glideMax: 0.9,
  stagger: 0.07,
};

/* --------------------------------------------------------------- st helper
   GSAP merges its ScrollTrigger defaults with `if (!(key in vars))`, not with
   `if (vars[key] === undefined)`. So passing an explicit `undefined` for a key
   is NOT the same as omitting it: the key exists, the default is skipped, and
   ScrollTrigger later calls `.split(" ")` on undefined and throws deep inside
   its own minified code with a stack that points at nothing useful.

   Never write `toggleActions: cond ? "..." : undefined`. Build the object.
   -------------------------------------------------------------------------- */

function st(base, ...extras) {
  const out = { ...base };
  for (const e of extras) {
    if (!e) continue;
    for (const [k, v] of Object.entries(e)) if (v !== undefined) out[k] = v;
  }
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  return out;
}

/* -------------------------------------------------------------------- reveal
   Content rises and fades as it enters. The single most-used primitive.

   `once: true` is deliberate. Replaying a reveal every time the reader scrolls
   back up makes a deck feel twitchy when someone is hunting for a number.
   Pass `replay: true` for a hero moment you want to re-arm.
   -------------------------------------------------------------------------- */

export function reveal(el, opts = {}) {
  if (!el) return null;
  const { y = 38, rotateX = 0, delay = 0, replay = false, start = "top 88%" } = opts;

  if (prefersReduced()) {
    gsap.set(el, { opacity: 1, y: 0, rotateX: 0, clearProps: "willChange" });
    return null;
  }

  return gsap.fromTo(
    el,
    { opacity: 0, y, rotateX, willChange: "transform, opacity" },
    {
      opacity: 1,
      y: 0,
      rotateX: 0,
      duration: DUR.reveal,
      delay,
      ease: EASE.in,
      /* Drop will-change the moment it stops moving. Leaving it on dozens of
         elements costs more memory than it saves frames. */
      onComplete: () => gsap.set(el, { willChange: "auto" }),
      scrollTrigger: st({ trigger: el, start }, replay
        ? { toggleActions: "play none none reverse" }
        : { once: true }),
    }
  );
}

/* ------------------------------------------------------------------ stagger
   A row of panels should arrive as a wave, not a wall. The children tilt very
   slightly on the X axis so the wave reads as depth rather than as a slide.

   Keep the tilt small. Past about 14 degrees the text edges alias on the way
   in and the whole row looks cheap.
   -------------------------------------------------------------------------- */

export function revealGroup(container, opts = {}) {
  if (!container) return null;
  const { y = 46, rotateX = 12, each = DUR.stagger, start = "top 86%" } = opts;
  const kids = Array.from(container.children);
  if (!kids.length) return null;

  if (prefersReduced()) {
    gsap.set(kids, { opacity: 1, y: 0, rotateX: 0 });
    return null;
  }

  gsap.set(container, { perspective: 1600 });
  return gsap.fromTo(
    kids,
    { opacity: 0, y, rotateX, transformOrigin: "50% 120%" },
    {
      opacity: 1,
      y: 0,
      rotateX: 0,
      duration: DUR.reveal,
      ease: EASE.in,
      stagger: each,
      scrollTrigger: { trigger: container, start, once: true },
    }
  );
}

/* ---------------------------------------------------------------- count up
   A number that ticks to its value once, on entry.

   Two rules. Format inside the tween, not after it, or the thousands
   separators pop in at the end. And always render the final value under
   reduced motion, because a counter stuck at zero is a wrong number on screen.
   -------------------------------------------------------------------------- */

export function countUp(el, to, opts = {}) {
  if (!el) return null;
  const { prefix = "", suffix = "", decimals = 0, duration = DUR.count, locale = "en-US" } = opts;

  const fmt = (v) =>
    prefix + (decimals ? v.toFixed(decimals) : Math.round(v).toLocaleString(locale)) + suffix;

  el.dataset.sbFinal = fmt(to);   /* what tools.js edits */

  if (prefersReduced()) {
    el.textContent = fmt(to);
    return null;
  }

  const box = { v: 0 };
  el.textContent = fmt(0);
  return gsap.to(box, {
    v: to,
    duration,
    ease: EASE.in,
    onUpdate: () => {
      if ("sbEdited" in el.dataset) return;   /* rewritten by hand */
      el.textContent = fmt(box.v);
    },
    scrollTrigger: { trigger: el, start: "top 85%", once: true },
  });
}

/* ---------------------------------------------------------------- parallax
   A decorative layer drifting against the scroll.

   Two per slide is the ceiling. Parallax is seasoning. A third layer costs
   frames on a trackpad and buys nothing the eye can name.
   -------------------------------------------------------------------------- */

export function parallax(el, speed = 0.2, trigger = null) {
  if (!el || prefersReduced()) return null;
  const host = trigger || el.closest(".sb-slide") || el;
  return gsap.fromTo(
    el,
    { yPercent: -speed * 22 },
    {
      yPercent: speed * 22,
      ease: EASE.scrub,
      scrollTrigger: { trigger: host, start: "top bottom", end: "bottom top", scrub: true },
    }
  );
}

/* ------------------------------------------------------------- pinned walk
   The showpiece: a horizontal sequence that holds the screen while the reader
   scrolls through N panels.

   The layout is pure CSS. `.sb-walk` is N screens tall and `.sb-walk-vp` is
   sticky inside it, so the pin is correct with JavaScript disabled. This
   function only supplies the transform, scrubbed against that travel.

   Why not ScrollTrigger's own `pin: true`: it wraps the section in a
   pin-spacer whose height is measured at creation. Any later change to slide
   height, from a font swap or a resize, desynchronises the spacer from the
   content and the section drifts. Sticky has no spacer to desynchronise.

   `snap` is off by default. ScrollTrigger's snap tweens the scroll position
   after scrolling stops, which fights the keyboard glide in useStoryboard and
   produces a visible tug at the end of every arrow press. Turn it on only for
   a read-only piece with no keyboard stepping.
   -------------------------------------------------------------------------- */

export function walk({ section, viewport, track, panels, snap = false }) {
  if (!section || !viewport || !track) return null;

  /* Below the mobile breakpoint the CSS unstacks this into a vertical column
     and the viewport stops being sticky. Driving x there would push content
     off screen with no way to reach it. */
  const stacked = () => getComputedStyle(viewport).position !== "sticky";
  if (stacked()) {
    gsap.set(track, { x: 0 });
    return null;
  }

  const distance = () => Math.max(0, track.scrollWidth - viewport.clientWidth);
  const travel = () => Math.max(1, section.offsetHeight - window.innerHeight);

  return gsap.fromTo(
    track,
    { x: 0 },
    {
      x: () => -distance(),
      ease: EASE.scrub,
      scrollTrigger: {
        id: "sb-walk-" + (section.dataset.title || "walk").replace(/\W+/g, "-"),
        trigger: section,
        start: "top top",
        end: () => "+=" + travel(),
        scrub: 0.4,
        /* Recompute both the end distance and the x target on resize. Without
           this a window resize leaves the last panel unreachable. */
        invalidateOnRefresh: true,
        ...(snap && panels > 1
          ? { snap: { snapTo: 1 / (panels - 1), duration: 0.3, delay: 0.06, ease: EASE.move } }
          : null),
        onRefresh: () => {
          if (stacked()) gsap.set(track, { x: 0 });
        },
      },
    }
  );
}

/* --------------------------------------------------------------------- loop
   An illustration that keeps moving while it is on screen.

   `build(tl, el)` fills a repeating timeline. It plays only while the element
   is visible, so twenty illustrations cost the same as one, and it covers the
   panels of a walk, which a vertical ScrollTrigger would not.

   Under reduced motion it holds one frame instead: `still` is a label, a time,
   or a 0 to 1 share of the loop. Choose the frame that explains the idea.
   -------------------------------------------------------------------------- */

export function loop(el, build, opts = {}) {
  if (!el) return null;
  const { still = 1, repeatDelay = 0.6, threshold = 0.15, ...vars } = opts;
  const tl = gsap.timeline({ paused: true, repeat: -1, repeatDelay, ...vars });
  build(tl, el);

  const hold = () => {
    if (typeof still === "number" && still <= 1) tl.time(tl.duration() * still, false);
    else tl.seek(still, false);
    tl.pause();
  };
  if (prefersReduced()) {
    hold();
    return { tl, kill: () => tl.kill() };
  }
  const io = new IntersectionObserver(
    (seen) => (seen[seen.length - 1].isIntersecting ? tl.play() : tl.pause()),
    { threshold }
  );
  io.observe(el);
  window.addEventListener("beforeprint", hold);
  return {
    tl,
    kill: () => {
      io.disconnect();
      window.removeEventListener("beforeprint", hold);
      tl.kill();
    },
  };
}

/* --------------------------------------------------------------- pinned hero
   A title that holds while its background layers separate. Use once, on the
   opening slide, or not at all.
   -------------------------------------------------------------------------- */

export function heroPin({ section, content, layers = [] }) {
  if (!section || prefersReduced()) return null;
  const tl = gsap.timeline({
    scrollTrigger: { trigger: section, start: "top top", end: "+=55%", scrub: 0.5 },
  });
  if (content) tl.to(content, { yPercent: 14, opacity: 0.15, ease: EASE.scrub }, 0);
  layers.forEach((l, i) => {
    if (l) tl.to(l, { yPercent: (i + 1) * 9, ease: EASE.scrub }, 0);
  });
  return tl;
}

/* -------------------------------------------------------------------- glide
   Deck-style jump between two scroll targets.

   Duration scales with distance and caps, so stepping one slide is snappy and
   jumping to the appendix is not a slog. `autoKill` hands control back the
   instant the reader touches the wheel mid-flight.
   -------------------------------------------------------------------------- */

export function glideTo(y, opts = {}) {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  const target = Math.max(0, Math.min(Math.round(y), max));
  const delta = Math.abs(target - window.scrollY);
  if (delta < 2) return null;

  if (prefersReduced()) {
    window.scrollTo(0, target);
    return null;
  }

  const duration = Math.min(DUR.glideMax, Math.max(DUR.glideMin, 0.3 + delta * 0.00028));
  return gsap.to(window, {
    duration,
    ease: opts.ease || EASE.move,
    scrollTo: { y: target, autoKill: true },
    overwrite: true,
  });
}

/* ------------------------------------------------------------- housekeeping */

/** Recompute every ScrollTrigger. Call after fonts load, on resize, on fullscreen. */
export function refresh() {
  ScrollTrigger.refresh();
}

/** Kill every trigger this module made. React cleanup calls this via useGSAP. */
export function killAll() {
  ScrollTrigger.getAll().forEach((t) => t.kill());
}

export { gsap, ScrollTrigger };
