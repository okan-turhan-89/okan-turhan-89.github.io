/*
  The ground behind the page: an invented landscape with contour lines, rock units and rivers, no libraries.
  Nothing of it shows until the mouse moves over the page. Then the map appears around the pointer, and its rivers run there.
  1. relief and drainage  2. rock units and river plains  3. map tiles, drawn when the pointer comes near  4. the spot that follows the pointer
*/
(function () {
  "use strict";
  if (!window.matchMedia("(any-hover: hover) and (any-pointer: fine)").matches) return;
  var root = document.documentElement, calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var c = document.createElement("canvas"), g = c.getContext("2d"), shade = document.createElement("canvas"), sg = shade.getContext("2d");
  c.className = "ground"; c.setAttribute("aria-hidden", "true"); document.body.insertBefore(c, document.body.firstChild);
  var ROCK = [[196, 160, 154], [222, 156, 108], [150, 124, 140], [178, 198, 212], [146, 168, 136], [232, 200, 124]];   // granite, sandstone, mudstone, limestone, marl, sandstone: the colors of the terrain model
  var SHARE = [0.17, 0.33, 0.47, 0.68, 0.84, 9], PLAIN = [236, 232, 196], SEA = [186, 214, 232], STEP = 20;
  var G, W, H, N, wide, tall, r, Z, S, P, F, lines = [], tiles = {}, ready = false, T = 256;

  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function hash(x, y) { var h = Math.imul(x + 11, 374761393) + Math.imul(y + 7, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function noise(x, y) { var i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); var a = hash(i, j), b = hash(i + 1, j), e = hash(i, j + 1), f = hash(i + 1, j + 1); return a + (b - a) * u + (e - a) * v + (a - b - e + f) * u * v; }
  function soft(f, times) {                               // light smoothing of a grid
    for (var t = 0; t < times; t++) { var o = new Float32Array(f); for (var y = 1; y < H - 1; y++) for (var x = 1; x < W - 1; x++) { var q = y * W + x; f[q] = (4 * o[q] + 2 * (o[q - 1] + o[q + 1] + o[q - W] + o[q + W]) + o[q - W - 1] + o[q - W + 1] + o[q + W - 1] + o[q + W + 1]) / 16; } }
  }

  /* ---------- 1. Relief and drainage ---------- */

  var rough, down, order, acc;
  function relief() {
    wide = innerWidth; tall = innerHeight * 4.6; r = Math.min(1.5, window.devicePixelRatio || 1); G = Math.max(8, Math.sqrt(wide * tall / 100000)); W = Math.ceil(wide / G) + 5; H = Math.ceil(tall / G) + 5; N = W * H;
    rough = new Float32Array(N); var y, x, k = G / 8;
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      var u = x * k, v = y * k, mid = W * (0.5 + 0.3 * Math.sin(v / 62 + 0.6)), wall = Math.min(1, Math.abs(x - mid) / (W * 0.55));
      var h = 330 * noise(u / 40, v / 40) + 150 * noise(u / 17 + 40, v / 17) + 55 * noise(u / 7.5 + 9, v / 7.5 + 70) + 18 * noise(u / 3, v / 3 + 30) + 300 * wall + 1.05 * (H - y) * k;
      var coast = (y - H * 0.93 - 9 * noise(u / 14, 3)) * k; rough[y * W + x] = coast > 0 ? -22 * coast - 12 : 8 - 5 * Math.max(-12, coast) + h * clamp(-coast / 55) + 90 * noise(u / 9, v / 9 + 20) * clamp(-coast / 12);
    }
  }
  function drain() {                                      // priority flood from the sea: every cell drains to the lowest way out
    var heap = [], seen = new Uint8Array(N), top = new Float32Array(N), i, n = 0; down = new Int32Array(N).fill(-1); acc = new Float32Array(N).fill(1); order = new Int32Array(N);
    function push(a) { var i = heap.push(a) - 1; while (i > 0) { var p = (i - 1) >> 1; if (top[heap[i]] >= top[heap[p]]) break; var t = heap[i]; heap[i] = heap[p]; heap[p] = t; i = p; } }
    function pop() { var a = heap[0], l = heap.pop(), i = 0; if (heap.length) { heap[0] = l; for (;;) { var m = i, b = 2 * i + 1; if (b < heap.length && top[heap[b]] < top[heap[m]]) m = b; if (b + 1 < heap.length && top[heap[b + 1]] < top[heap[m]]) m = b + 1; if (m === i) break; var t = heap[i]; heap[i] = heap[m]; heap[m] = t; i = m; } } return a; }
    for (i = 0; i < N; i++) if (rough[i] < 0) { seen[i] = 1; top[i] = rough[i]; push(i); }
    while (heap.length) { var a = pop(); order[n++] = a; var ax = a % W, ay = (a / W) | 0; for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) { var nx = ax + dx, ny = ay + dy, q = ny * W + nx; if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen[q]) continue; seen[q] = 1; down[q] = a; top[q] = Math.max(rough[q] + (dx && dy ? 1.5 : 0) + 3 * hash(nx, ny), top[a]); push(q); } }
    for (i = n - 1; i >= 0; i--) if (down[order[i]] >= 0) acc[down[order[i]]] += acc[order[i]];
    Z = new Float32Array(N); for (i = 0; i < n; i++) { var q2 = order[i], d = down[q2]; Z[q2] = rough[q2] < 0 ? rough[q2] : Math.max(d >= 0 ? Math.max(0, Z[d]) + 0.25 : 0, rough[q2] - 15 * Math.log(acc[q2])); }
    soft(Z, 2);
  }

  /* ---------- 2. Rock units and river plains ---------- */

  function rocks() {
    S = new Float32Array(N); F = new Float32Array(N); P = new Float32Array(N).fill(-99); var i, x, y, k = G / 8, MIN = 22;
    for (i = 0; i < N; i++) {                             // folded and tilted layers, cut by one fault
      x = (i % W) * k; y = ((i / W) | 0) * k; F[i] = x + 0.22 * y + 14 * noise(y / 30, 5) - 100; S[i] = 2.1 * noise(x / 75 + 3, y / 75 + 8) + 0.004 * y + Z[i] / 620;
      if (acc[i] > MIN * 4 && Z[i] > 0) P[i] = Math.min(5.5, 0.62 * Math.log(acc[i] / (MIN * 4)));   // half width of the plain in cells
    }
    for (i = W + 1; i < N; i++) P[i] = Math.max(P[i], P[i - 1] - 1, P[i - W] - 1, P[i - W - 1] - 1.4, P[i - W + 1] - 1.4);
    for (i = N - W - 2; i >= 0; i--) P[i] = Math.max(P[i], P[i + 1] - 1, P[i + W] - 1, P[i + W + 1] - 1.4, P[i + W - 1] - 1.4);
    soft(P, 2);
    // Rivers as smooth lines, the large ones first, so that side streams end exactly on them
    var px = new Float32Array(N), py = new Float32Array(N), done = new Uint8Array(N), main = new Int32Array(N).fill(-1); lines = [];
    for (i = N - 1; i >= 0; i--) { var a = order[i], b = down[a]; if (b >= 0 && (main[b] < 0 || acc[a] > acc[main[b]])) main[b] = a; }
    for (i = 0; i < N; i++) {
      var q = order[i]; if (done[q] || acc[q] < MIN || Z[q] < -12) continue;
      var path = [], e = q; while (e >= 0 && acc[e] >= MIN) { path.push(e); done[e] = 1; e = main[e]; } if (path.length < 5) continue;
      var pts = path.map(function (m) { return [(m % W - 2 + (hash(m, 1) - 0.5) * 0.7) * G, (((m / W) | 0) - 2 + (hash(m, 2) - 0.5) * 0.7) * G]; }), to = down[q]; if (to >= 0 && done[to] && px[to]) pts[0] = [px[to], py[to]];
      for (var t = 0; t < 3; t++) pts = pts.map(function (p, j) { var a = pts[j - 1], b = pts[j + 1]; return a && b ? [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4] : p; });
      var box = [1e9, 1e9, -1e9, -1e9]; pts.forEach(function (p, j) { px[path[j]] = p[0]; py[path[j]] = p[1]; box = [Math.min(box[0], p[0]), Math.min(box[1], p[1]), Math.max(box[2], p[0]), Math.max(box[3], p[1])]; });
      for (var j0 = 0; j0 < pts.length - 1; j0 += 10) { var seg = pts.slice(j0, j0 + 12).reverse(); lines.push({ p: seg, w: Math.min(11, 0.62 * Math.pow(acc[path[Math.min(path.length - 1, j0 + 5)]], 0.36)), at: (pts.length - j0) * G }); }
    }
    lines.forEach(function (l) { var xs = l.p.map(function (p) { return p[0]; }), ys = l.p.map(function (p) { return p[1]; }); l.b = [Math.min.apply(0, xs) - 12, Math.min.apply(0, ys) - 12, Math.max.apply(0, xs) + 12, Math.max.apply(0, ys) + 12]; });
    rough = down = order = null; tiles = {}; ready = true;
  }
  function trace(x, l, all) { var p = l.p, n = all ? p.length : Math.min(p.length, 11), i; x.moveTo(p[0][0], p[0][1]); for (i = 1; i < p.length - 1; i++) x.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2); x.lineTo(p[p.length - 1][0], p[p.length - 1][1]); }

  /* ---------- 3. Map tiles ---------- */

  function sign(u, x, y) {                                // the usual map patterns
    var a = x & 15, b = y & 15;
    if (u === 3) return (y % 9 === 0 || (x + ((y / 9 | 0) & 1) * 9) % 18 === 0) ? 1 : 0;                       // limestone: bricks
    if (u === 1 || u === 5) return ((a === 3 && b === 3) || (a === 11 && b === 11) || (a === 4 && b === 3) || (a === 12 && b === 11)) ? 1.5 : 0;   // sandstone: dots
    if (u === 4) return (b === 4 && a < 7) || (b === 12 && a > 7 && a < 15) ? 1 : 0;                           // marl: dashes
    if (u === 2) return y % 6 === 0 ? 0.8 : 0;                                                                // mudstone: lines
    return (b === 5 && a > 2 && a < 8) || (a === 5 && b > 2 && b < 8) || (b === 13 && a > 10) || (a === 13 && b > 10) ? 1 : 0;   // granite: crosses
  }
  function tile(tx, ty) {
    var n = Math.round(T * r), e = document.createElement("canvas"), x = e.getContext("2d"), img, d, i, j, q, o = 0; e.width = e.height = n; img = x.createImageData(n, n); d = img.data;
    var rz = new Float32Array(W), rs = new Float32Array(W), rp = new Float32Array(W), ry = new Float32Array(W), rt = new Float32Array(W), rf = new Float32Array(W), s = 1 / (r * G);
    for (j = 0; j < n; j++) {
      var fy = (ty * T + (j + 0.5) / r) / G + 2, cy = Math.round(fy), v = fy - cy; cy = Math.max(1, Math.min(H - 2, cy)); var a0 = 0.5 * (0.5 - v) * (0.5 - v), a2 = 0.5 * (0.5 + v) * (0.5 + v), a1 = 1 - a0 - a2, m = cy * W, i0 = Math.max(0, Math.floor(tx * T / G)), i1 = Math.min(W, Math.ceil((tx + 1) * T / G) + 5);
      for (i = i0; i < i1; i++) { q = m + i; rz[i] = a0 * Z[q - W] + a1 * Z[q] + a2 * Z[q + W]; ry[i] = (v - 0.5) * Z[q - W] - 2 * v * Z[q] + (v + 0.5) * Z[q + W]; rs[i] = a0 * S[q - W] + a1 * S[q] + a2 * S[q + W]; rt[i] = (v - 0.5) * S[q - W] - 2 * v * S[q] + (v + 0.5) * S[q + W]; rf[i] = a0 * F[q - W] + a1 * F[q] + a2 * F[q + W]; rp[i] = a0 * P[q - W] + a1 * P[q] + a2 * P[q + W]; }
      for (i = 0; i < n; i++, o += 4) {
        var fx = (tx * T + (i + 0.5) / r) / G + 2, cx = Math.round(fx), u = fx - cx; cx = Math.max(1, Math.min(W - 2, cx)); var b0 = 0.5 * (0.5 - u) * (0.5 - u), b2 = 0.5 * (0.5 + u) * (0.5 + u), b1 = 1 - b0 - b2;
        var h = b0 * rz[cx - 1] + b1 * rz[cx] + b2 * rz[cx + 1], gx = (u - 0.5) * rz[cx - 1] - 2 * u * rz[cx] + (u + 0.5) * rz[cx + 1], gy = b0 * ry[cx - 1] + b1 * ry[cx] + b2 * ry[cx + 1], st = b0 * rs[cx - 1] + b1 * rs[cx] + b2 * rs[cx + 1], pl = b0 * rp[cx - 1] + b1 * rp[cx] + b2 * rp[cx + 1];
        var slope = Math.sqrt(gx * gx + gy * gy) * s, col, ink = 0, k = 0, R, Gr, B;
        if (h < 0) { col = SEA; k = 0.04 * Math.min(6, Math.floor(-h / 25)); R = col[0] * (1 - k); Gr = col[1] * (1 - k * 0.8); B = col[2] * (1 - k * 0.5); }
        else {
          var sx1 = (u - 0.5) * rs[cx - 1] - 2 * u * rs[cx] + (u + 0.5) * rs[cx + 1], sy1 = b0 * rt[cx - 1] + b1 * rt[cx] + b2 * rt[cx + 1], wide1 = Math.max(1e-5, Math.sqrt(sx1 * sx1 + sy1 * sy1) * s);
          var fa = b0 * rf[cx - 1] + b1 * rf[cx] + b2 * rf[cx + 1], fm = ((fa % 130) + 130) % 130, broken = Math.abs(Math.floor(fa / 130)) & 1, near = Math.min(fm, 130 - fm) / (s * G / 8);   // pixels to the fault
          if (broken) st += 0.42; st = st % 2; if (st > 1) st = 2 - st; while (st > SHARE[k]) k++; col = ROCK[k]; ink = sign(k, Math.floor(tx * T + i / r) + 4096, Math.floor(ty * T + j / r));
          var mix = k < 5 ? clamp(0.5 - (SHARE[k] - st) / wide1) : 0, o2 = k < 5 ? ROCK[k + 1] : col; if (k && !mix) { mix = clamp(0.5 - (st - SHARE[k - 1]) / wide1); o2 = ROCK[k - 1]; }   // smooth edges between two units
          R = col[0] + (o2[0] - col[0]) * mix; Gr = col[1] + (o2[1] - col[1]) * mix; B = col[2] + (o2[2] - col[2]) * mix;
          var fl = clamp(1.1 * r + 0.5 - near) * 0.75, pw = clamp(0.5 + pl / s); R += (70 - R) * fl; Gr += (60 - Gr) * fl; B += (70 - B) * fl; R += (PLAIN[0] - R) * pw; Gr += (PLAIN[1] - Gr) * pw; B += (PLAIN[2] - B) * pw; ink *= 1 - pw;
          var light = 1 + Math.max(-0.2, Math.min(0.16, (gx + gy) / G * 0.055)) - 0.15 * ink; R *= light; Gr *= light; B *= light;
          var f = h / STEP, off = Math.abs(f - Math.round(f)) * STEP / Math.max(slope, 0.02), thick = Math.round(f) % 5 === 0 ? 0.95 * r : 0.5 * r, line = clamp(thick + 0.5 - off) * (slope > 0.12 ? 1 : slope / 0.12) * (Math.round(f) % 5 === 0 ? 0.62 : 0.42);   // contour lines
          if (h < 3) line = Math.max(line, 0.5); R += (112 - R) * line; Gr += (78 - Gr) * line; B += (52 - B) * line;
        }
        d[o] = R; d[o + 1] = Gr; d[o + 2] = B; d[o + 3] = 255;
      }
    }
    x.putImageData(img, 0, 0); x.setTransform(r, 0, 0, r, -tx * T * r, -ty * T * r); x.lineCap = x.lineJoin = "round"; x.strokeStyle = "rgb(58,128,184)";
    lines.forEach(function (l) { if (l.b[0] < (tx + 1) * T && l.b[2] > tx * T && l.b[1] < (ty + 1) * T && l.b[3] > ty * T) { x.lineWidth = l.w; x.beginPath(); trace(x, l, true); x.stroke(); } });
    return e;
  }

  /* ---------- 4. The spot that follows the pointer ---------- */

  var C = 12, mw = 0, mh = 0, mask, img, px = -1, py = -1, sx = -1, sy = -1, inside = false, power = 0, busy = false, last = 0, RAD = 190;
  function fit() { c.width = Math.round(innerWidth * r); c.height = Math.round(innerHeight * r); mw = Math.ceil(innerWidth / C) + 1; mh = Math.ceil(innerHeight / C) + 1; mask = new Float32Array(mw * mh); shade.width = mw; shade.height = mh; img = sg.createImageData(mw, mh); RAD = Math.max(170, Math.min(270, innerWidth * 0.15)); }
  function frame(ms) {
    var dt = Math.min(0.05, (ms - last) / 1000 || 0.016), room = Math.max(1, root.scrollHeight - innerHeight), off = clamp(window.scrollY / room) * (tall - innerHeight), x, y, i, live = false; last = ms;
    power += ((inside ? 1 : 0) - power) * (calm ? 1 : 1 - Math.exp(-dt * (inside ? 7 : 4))); if (sx < 0) { sx = px; sy = py; } var k = calm ? 1 : 1 - Math.exp(-dt * 13); sx += (px - sx) * k; sy += (py - sy) * k;
    var keep = calm ? 0 : Math.exp(-dt * 1.5), drop = calm ? 1 : dt * 0.1, box = [mw, mh, -1, -1], d = img.data, grow = RAD * (0.6 + 0.4 * power);
    for (y = 0, i = 0; y < mh; y++) for (x = 0; x < mw; x++, i++) {
      var dx = x * C - sx, dy = y * C - sy, e = 0, m = mask[i]; if (power > 0.01 && Math.abs(dx) < RAD * 1.3 && Math.abs(dy) < RAD * 1.3) { e = clamp((1.16 - Math.sqrt(dx * dx + dy * dy) / grow + 0.16 * (noise(x / 5.3, (y * C + off) / C / 5.3) - 0.5)) / 0.78); e = e * e * e * (e * (6 * e - 15) + 10) * power; }
      m = Math.max(e, m * keep - drop); if (m < 0.004) m = 0; mask[i] = m; d[i * 4 + 3] = m * 255; if (m) { live = true; if (x < box[0]) box[0] = x; if (x > box[2]) box[2] = x; if (y < box[1]) box[1] = y; if (y > box[3]) box[3] = y; }
    }
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "source-over"; g.clearRect(0, 0, c.width, c.height);
    if (live) {
      var X0 = (box[0] - 1) * C, X1 = (box[2] + 1) * C, Y0 = (box[1] - 1) * C + off, Y1 = (box[3] + 1) * C + off, made = 0, tx, ty; g.setTransform(r, 0, 0, r, 0, Math.round(-off * r));
      for (ty = Math.max(0, Math.floor(Y0 / T)); ty <= Math.floor(Y1 / T) && ty * T < tall; ty++) for (tx = Math.max(0, Math.floor(X0 / T)); tx <= Math.floor(X1 / T) && tx * T < wide; tx++) { var key = tx + "," + ty, p = tiles[key]; if (!p && made < 2) { p = tiles[key] = tile(tx, ty); p.t0 = ms; made++; } if (p) { g.globalAlpha = calm ? 1 : clamp((ms - p.t0) / 180 + 0.1); g.drawImage(p, tx * T, ty * T, T, T); } }
      g.globalAlpha = 1; g.lineCap = "round"; g.strokeStyle = "rgba(255,255,255,0.8)";
      if (!calm) lines.forEach(function (l) { if (l.w > 1.6 && l.b[0] < X1 && l.b[2] > X0 && l.b[1] < Y1 && l.b[3] > Y0) { g.lineWidth = l.w * 0.34; g.setLineDash([6 + l.w, 22 + l.w * 2]); g.lineDashOffset = -((ms / 1000 * (26 + l.w * 3)) % ((28 + l.w * 3) * 400)); g.beginPath(); trace(g, l, false); g.stroke(); } });   // water on its way
      g.setLineDash([]); sg.putImageData(img, 0, 0); g.setTransform(r, 0, 0, r, 0, 0); g.globalCompositeOperation = "destination-in"; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high"; g.drawImage(shade, -C / 2, -C / 2, mw * C, mh * C);
      if (made) live = true;
    }
    if (live && (!calm || made || Math.abs(power - (inside ? 1 : 0)) > 0.01)) requestAnimationFrame(frame); else if (inside && !calm) requestAnimationFrame(frame); else busy = false;
  }
  function wake() { if (!busy && ready) { busy = true; last = performance.now(); requestAnimationFrame(frame); } }
  function build() { ready = false; relief(); setTimeout(function () { drain(); setTimeout(function () { rocks(); fit(); if (inside) wake(); }, 0); }, 0); }
  window.addEventListener("pointermove", function (ev) {
    if (ev.pointerType !== "mouse") return; px = ev.clientX; py = ev.clientY; var on = !(ev.target.closest && ev.target.closest(".stage, .model, dialog")); if (on && !inside && power < 0.05) { sx = px; sy = py; } inside = on; wake();
  }, { passive: true });
  root.addEventListener("pointerleave", function () { inside = false; }); window.addEventListener("blur", function () { inside = false; }); window.addEventListener("scroll", function () { if (calm) wake(); }, { passive: true });
  var timer = 0; window.addEventListener("resize", function () { clearTimeout(timer); timer = setTimeout(build, 300); });
  function start() { (window.requestIdleCallback || function (f) { setTimeout(f, 200); })(build, { timeout: 1500 }); } if (document.readyState === "complete") start(); else window.addEventListener("load", start);
})();
