/*
  Page behavior, no libraries:
  1. info signs  2. back to the top  3. sections that fade into each other like map layers being switched
  4. a river behind the page that grows with scrolling and follows the pointer  5. connections between skills and projects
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

  /* ---------- 4. The river behind the page ---------- */

  // The page lies on a hidden relief as long as the page itself. Its river rises at the top and reaches the sea at the contact section.
  // Scrolling down lets the river run on and its side streams fill up; the pointer lets rain fall on the same relief
  (function () {
    var c = document.createElement("canvas"), g = c.getContext("2d"), S = 17; c.className = "river-layer"; c.setAttribute("aria-hidden", "true"); document.body.insertBefore(c, document.body.firstChild);
    var W = 0, H = 0, N = 0, wide = 0, tall = 0, r = 1, X, Y, Z, down, order, acc, kids, stem, D, U, R, Q, act = [], actAt = -1e9, front = 0, px = 0, py = 0, src = -1, moved = -1e9, over = false, busy = false, last = 0, born = 0;
    function hash(x, y) { var h = Math.imul(x + 11, 374761393) + Math.imul(y + 7, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
    function noise(x, y) { var i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); var a = hash(i, j), b = hash(i + 1, j), e = hash(i, j + 1), f = hash(i + 1, j + 1); return a + (b - a) * u + (e - a) * v + (a - b - e + f) * u * v; }
    function pace() { return root.classList.contains("layers") ? 0.8 : 1; }   // how far the relief moves with the page
    function reach() { return innerHeight + Math.max(0, root.scrollHeight - innerHeight) * pace(); }
    function build() {
      r = Math.min(1.5, window.devicePixelRatio || 1); wide = innerWidth; tall = reach(); c.width = innerWidth * r; c.height = innerHeight * r; W = Math.ceil(wide / S) + 3; H = Math.ceil(tall / S) + 3; N = W * H;
      X = new Float32Array(N); Y = new Float32Array(N); Z = new Float32Array(N); down = new Int32Array(N).fill(-1); acc = new Float32Array(N).fill(1); D = new Float32Array(N); U = new Float32Array(N); R = new Float32Array(N); Q = new Float32Array(N); stem = new Uint8Array(N); order = []; kids = [];
      function valley(y) { var v = y / H; return W * (0.5 + 0.34 * Math.sin(v * tall / innerHeight * 1.9 + 0.5) * Math.min(1, (1 - v) * 9 + 0.15)); }
      var rough = new Float32Array(N), i;
      for (i = 0; i < N; i++) { var x = i % W, y = (i / W) | 0; kids.push([]); X[i] = (x - 1 + (hash(x, y) - 0.5) * 0.85) * S; Y[i] = (y - 1 + (hash(y, x + 99) - 0.5) * 0.85) * S; Z[i] = noise(x / 15, y / 15) + 0.5 * noise(x / 6 + 40, y / 6) + 1.9 * Math.min(1, Math.abs(x - valley(y)) / (W * 0.5)) + 0.035 * (H - y); rough[i] = Z[i] + 0.24 * hash(x + 5, y); }
      // Priority flood from the mouth at the lower end of the page: every cell drains to the lowest way out
      var heap = [], seen = new Uint8Array(N), top = new Float32Array(N);
      function push(a) { var i = heap.push(a) - 1; while (i > 0) { var p = (i - 1) >> 1; if (top[heap[i]] >= top[heap[p]]) break; var t = heap[i]; heap[i] = heap[p]; heap[p] = t; i = p; } }
      function pop() { var a = heap[0], l = heap.pop(), i = 0; if (heap.length) { heap[0] = l; for (;;) { var m = i, b = 2 * i + 1; if (b < heap.length && top[heap[b]] < top[heap[m]]) m = b; if (b + 1 < heap.length && top[heap[b + 1]] < top[heap[m]]) m = b + 1; if (m === i) break; var t = heap[i]; heap[i] = heap[m]; heap[m] = t; i = m; } } return a; }
      var mouth = (H - 1) * W + Math.round(valley(H - 1)); seen[mouth] = 1; top[mouth] = rough[mouth]; push(mouth);
      while (heap.length) { var a = pop(); order.push(a); var ax = a % W, ay = (a / W) | 0; for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) { var nx = ax + dx, ny = ay + dy, q = ny * W + nx; if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen[q]) continue; seen[q] = 1; down[q] = a; kids[a].push(q); top[q] = Math.max(rough[q], top[a]); push(q); } }
      for (i = N - 1; i >= 0; i--) if (down[order[i]] >= 0) acc[down[order[i]]] += acc[order[i]];
      for (i = 2 * W + Math.round(valley(0)); i >= 0; i = down[i]) stem[i] = 1;   // the main river, from its spring
      actAt = -1e9; born = born || performance.now(); wake();
    }
    function frame(ms) {
      var dt = Math.min(0.05, (ms - last) / 1000 || 0.016), k = pace(), off = window.scrollY * k, vh = innerHeight, i, j, a, b, v, e, t, stir = 0; last = ms;
      if (Math.abs(off - actAt) > 120) { actAt = off; act = order.filter(function (q) { return Y[q] > off - 320 && Y[q] < off + vh + 320; }); }
      var goal = off + vh * (0.84 + 0.24 * clamp(off / Math.max(1, tall - vh))), step = (goal - front) * Math.min(1, dt * 2.4); front += step; if (calm) front = goal; if (Math.abs(goal - front) > 1) stir = 1;
      var live = ms - moved < 700 && !over, n = act.length; if (live && src >= 0) D[src] = 1;
      for (i = 0; i < n; i++) { a = act[i]; if (stem[a]) { t = Y[a] < front ? 1 : 0; v = (t - R[a]) * (calm ? 1 : 0.14); R[a] += v; if (v > 0.004 || v < -0.004) stir = 1; } if (D[a] > 0.04 && down[a] >= 0) { b = down[a]; v = D[a] * 0.992; if (D[b] < v) D[b] += (v - D[b]) * 0.6; } }
      for (i = n - 1; i >= 0; i--) {
        a = act[i]; var p = Math.max(R[a], Q[a]), f = Math.max(D[a] * 0.85, U[a]);
        for (j = 0; j < kids[a].length; j++) { b = kids[a][j]; t = 0.77 + 0.2 * Math.min(1, acc[b] / 70); if (!stem[b]) { v = (p > 0.06 ? p * t : 0) - Q[b]; if (v > 0.004 || v < -0.004) { Q[b] += v * (calm ? 1 : 0.15); stir = 1; } } if (f > 0.05 && U[b] < f * (t - 0.04)) U[b] += (f * (t - 0.04) - U[b]) * 0.22; }
      }
      g.setTransform(r, 0, 0, r, 0, -off * r); g.clearRect(0, off, innerWidth, vh); g.lineCap = "butt";
      var sea = g.createLinearGradient(0, tall - 150, 0, tall); sea.addColorStop(0, "rgba(34,112,178,0)"); sea.addColorStop(1, "rgba(34,112,178,0.2)"); if (off + vh > tall - 150) { g.fillStyle = sea; g.fillRect(0, tall - 150, innerWidth, 150); }
      for (i = 0; i < n; i++) {
        a = act[i]; v = Math.max(R[a], Q[a] * 0.8, D[a] * 0.9, U[a] * 0.85); b = down[a]; if (v < 0.04 || b < 0 || acc[a] < 2 || Y[a] < off - 40 || Y[a] > off + vh + 40) continue; if (D[a] > 0.04 || U[a] > 0.04) stir = 1; e = down[b] < 0 ? b : down[b];
        g.strokeStyle = "rgba(34,112,178," + (0.2 * Math.min(1, v * 1.1)).toFixed(3) + ")"; g.lineWidth = Math.min(15, 0.75 * Math.pow(acc[a], 0.32)) * (0.45 + 0.55 * v); g.beginPath(); g.moveTo((X[a] + X[b]) / 2, (Y[a] + Y[b]) / 2); g.quadraticCurveTo(X[b], Y[b], (X[b] + X[e]) / 2, (Y[b] + Y[e]) / 2); g.stroke();
      }
      for (i = 0; i < n; i++) { D[act[i]] *= 0.967; U[act[i]] *= 0.962; }
      if (stir || live) requestAnimationFrame(frame); else busy = false;
    }
    function wake() { if (!busy && N) { busy = true; last = performance.now(); requestAnimationFrame(frame); } }
    window.addEventListener("scroll", wake, { passive: true });
    if (!calm) window.addEventListener("pointermove", function (ev) {
      if (ev.pointerType !== "mouse" || ev.buttons || !N) return; px = ev.clientX; py = ev.clientY + window.scrollY * pace(); moved = performance.now(); over = !!(ev.target.closest && ev.target.closest(".stage, .model, .note, #schema"));
      var x = Math.round(px / S) + 1, y = Math.round(py / S) + 1, best = -1; for (var j = -1; j <= 1; j++) for (var i = -1; i <= 1; i++) { var q = (y + j) * W + x + i; if (x + i >= 0 && x + i < W && y + j >= 0 && y + j < H && (best < 0 || acc[q] > acc[best])) best = q; }
      src = best; wake();
    }, { passive: true });
    var timer = 0; function later() { clearTimeout(timer); timer = setTimeout(function () { if (wide !== innerWidth || Math.abs(reach() - tall) > 60 || c.height !== Math.round(innerHeight * r)) { var f = front; build(); front = f; } }, N ? 250 : 30); }
    window.addEventListener("resize", later); if (window.ResizeObserver) new ResizeObserver(later).observe(document.body); later();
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
