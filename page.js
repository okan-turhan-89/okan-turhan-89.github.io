/*
  Page behavior, no libraries:
  1. info signs  2. the strip at the top  3. windows for detail pages and photographs  4. mail on phones
  5. connections between skills and projects   (the map behind the page is in ground.js)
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

  /* ---------- 2. The strip at the top ---------- */

  if (window.top !== window) root.classList.add("inside");      // a detail page that is shown in a window of the home page
  var strip = document.querySelector(".strip"), up = document.createElement("button"), upText = DE ? "Nach oben" : (window.TEXTS || {})["Back to the top"] || "Back to the top"; up.type = "button"; up.className = "to-top"; up.setAttribute("aria-label", upText); up.title = upText;
  up.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12.500V3M8 6.700L12 2.700l4 4M8.200 11.200L3 13.800l9 4.500 9-4.500-5.200-2.600M3 17.200l9 4.500 9-4.500"/></svg>';
  up.addEventListener("click", function () { window.scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" }); }); document.querySelector(".dock").appendChild(up);
  var sheets = [].slice.call(document.querySelectorAll(".sheet")), marks = [].map.call(document.querySelectorAll('.strip nav a[href^="#"]'), function (a) { return [a, sheets.indexOf(document.querySelector(a.getAttribute("href")))]; });
  function here() { var best = 0, y = window.innerHeight * 0.5; sheets.forEach(function (s, i) { if (s.getBoundingClientRect().top < y) best = i; }); return best; }
  function top() {
    var on = window.scrollY > 12; strip.classList.toggle("on", on); up.classList.toggle("on", on); if (!marks.length) return;
    var at = here(), cur = null; marks.forEach(function (m) { if (m[1] <= at && (!cur || m[1] > cur[1])) cur = m; }); marks.forEach(function (m) { m[0].classList.toggle("here", m === cur); });
  }
  window.addEventListener("scroll", top, { passive: true }); window.addEventListener("resize", top); top();
  // A film takes the height that its heading leaves free, so both fit on one screen
  function fit() {
    var tall = window.innerHeight, wide = window.innerWidth > 768; [].forEach.call(document.querySelectorAll(".project.wrap"), function (w) {
      var f = w.querySelector(".tour"), m = w.querySelector(".model > canvas"), other = w.offsetHeight - (f ? f.offsetHeight : m ? m.offsetHeight : 0), room = tall - other - 83;
      if (f) f.style.maxWidth = wide ? Math.round(Math.max(Math.min(680, tall * 1.15), room * 1.9335)) + "px" : ""; if (m) m.parentNode.style.setProperty("--room", wide ? Math.round(Math.max(430, Math.min(820, room))) + "px" : "");
    });
  }
  window.addEventListener("resize", fit); fit(); window.addEventListener("load", fit); if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
  // Changing the language keeps the section that is on the screen
  var tongue = document.querySelector(".lang ul"), menu = document.querySelector(".lang"); if (tongue) tongue.addEventListener("click", function (ev) { var a = ev.target.closest("a"), i = here(); if (a) a.href = a.href.split("#")[0] + (i && sheets[i].id ? "#" + sheets[i].id : ""); });
  document.addEventListener("pointerdown", function (ev) { if (menu && menu.open && !menu.contains(ev.target)) menu.open = false; });

  /* ---------- 3. Windows in the middle of the page: detail pages and photographs ---------- */

  var CROSS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>', shut = DE ? "Schließen" : (window.TEXTS || {})["Close"] || "Close";
  function sheet(cls, label) {
    var d = document.createElement("dialog"), b = document.createElement("button"); if (!d.showModal) return null;
    d.className = "window " + cls; d.setAttribute("aria-label", label); b.type = "button"; b.className = "close"; b.setAttribute("aria-label", shut); b.innerHTML = CROSS; d.appendChild(b); document.body.appendChild(d);
    b.addEventListener("click", function () { d.close(); }); d.addEventListener("click", function (ev) { if (ev.target === d) d.close(); });
    d.addEventListener("close", function () { root.classList.remove("window-open"); d.remove(); document.dispatchEvent(new Event("cover")); }); root.classList.add("window-open"); d.showModal(); document.dispatchEvent(new Event("cover")); return d;
  }
  document.addEventListener("click", function (ev) {
    if (ev.defaultPrevented || ev.button || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
    var a = ev.target.closest && ev.target.closest("a[data-page], button[data-photo]"), d; if (!a || root.classList.contains("inside")) return;
    if (a.hasAttribute("data-page")) { d = sheet("page-window", a.getAttribute("data-page")); if (!d) return; ev.preventDefault(); var f = document.createElement("iframe"); f.title = a.getAttribute("data-page"); f.allow = "fullscreen"; f.src = a.href; d.appendChild(f); }
    else { d = sheet("photo-window", a.getAttribute("data-photo")); if (!d) return; var m = new Image(), c = document.createElement("p"); m.src = a.querySelector("img").src; m.alt = a.querySelector("img").alt; c.textContent = a.getAttribute("data-photo"); d.appendChild(m); d.appendChild(c); }
  });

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
