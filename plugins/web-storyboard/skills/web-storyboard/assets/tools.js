/* ============================================================================
   tools.js — the three buttons on every slide: edit, full screen, notes.

   One implementation, shared by both modes. HTML mode inlines it ahead of
   storyboard.js. React mode imports it for its side effect and mounts it from
   <Storyboard>. It works on the DOM contract only, so neither runtime needs to
   know how the other one renders.

     SBTools.mount({ refresh, step, tools })   returns { sync, toggleEdit, ... }

   EDIT        Makes the text on one slide editable in place. Nothing is sent
               anywhere: edits are kept in this browser, and "Save file" writes
               a new self-contained HTML file with the edits inside it.
   FULL SCREEN Presents the deck from the slide whose button was pressed.
   NOTES       Speaker notes in a panel, or in a separate window for a second
               screen. Notes come from <aside class="sb-notes"> in the slide.

   Edits are stored as { was, html } per text block, keyed by slide title and
   position. `was` is the authored text. If a rebuild changes that text the
   edit is skipped rather than pasted over the new wording.

   This file is inlined into the page. Never write a literal HTML comment
   opener or script tag in it, not even in a string.
   ========================================================================== */

(function () {
  "use strict";
  if (typeof window === "undefined" || window.SBTools) return;

  var doc = document;

  /* The page as authored, taken before either runtime touches it. This is what
     "Save file" writes back out. Serialising the live page instead would bake
     in animation state and, in React mode, render the deck twice. */
  var pristine = doc.documentElement.cloneNode(true);

  /* Icon paths from Lucide 1.x (ISC licence): pencil, maximize, notebook-text. */
  var ICONS = {
    edit: ["M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z", "m15 5 4 4"],
    fullscreen: ["M8 3H5a2 2 0 0 0-2 2v3", "M21 8V5a2 2 0 0 0-2-2h-3", "M3 16v3a2 2 0 0 0 2 2h3", "M16 21h3a2 2 0 0 0 2-2v-3"],
    notes: ["M2 6h4", "M2 10h4", "M2 14h4", "M2 18h4", "M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z", "M9.5 8h5", "M9.5 12H16", "M9.5 16H14"]
  };
  var LABELS = { edit: "Edit this slide (E)", fullscreen: "Full screen (F)", notes: "Speaker notes (N)" };
  var ORDER = ["edit", "fullscreen", "notes"];

  function each(list, fn) { Array.prototype.forEach.call(list, fn); }
  function make(tag, cls, text) {
    var n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }
  function button(cls, text, fn) {
    var b = make("button", cls, text);
    b.type = "button";
    b.addEventListener("click", fn);
    return b;
  }
  function icon(name) {
    var ns = "http://www.w3.org/2000/svg";
    var s = doc.createElementNS(ns, "svg");
    s.setAttribute("viewBox", "0 0 24 24");
    s.setAttribute("aria-hidden", "true");
    ICONS[name].forEach(function (d) {
      var p = doc.createElementNS(ns, "path");
      p.setAttribute("d", d);
      s.appendChild(p);
    });
    return s;
  }
  function squash(t) { return (t || "").replace(/\s+/g, " ").trim(); }

  /* Saved markup is put back with innerHTML, so drop anything that can run.
     Parsing in an inert document means nothing loads while it is checked. */
  function clean(html) {
    var body = new DOMParser().parseFromString(html, "text/html").body;
    each(body.querySelectorAll("script,style,iframe,object,embed,link,meta,base,form"), function (n) { n.remove(); });
    each(body.querySelectorAll("*"), function (n) {
      each(Array.prototype.slice.call(n.attributes), function (a) {
        var v = a.value.replace(/[\u0000-\u0020]+/g, "").toLowerCase();
        if (/^on/i.test(a.name) || a.name === "srcdoc" || /^(javascript|vbscript|data:text)/.test(v)) n.removeAttribute(a.name);
      });
    });
    return body.innerHTML;
  }

  var api = null;

  function mount(adapter) {
    if (api) { api.adapter = adapter; api.sync(); return api; }

    var slides = [];
    var known = new WeakMap();      /* slide -> { key, blocks, notes } */
    var data = { v: 1, savedAt: 0, text: {}, notes: {} };
    var editing = null;
    var storageOk = true;
    var dirty = false;              /* changed since the last Save file */
    var storeKey = "sb-edits:" + location.pathname;

    /* -------------------------------------------------------------- store */

    function parse(raw) {
      try {
        var d = JSON.parse(raw);
        return d && typeof d === "object" && (d.text || d.notes)
          ? { v: 1, savedAt: d.savedAt || 0, text: d.text || {}, notes: d.notes || {} } : null;
      } catch (e) { return null; }
    }
    function load() {
      var tag = doc.getElementById("sb-edits");
      var inFile = tag && parse(tag.textContent);
      var draft = null;
      try { draft = parse(localStorage.getItem(storeKey)); } catch (e) { storageOk = false; }
      if (inFile) data = inFile;
      if (draft && draft.savedAt > data.savedAt) { data = draft; dirty = true; }
    }
    function store() {
      data.savedAt = Date.now();
      dirty = true;
      try { localStorage.setItem(storeKey, JSON.stringify(data)); storageOk = true; }
      catch (e) { storageOk = false; }
      status();
    }

    /* ------------------------------------------------- finding the text
       A text block is the outermost element that directly holds words. That
       one rule covers headings, bullets, table cells, chips, and any custom
       markup, with no list of class names to keep up to date.
       data-sb-edit="off" opts an element out; data-sb-edit opts one in. */

    function isStat(el) { return el.hasAttribute("data-sb-final") || el.hasAttribute("data-count"); }

    function collect(el, out) {
      if (/^(svg|script|style|canvas|video|iframe|input|textarea|select|button)$/i.test(el.tagName)) return;
      if (el.getAttribute("aria-hidden") === "true" || el.getAttribute("data-sb-edit") === "off") return;
      if (el.classList.contains("sb-notes") || el.classList.contains("sb-tools")) return;
      var direct = el.hasAttribute("data-sb-edit") || isStat(el);
      each(el.childNodes, function (n) { if (n.nodeType === 3 && n.nodeValue.trim()) direct = true; });
      if (direct) { out.push(el); return; }
      each(el.children, function (c) { collect(c, out); });
    }

    function originalHtml(el) {
      if (!isStat(el)) return el.innerHTML;
      /* A counter shows a moving number. Its authored value is the final one. */
      var t = make("span");
      t.textContent = el.getAttribute("data-sb-final") || el.textContent;
      return t.innerHTML;
    }
    function textOf(html) {
      return squash(new DOMParser().parseFromString(html, "text/html").body.textContent);
    }

    function noteText(aside) {
      var ps = aside.querySelectorAll("p,li");
      var parts = ps.length
        ? Array.prototype.map.call(ps, function (p) { return p.textContent; })
        : aside.textContent.split(/\n\s*\n/);
      return parts.map(squash).filter(Boolean).join("\n\n");
    }

    function setBlock(b, html) {
      if (isStat(b.el)) b.el.setAttribute("data-sb-edited", "");  /* stops the counter */
      b.el.innerHTML = clean(html);
    }

    function register(slide, key) {
      var blocks = [];
      each(slide.querySelectorAll(".sb-inner"), function (inner) {
        var found = [];
        collect(inner, found);
        found.forEach(function (el) {
          var html = originalHtml(el);
          blocks.push({ el: el, key: key + "#" + blocks.length, html: html, was: textOf(html) });
        });
      });

      /* A walk may carry one note per panel. A panel without its own note
         falls back to the section's. */
      var panels = slide.querySelectorAll(".sb-walk-panel");
      var own = null;
      each(slide.children, function (c) { if (c.classList.contains("sb-notes")) own = c; });
      var base = own ? noteText(own) : "";
      var notes = panels.length
        ? Array.prototype.map.call(panels, function (p, i) {
            var a = p.querySelector(".sb-notes");
            return { key: key + "/" + (i + 1), was: a ? noteText(a) : base };
          })
        : [{ key: key, was: base }];

      var rec = { key: key, blocks: blocks, notes: notes };
      known.set(slide, rec);

      blocks.forEach(function (b) {
        var e = data.text[b.key];
        if (e && e.was === b.was) { setBlock(b, e.html); return; }
        /* Blocks shift when a slide gains or loses one. Follow the words, but
           only when exactly one unclaimed block still has them. */
        if (!e || !blocks.some(function (o) { return o.was === e.was; })) return;
        var same = blocks.filter(function (o) { return o.was === e.was && !data.text[o.key]; });
        if (same.length !== 1) return;
        data.text[same[0].key] = e;
        delete data.text[b.key];
        setBlock(same[0], e.html);
      });
      addTools(slide, rec);
    }

    function sync() {
      slides = Array.prototype.slice.call(doc.querySelectorAll(".sb-slide"));
      var seen = {};
      slides.forEach(function (s, i) {
        var t = s.getAttribute("data-title") || "Slide " + (i + 1);
        seen[t] = (seen[t] || 0) + 1;
        if (!known.has(s)) register(s, seen[t] > 1 ? t + " (" + seen[t] + ")" : t);
      });
      if (!editing) slides.forEach(markNotes);
    }

    /* ------------------------------------------------------------ buttons */

    function wanted() {
      var t = api && api.adapter.tools;
      if (t === undefined || t === true || t === null) t = doc.body.getAttribute("data-sb-tools");
      if (t === false || t === "off") return [];
      if (typeof t === "string" && t) t = t.split(/[\s,]+/);
      return Array.isArray(t) ? ORDER.filter(function (n) { return t.indexOf(n) >= 0; }) : ORDER;
    }

    function addTools(slide, rec) {
      var names = wanted();
      if (!names.length) return;
      var bar = make("div", "sb-tools");
      bar.setAttribute("role", "group");
      bar.setAttribute("aria-label", "Slide tools: " + rec.key);
      names.forEach(function (name) {
        var b = button("sb-tool", "", function () {
          if (name === "edit") toggleEdit(slide);
          else if (name === "notes") toggleNotes(slide);
          else toggleFullscreen(slide);
        });
        b.setAttribute("data-sb-tool", name);
        b.setAttribute("aria-label", LABELS[name]);
        b.title = LABELS[name];
        if (name !== "fullscreen") b.setAttribute("aria-pressed", "false");
        b.appendChild(icon(name));
        bar.appendChild(b);
      });
      /* Inside the pinned viewport on a walk, so the buttons stay on screen. */
      (slide.querySelector(".sb-walk-vp") || slide).appendChild(bar);
    }

    function press(slide, name, on) {
      var b = slide && slide.querySelector('[data-sb-tool="' + name + '"]');
      if (b) b.setAttribute("aria-pressed", on ? "true" : "false");
    }
    function markNotes(slide) {
      var b = slide.querySelector('[data-sb-tool="notes"]');
      var rec = known.get(slide);
      if (b && rec) b.classList.toggle("sb-has-notes", rec.notes.some(function (n) { return !!readNote(n); }));
    }

    /* ----------------------------------------------------------- position */

    function topOf(s) { return s.getBoundingClientRect().top + window.scrollY; }
    function pinned(s) {
      var vp = s.querySelector(".sb-walk-vp");
      return !!vp && getComputedStyle(vp).position === "sticky";
    }
    function where() {
      var mid = window.innerHeight / 2, best = 0, bd = Infinity;
      slides.forEach(function (s, i) {
        var r = s.getBoundingClientRect();
        var d = r.top <= mid && r.bottom >= mid ? 0 : Math.min(Math.abs(r.top - mid), Math.abs(r.bottom - mid));
        if (d < bd) { bd = d; best = i; }
      });
      var s = slides[best], frac = 0, sub = 0;
      if (s) {
        var panels = s.querySelectorAll(".sb-walk-panel");
        if (panels.length > 1 && pinned(s)) {
          var travel = Math.max(1, s.offsetHeight - window.innerHeight);
          frac = Math.max(0, Math.min(1, -s.getBoundingClientRect().top / travel));
          sub = Math.round(frac * (panels.length - 1));
        } else if (panels.length > 1) {
          each(panels, function (p, i) { if (p.getBoundingClientRect().top <= mid) sub = i; });
        }
      }
      return { slide: s, index: best, frac: frac, sub: sub };
    }
    function jump(slide, frac) {
      if (!slide) return;
      var travel = pinned(slide) ? Math.max(0, slide.offsetHeight - window.innerHeight) : 0;
      window.scrollTo(0, Math.round(topOf(slide) + travel * (frac || 0)));
    }

    /* -------------------------------------------------------- full screen
       Entering or leaving changes the height of every slide, so the same
       scroll offset lands somewhere else. Remember the slide, not the pixel. */

    var anchor = null, anchorTimer = null, size = "";
    function viewport() { return window.innerWidth + "x" + window.innerHeight; }
    function remember() {
      clearTimeout(anchorTimer);
      anchorTimer = setTimeout(function () {
        if (viewport() === size) anchor = where();
      }, 120);
    }
    function toggleFullscreen(slide) {
      if (doc.fullscreenElement) { doc.exitFullscreen(); return; }
      var root = doc.documentElement;
      if (!root.requestFullscreen || doc.fullscreenEnabled === false) {
        toast("Full screen is blocked here. Open the file in its own browser tab.");
        return;
      }
      var at = where();
      clearTimeout(anchorTimer);
      anchor = slide && at.slide !== slide ? { slide: slide, frac: 0 } : at;
      Promise.resolve(root.requestFullscreen()).catch(function () {
        toast("The browser refused full screen. Open the file in its own tab and try again.");
      });
    }
    doc.addEventListener("fullscreenchange", function () {
      clearTimeout(anchorTimer);
      var at = anchor;
      doc.body.classList.remove("sb-idle");
      setTimeout(function () {
        api.adapter.refresh();
        if (at) jump(at.slide, at.frac);
        size = viewport();
        wake();
      }, 200);
    });

    /* Fade the buttons while presenting, once the pointer has been still. */
    var idleTimer = null;
    function wake() {
      doc.body.classList.remove("sb-idle");
      clearTimeout(idleTimer);
      if (doc.fullscreenElement) idleTimer = setTimeout(function () {
        if (!editing && !sheet.classList.contains("sb-open")) doc.body.classList.add("sb-idle");
      }, 2500);
    }
    window.addEventListener("pointermove", wake, { passive: true });

    /* --------------------------------------------------------------- edit */

    var editBar = make("div", "sb-editbar");
    editBar.setAttribute("role", "toolbar");
    editBar.setAttribute("aria-label", "Editing");
    editBar.hidden = true;
    var editStatus = make("span", "sb-editstatus");
    editStatus.setAttribute("aria-live", "polite");
    var undoBtn = button("sb-uibtn", "Reset slide", resetSlide);
    var saveBtn = button("sb-uibtn", "Save file", saveFile);
    var doneBtn = button("sb-uibtn sb-uibtn-main", "Done", function () { stopEdit(); });
    [editStatus, undoBtn, saveBtn, doneBtn].forEach(function (n) { editBar.appendChild(n); });
    doc.body.appendChild(editBar);

    function status() {
      var n = editing ? known.get(editing).blocks.filter(function (b) { return data.text[b.key]; }).length : 0;
      undoBtn.disabled = !n;
      editStatus.textContent = !storageOk
        ? "This browser is not keeping edits. Use Save file."
        : n ? "Kept in this browser. Save file to share." : "Click any text to change it.";
    }

    var commitTimer = null, pending = [];
    function commit() {
      clearTimeout(commitTimer);
      if (!pending.length) return;
      pending.forEach(function (b) {
        var html = clean(b.el.innerHTML);
        if (html === clean(b.html)) delete data.text[b.key];
        else data.text[b.key] = { was: b.was, html: html };
      });
      pending = [];
      store();
      api.adapter.refresh();   /* the slide may be taller now: refit, remeasure */
    }
    function blockFor(node) {
      if (!editing || !node) return null;
      return known.get(editing).blocks.filter(function (b) { return b.el.contains(node); })[0] || null;
    }

    function startEdit(slide) {
      if (editing) stopEdit();
      /* Square the slide up, so the bar is not covering text you came to edit. */
      if (where().slide !== slide || (!pinned(slide) && Math.abs(topOf(slide) - window.scrollY) > 4 &&
          slide.offsetHeight <= window.innerHeight + 4)) jump(slide, 0);
      editing = slide;
      slide.classList.add("sb-editing");
      known.get(slide).blocks.forEach(function (b) {
        if (isStat(b.el) && !b.el.hasAttribute("data-sb-edited")) setBlock(b, b.html);
        b.el.setAttribute("contenteditable", "true");
        b.el.setAttribute("spellcheck", "true");
      });
      press(slide, "edit", true);
      editBar.hidden = false;
      doc.body.classList.add("sb-is-editing");
      status();
    }
    function stopEdit() {
      if (!editing) return;
      commit();
      var slide = editing;
      known.get(slide).blocks.forEach(function (b) {
        b.el.removeAttribute("contenteditable");
        b.el.removeAttribute("spellcheck");
      });
      if (slide.contains(doc.activeElement)) doc.activeElement.blur();
      slide.classList.remove("sb-editing");
      press(slide, "edit", false);
      editing = null;
      editBar.hidden = true;
      doc.body.classList.remove("sb-is-editing");
    }
    function toggleEdit(slide) {
      slide = slide || where().slide;
      if (!slide) return;
      if (editing === slide) stopEdit(); else startEdit(slide);
    }

    function resetSlide() {
      if (!editing) return;
      commit();
      var rec = known.get(editing), kept = {};
      rec.blocks.forEach(function (b) {
        if (!data.text[b.key]) return;
        kept[b.key] = data.text[b.key];
        delete data.text[b.key];
        setBlock(b, b.html);
      });
      store();
      api.adapter.refresh();
      toast("Slide text put back to the original.", "Undo", function () {
        rec.blocks.forEach(function (b) {
          if (!kept[b.key]) return;
          data.text[b.key] = kept[b.key];
          setBlock(b, kept[b.key].html);
        });
        store();
        api.adapter.refresh();
      });
    }

    doc.addEventListener("input", function (e) {
      var b = blockFor(e.target);
      if (!b) return;
      if (pending.indexOf(b) < 0) pending.push(b);
      clearTimeout(commitTimer);
      commitTimer = setTimeout(commit, 350);
    });

    /* Paste and drop as plain text, or a paste from Word brings its fonts. */
    function insertPlain(text) {
      text.replace(/\r/g, "").split("\n").forEach(function (line, i) {
        if (i) doc.execCommand("insertLineBreak");
        if (line) doc.execCommand("insertText", false, line);
      });
    }
    doc.addEventListener("paste", function (e) {
      if (!blockFor(e.target)) return;
      e.preventDefault();
      insertPlain(e.clipboardData.getData("text/plain"));
    });
    doc.addEventListener("drop", function (e) { if (blockFor(e.target)) e.preventDefault(); });
    /* A link inside editable text should place the caret, not leave the page. */
    doc.addEventListener("click", function (e) {
      if (blockFor(e.target) && e.target.closest("a")) e.preventDefault();
    });

    /* Tabbing to a walk panel that is off screen makes the browser scroll the
       clipped viewport sideways, which breaks the pin. Undo that and move the
       page to the panel instead. */
    doc.addEventListener("focusin", function (e) {
      var panel = e.target.closest && e.target.closest(".sb-walk-panel");
      if (!panel) return;
      var slide = panel.closest(".sb-slide");
      if (!slide || !pinned(slide)) return;
      var panels = Array.prototype.slice.call(slide.querySelectorAll(".sb-walk-panel"));
      slide.querySelector(".sb-walk-vp").scrollLeft = 0;
      var at = where(), i = panels.indexOf(panel);
      if (at.slide !== slide || at.sub !== i) jump(slide, panels.length > 1 ? i / (panels.length - 1) : 0);
    });

    /* ---------------------------------------------------------- save file */

    function fileHtml() {
      var copy = pristine.cloneNode(true);
      var tag = copy.querySelector("#sb-edits");
      if (!tag) {
        tag = make("script");
        tag.type = "application/json";
        tag.id = "sb-edits";
        copy.querySelector("body").insertBefore(tag, copy.querySelector("body").firstChild);
      }
      /* Escaped so that no text can close the tag it is stored in. */
      tag.textContent = JSON.stringify(data).replace(/</g, "\\u003c");
      return "<!doctype html>\n" + copy.outerHTML;
    }

    function download(blob, name) {
      var a = make("a");
      a.href = URL.createObjectURL(blob);
      a.download = name;
      doc.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 10000);
      dirty = false;
      toast("Sent " + name + " to your downloads.");
    }

    function saveFile() {
      commit();
      data.savedAt = Date.now();
      var name = decodeURIComponent(location.pathname.split("/").pop() || "");
      if (!/\.html?$/i.test(name)) name = "storyboard.html";
      var blob = new Blob([fileHtml()], { type: "text/html" });
      if (!window.showSaveFilePicker) { download(blob, name); return; }
      window.showSaveFilePicker({
        suggestedName: name,
        types: [{ description: "Web storyboard", accept: { "text/html": [".html"] } }]
      }).then(function (h) {
        return h.createWritable().then(function (w) {
          return w.write(blob).then(function () { return w.close(); });
        }).then(function () { dirty = false; toast("Saved " + h.name + " with your edits in it."); });
      }).catch(function (e) {
        if (e && e.name === "AbortError") return;   /* they closed the dialog */
        download(blob, name);                       /* embedded pages refuse the picker */
      });
    }

    window.addEventListener("beforeunload", function (e) {
      commit();
      if (dirty && !storageOk) e.preventDefault();
    });

    /* -------------------------------------------------------------- notes */

    function readNote(n) {
      var e = data.notes[n.key];
      return e && e.was === n.was ? e.text : n.was;
    }
    function currentNote() {
      var at = where();
      if (!at.slide) return null;
      var rec = known.get(at.slide);
      if (!rec) return null;
      var next = slides[at.index + 1];
      return {
        slide: at.slide, note: rec.notes[Math.min(at.sub, rec.notes.length - 1)],
        head: (at.index + 1) + " / " + slides.length + "  " + rec.key +
          (rec.notes.length > 1 ? " (" + (at.sub + 1) + " of " + rec.notes.length + ")" : ""),
        next: next ? next.getAttribute("data-title") || "" : ""
      };
    }

    var sheet = make("section", "sb-sheet");
    sheet.setAttribute("aria-label", "Speaker notes");
    sheet.hidden = true;
    var sheetTop = make("div", "sb-sheet-top");
    var sheetHead = make("span", "sb-sheet-head");
    var area = make("textarea", "sb-sheet-text");
    area.id = "sb-notes-text";
    area.setAttribute("aria-label", "Notes for this slide");
    area.placeholder = "No notes for this slide yet. Type them here.";
    sheetTop.appendChild(sheetHead);
    sheetTop.appendChild(button("sb-uibtn", "Separate window", popOut));
    sheetTop.appendChild(button("sb-uibtn", "Save file", saveFile));
    sheetTop.appendChild(button("sb-uibtn", "Close", closeNotes));
    sheet.appendChild(sheetTop);
    sheet.appendChild(area);
    doc.body.appendChild(sheet);

    var shown = null, pop = null;

    function drawNotes() {
      var open = sheet.classList.contains("sb-open");
      var popped = pop && !pop.closed;
      if (!open && !popped) return;
      var c = currentNote();
      if (!c) return;
      if (open) {
        slides.forEach(function (s) { press(s, "notes", s === c.slide); });
        sheetHead.textContent = c.head;
        if (shown !== c.note) { shown = c.note; area.value = readNote(c.note); area.scrollTop = 0; }
      }
      if (popped) {
        var d = pop.document;
        d.getElementById("h").textContent = c.head;
        d.getElementById("t").textContent = readNote(c.note) || "No notes for this slide.";
        d.getElementById("x").textContent = c.next ? "Next: " + c.next : "Last slide";
      }
    }
    area.addEventListener("input", function () {
      if (!shown) return;
      if (area.value === shown.was) delete data.notes[shown.key];
      else data.notes[shown.key] = { was: shown.was, text: area.value };
      store();
      slides.forEach(markNotes);
    });

    function toggleNotes(slide) {
      var at = where();
      if (sheet.classList.contains("sb-open") && (!slide || at.slide === slide)) { closeNotes(); return; }
      if (slide && at.slide !== slide) jump(slide, 0);
      sheet.hidden = false;
      sheet.classList.add("sb-open");
      doc.body.classList.add("sb-notes-open");
      shown = null;
      drawNotes();
    }
    function closeNotes() {
      sheet.classList.remove("sb-open");
      sheet.hidden = true;
      doc.body.classList.remove("sb-notes-open");
      slides.forEach(function (s) { press(s, "notes", false); });
    }

    /* The presenter's own view. Drag it to the laptop screen and put the deck
       on the projector: the two stay in step. */
    function popOut() {
      pop = window.open("", "sb-notes", "popup,width=620,height=640");
      if (!pop) { toast("The browser blocked the notes window. Allow pop-ups for this page."); return; }
      var d = pop.document;
      d.title = "Speaker notes";
      d.head.textContent = "";
      d.body.textContent = "";
      var css = d.createElement("style");
      css.textContent =
        "body{margin:0;min-height:100vh;display:flex;flex-direction:column;background:#101014;color:#fff;font:22px/1.5 system-ui,sans-serif}" +
        "#h,#x{padding:16px 24px;font-size:15px;color:#c3c5cf}#t{flex:1;padding:4px 24px;white-space:pre-wrap;overflow-wrap:anywhere}" +
        "#n{position:sticky;bottom:0;display:flex;align-items:center;gap:8px;padding-right:24px;background:#1b1b21}#x{flex:1}" +
        "button{font:inherit;font-size:15px;min-height:44px;padding:0 16px;border:1px solid #55565f;border-radius:10px;background:none;color:inherit;cursor:pointer}";
      d.head.appendChild(css);
      function el(id, tag, parent) { var n = d.createElement(tag); n.id = id; parent.appendChild(n); return n; }
      el("h", "div", d.body);
      el("t", "div", d.body);
      var nav = el("n", "div", d.body);
      el("x", "div", nav);
      [["Back", -1], ["Next", 1]].forEach(function (p) {
        var b = d.createElement("button");
        b.type = "button";
        b.textContent = p[0];
        b.onclick = function () { api.adapter.step(p[1]); };
        nav.appendChild(b);
      });
      d.onkeydown = function (e) {
        var fwd = ["ArrowDown", "ArrowRight", "PageDown"].indexOf(e.key) >= 0;
        var back = ["ArrowUp", "ArrowLeft", "PageUp"].indexOf(e.key) >= 0;
        if (!fwd && !back) return;
        e.preventDefault();
        api.adapter.step(fwd ? 1 : -1);
      };
      closeNotes();
      drawNotes();
    }
    window.addEventListener("pagehide", function () { if (pop && !pop.closed) pop.close(); });

    /* -------------------------------------------------------------- toast */

    var toastEl = make("div", "sb-toast"), toastTimer = null;
    toastEl.setAttribute("role", "status");
    toastEl.hidden = true;
    doc.body.appendChild(toastEl);
    function toast(msg, action, fn) {
      toastEl.textContent = msg;
      if (action) toastEl.appendChild(button("sb-uibtn", action, function () { toastEl.hidden = true; fn(); }));
      toastEl.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { toastEl.hidden = true; }, action ? 8000 : 5000);
    }

    /* ----------------------------------------------------- keys and scroll */

    doc.addEventListener("keydown", function (e) {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "s" && editing) {
        e.preventDefault();
        saveFile();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape") {
        if (editing) stopEdit();
        else if (sheet.classList.contains("sb-open")) closeNotes();
        return;
      }
      var t = e.target;
      if (t.isContentEditable) {
        /* One line break, not a new div with its own margins. */
        if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); doc.execCommand("insertLineBreak"); }
        return;
      }
      if (/^(input|textarea|select)$/i.test(t.tagName || "")) return;
      var on = wanted(), k = e.key.toLowerCase();
      if (k === "e" && on.indexOf("edit") >= 0) { e.preventDefault(); toggleEdit(); }
      else if (k === "n" && on.indexOf("notes") >= 0) { e.preventDefault(); toggleNotes(); }
    });

    var queued = false;
    window.addEventListener("scroll", function () {
      remember();
      if (queued) return;
      queued = true;
      requestAnimationFrame(function () { queued = false; drawNotes(); });
    }, { passive: true });
    window.addEventListener("resize", function () {
      setTimeout(function () { if (!doc.fullscreenElement) { size = viewport(); remember(); } }, 400);
    });

    api = {
      adapter: adapter, sync: sync, toggleEdit: toggleEdit, toggleNotes: toggleNotes,
      toggleFullscreen: toggleFullscreen, saveFile: saveFile,
      edits: function () { return JSON.parse(JSON.stringify(data)); }
    };
    load();
    size = viewport();
    sync();
    anchor = where();
    return api;
  }

  window.SBTools = { mount: mount };
})();
