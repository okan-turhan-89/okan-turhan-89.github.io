/*
  Page behavior, no libraries:
  1. info signs  2. back to the top  3. sections that fade into each other like map layers being switched
  4. mail on phones  5. connections between skills and projects   (the map behind the page is in ground.js)
*/
(function () {
  "use strict";
  var root = document.documentElement, calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches, DE = root.lang.slice(0, 2) === "de";
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

  /* ---------- 1. Info signs ---------- */

  [].forEach.call(document.querySelectorAll(".info"), function (box) {
    var b = box.querySelector(".i"), pinned = false, open = false;
    function set(on) { if (on === open) return; open = on; if (!on) pinned = false; box.classList.toggle("open", on); b.setAttribute("aria-expanded", on); box.dispatchEvent(new CustomEvent("note", { detail: on })); }
    box.addEventListener("pointerenter", function (ev) { if (ev.pointerType === "mouse") set(true); });
    box.addEventListener("pointerleave", function (ev) { if (ev.pointerType === "mouse" && !pinned) set(false); });
    b.addEventListener("click", function (ev) { ev.stopPropagation(); if (pinned) set(false); else { set(true); pinned = true; } });
    box.addEventListener("focusout", function (ev) { if (!box.contains(ev.relatedTarget)) set(false); });
    document.addEventListener("pointerdown", function (ev) { if (open && !box.contains(ev.target)) set(false); });
    document.addEventListener("keydown", function (ev) { if (ev.key === "Escape") set(false); });
  });

  /* ---------- 2. Back to the top ---------- */

  var up = document.createElement("button"), upText = DE ? "Nach oben" : (window.TEXTS || {})["Back to the top"] || "Back to the top"; up.type = "button"; up.className = "to-top"; up.setAttribute("aria-label", upText); up.title = upText;
  up.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12.500V3M8 6.700L12 2.700l4 4M8.200 11.200L3 13.800l9 4.500 9-4.500-5.200-2.600M3 17.200l9 4.500 9-4.500"/></svg>';
  up.addEventListener("click", function () { window.scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" }); }); (document.querySelector(".dock") || document.body).appendChild(up);
  function top() { up.classList.toggle("on", window.scrollY > 12); }
  window.addEventListener("scroll", top, { passive: true }); top();

  /* ---------- 3. Sections as layers ---------- */

  // Every section fills the window and rests there. Scrolling on switches it off like a map layer, then the next one appears
  (function () {
    var main = document.querySelector(".sheets"); if (!main) return;
    var tracks = [].slice.call(main.children), list = tracks.map(function (t) { return t.querySelector(".sheet"); }), wraps = list.map(function (s) { return s.querySelector(".hero, .wrap:not(.site-head)"); });
    var wide = window.matchMedia("(min-width: 52.01rem)"), tone = list.map(function (s) { return s.classList.contains("tint") ? [238, 243, 236] : [255, 255, 255]; });
    var on = false, vh = 0, F = 0, from = [], cur = list.map(function (s, i) { return i ? 0 : 1; }), busy = false, last = 0, body = document.body;
    function smooth(u) { u = clamp(u); return u * u * (3 - 2 * u); }
    function measure() {
      var want = wide.matches && !calm; vh = window.innerHeight; F = vh * 0.26;
      if (want !== on) { on = want; root.classList.toggle("layers", on); if (!on) { body.style.backgroundColor = ""; list.forEach(function (s, i) { s.style.opacity = wraps[i].style.transform = ""; s.classList.remove("under"); }); } }
      if (!on) return;
      var y = 0; list.forEach(function (s, i) {
        var film = s.querySelector(".tour"), land = s.querySelector(".model"); if (land) { var cv = land.querySelector("canvas"); land.style.setProperty("--room", Math.round(Math.max(400, Math.min(760, vh - (wraps[i].offsetHeight - cv.offsetHeight) - 40))) + "px"); }
        if (film) { var st = film.querySelector(".stage"), room = vh - (wraps[i].offsetHeight - st.offsetHeight) - 44; film.style.setProperty("--fit", Math.round(Math.max(560, room * 1.9335)) + "px"); }   // the film takes the height that is left
        var h = s.offsetHeight, len = Math.max(0, h - vh) + (i ? F : 0) + (i === list.length - 1 ? 0 : vh * (film || land ? 0.42 : 0.3) + F); from[i] = y; y += len; s.style.setProperty("--top", Math.min(0, vh - h) + "px"); tracks[i].style.height = (len + vh) + "px"; tracks[i].style.marginTop = i ? -vh + "px" : "";
      });
      wake();
    }
    function part(i) {                                    // how far a section has appeared, and how far it is gone
      var y = window.scrollY, next = i + 1 < list.length ? from[i + 1] : Infinity; return [i ? smooth((y - from[i]) / F) : 1, smooth((y - next + F) / F)];
    }
    function frame(ms) {
      var moving = false, changed = false, y = window.scrollY, best = 0, ease = 1 - Math.exp(-Math.max(0, ms - last) / 65); last = ms;
      list.forEach(function (s, i) {
        var p = part(i), goal = p[0] * (1 - p[1]); cur[i] += (goal - cur[i]) * ease; if (Math.abs(goal - cur[i]) < 0.002) cur[i] = goal; else moving = true;
        if (s._v !== cur[i]) { s._v = cur[i]; s.style.opacity = cur[i].toFixed(3); wraps[i].style.transform = cur[i] < 1 ? "translateY(" + ((p[1] > 0 ? -18 : 18) * (1 - cur[i])).toFixed(1) + "px)" : ""; }
        var u = goal < 0.3; if (u !== s.classList.contains("under")) { s.classList.toggle("under", u); changed = true; }
        if (y >= from[i] - F) best = i;
      });
      var a = tone[Math.max(0, best - 1)], b = tone[best], m = best ? smooth((y - from[best] + F) / (2 * F)) : 1; body.style.backgroundColor = "rgb(" + a.map(function (v, i) { return Math.round(v + (b[i] - v) * m); }) + ")";
      if (changed) document.dispatchEvent(new Event("cover"));
      if (moving) requestAnimationFrame(frame); else busy = false;
    }
    function wake() { if (on && !busy) { busy = true; last = performance.now(); requestAnimationFrame(frame); } }
    function go(i, soft) { window.scrollTo({ top: i ? Math.ceil(from[i] + F) : 0, behavior: soft && !calm ? "smooth" : "auto" }); }
    function find(id) { for (var i = 0; i < list.length; i++) if (id && list[i].id === id) return i; return -1; }
    window.addEventListener("scroll", wake, { passive: true }); window.addEventListener("resize", measure);
    document.addEventListener("click", function (ev) { var a = ev.target.closest && ev.target.closest('a[href^="#"]'), i = a && on ? find(a.getAttribute("href").slice(1)) : -1; if (i >= 0) { ev.preventDefault(); go(i, true); history.replaceState(null, "", a.getAttribute("href")); } });
    main.addEventListener("focusin", function (ev) {      // keyboard: show the section of the focused element
      if (!on || !ev.target.matches(":focus-visible")) return; var i = list.indexOf(ev.target.closest(".sheet")), p = i < 0 ? [1, 0] : part(i); if (p[0] * (1 - p[1]) < 0.95) go(i);
    });
    // Changing the language keeps the section that is on the screen
    var tongue = document.querySelector(".lang ul"); if (tongue) tongue.addEventListener("click", function (ev) {
      var a = ev.target.closest("a"), best = 0, y = innerHeight * 0.4; if (!a) return;
      list.forEach(function (s, i) { if (on ? cur[i] > 0.5 : s.getBoundingClientRect().top < y) best = i; }); a.href = a.href.split("#")[0] + (best ? "#" + list[best].id : "");
    });
    measure(); if (window.ResizeObserver) { var ro = new ResizeObserver(measure); wraps.forEach(function (s) { ro.observe(s); }); }
    if (location.hash) { var first = function () { measure(); var i = find(location.hash.slice(1)); if (on && i >= 0) go(i); }; first(); window.addEventListener("load", first); }
  })();

  /* ---------- 4. Mail on phones ---------- */

  // The mail icon opens a new message in Gmail; phones and tablets open their own mail app instead
  if (window.matchMedia("(pointer: coarse)").matches) [].forEach.call(document.querySelectorAll("a[data-mail]"), function (a) { a.href = "mailto:" + a.getAttribute("data-mail"); a.removeAttribute("target"); });
})();

/* ---------- 5. Skills: one project after another lights up; pointing at a skill or a project shows its own connections ---------- */

(function () {
  "use strict";
  var box = document.getElementById("skills");
  if (!box) return;
  var NS = "http://www.w3.org/2000/svg", svg = box.querySelector("svg"), calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var skills = [].slice.call(box.querySelectorAll(".skill-list li")), places = [].slice.call(box.querySelectorAll(".places li")), links = [];
  skills.forEach(function (s) {
    s._p = s.getAttribute("data-p").split(" ").map(Number);
    s._p.forEach(function (p) {
      var a = ["m-link", "m-flow"].map(function (c) { var e = document.createElementNS(NS, "path"); e.setAttribute("class", c); e.style.setProperty("--c", places[p].style.getPropertyValue("--c")); svg.appendChild(e); return e; });
      links.push({ s: s, p: p, e: a });
    });
  });
  function draw() {
    var o = box.getBoundingClientRect(); if (!o.width) return;
    links.forEach(function (l) {
      var a = l.s.getBoundingClientRect(), b = places[l.p].querySelector("img").getBoundingClientRect(), right = a.left > b.left;
      var n = l.s._p.length, k = l.s._p.indexOf(l.p), x0 = (right ? a.left : a.right) - o.left, y0 = a.top + a.height * (k + 1) / (n + 1) - o.top, cy = b.top + b.height / 2 - o.top, t = Math.max(-0.9, Math.min(0.9, (y0 - cy) / 320));
      var x1 = b.left + b.width / 2 - o.left + (right ? 1 : -1) * b.width / 2 * Math.cos(t), y1 = cy + b.height / 2 * Math.sin(t), m = (x0 + x1) / 2, d = "M" + x0 + " " + y0 + "C" + m + " " + y0 + " " + m + " " + y1 + " " + x1 + " " + y1;
      l.e.forEach(function (e) { e.setAttribute("d", d); });
    });
  }
  function light(skill, place) {
    var any = skill || place >= 0; box.classList.toggle("lit", !!any);
    links.forEach(function (l) { var on = any && (skill ? l.s === skill : l.p === place); l.e.forEach(function (e) { e.classList.toggle("on", on); }); });
    skills.forEach(function (s) { s.classList.toggle("on", !!any && (skill ? s === skill : s._p.indexOf(place) >= 0)); s.style.setProperty("--hot", place >= 0 ? places[place].style.getPropertyValue("--c") : ""); });
    places.forEach(function (p, i) { p.classList.toggle("on", !!any && (skill ? skill._p.indexOf(i) >= 0 : i === place)); });
  }
  var turn = 0, held = false, seen = false;
  skills.forEach(function (s) { s.addEventListener("pointerenter", function () { held = true; light(s, -1); }); });
  places.forEach(function (p, i) { p.addEventListener("pointerenter", function () { held = true; light(null, i); }); });
  box.addEventListener("pointerleave", function () { held = false; });
  if (!calm) setInterval(function () { if (seen && !held) { light(null, turn); turn = (turn + 1) % places.length; } }, 2800);
  if (window.IntersectionObserver) new IntersectionObserver(function (e) { seen = e[e.length - 1].isIntersecting; }, { threshold: 0.2 }).observe(box);
  draw();
  if (window.ResizeObserver) new ResizeObserver(draw).observe(box); else window.addEventListener("resize", draw);
  [].forEach.call(box.querySelectorAll("img"), function (i) { i.addEventListener("load", draw); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
})();
