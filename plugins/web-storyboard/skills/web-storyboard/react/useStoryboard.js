/* ============================================================================
   useStoryboard.js — the deck behaviour that is not animation.

   Three concerns, three hooks:

     useFit()        scale any slide whose content overflows the safe area,
                     the way PowerPoint shrinks text that will not fit.
     useSteps()      the flat list of scroll targets, including the sub-steps
                     inside a pinned walk. This is what makes a scrolling page
                     step like a deck.
     useStoryboard() ties them together with keyboard control, the active
                     slide, and the refresh triggers that keep both correct.

   Everything measured here is a pixel offset, so everything here has to be
   recomputed when the page's metrics change: fonts loading, a resize, an
   orientation change, entering fullscreen. That list is the whole reason this
   file is more than twenty lines.
   ========================================================================== */

import { useCallback, useEffect, useRef, useState } from "react";
import "../assets/tools.js";
import { glideTo, refresh as refreshTriggers, prefersReduced } from "./motion.js";

/* Below this the type is too small to read from the back of a room. We scale
   to the floor and warn, rather than shrinking silently to nothing. */
const FIT_FLOOR = 0.72;
const FIT_WARN = 0.82;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const pad2 = (n) => (n < 10 ? "0" : "") + n;

/* ------------------------------------------------------------------ useFit */

/**
 * Scale down any `.sb-inner` taller than its slide's safe area.
 *
 * This is the third line of defence, after the fit unit and a content budget.
 * A slide that lands at 78% is not a sizing bug, it is an editing problem:
 * the console says which slide and at what viewport. Cut two bullets.
 *
 * Walk slides are skipped on purpose. A transform on an ancestor of a sticky
 * element creates a new containing block and silently unpins it.
 */
export function useFit(enabled = true) {
  return useCallback(() => {
    if (!enabled) return;
    document.querySelectorAll(".sb-slide").forEach((slide) => {
      if (slide.classList.contains("sb-walk")) return;
      const inner = slide.querySelector(".sb-inner");
      if (!inner) return;

      inner.style.transform = "";
      inner.removeAttribute("data-sb-scale");

      const cs = getComputedStyle(slide);
      const avail =
        window.innerHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      const h = inner.getBoundingClientRect().height;
      if (avail <= 0 || h <= avail + 1) return;

      const k = Math.max(avail / h, FIT_FLOOR);
      inner.style.transform = `scale(${k.toFixed(4)})`;
      inner.setAttribute("data-sb-scale", Math.round(k * 100) + "%");

      if (k < FIT_WARN && typeof console !== "undefined") {
        console.warn(
          `[storyboard] "${slide.dataset.title || "untitled"}" shrank to ` +
            `${Math.round(k * 100)}% at ${window.innerWidth}x${window.innerHeight}. ` +
            `Cut content or split the slide.`
        );
      }
    });
  }, [enabled]);
}

/* ---------------------------------------------------------------- useSteps */

/**
 * Build the flat list of scroll targets.
 *
 * A plain slide contributes one target. A pinned walk contributes one per
 * panel, spaced across its scroll travel, which is what lets the arrow keys
 * step through a horizontal sequence panel by panel instead of skipping the
 * whole section in one press. That single behaviour is what makes this read
 * as a deck rather than as a long web page.
 */
export function useSteps() {
  const steps = useRef([]);

  const build = useCallback(() => {
    const out = [];
    const slides = Array.from(document.querySelectorAll(".sb-slide"));

    slides.forEach((slide, i) => {
      const top = Math.round(slide.getBoundingClientRect().top + window.scrollY);
      const vp = slide.querySelector(".sb-walk-vp");
      const panels = slide.querySelectorAll(".sb-walk-panel").length;
      const pinned = vp && getComputedStyle(vp).position === "sticky";

      if (slide.classList.contains("sb-walk") && panels > 1 && pinned) {
        const travel = Math.max(0, slide.offsetHeight - window.innerHeight);
        for (let j = 0; j < panels; j++) {
          out.push({ y: Math.round(top + (travel * j) / (panels - 1)), slide: i, sub: j });
        }
      } else {
        out.push({ y: i === 0 ? 0 : top, slide: i, sub: 0 });
      }
    });

    out.sort((a, b) => a.y - b.y);
    steps.current = out;
    return out;
  }, []);

  return { steps, build };
}

/* ----------------------------------------------------------- useStoryboard */

/**
 * @param {object}  opts
 * @param {boolean} opts.fit       run fit-to-viewport scaling. Default true.
 * @param {boolean} opts.keyboard  bind deck keys. Default true.
 * @param {boolean|string[]} opts.tools  the slide buttons. Default all three.
 * @returns {{active:number,total:number,titles:string[],canvas:string,
 *            goToSlide:(i:number)=>void,step:(dir:number)=>void,
 *            refresh:()=>void,counter:string}}
 */
export function useStoryboard(opts = {}) {
  const { fit: wantFit = true, keyboard = true, tools = true } = opts;

  const [active, setActive] = useState(0);
  const [titles, setTitles] = useState([]);
  const [canvas, setCanvas] = useState("base");

  const fit = useFit(wantFit);
  const { steps, build } = useSteps();
  const slidesRef = useRef([]);
  const framed = useRef(false);
  const toolsRef = useRef(null);

  /* ------------------------------------------------------------- refresh
     Order matters. Fit first, because scaling a slide changes its height and
     therefore every offset measured after it. Then rebuild the steps against
     the settled layout, then let GSAP recompute its own triggers. */
  const refresh = useCallback(() => {
    if (toolsRef.current) toolsRef.current.sync();
    slidesRef.current = Array.from(document.querySelectorAll(".sb-slide"));
    setTitles(slidesRef.current.map((s, i) => s.dataset.title || `Slide ${i + 1}`));
    fit();
    build();
    refreshTriggers();
  }, [fit, build]);

  /* -------------------------------------------------------- active slide
     The slide under the middle of the viewport, or failing that the nearest. Cheaper
     and steadier than an IntersectionObserver per slide, and it gives a
     sensible answer mid-walk where several panels share one section. */
  const readActive = useCallback(() => {
    const mid = window.scrollY + window.innerHeight / 2;
    let best = 0;
    let bd = Infinity;
    slidesRef.current.forEach((s, i) => {
      const r = s.getBoundingClientRect();
      const top = r.top + window.scrollY;
      /* A walk is several screens tall, so its midpoint is far away while its
         first panel fills the screen. Containing the middle wins outright. */
      const d = top <= mid && top + r.height > mid ? 0 : Math.abs(top + r.height / 2 - mid);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    setActive((prev) => (prev === best ? prev : best));
    const el = slidesRef.current[best];
    if (el) {
      const m = el.className.match(/sb-c-([a-z]+)/);
      const name = m ? m[1] : "base";
      setCanvas((p) => (p === name ? p : name));
      document.body.dataset.sbSlide = String(best + 1);
      document.body.dataset.sbCanvas = name;
    }
  }, []);

  /* ----------------------------------------------------------- navigation */

  const step = useCallback(
    (dir) => {
      const list = steps.current;
      if (!list.length) return;
      const y = window.scrollY;
      let cur = 0;
      for (let i = 0; i < list.length; i++) if (list[i].y <= y + 12) cur = i;
      glideTo(list[clamp(cur + dir, 0, list.length - 1)].y);
    },
    [steps]
  );

  const goToSlide = useCallback(
    (i) => {
      const hit = steps.current.find((s) => s.slide === i);
      if (hit) glideTo(hit.y);
    },
    [steps]
  );

  /* ------------------------------------------------------------- mount */

  useEffect(() => {
    toolsRef.current = window.SBTools.mount({ refresh, step, tools });
    refresh();
    readActive();

    /* One passive listener, all work inside one animation frame. A second
       unthrottled scroll listener is the usual source of jank. */
    const onScroll = () => {
      if (framed.current) return;
      framed.current = true;
      requestAnimationFrame(() => {
        framed.current = false;
        readActive();
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });

    let t = null;
    const onResize = () => {
      clearTimeout(t);
      t = setTimeout(refresh, 150);
    };
    window.addEventListener("resize", onResize);
    const onTurn = () => setTimeout(refresh, 250);
    const onFull = () => setTimeout(refresh, 120);
    window.addEventListener("orientationchange", onTurn);
    document.addEventListener("fullscreenchange", onFull);

    /* Web fonts change line heights when they swap in. Every step position is
       a pixel offset measured before that happens, so without this refresh
       the deck lands half a slide off on first load. */
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => setTimeout(refresh, 30));
    }
    const onLoad = () => setTimeout(refresh, 30);
    window.addEventListener("load", onLoad);

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onTurn);
      document.removeEventListener("fullscreenchange", onFull);
      window.removeEventListener("load", onLoad);
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refresh, readActive, step, JSON.stringify(tools)]);

  /* ---------------------------------------------------------- keyboard
     Deck semantics on a scrolling page. Shift+Space goes back, matching
     every presentation tool. `f` is the only way to get a true 16:9
     viewport in a browser, so it is worth telling the presenter about. */

  useEffect(() => {
    if (!keyboard) return undefined;
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || e.target.isContentEditable) return;

      const k = e.key;
      if (k === " " && (tag === "button" || tag === "a")) return; /* space presses it */
      if (k === "ArrowDown" || k === "ArrowRight" || k === "PageDown" || (k === " " && !e.shiftKey)) {
        e.preventDefault();
        step(1);
      } else if (k === "ArrowUp" || k === "ArrowLeft" || k === "PageUp" || (k === " " && e.shiftKey)) {
        e.preventDefault();
        step(-1);
      } else if (k === "Home") {
        e.preventDefault();
        glideTo(0);
      } else if (k === "End") {
        e.preventDefault();
        glideTo(document.documentElement.scrollHeight);
      } else if (k === "f" || k === "F") {
        if (document.fullscreenElement) document.exitFullscreen();
        else if (document.documentElement.requestFullscreen) {
          document.documentElement.requestFullscreen();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [keyboard, step]);

  return {
    active,
    total: titles.length,
    titles,
    canvas,
    goToSlide,
    step,
    refresh,
    reduced: prefersReduced(),
    counter: `${pad2(active + 1)} / ${pad2(Math.max(titles.length, 1))}`,
  };
}
