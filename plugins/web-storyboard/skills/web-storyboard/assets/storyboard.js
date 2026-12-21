/* ============================================================================
   storyboard.js — the scroll-deck runtime. Zero dependencies, ES5 syntax,
   safe to inline into a single offline HTML file.

   What it does:
     1. Deck chrome: progress bar, dot rail, HUD counter, first-run hint.
     2. Deck semantics: arrows, space, PageUp/PageDown, Home, End, f.
        Steps include sub-steps inside a pinned horizontal walk.
     3. Reveal on enter, via IntersectionObserver. No scroll listener cost.
     4. Counters that tick up once, on enter.
     5. Parallax on [data-parallax], transform only.
     6. Pinned horizontal walk driven by position:sticky plus one transform.
     7. Fit to viewport: any slide whose content is taller than the safe area
        is scaled down, the way PowerPoint shrinks overflowing text.

   Boot: if no slides exist yet, the runtime waits. A JSX deck commits after
   this script runs, so a one-shot init would find an empty document and give
   up silently. It retries on DOM mutation and on an explicit refresh call.

   DOM contract (see reference/authoring.md):
     section.sb-slide[data-title]      one slide
     .sb-inner                         the content box that gets fit-scaled
     section.sb-slide.sb-walk          pinned horizontal sequence
       .sb-walk-vp > .sb-walk-track > .sb-walk-panel*
     [data-reveal]                     fades and rises on enter
     [data-count][data-prefix][data-suffix]   number that ticks up
     [data-parallax="0.2"]             drifts against the scroll
     aside.sb-notes                    speaker notes, read by tools.js

   Opt-outs, all on <body>:
     data-sb-fit="off"      disable fit-to-viewport scaling
     data-sb-chrome="off"   no progress bar, dots, HUD, or hint
     data-sb-tools="off"    no edit, full screen, or notes buttons
   ========================================================================== */

(function () {
  "use strict";

  var doc = document;
  var root = doc.documentElement;
  root.classList.add("sb-js");

  function start() {
    var body = doc.body;
    var slides = [].slice.call(doc.querySelectorAll(".sb-slide"));
    if (!slides.length) return false;

    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var wantChrome = body.getAttribute("data-sb-chrome") !== "off";
    var wantFit = body.getAttribute("data-sb-fit") !== "off";

    var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
    var vh = function () { return window.innerHeight; };
    var pad2 = function (n) { return (n < 10 ? "0" : "") + n; };

    /* ---------------------------------------------------------------- walk */

    var walks = slides.filter(function (s) { return s.classList.contains("sb-walk"); }).map(function (el) {
      var vp = el.querySelector(".sb-walk-vp");
      var track = el.querySelector(".sb-walk-track");
      var panels = [].slice.call(el.querySelectorAll(".sb-walk-panel"));
      el.style.setProperty("--sb-steps", panels.length);
      return { el: el, vp: vp, track: track, n: panels.length };
    });

    function walkSpan(w) { return Math.max(0, w.el.offsetHeight - vh()); }
    function isPinned(w) { return w.vp && getComputedStyle(w.vp).position === "sticky"; }

    function drawWalk(w) {
      if (!w.track || !w.vp) return;
      if (!isPinned(w)) { w.track.style.transform = ""; return; }   /* mobile stack */
      var span = walkSpan(w);
      var p = span > 0 ? clamp(-w.el.getBoundingClientRect().top / span, 0, 1) : 0;
      var dist = Math.max(0, w.track.scrollWidth - w.vp.clientWidth);
      w.track.style.transform = "translate3d(" + (-p * dist).toFixed(2) + "px,0,0)";
    }

    /* --------------------------------------------------------- step model */

    var steps = [];   /* every scroll target, in document order */

    function buildSteps() {
      steps = [];
      slides.forEach(function (s, i) {
        var top = Math.round(s.getBoundingClientRect().top + window.scrollY);
        var w = null;
        for (var k = 0; k < walks.length; k++) if (walks[k].el === s) w = walks[k];
        if (w && w.n > 1 && isPinned(w)) {
          var span = walkSpan(w);
          for (var j = 0; j < w.n; j++) steps.push({ y: Math.round(top + (span * j) / (w.n - 1)), slide: i, sub: j });
        } else {
          steps.push({ y: i === 0 ? 0 : top, slide: i, sub: 0 });
        }
      });
      steps.sort(function (a, b) { return a.y - b.y; });
    }

    /* ------------------------------------------------------------- glide */

    var gliding = null;

    function glideTo(y) {
      y = clamp(Math.round(y), 0, doc.documentElement.scrollHeight - vh());
      if (reduce) { window.scrollTo(0, y); return; }
      var from = window.scrollY;
      var delta = y - from;
      if (Math.abs(delta) < 2) return;
      /* Duration scales with distance, capped, so a long jump is not a slog. */
      var ms = clamp(320 + Math.abs(delta) * 0.28, 340, 900);
      var t0 = performance.now();
      if (gliding) cancelAnimationFrame(gliding);
      (function tick(now) {
        var t = clamp((now - t0) / ms, 0, 1);
        var e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;  /* easeInOutCubic */
        window.scrollTo(0, from + delta * e);
        gliding = t < 1 ? requestAnimationFrame(tick) : null;
      })(t0);
    }

    function cancelGlide() { if (gliding) { cancelAnimationFrame(gliding); gliding = null; } }
    window.addEventListener("wheel", cancelGlide, { passive: true });
    window.addEventListener("touchstart", cancelGlide, { passive: true });

    function stepBy(dir) {
      var y = window.scrollY;
      var cur = 0;
      for (var i = 0; i < steps.length; i++) if (steps[i].y <= y + 12) cur = i;
      glideTo(steps[clamp(cur + dir, 0, steps.length - 1)].y);
      hideHint();
    }

    function goToSlide(i) {
      for (var k = 0; k < steps.length; k++) if (steps[k].slide === i) { glideTo(steps[k].y); break; }
      hideHint();
    }

    /* ----------------------------------------------------------- keyboard */

    doc.addEventListener("keydown", function (e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      var tag = (e.target.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || e.target.isContentEditable) return;
      var k = e.key;
      if (k === " " && (tag === "button" || tag === "a")) return;   /* space presses it */
      if (k === "ArrowDown" || k === "ArrowRight" || k === "PageDown" || (k === " " && !e.shiftKey)) {
        e.preventDefault(); stepBy(1);
      } else if (k === "ArrowUp" || k === "ArrowLeft" || k === "PageUp" || (k === " " && e.shiftKey)) {
        e.preventDefault(); stepBy(-1);
      } else if (k === "Home") {
        e.preventDefault(); glideTo(0);
      } else if (k === "End") {
        e.preventDefault(); glideTo(doc.documentElement.scrollHeight);
      } else if (k === "f" || k === "F") {
        /* Fullscreen is the only way to get a true 16:9 viewport in a browser.
           Worth telling the presenter about in the hint. */
        if (doc.fullscreenElement) doc.exitFullscreen();
        else if (root.requestFullscreen) root.requestFullscreen();
      }
    });

    /* ------------------------------------------------------------- chrome */

    var progress = null, dotsWrap = null, dots = [], hudCt = null, hudTt = null, hint = null;

    if (wantChrome) {
      progress = doc.querySelector(".sb-progress");
      dotsWrap = doc.querySelector(".sb-dots");
      hint = doc.querySelector(".sb-hint");
      var hud = doc.querySelector(".sb-hud");
      if (hud) { hudCt = hud.querySelector(".sb-ct"); hudTt = hud.querySelector(".sb-tt"); }

      if (dotsWrap) {
        dotsWrap.innerHTML = "";
        slides.forEach(function (s, i) {
          var b = doc.createElement("button");
          var t = s.getAttribute("data-title") || "Slide " + (i + 1);
          b.setAttribute("aria-label", "Go to: " + t);
          b.setAttribute("title", t);
          b.addEventListener("click", function () { goToSlide(i); });
          dotsWrap.appendChild(b);
        });
        dots = [].slice.call(dotsWrap.children);
      }
      if (hint) {
        hint.addEventListener("click", hideHint);
        setTimeout(function () { if (hint) hint.style.opacity = 0; }, 7000);
      }
    }

    function hideHint() { if (hint) hint.style.opacity = 0; }

    var activeIdx = -1;

    function currentSlide() {
      var mid = window.scrollY + vh() / 2, best = 0, bd = Infinity;
      for (var i = 0; i < slides.length; i++) {
        var r = slides[i].getBoundingClientRect();
        /* A walk is several screens tall, so its midpoint is far away while its
           first panel fills the screen. Containing the middle wins outright. */
        var d = r.top + window.scrollY <= mid && r.bottom + window.scrollY > mid ? 0
          : Math.abs(r.top + window.scrollY + r.height / 2 - mid);
        if (d < bd) { bd = d; best = i; }
      }
      return best;
    }

    function setActive(i) {
      if (i === activeIdx) return;
      activeIdx = i;
      for (var k = 0; k < dots.length; k++) dots[k].classList.toggle("sb-on", k === i);
      if (hudCt) hudCt.textContent = pad2(i + 1) + " / " + pad2(slides.length);
      if (hudTt) hudTt.textContent = slides[i].getAttribute("data-title") || "";
      body.setAttribute("data-sb-slide", String(i + 1));
      /* Expose the live canvas so host CSS can retint fixed chrome if it wants. */
      var cls = slides[i].className.match(/sb-c-[a-z]+/);
      body.setAttribute("data-sb-canvas", cls ? cls[0].replace("sb-c-", "") : "base");
    }

    /* ----------------------------------------------------------- parallax */

    var pxEls = [].slice.call(doc.querySelectorAll("[data-parallax]")).map(function (el) {
      return { el: el, sp: parseFloat(el.getAttribute("data-parallax")) || 0.2, host: el.closest(".sb-slide") || el };
    });

    function drawParallax() {
      if (reduce) return;
      var H = vh();
      for (var i = 0; i < pxEls.length; i++) {
        var p = pxEls[i], r = p.host.getBoundingClientRect();
        if (r.bottom < -200 || r.top > H + 200) continue;
        var t = clamp((H - r.top) / (H + r.height), 0, 1);   /* 0 entering, 1 leaving */
        p.el.style.transform = "translate3d(0," + ((0.5 - t) * p.sp * 220).toFixed(1) + "px,0)";
      }
    }

    /* --------------------------------------------------------- scroll loop */

    var queued = false;

    function draw() {
      queued = false;
      var h = doc.documentElement.scrollHeight - vh();
      if (progress) progress.style.transform = "scaleX(" + (h > 0 ? clamp(window.scrollY / h, 0, 1) : 0) + ")";
      for (var i = 0; i < walks.length; i++) drawWalk(walks[i]);
      drawParallax();
      setActive(currentSlide());
    }

    function onScroll() { if (!queued) { queued = true; requestAnimationFrame(draw); } }
    window.addEventListener("scroll", onScroll, { passive: true });

    /* ------------------------------------------------------------- reveal */

    if ("IntersectionObserver" in window && !reduce) {
      /* Stagger siblings inside a grid so a 4-up row arrives as a wave. */
      [].slice.call(doc.querySelectorAll(".sb-grid, .sb-statrow, .sb-flow")).forEach(function (g) {
        [].slice.call(g.children).forEach(function (c, i) {
          if (c.hasAttribute("data-reveal")) c.style.transitionDelay = (i * 70) + "ms";
        });
      });
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          en.target.classList.add("sb-in");
          io.unobserve(en.target);
        });
      }, { rootMargin: "0px 0px -12% 0px", threshold: 0.12 });
      [].slice.call(doc.querySelectorAll("[data-reveal]")).forEach(function (el) { io.observe(el); });
    } else {
      [].slice.call(doc.querySelectorAll("[data-reveal]")).forEach(function (el) { el.classList.add("sb-in"); });
    }

    /* ----------------------------------------------------------- counters */

    function fmtCount(el, v) {
      var dp = parseInt(el.getAttribute("data-decimals") || "0", 10);
      var n = dp ? v.toFixed(dp) : Math.round(v).toLocaleString("en-US");
      return (el.getAttribute("data-prefix") || "") + n + (el.getAttribute("data-suffix") || "");
    }

    [].slice.call(doc.querySelectorAll("[data-count]")).forEach(function (el) {
      var to = parseFloat(el.getAttribute("data-count")) || 0;
      if (reduce || !("IntersectionObserver" in window)) { el.textContent = fmtCount(el, to); return; }
      el.setAttribute("data-sb-final", fmtCount(el, to));   /* what tools.js edits */
      el.textContent = fmtCount(el, 0);
      var o = new IntersectionObserver(function (entries) {
        if (!entries[0].isIntersecting) return;
        o.disconnect();
        var t0 = performance.now(), ms = 1300;
        (function tick(now) {
          if (el.hasAttribute("data-sb-edited")) return;     /* rewritten by hand */
          var t = clamp((now - t0) / ms, 0, 1);
          el.textContent = fmtCount(el, to * (1 - Math.pow(1 - t, 3)));
          if (t < 1) requestAnimationFrame(tick);
        })(t0);
      }, { threshold: 0.2 });
      o.observe(el);
    });

    /* ------------------------------------------------------- fit to viewport
       The last line of defence against a slide that overflows on a laptop.
       Measure the content box, compare against the safe area, scale down.
       Below 0.82 the type is too small to read from the back of a room, so we
       warn instead of hiding the problem. Fix those slides by cutting content.
       ------------------------------------------------------------------ */

    var FIT_FLOOR = 0.72;
    var FIT_WARN = 0.82;

    function fit() {
      if (!wantFit) return;
      slides.forEach(function (s) {
        if (s.classList.contains("sb-walk")) return;   /* scaling would unpin it */
        var inner = s.querySelector(".sb-inner");
        if (!inner) return;
        inner.style.transform = "";
        inner.removeAttribute("data-sb-scale");
        var cs = getComputedStyle(s);
        var avail = vh() - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
        var h = inner.getBoundingClientRect().height;
        if (h <= avail + 1 || avail <= 0) return;
        var k = Math.max(avail / h, FIT_FLOOR);
        inner.style.transform = "scale(" + k.toFixed(4) + ")";
        inner.setAttribute("data-sb-scale", Math.round(k * 100) + "%");
        if (k < FIT_WARN && window.console) {
          console.warn('[storyboard] "' + (s.getAttribute("data-title") || "untitled") +
            '" shrank to ' + Math.round(k * 100) + "% at " + window.innerWidth + "x" + vh() +
            ". Cut content or split the slide.");
        }
      });
    }

    /* ------------------------------------------------------------- refresh */

    var tools = null;

    function refresh() { if (tools) tools.sync(); fit(); buildSteps(); draw(); }

    var rt = null;
    window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(refresh, 150); });
    window.addEventListener("orientationchange", function () { setTimeout(refresh, 250); });
    doc.addEventListener("fullscreenchange", function () { setTimeout(refresh, 120); });

    /* Fonts change metrics, and every step position is measured in pixels.
       Refreshing after they load is what stops the deck landing half a slide off. */
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(function () { setTimeout(refresh, 30); });
    window.addEventListener("load", function () { setTimeout(refresh, 30); });

    if (window.SBTools) tools = window.SBTools.mount({ refresh: refresh, step: stepBy });
    refresh();

    /* Expose a small handle for the JSX layer and for console debugging. */
    window.Storyboard = {
      refresh: refresh,
      goToSlide: goToSlide,
      step: stepBy,
      slides: slides,
      steps: function () { return steps.slice(); }
    };
    return true;
  }

  /* ------------------------------------------------------------------ boot
     Hand-written decks are in the DOM already and start on the first call.
     A JSX deck is not: React commits on a later task, so the first call finds
     nothing. Watch for it and start once, rather than failing silently.
     -------------------------------------------------------------------- */

  if (!start() && typeof MutationObserver === "function") {
    var mo = new MutationObserver(function () { if (start()) mo.disconnect(); });
    mo.observe(doc.documentElement, { childList: true, subtree: true });
    /* Stop watching eventually. If no deck arrived in 10s, none is coming. */
    setTimeout(function () { mo.disconnect(); }, 10000);
    /* app.jsx calls this after its first paint, which is the deterministic path. */
    window.Storyboard = { refresh: function () { if (start()) mo.disconnect(); } };
  }
})();
