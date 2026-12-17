/*
  Page behavior, no libraries:
  1. info signs  2. the strip at the top  3. windows for detail pages and photographs  4. sections as layers of the ground
  5. mail on phones  6. connections between skills and projects   (the map behind the page is in ground.js)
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
      var f = w.querySelector(".tour"), m = w.querySelector(".model > canvas"), twin = w.querySelector(".twin");
      if (f) f.style.maxWidth = wide ? Math.round(Math.max(Math.min(680, tall * 1.15), (tall - (w.offsetHeight - f.offsetHeight - (twin ? twin.offsetHeight + 60 : 0)) - 83) * 1.9335)) + "px" : "";
      if (m) m.parentNode.style.setProperty("--room", wide ? Math.round(Math.max(430, Math.min(820, tall - ((twin || w).offsetHeight - m.offsetHeight) - 83))) + "px" : "");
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
    if (a.hasAttribute("data-page")) { d = sheet("page-window", a.getAttribute("data-page")); if (!d) return; ev.preventDefault(); var f = document.createElement("iframe"); f.title = a.getAttribute("data-page"); f.allow = "fullscreen"; f.src = a.href; f.addEventListener("load", function () { f.focus(); }); d.appendChild(f); }
    else { d = sheet("photo-window", a.getAttribute("data-photo")); if (!d) return; var m = new Image(), c = document.createElement("p"); m.src = a.querySelector("img").src; m.alt = a.querySelector("img").alt; c.textContent = a.getAttribute("data-photo"); d.appendChild(m); d.appendChild(c); }
  });

  /* ---------- 4. Sections as layers of the ground ---------- */

  // The page scrolls freely. The next section rises over the one before, with a terrain profile as its upper edge; the one before sinks back slowly.
  // The layers of the profile lie apart at first and close while the section arrives
  (function () {
    if (calm || sheets.length < 2) return; var vh = 0, vw = 0, busy = false, EDGE = '<svg viewBox="0 0 1600 130" preserveAspectRatio="none" aria-hidden="true"><g><path d="M-120 38.9L-100 41.8L-80 44.8L-60 47.7L-40 50.3L-20 52.7L0 54.8L20 56.4L40 57.7L60 58.5L80 59.1L100 59.3L120 59.3L140 59.2L160 58.9L180 58.7L200 58.5L220 58.3L240 58.2L260 58.1L280 58.0L300 57.8L320 57.5L340 57.1L360 56.4L380 55.5L400 54.4L420 53.1L440 51.6L460 50.1L480 48.5L500 47.0L520 45.7L540 44.6L560 43.8L580 43.3L600 43.2L620 43.4L640 43.8L660 44.5L680 45.3L700 46.1L720 46.9L740 47.5L760 47.9L780 48.0L800 47.8L820 47.3L840 46.6L860 45.7L880 44.6L900 43.4L920 42.2L940 41.0L960 39.9L980 38.9L1000 37.9L1020 37.1L1040 36.2L1060 35.4L1080 34.4L1100 33.3L1120 32.0L1140 30.5L1160 28.8L1180 26.9L1200 24.9L1220 22.8L1240 20.6L1260 18.6L1280 16.8L1300 15.3L1320 14.1L1340 13.4L1360 13.1L1380 13.3L1400 13.9L1420 15.0L1440 16.3L1460 17.9L1480 19.7L1500 21.5L1520 23.3L1540 25.0L1560 26.6L1580 28.1L1600 29.6L1620 30.9L1640 32.2L1660 33.6L1680 35.0L1700 36.5L1720 38.1V128H-120Z"/><path d="M-120 38.9L-100 41.8L-80 44.8L-60 47.7L-40 50.3L-20 52.7L0 54.8L20 56.4L40 57.7L60 58.5L80 59.1L100 59.3L120 59.3L140 59.2L160 58.9L180 58.7L200 58.5L220 58.3L240 58.2L260 58.1L280 58.0L300 57.8L320 57.5L340 57.1L360 56.4L380 55.5L400 54.4L420 53.1L440 51.6L460 50.1L480 48.5L500 47.0L520 45.7L540 44.6L560 43.8L580 43.3L600 43.2L620 43.4L640 43.8L660 44.5L680 45.3L700 46.1L720 46.9L740 47.5L760 47.9L780 48.0L800 47.8L820 47.3L840 46.6L860 45.7L880 44.6L900 43.4L920 42.2L940 41.0L960 39.9L980 38.9L1000 37.9L1020 37.1L1040 36.2L1060 35.4L1080 34.4L1100 33.3L1120 32.0L1140 30.5L1160 28.8L1180 26.9L1200 24.9L1220 22.8L1240 20.6L1260 18.6L1280 16.8L1300 15.3L1320 14.1L1340 13.4L1360 13.1L1380 13.3L1400 13.9L1420 15.0L1440 16.3L1460 17.9L1480 19.7L1500 21.5L1520 23.3L1540 25.0L1560 26.6L1580 28.1L1600 29.6L1620 30.9L1640 32.2L1660 33.6L1680 35.0L1700 36.5L1720 38.1"/></g><g><path d="M-120 70.9L-100 70.2L-80 69.6L-60 69.1L-40 68.7L-20 68.3L0 67.8L20 67.3L40 66.5L60 65.7L80 64.7L100 63.6L120 62.4L140 61.3L160 60.2L180 59.3L200 58.6L220 58.3L240 58.2L260 58.5L280 59.1L300 59.8L320 60.8L340 61.8L360 62.7L380 63.5L400 64.0L420 64.2L440 64.1L460 63.6L480 62.7L500 61.5L520 60.0L540 58.4L560 56.6L580 54.9L600 53.2L620 51.6L640 50.2L660 49.0L680 47.9L700 47.0L720 46.2L740 45.3L760 44.5L780 43.6L800 42.6L820 41.4L840 40.2L860 38.9L880 37.5L900 36.3L920 35.2L940 34.4L960 33.9L980 33.8L1000 34.2L1020 35.1L1040 36.4L1060 38.1L1080 40.2L1100 42.6L1120 45.0L1140 47.6L1160 50.1L1180 52.4L1200 54.5L1220 56.4L1240 58.0L1260 59.3L1280 60.4L1300 61.3L1320 62.2L1340 63.0L1360 63.8L1380 64.6L1400 65.6L1420 66.6L1440 67.7L1460 68.7L1480 69.8L1500 70.6L1520 71.3L1540 71.8L1560 71.9L1580 71.7L1600 71.2L1620 70.3L1640 69.3L1660 68.0L1680 66.7L1700 65.5L1720 64.4V128H-120Z"/><path d="M-120 70.9L-100 70.2L-80 69.6L-60 69.1L-40 68.7L-20 68.3L0 67.8L20 67.3L40 66.5L60 65.7L80 64.7L100 63.6L120 62.4L140 61.3L160 60.2L180 59.3L200 58.6L220 58.3L240 58.2L260 58.5L280 59.1L300 59.8L320 60.8L340 61.8L360 62.7L380 63.5L400 64.0L420 64.2L440 64.1L460 63.6L480 62.7L500 61.5L520 60.0L540 58.4L560 56.6L580 54.9L600 53.2L620 51.6L640 50.2L660 49.0L680 47.9L700 47.0L720 46.2L740 45.3L760 44.5L780 43.6L800 42.6L820 41.4L840 40.2L860 38.9L880 37.5L900 36.3L920 35.2L940 34.4L960 33.9L980 33.8L1000 34.2L1020 35.1L1040 36.4L1060 38.1L1080 40.2L1100 42.6L1120 45.0L1140 47.6L1160 50.1L1180 52.4L1200 54.5L1220 56.4L1240 58.0L1260 59.3L1280 60.4L1300 61.3L1320 62.2L1340 63.0L1360 63.8L1380 64.6L1400 65.6L1420 66.6L1440 67.7L1460 68.7L1480 69.8L1500 70.6L1520 71.3L1540 71.8L1560 71.9L1580 71.7L1600 71.2L1620 70.3L1640 69.3L1660 68.0L1680 66.7L1700 65.5L1720 64.4"/></g><g><path d="M-120 78.1L-100 77.9L-80 77.8L-60 78.0L-40 78.3L-20 78.8L0 79.3L20 79.8L40 80.3L60 80.5L80 80.6L100 80.3L120 79.7L140 78.8L160 77.6L180 76.1L200 74.4L220 72.5L240 70.6L260 68.8L280 67.1L300 65.5L320 64.1L340 63.0L360 62.2L380 61.5L400 61.1L420 60.7L440 60.5L460 60.3L480 60.1L500 59.9L520 59.6L540 59.4L560 59.2L580 59.1L600 59.1L620 59.3L640 59.8L660 60.6L680 61.7L700 63.2L720 65.0L740 67.1L760 69.4L780 71.8L800 74.3L820 76.7L840 79.0L860 81.1L880 82.9L900 84.4L920 85.6L940 86.5L960 87.1L980 87.5L1000 87.7L1020 87.8L1040 87.9L1060 88.0L1080 88.2L1100 88.4L1120 88.7L1140 89.1L1160 89.4L1180 89.7L1200 89.9L1220 89.9L1240 89.8L1260 89.5L1280 89.0L1300 88.3L1320 87.4L1340 86.5L1360 85.5L1380 84.6L1400 83.9L1420 83.4L1440 83.1L1460 83.2L1480 83.5L1500 84.1L1520 84.9L1540 85.9L1560 87.0L1580 88.1L1600 89.2L1620 90.0L1640 90.7L1660 91.1L1680 91.2L1700 91.0L1720 90.6V128H-120Z"/><path d="M-120 78.1L-100 77.9L-80 77.8L-60 78.0L-40 78.3L-20 78.8L0 79.3L20 79.8L40 80.3L60 80.5L80 80.6L100 80.3L120 79.7L140 78.8L160 77.6L180 76.1L200 74.4L220 72.5L240 70.6L260 68.8L280 67.1L300 65.5L320 64.1L340 63.0L360 62.2L380 61.5L400 61.1L420 60.7L440 60.5L460 60.3L480 60.1L500 59.9L520 59.6L540 59.4L560 59.2L580 59.1L600 59.1L620 59.3L640 59.8L660 60.6L680 61.7L700 63.2L720 65.0L740 67.1L760 69.4L780 71.8L800 74.3L820 76.7L840 79.0L860 81.1L880 82.9L900 84.4L920 85.6L940 86.5L960 87.1L980 87.5L1000 87.7L1020 87.8L1040 87.9L1060 88.0L1080 88.2L1100 88.4L1120 88.7L1140 89.1L1160 89.4L1180 89.7L1200 89.9L1220 89.9L1240 89.8L1260 89.5L1280 89.0L1300 88.3L1320 87.4L1340 86.5L1360 85.5L1380 84.6L1400 83.9L1420 83.4L1440 83.1L1460 83.2L1480 83.5L1500 84.1L1520 84.9L1540 85.9L1560 87.0L1580 88.1L1600 89.2L1620 90.0L1640 90.7L1660 91.1L1680 91.2L1700 91.0L1720 90.6"/></g><g><path d="M-120 87.7L-100 86.1L-80 84.5L-60 83.2L-40 82.1L-20 81.3L0 80.8L20 80.6L40 80.7L60 81.0L80 81.4L100 82.0L120 82.7L140 83.4L160 84.1L180 84.8L200 85.4L220 86.0L240 86.7L260 87.4L280 88.2L300 89.2L320 90.3L340 91.7L360 93.3L380 95.0L400 96.9L420 98.9L440 100.9L460 102.9L480 104.7L500 106.4L520 107.8L540 108.8L560 109.6L580 110.0L600 110.1L620 109.9L640 109.5L660 109.0L680 108.5L700 107.9L720 107.4L740 107.0L760 106.7L780 106.5L800 106.5L820 106.5L840 106.6L860 106.7L880 106.7L900 106.6L920 106.4L940 106.1L960 105.7L980 105.1L1000 104.6L1020 104.0L1040 103.5L1060 103.1L1080 102.8L1100 102.8L1120 103.0L1140 103.4L1160 104.0L1180 104.8L1200 105.7L1220 106.6L1240 107.4L1260 108.0L1280 108.5L1300 108.7L1320 108.7L1340 108.3L1360 107.6L1380 106.6L1400 105.5L1420 104.2L1440 102.8L1460 101.3L1480 99.9L1500 98.6L1520 97.3L1540 96.2L1560 95.2L1580 94.2L1600 93.3L1620 92.3L1640 91.3L1660 90.3L1680 89.1L1700 87.8L1720 86.5V190H-120Z"/><path d="M-120 87.7L-100 86.1L-80 84.5L-60 83.2L-40 82.1L-20 81.3L0 80.8L20 80.6L40 80.7L60 81.0L80 81.4L100 82.0L120 82.7L140 83.4L160 84.1L180 84.8L200 85.4L220 86.0L240 86.7L260 87.4L280 88.2L300 89.2L320 90.3L340 91.7L360 93.3L380 95.0L400 96.9L420 98.9L440 100.9L460 102.9L480 104.7L500 106.4L520 107.8L540 108.8L560 109.6L580 110.0L600 110.1L620 109.9L640 109.5L660 109.0L680 108.5L700 107.9L720 107.4L740 107.0L760 106.7L780 106.5L800 106.5L820 106.5L840 106.6L860 106.7L880 106.7L900 106.6L920 106.4L940 106.1L960 105.7L980 105.1L1000 104.6L1020 104.0L1040 103.5L1060 103.1L1080 102.8L1100 102.8L1120 103.0L1140 103.4L1160 104.0L1180 104.8L1200 105.7L1220 106.6L1240 107.4L1260 108.0L1280 108.5L1300 108.7L1320 108.7L1340 108.3L1360 107.6L1380 106.6L1400 105.5L1420 104.2L1440 102.8L1460 101.3L1480 99.9L1500 98.6L1520 97.3L1540 96.2L1560 95.2L1580 94.2L1600 93.3L1620 92.3L1640 91.3L1660 90.3L1680 89.1L1700 87.8L1720 86.5"/></g></svg>';
    var list = sheets.map(function (s, i) { var c = null, g = []; s.style.zIndex = i + 1; s.classList.add("ply"); if (i) { c = document.createElement("i"); c.className = "cover c" + i % 4; c.setAttribute("aria-hidden", "true"); c.innerHTML = EDGE; s.insertBefore(c, s.firstChild); g = [].slice.call(c.querySelectorAll("g")); } return { s: s, c: c, g: g, p: -1, q: 0 }; });
    function measure() { vh = window.innerHeight; vw = window.innerWidth; list.forEach(function (q) { var y = 0, e = q.s; while (e) { y += e.offsetTop; e = e.offsetParent; } q.y = y; q.h = q.s.offsetHeight; q.p = -1; }); wake(); }
    function smooth(u) { return u * u * (3 - 2 * u); }
    function sink(q, p) {                                             // p: how far the next section has risen
      if (p <= 0 || p >= 1) { q.s.style.transform = q.s.style.willChange = ""; q.s.style.opacity = p >= 1 ? "0" : ""; if (p <= 0) document.dispatchEvent(new Event("flat")); } else {
        q.s.style.willChange = "transform, opacity"; q.s.style.transformOrigin = "50% 100%"; q.s.style.transform = "translate3d(0," + (p * p * (vw > 768 ? 0.42 : 0.26) * vh).toFixed(1) + "px,0) scale(" + (1 - 0.045 * smooth(p)).toFixed(4) + ")"; q.s.style.opacity = (1 - 0.8 * smooth(clamp((p - 0.3) / 0.7))).toFixed(3);
      }
      var under = p > 0.94; if (q.s.classList.contains("under") !== under) { q.s.classList.toggle("under", under); document.dispatchEvent(new Event("cover")); }
    }
    function frame() {
      var go = false, y = window.scrollY, off = root.classList.contains("window-open") || document.fullscreenElement; list.forEach(function (n, i) {
        if (!i) return; var o = list[i - 1], top = n.y - y, want = off ? (top <= 0 ? 1 : 0) : clamp((vh - top) / vh);
        if (n.p < 0 || off || Math.abs(want - n.p) > 0.55) n.p = want; else { n.p += (want - n.p) * 0.3; if (Math.abs(want - n.p) < 0.0015) n.p = want; else go = true; }
        if (want >= 1) n.p = 1; if (n.p === n.done) return; n.done = n.p; sink(o, n.p);
        var p = n.p, e = smooth(p); n.c.style.opacity = p <= 0 || (p >= 1 && top < -0.16 * vh) ? 0 : 1; n.g.forEach(function (g, k) { var d = 3 - k; g.setAttribute("transform", "translate(" + ((1 - p) * (k % 2 ? 90 : -90) * (0.4 + 0.3 * d)).toFixed(1) + " " + (d * (13 * (1 - e) - 8)).toFixed(1) + ")"); });
      });
      // The covering layer becomes transparent once nothing is behind it, so the map behind the page shows again
      list.forEach(function (n) { if (!n.c || n.p < 1) return; var a = 1 - clamp((y - n.y) / (0.16 * vh)); if (n.a !== a) { n.a = a; n.c.style.opacity = a; } });
      if (go) requestAnimationFrame(frame); else busy = false;
    }
    function wake() { if (!busy) { busy = true; requestAnimationFrame(frame); } }
    window.addEventListener("scroll", wake, { passive: true }); window.addEventListener("resize", measure); document.addEventListener("cover", wake); document.addEventListener("fullscreenchange", wake); if (window.MutationObserver) new MutationObserver(wake).observe(root, { attributes: true, attributeFilter: ["class"] }); measure(); window.addEventListener("load", measure); if (window.ResizeObserver) new ResizeObserver(measure).observe(document.querySelector(".sheets") || document.body);
  })();

  /* ---------- 5. Mail on phones ---------- */

  // The mail icon opens a new message in Gmail; phones and tablets open their own mail app instead
  if (window.matchMedia("(pointer: coarse)").matches) [].forEach.call(document.querySelectorAll("a[data-mail]"), function (a) { a.href = "mailto:" + a.getAttribute("data-mail"); a.removeAttribute("target"); });
})();

/* ---------- 6. Skills: one project after another lights up; pointing at a skill or a project shows its own connections ---------- */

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
    var o = box.getBoundingClientRect(), layer = box.closest(".ply"); if (!o.width || (layer && layer.style.transform)) return;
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
  draw(); document.addEventListener("flat", draw);
  if (window.ResizeObserver) new ResizeObserver(draw).observe(box); else window.addEventListener("resize", draw);
  [].forEach.call(box.querySelectorAll("img"), function (i) { i.addEventListener("load", draw); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
})();
