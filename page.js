/*
  Page behavior, no libraries:
  1. info signs  2. back to the top  3. sections that slide over each other like map layers
  4. a hidden drainage network that follows the pointer  5. connections between skills and projects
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

  var up = document.createElement("button"); up.type = "button"; up.className = "to-top"; up.setAttribute("aria-label", DE ? "Nach oben" : "Back to the top"); up.title = DE ? "Nach oben" : "Back to the top";
  up.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12.500V3M8 6.700L12 2.700l4 4M8.200 11.200L3 13.800l9 4.500 9-4.500-5.200-2.600M3 17.200l9 4.500 9-4.500"/></svg>';
  up.addEventListener("click", function () { window.scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" }); }); document.body.appendChild(up);
  function top() { up.classList.toggle("on", window.scrollY > 12); }
  window.addEventListener("scroll", top, { passive: true }); top();

  /* ---------- 3. Sections as layers ---------- */

  (function () {
    var main = document.querySelector(".sheets"); if (!main) return;
    var list = [].slice.call(main.children).filter(function (e) { return e.classList.contains("sheet"); }), wide = window.matchMedia("(min-width: 52.01rem)");
    var on = false, vh = 0, at = [], gap = [], cur = list.map(function () { return 0; }), busy = false;
    function inner(i) { return i ? list[i].querySelector(".wrap") : null; }
    function measure() {
      var want = wide.matches && !calm; if (want !== on) { on = want; root.classList.toggle("layers", on); if (!on) list.forEach(function (s, i) { s.style.transform = ""; s.classList.remove("under"); s.style.removeProperty("--dim"); if (inner(i)) inner(i).style.transform = ""; cur[i] = 0; }); }
      vh = window.innerHeight; var y = main.offsetTop; list.forEach(function (s, i) { var h = s.offsetHeight, t = Math.min(0, vh - h); at[i] = y; gap[i] = Math.max(0, (vh - h) / vh); y += h; s.style.setProperty("--top", t + "px"); s.style.setProperty("--mid", (vh / 2 - t) + "px"); });
      wake();
    }
    function covered(i) { if (i + 1 >= list.length) return 0; var p = clamp((vh - (at[i + 1] - window.scrollY)) / vh); return clamp((p - gap[i]) / (1 - gap[i])); }
    function frame() {
      var moving = false, changed = false;
      list.forEach(function (s, i) {
        var p = covered(i), was = cur[i]; cur[i] += (p - cur[i]) * 0.17; if (Math.abs(p - cur[i]) < 0.0006) cur[i] = p; else moving = true;   // the small delay makes the layers glide
        if (cur[i] !== was || s._y !== cur[i]) {
          var v = cur[i]; s._y = v; s.style.transform = v ? "perspective(1700px) translateY(" + (-3 * v).toFixed(3) + "vh) rotateX(" + (4.5 * v).toFixed(3) + "deg) scale(" + (1 - 0.085 * v).toFixed(5) + ")" : ""; s.style.setProperty("--dim", (0.3 * v).toFixed(3));
          var n = list[i + 1] && inner(i + 1); if (n) n.style.transform = v < 1 ? "translateY(" + (72 * (1 - v) * (1 - v)).toFixed(1) + "px)" : "";
        }
        var u = p > 0.72; if (u !== s.classList.contains("under")) { s.classList.toggle("under", u); changed = true; }
      });
      if (changed) document.dispatchEvent(new Event("cover"));
      if (moving) requestAnimationFrame(frame); else busy = false;
    }
    function wake() { if (on && !busy) { busy = true; requestAnimationFrame(frame); } }
    function go(id, soft) { for (var i = 0; i < list.length; i++) if (list[i].id === id) { window.scrollTo({ top: i ? at[i] : 0, behavior: soft && !calm ? "smooth" : "auto" }); return true; } return false; }
    window.addEventListener("scroll", wake, { passive: true }); window.addEventListener("resize", measure);
    document.addEventListener("click", function (ev) { var a = ev.target.closest && ev.target.closest('a[href^="#"]'); if (a && on && go(a.getAttribute("href").slice(1), true)) { ev.preventDefault(); history.replaceState(null, "", a.getAttribute("href")); } });
    main.addEventListener("focusin", function (ev) {      // keyboard: bring the layer of the focused element back to the front
      if (!on || !ev.target.matches(":focus-visible")) return; var i = list.indexOf(ev.target.closest(".sheet")); if (i < 0 || covered(i) < 0.12 && at[i] <= window.scrollY + vh * 0.5) return;
      var y = 0, e = ev.target; while (e && e !== list[i]) { y += e.offsetTop || 0; e = e.offsetParent; } window.scrollTo({ top: at[i] + Math.max(0, Math.min(list[i].offsetHeight - vh, y - vh * 0.5)) });
    });
    measure(); if (window.ResizeObserver) { var ro = new ResizeObserver(measure); list.forEach(function (s) { ro.observe(s); }); }
    if (location.hash) { var first = function () { measure(); if (on) go(location.hash.slice(1)); }; first(); window.addEventListener("load", first); }
  })();

  /* ---------- 4. Drainage network under the pointer ---------- */

  // The page lies on a hidden relief. Rain falls at the pointer: the water runs down to the edge of the window, and the side streams of that river fill up
  (function () {
    if (calm || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    var c = document.createElement("canvas"), g = c.getContext("2d"), S = 17; c.className = "stream-layer"; c.setAttribute("aria-hidden", "true"); document.body.appendChild(c);
    var W, H, N, X, Y, Z, down, order, acc, kids, D, U, iso, r, px = 0, py = 0, src = -1, moved = -1e9, k = 0, over = false, busy = false;
    function hash(x, y) { var h = Math.imul(x + 11, 374761393) + Math.imul(y + 7, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
    function noise(x, y) { var i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); var a = hash(i, j), b = hash(i + 1, j), e = hash(i, j + 1), f = hash(i + 1, j + 1); return a + (b - a) * u + (e - a) * v + (a - b - e + f) * u * v; }
    function build() {
      r = Math.min(1.5, window.devicePixelRatio || 1); c.width = innerWidth * r; c.height = innerHeight * r; W = Math.ceil(innerWidth / S) + 3; H = Math.ceil(innerHeight / S) + 3; N = W * H;
      X = new Float32Array(N); Y = new Float32Array(N); Z = new Float32Array(N); down = new Int32Array(N).fill(-1); acc = new Float32Array(N).fill(1); D = new Float32Array(N); U = new Float32Array(N); order = []; kids = [];
      for (var i = 0; i < N; i++) { var x = i % W, y = (i / W) | 0; kids.push([]); X[i] = (x - 1 + (hash(x, y) - 0.5) * 0.85) * S; Y[i] = (y - 1 + (hash(y, x + 99) - 0.5) * 0.85) * S; Z[i] = noise(x / 15, y / 15) + 0.5 * noise(x / 6 + 40, y / 6) + 0.5 * (1 - y / H); }
      // Priority flood from three river mouths: every cell drains to the lowest way out
      var heap = [], seen = new Uint8Array(N), top = new Float32Array(N), rough = Z.map(function (v, i) { return v + 0.24 * hash(i % W + 5, (i / W) | 0); });
      function push(a) { var i = heap.push(a) - 1; while (i > 0) { var p = (i - 1) >> 1; if (top[heap[i]] >= top[heap[p]]) break; var t = heap[i]; heap[i] = heap[p]; heap[p] = t; i = p; } }
      function pop() { var a = heap[0], l = heap.pop(), i = 0; if (heap.length) { heap[0] = l; for (;;) { var m = i, b = 2 * i + 1; if (b < heap.length && top[heap[b]] < top[heap[m]]) m = b; if (b + 1 < heap.length && top[heap[b + 1]] < top[heap[m]]) m = b + 1; if (m === i) break; var t = heap[i]; heap[i] = heap[m]; heap[m] = t; i = m; } } return a; }
      [0.16, 0.52, 0.86].forEach(function (f) { var best = -1; for (var d = -5; d <= 5; d++) { var q = (H - 1) * W + Math.round(W * f) + d; if (best < 0 || Z[q] < Z[best]) best = q; } seen[best] = 1; top[best] = rough[best]; push(best); });
      while (heap.length) { var a = pop(); order.push(a); var ax = a % W, ay = (a / W) | 0; for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) { var nx = ax + dx, ny = ay + dy, q = ny * W + nx; if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen[q]) continue; seen[q] = 1; down[q] = a; kids[a].push(q); top[q] = Math.max(rough[q], top[a]); push(q); } }
      for (i = N - 1; i >= 0; i--) if (down[order[i]] >= 0) acc[down[order[i]]] += acc[order[i]];
      iso = []; for (var l = 0.5; l < 2; l += 0.14) for (i = 0; i < N - W; i++) { if (i % W === W - 1) continue; var e = [i, i + 1, i + W + 1, i + W], p = []; for (var m = 0; m < 4; m++) { var s = e[m], t = e[(m + 1) % 4]; if ((Z[s] < l) !== (Z[t] < l)) { var u = (l - Z[s]) / (Z[t] - Z[s]); p.push(X[s] + (X[t] - X[s]) * u, Y[s] + (Y[t] - Y[s]) * u); } } if (p.length >= 4) iso.push(p); }
    }
    function frame(ms) {
      var i, a, b, j, live = ms - moved < 700 && !over, lit = false; k += ((over ? 0 : 1) - k) * 0.1;
      if (live && src >= 0) D[src] = 1;
      for (i = 0; i < N; i++) { a = order[i]; if (D[a] > 0.04 && down[a] >= 0) { b = down[a]; var v = D[a] * 0.992; if (D[b] < v) D[b] += (v - D[b]) * 0.6; } }
      for (i = N - 1; i >= 0; i--) { a = order[i]; v = Math.max(D[a] * 0.85, U[a]); if (v > 0.05) for (j = 0; j < kids[a].length; j++) { b = kids[a][j]; var q = v * (0.72 + 0.24 * Math.min(1, acc[b] / 45)); if (U[b] < q) U[b] += (q - U[b]) * 0.22; } }
      g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, innerWidth, innerHeight); g.lineCap = "butt";
      if (k > 0.02) {
        var age = Math.max(0, 1 - Math.max(0, ms - moved - 500) / 1500); g.lineWidth = 0.9;
        if (age > 0) iso.forEach(function (p) { var d = Math.hypot(p[0] - px, p[1] - py); if (d > 170) return; g.strokeStyle = "rgba(150,82,34," + (0.2 * (1 - d / 170) * age * k).toFixed(3) + ")"; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[2], p[3]); g.stroke(); });
        for (i = 0; i < N; i++) {
          v = Math.max(D[i], U[i]); if (v < 0.03) continue; lit = true; b = down[i]; if (b < 0 || acc[i] < 2) continue; var e = down[b] < 0 ? b : down[b];
          g.strokeStyle = "rgba(34,112,178," + (0.22 * Math.min(1, v * 1.1) * k).toFixed(3) + ")"; g.lineWidth = Math.min(8, 0.75 * Math.pow(acc[i], 0.36)) * (0.5 + 0.5 * v); g.beginPath(); g.moveTo((X[i] + X[b]) / 2, (Y[i] + Y[b]) / 2); g.quadraticCurveTo(X[b], Y[b], (X[b] + X[e]) / 2, (Y[b] + Y[e]) / 2); g.stroke();
        }
      }
      for (i = 0; i < N; i++) { D[i] *= 0.967; U[i] *= 0.962; }
      if (lit || live || ms - moved < 2100) requestAnimationFrame(frame); else { busy = false; g.clearRect(0, 0, innerWidth, innerHeight); }
    }
    window.addEventListener("pointermove", function (ev) {
      if (ev.pointerType !== "mouse" || ev.buttons) return; if (!N) build();
      px = ev.clientX; py = ev.clientY; moved = performance.now(); over = !!(ev.target.closest && ev.target.closest(".stage, #model > canvas, .note, #schema"));
      var x = Math.round(px / S) + 1, y = Math.round(py / S) + 1, best = -1; for (var j = -1; j <= 1; j++) for (var i = -1; i <= 1; i++) { var q = (y + j) * W + x + i; if (x + i >= 0 && x + i < W && y + j >= 0 && y + j < H && (best < 0 || acc[q] > acc[best])) best = q; }
      src = best; if (!busy) { busy = true; requestAnimationFrame(frame); }
    }, { passive: true });
    var timer = 0; window.addEventListener("resize", function () { clearTimeout(timer); timer = setTimeout(function () { if (N) build(); }, 200); });
  })();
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
