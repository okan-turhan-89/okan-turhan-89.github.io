/*
  Catchment delineation on a small synthetic terrain.
  Steps: fill sinks (priority flood), D8 flow direction, flow accumulation, upstream search from the outlet.
  No libraries. The height grid is in terrain-data.js.
*/
(function () {
  "use strict";
  var canvas = document.getElementById("terrain");
  var out = document.getElementById("terrain-result");
  if (!canvas || !canvas.getContext) return;

  var W = 330, H = 220, N = W * H, CELL = 30;            // grid size and cell size in meters
  var DX = [1, 1, 0, -1, -1, -1, 0, 1], DY = [0, 1, 1, 1, 0, -1, -1, -1];
  var DIST = DX.map(function (dx, i) { return Math.hypot(dx, DY[i]); });

  // 1. Terrain: decode the height grid from terrain-data.js
  if (!window.TERRAIN) return;
  var raw = atob(window.TERRAIN), dem = new Float32Array(N);
  for (var y = 0; y < H; y++) {
    var h = raw.charCodeAt(2 * y) + 256 * raw.charCodeAt(2 * y + 1);
    dem[y * W] = h / 4;
    for (var x = 1; x < W; x++) {
      var b = raw.charCodeAt(2 * H + y * (W - 1) + x - 1);
      h += b > 127 ? b - 256 : b;
      dem[y * W + x] = h / 4;
    }
  }
  // Simple value noise, only used for the irregular edge of the map sheet
  function hash(x, y) {
    var h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + 1274126177;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function smooth(t) { return t * t * (3 - 2 * t); }
  function noise(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y), u = smooth(x - xi), v = smooth(y - yi);
    var a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }

  // 2. Fill sinks with a priority flood, starting at the edge of the grid
  var fill = new Float32Array(N), seen = new Uint8Array(N), heap = [];
  function less(a, b) { return fill[a] < fill[b]; }
  function push(c) {
    var i = heap.push(c) - 1;
    while (i > 0) { var p = (i - 1) >> 1; if (!less(heap[i], heap[p])) break; var t = heap[i]; heap[i] = heap[p]; heap[p] = t; i = p; }
  }
  function pop() {
    var top = heap[0], last = heap.pop(), i = 0;
    if (heap.length) {
      heap[0] = last;
      for (;;) {
        var l = 2 * i + 1, r = l + 1, m = i;
        if (l < heap.length && less(heap[l], heap[m])) m = l;
        if (r < heap.length && less(heap[r], heap[m])) m = r;
        if (m === i) break;
        var t = heap[i]; heap[i] = heap[m]; heap[m] = t; i = m;
      }
    }
    return top;
  }
  var order = new Int32Array(N), k = 0, c, nx, ny, q, d;
  for (c = 0; c < N; c++) {
    var cx = c % W, cy = (c / W) | 0;
    if (cx === 0 || cy === 0 || cx === W - 1 || cy === H - 1) { fill[c] = dem[c]; seen[c] = 1; push(c); }
  }
  while (heap.length) {
    c = pop(); order[k++] = c;
    for (d = 0; d < 8; d++) {
      nx = c % W + DX[d]; ny = ((c / W) | 0) + DY[d];
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      q = ny * W + nx;
      if (seen[q]) continue;
      seen[q] = 1; fill[q] = Math.max(dem[q], fill[c] + 0.01); push(q);
    }
  }

  // 3. D8: each cell drains to its steepest lower neighbor. 4. Accumulate from high to low.
  var down = new Int32Array(N).fill(-1), acc = new Float32Array(N).fill(1);
  for (c = 0; c < N; c++) {
    var best = 0;
    for (d = 0; d < 8; d++) {
      nx = c % W + DX[d]; ny = ((c / W) | 0) + DY[d];
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      q = ny * W + nx;
      var s = (fill[c] - fill[q]) / DIST[d];
      if (s > best) { best = s; down[c] = q; }
    }
  }
  for (k = N - 1; k >= 0; k--) { c = order[k]; if (down[c] >= 0) acc[down[c]] += acc[c]; }

  // Map sheet: hill shading, height tint and a soft irregular edge
  function edge(x, y) {
    var m = Math.min(x, y, W - 1 - x, H - 1 - y) - 13 * noise(x / 17, y / 17);
    return Math.max(0, Math.min(1, m / 7));
  }
  var lo = Infinity, hi = -Infinity;
  for (c = 0; c < N; c++) { lo = Math.min(lo, dem[c]); hi = Math.max(hi, dem[c]); }
  var sheet = document.createElement("canvas"); sheet.width = W; sheet.height = H;
  (function () {
    var g = sheet.getContext("2d"), im = g.createImageData(W, H);
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      var i = y * W + x, l = dem[i - (x > 0 ? 1 : 0)], r = dem[i + (x < W - 1 ? 1 : 0)];
      var u = dem[i - (y > 0 ? W : 0)], b = dem[i + (y < H - 1 ? W : 0)];
      var gx = (r - l) / 24, gy = (b - u) / 24, len = Math.hypot(gx, gy, 1);
      var sh = Math.max(0, (gx * 0.55 + gy * 0.6 + 0.62) / len);
      var t = (dem[i] - lo) / (hi - lo), v = 0.66 + 0.5 * sh;
      im.data[4 * i] = Math.min(255, (205 + 42 * t) * v);
      im.data[4 * i + 1] = Math.min(255, (224 + 16 * t) * v);
      im.data[4 * i + 2] = Math.min(255, (200 + 24 * t) * v);
      im.data[4 * i + 3] = 255 * edge(x, y);
    }
    g.putImageData(im, 0, 0);
  })();

  // Contour lines every 40 m (marching squares)
  var contours = [];
  (function () {
    for (var level = Math.ceil(lo / 40) * 40; level < hi; level += 40) {
      var p = new Path2D();
      for (var y = 0; y < H - 1; y++) for (var x = 0; x < W - 1; x++) {
        if (edge(x, y) < 0.9) continue;
        var i = y * W + x, a = dem[i], b = dem[i + 1], e = dem[i + W + 1], f = dem[i + W], pts = [];
        if ((a < level) !== (b < level)) pts.push([x + (level - a) / (b - a), y]);
        if ((b < level) !== (e < level)) pts.push([x + 1, y + (level - b) / (e - b)]);
        if ((f < level) !== (e < level)) pts.push([x + (level - f) / (e - f), y + 1]);
        if ((a < level) !== (f < level)) pts.push([x, y + (level - a) / (f - a)]);
        for (var j = 0; j + 1 < pts.length; j += 2) { p.moveTo(pts[j][0] + 0.5, pts[j][1] + 0.5); p.lineTo(pts[j + 1][0] + 0.5, pts[j + 1][1] + 0.5); }
      }
      contours.push({ path: p, bold: level % 200 === 0 });
    }
  })();

  var ctx = canvas.getContext("2d"), scale = 1, base = document.createElement("canvas");
  function drawBase() {
    var w = canvas.clientWidth || 600, r = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = base.width = Math.round(w * r);
    canvas.height = base.height = Math.round(w * r * H / W);
    scale = canvas.width / W;
    var g = base.getContext("2d");
    g.imageSmoothingQuality = "high";
    g.drawImage(sheet, 0, 0, base.width, base.height);
    g.scale(scale, scale);
    contours.forEach(function (l) { g.strokeStyle = "rgba(160,100,50," + (l.bold ? 0.6 : 0.3) + ")"; g.lineWidth = l.bold ? 0.5 : 0.32; g.stroke(l.path); });
    g.strokeStyle = "#2a78b5"; g.lineCap = "round";
    for (var c = 0; c < N; c++) {
      var n = down[c];
      if (n < 0 || acc[c] < STREAM || edge(c % W, (c / W) | 0) < 0.5) continue;
      g.lineWidth = Math.min(2.4, 0.12 * Math.pow(acc[c], 0.31));
      g.beginPath(); g.moveTo(c % W + 0.5, ((c / W) | 0) + 0.5); g.lineTo(n % W + 0.5, ((n / W) | 0) + 0.5); g.stroke();
    }
  }

  // 5. Catchment of an outlet: every cell whose flow path passes through it
  var outlet = -1, cells = [], steps = null, frame = 0;
  var STREAM = 260;                                       // cells needed to count as a stream
  function snap(c, radius) {                              // move to the nearest stream, if there is one close by
    var x = c % W, y = (c / W) | 0, best = c, near = Infinity;
    for (var j = -radius; j <= radius; j++) for (var i = -radius; i <= radius; i++) {
      var nx = x + i, ny = y + j, dist = Math.hypot(i, j);
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || dist > radius || dist >= near) continue;
      if (acc[ny * W + nx] >= STREAM) { best = ny * W + nx; near = dist; }
    }
    return best;
  }
  function delineate(c) {
    outlet = c; cells = [c]; steps = new Int32Array(N).fill(-1); steps[c] = 0;
    for (var i = 0; i < cells.length; i++) {
      var a = cells[i], x = a % W, y = (a / W) | 0;
      for (var d = 0; d < 8; d++) {
        var nx = x + DX[d], ny = y + DY[d];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        var q = ny * W + nx;
        if (steps[q] < 0 && down[q] === a) { steps[q] = steps[a] + 1; cells.push(q); }
      }
    }
  }
  function paint(limit) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(base, 0, 0);
    if (outlet < 0) return;
    ctx.scale(scale, scale);
    var area = new Path2D(), line = new Path2D();
    function inside(x, y) { var s = x < 0 || y < 0 || x >= W || y >= H ? -1 : steps[y * W + x]; return s >= 0 && s <= limit; }
    for (var i = 0; i < cells.length && steps[cells[i]] <= limit; i++) {
      var x = cells[i] % W, y = (cells[i] / W) | 0;
      area.rect(x, y, 1, 1);
      if (!inside(x - 1, y)) { line.moveTo(x, y); line.lineTo(x, y + 1); }
      if (!inside(x + 1, y)) { line.moveTo(x + 1, y); line.lineTo(x + 1, y + 1); }
      if (!inside(x, y - 1)) { line.moveTo(x, y); line.lineTo(x + 1, y); }
      if (!inside(x, y + 1)) { line.moveTo(x, y + 1); line.lineTo(x + 1, y + 1); }
    }
    ctx.fillStyle = "rgba(42,120,181,0.26)"; ctx.fill(area);
    ctx.strokeStyle = "#1f3864"; ctx.lineWidth = 0.95; ctx.lineCap = "square"; ctx.stroke(line);
    var ox = outlet % W + 0.5, oy = ((outlet / W) | 0) + 0.5;
    ctx.beginPath(); ctx.arc(ox, oy, 3.4, 0, 2 * Math.PI); ctx.fillStyle = "#ffffff"; ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = "#1f3864"; ctx.stroke();
  }
  function report() {
    var n = cells.length;
    out.textContent = "Catchment area " + (n * CELL * CELL / 1e6).toFixed(2) + " km² (" + n.toLocaleString("en-US") + " cells of 30 m)";
  }
  function show(c) {
    delineate(c); report(); cancelAnimationFrame(frame);
    var far = steps[cells[cells.length - 1]];
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { paint(far); return; }
    var start = performance.now();
    (function tick(now) {
      var t = Math.min(1, Math.max(0, (now - start) / 900));
      paint(Math.round(far * t * (2 - t)));
      if (t < 1) frame = requestAnimationFrame(tick);
    })(start);
  }
  canvas.addEventListener("click", function (e) {
    var r = canvas.getBoundingClientRect();
    var x = Math.max(0, Math.min(W - 1, Math.floor((e.clientX - r.left) / r.width * W)));
    var y = Math.max(0, Math.min(H - 1, Math.floor((e.clientY - r.top) / r.height * H)));
    show(snap(y * W + x, 18));
  });
  canvas.addEventListener("keydown", function (e) {
    var move = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key];
    if (!move) return;
    e.preventDefault();
    var x = Math.max(0, Math.min(W - 1, outlet % W + move[0])), y = Math.max(0, Math.min(H - 1, ((outlet / W) | 0) + move[1]));
    show(snap(y * W + x, 6));
  });
  var width = 0;
  window.addEventListener("resize", function () {
    if (canvas.clientWidth === width) return;
    width = canvas.clientWidth; drawBase(); if (steps) paint(N);
  });

  // First view: the largest catchment that lies completely inside the sheet
  width = canvas.clientWidth; drawBase();
  var open = new Uint8Array(N), first = -1;
  for (k = N - 1; k >= 0; k--) {
    c = order[k];
    if (edge(c % W, (c / W) | 0) < 0.6) open[c] = 1;
    if (open[c]) { if (down[c] >= 0) open[down[c]] = 1; }
    else if (first < 0 || acc[c] > acc[first]) first = c;
  }
  show(first);
})();
