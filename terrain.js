/*
  Interactive terrain figures. No libraries. The height grid is in terrain-data.js.

  Engine:   fill sinks (priority flood), D8 flow direction, flow accumulation, upstream search
  Figures:  #terrain  outline the catchment of an outlet
            #sources  place nitrogen sources and follow the load downstream
*/
(function () {
  "use strict";
  if (!window.TERRAIN || !document.createElement("canvas").getContext) return;

  /* ---------- Engine ---------- */

  var W = 330, H = 220, N = W * H, CELL = 30;            // grid size, cell size in meters
  var HA = CELL * CELL / 1e4, KM2 = CELL * CELL / 1e6;
  var STREAM = 260;                                       // cells needed to count as a stream
  var DX = [1, 1, 0, -1, -1, -1, 0, 1], DY = [0, 1, 1, 1, 0, -1, -1, -1];
  var DIST = DX.map(function (dx, i) { return Math.hypot(dx, DY[i]); });
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)");

  function decode() {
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
    return dem;
  }

  // Fill sinks, find the steepest lower neighbor of every cell and count the cells upstream
  function analyze(dem, w, h) {
    var n = w * h, fill = new Float32Array(n), seen = new Uint8Array(n), heap = [];
    var order = new Int32Array(n), down = new Int32Array(n).fill(-1), acc = new Float32Array(n).fill(1);
    var c, d, q, nx, ny, k = 0;
    function push(c) {
      var i = heap.push(c) - 1;
      while (i > 0) { var p = (i - 1) >> 1; if (fill[heap[i]] >= fill[heap[p]]) break; var t = heap[i]; heap[i] = heap[p]; heap[p] = t; i = p; }
    }
    function pop() {
      var top = heap[0], last = heap.pop(), i = 0;
      if (heap.length) {
        heap[0] = last;
        for (;;) {
          var l = 2 * i + 1, r = l + 1, m = i;
          if (l < heap.length && fill[heap[l]] < fill[heap[m]]) m = l;
          if (r < heap.length && fill[heap[r]] < fill[heap[m]]) m = r;
          if (m === i) break;
          var t = heap[i]; heap[i] = heap[m]; heap[m] = t; i = m;
        }
      }
      return top;
    }
    for (c = 0; c < n; c++) {
      var cx = c % w, cy = (c / w) | 0;
      if (cx === 0 || cy === 0 || cx === w - 1 || cy === h - 1) { fill[c] = dem[c]; seen[c] = 1; push(c); }
    }
    while (heap.length) {
      c = pop(); order[k++] = c;
      for (d = 0; d < 8; d++) {
        nx = c % w + DX[d]; ny = ((c / w) | 0) + DY[d];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        q = ny * w + nx;
        if (seen[q]) continue;
        seen[q] = 1; fill[q] = Math.max(dem[q], fill[c] + 0.01); push(q);
      }
    }
    for (c = 0; c < n; c++) {
      var best = 0;
      for (d = 0; d < 8; d++) {
        nx = c % w + DX[d]; ny = ((c / w) | 0) + DY[d];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        q = ny * w + nx;
        var s = (fill[c] - fill[q]) / DIST[d];
        if (s > best) { best = s; down[c] = q; }
      }
    }
    for (k = n - 1; k >= 0; k--) { c = order[k]; if (down[c] >= 0) acc[down[c]] += acc[c]; }
    return { order: order, down: down, acc: acc, w: w, h: h };
  }

  // Every cell whose flow path passes through the outlet, with the number of steps to it
  function upstream(flow, outlet) {
    var w = flow.w, h = flow.h, cells = [outlet], steps = new Int32Array(w * h).fill(-1);
    steps[outlet] = 0;
    for (var i = 0; i < cells.length; i++) {
      var a = cells[i], x = a % w, y = (a / w) | 0;
      for (var d = 0; d < 8; d++) {
        var nx = x + DX[d], ny = y + DY[d];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        var q = ny * w + nx;
        if (steps[q] < 0 && flow.down[q] === a) { steps[q] = steps[a] + 1; cells.push(q); }
      }
    }
    return { cells: cells, steps: steps };
  }

  function hash(x, y) {
    var h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + 1274126177;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function noise(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    var a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function edge(x, y) {                                   // 1 inside the map sheet, 0 outside its irregular edge
    var m = Math.min(x, y, W - 1 - x, H - 1 - y) - 13 * noise(x / 17, y / 17);
    return Math.max(0, Math.min(1, m / 7));
  }

  var dem = decode(), flow = analyze(dem, W, H), acc = flow.acc, down = flow.down, order = flow.order;

  // The largest catchment that lies completely inside the sheet
  var mainOutlet = (function () {
    var open = new Uint8Array(N), best = -1;
    for (var k = N - 1; k >= 0; k--) {
      var c = order[k];
      if (edge(c % W, (c / W) | 0) < 0.6) open[c] = 1;
      if (open[c]) { if (down[c] >= 0) open[down[c]] = 1; }
      else if (best < 0 || acc[c] > acc[best]) best = c;
    }
    return best;
  })();

  /* ---------- Map sheet: hill shading, contour lines, streams ---------- */

  var lo = Infinity, hi = -Infinity;
  for (var i0 = 0; i0 < N; i0++) { lo = Math.min(lo, dem[i0]); hi = Math.max(hi, dem[i0]); }

  var shade = document.createElement("canvas"); shade.width = W; shade.height = H;
  (function () {
    var g = shade.getContext("2d"), im = g.createImageData(W, H);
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

  // One canvas with a prepared background; draw(ctx) adds what changes. Units are grid cells.
  function Sheet(canvas, streamColor) {
    var base = document.createElement("canvas"), ctx = canvas.getContext("2d"), width = 0, self = this;
    this.scale = 1;
    this.prepare = function () {
      width = canvas.clientWidth || 600;
      var r = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = base.width = Math.round(width * r);
      canvas.height = base.height = Math.round(width * r * H / W);
      self.scale = canvas.width / W;
      var g = base.getContext("2d");
      g.imageSmoothingQuality = "high";
      g.drawImage(shade, 0, 0, base.width, base.height);
      g.scale(self.scale, self.scale);
      contours.forEach(function (l) { g.strokeStyle = "rgba(160,100,50," + (l.bold ? 0.6 : 0.3) + ")"; g.lineWidth = l.bold ? 0.5 : 0.32; g.stroke(l.path); });
      g.strokeStyle = streamColor; g.lineCap = "round";
      for (var c = 0; c < N; c++) {
        var n = down[c];
        if (n < 0 || acc[c] < STREAM || edge(c % W, (c / W) | 0) < 0.5) continue;
        g.lineWidth = Math.min(2.4, 0.12 * Math.pow(acc[c], 0.31));
        g.beginPath(); g.moveTo(c % W + 0.5, ((c / W) | 0) + 0.5); g.lineTo(n % W + 0.5, ((n / W) | 0) + 0.5); g.stroke();
      }
    };
    this.paint = function (draw) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(base, 0, 0);
      ctx.scale(self.scale, self.scale);
      draw(ctx);
    };
    this.cellAt = function (e) {
      var r = canvas.getBoundingClientRect();
      var x = Math.max(0, Math.min(W - 1, Math.floor((e.clientX - r.left) / r.width * W)));
      var y = Math.max(0, Math.min(H - 1, Math.floor((e.clientY - r.top) / r.height * H)));
      return y * W + x;
    };
    this.onResize = function (redraw) {
      window.addEventListener("resize", function () { if (canvas.clientWidth !== width) { self.prepare(); redraw(); } });
    };
    this.prepare();
  }

  // Area and outline of a set of cells, following the cell edges
  function shapes(cells, inside) {
    var area = new Path2D(), line = new Path2D();
    for (var i = 0; i < cells.length; i++) {
      var x = cells[i] % W, y = (cells[i] / W) | 0;
      area.rect(x, y, 1, 1);
      if (!inside(x - 1, y)) { line.moveTo(x, y); line.lineTo(x, y + 1); }
      if (!inside(x + 1, y)) { line.moveTo(x + 1, y); line.lineTo(x + 1, y + 1); }
      if (!inside(x, y - 1)) { line.moveTo(x, y); line.lineTo(x + 1, y); }
      if (!inside(x, y + 1)) { line.moveTo(x, y + 1); line.lineTo(x + 1, y + 1); }
    }
    return { area: area, line: line };
  }
  function outletMark(ctx, c) {
    ctx.beginPath(); ctx.arc(c % W + 0.5, ((c / W) | 0) + 0.5, 3.4, 0, 2 * Math.PI);
    ctx.fillStyle = "#ffffff"; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = "#1f3864"; ctx.stroke();
  }
  function nearestStream(c, radius) {
    var x = c % W, y = (c / W) | 0, best = c, near = Infinity;
    for (var j = -radius; j <= radius; j++) for (var i = -radius; i <= radius; i++) {
      var nx = x + i, ny = y + j, dist = Math.hypot(i, j);
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || dist > radius || dist >= near) continue;
      if (acc[ny * W + nx] >= STREAM) { best = ny * W + nx; near = dist; }
    }
    return best;
  }
  function moved(c, key) {                                // arrow keys move a point by eight cells
    var m = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[key];
    if (!m) return -1;
    return Math.max(0, Math.min(H - 1, ((c / W) | 0) + m[1])) * W + Math.max(0, Math.min(W - 1, c % W + m[0]));
  }
  function whenVisible(el, start, stop) {                 // animate only what is on screen
    if (!window.IntersectionObserver) { start(); return; }
    new IntersectionObserver(function (es) { es[es.length - 1].isIntersecting ? start() : stop(); }).observe(el);
  }

  /* ---------- Figure 1: catchment of an outlet ---------- */

  (function () {
    var canvas = document.getElementById("terrain"), out = document.getElementById("terrain-result");
    if (!canvas) return;
    var sheet = new Sheet(canvas, "#2a78b5"), outlet = -1, up = null, frame = 0;
    function paint(limit) {
      var part = [];
      for (var i = 0; i < up.cells.length && up.steps[up.cells[i]] <= limit; i++) part.push(up.cells[i]);
      var s = shapes(part, function (x, y) { var v = x < 0 || y < 0 || x >= W || y >= H ? -1 : up.steps[y * W + x]; return v >= 0 && v <= limit; });
      sheet.paint(function (ctx) {
        ctx.fillStyle = "rgba(42,120,181,0.26)"; ctx.fill(s.area);
        ctx.strokeStyle = "#1f3864"; ctx.lineWidth = 0.95; ctx.lineCap = "square"; ctx.stroke(s.line);
        outletMark(ctx, outlet);
      });
    }
    function show(c) {
      outlet = c; up = upstream(flow, c);
      var n = up.cells.length, far = up.steps[up.cells[n - 1]];
      out.textContent = "Catchment area " + (n * KM2).toFixed(2) + " km² (" + n.toLocaleString("en-US") + " cells of 30 m)";
      cancelAnimationFrame(frame);
      if (calm.matches) { paint(far); return; }
      var start = performance.now();
      (function tick(now) {
        var t = Math.min(1, Math.max(0, (now - start) / 900));
        paint(Math.round(far * t * (2 - t)));
        if (t < 1) frame = requestAnimationFrame(tick);
      })(start);
    }
    canvas.addEventListener("click", function (e) { show(nearestStream(sheet.cellAt(e), 18)); });
    canvas.addEventListener("keydown", function (e) {
      var c = moved(outlet, e.key);
      if (c >= 0) { e.preventDefault(); show(nearestStream(c, 6)); }
    });
    sheet.onResize(function () { paint(N); });
    show(mainOutlet);
  })();

  /* ---------- Figure 2: nitrogen sources and their way to the outlet ---------- */

  (function () {
    var canvas = document.getElementById("sources"), out = document.getElementById("sources-result");
    if (!canvas) return;
    var box = canvas.closest("figure"), sheet = new Sheet(canvas, "#8fb9d6"), basin = upstream(flow, mainOutlet);
    var rim = shapes(basin.cells, function (x, y) { return x >= 0 && y >= 0 && x < W && y < H && basin.steps[y * W + x] >= 0; });
    // Unit loads from the thesis: 5 g nitrogen per person and day, 9.5 kg per hectare of farmland and year
    var VILLAGE = 1000 * 5 * 365 / 1e6, FIELD = 9.5 / 1000 * HA;
    var kind = "village", list = [], load = new Float32Array(N), cursor = mainOutlet, dots = [], running = false, last = 0, focus = false;
    var STEPS = [[0.4, "#f0c02e"], [1.5, "#ee8a1d"], [4, "#d9481c"], [Infinity, "#a3122a"]];
    function tint(v) { for (var i = 0; i < STEPS.length; i++) if (v < STEPS[i][0]) return STEPS[i][1]; }

    function patch(c) {                                   // the 100 ha closest to a point, inside the basin
      var x = c % W, y = (c / W) | 0;
      return basin.cells.map(function (q) { return [Math.hypot(q % W - x, ((q / W) | 0) - y), q]; })
        .sort(function (m, n) { return m[0] - n[0]; }).slice(0, Math.round(100 / HA)).map(function (m) { return m[1]; });
    }
    function add(type, c) {
      if (basin.steps[c] < 0) { out.textContent = "This point drains to another river. Choose a place inside the outlined basin."; return; }
      var s = { type: type, at: c, cells: type === "village" ? [c] : patch(c) };
      s.load = type === "village" ? VILLAGE : s.cells.length * FIELD;
      if (type === "field") s.shape = shapes(s.cells, (function (set) { return function (x, y) { return set.has(y * W + x); }; })(new Set(s.cells)));
      list.push(s); update();
    }
    function update() {
      load.fill(0);
      list.forEach(function (s) { var each = s.load / s.cells.length; s.cells.forEach(function (c) { load[c] += each; }); });
      for (var k = N - 1; k >= 0; k--) { var c = order[k]; if (load[c] > 0 && down[c] >= 0 && c !== mainOutlet) load[down[c]] += load[c]; }
      var v = list.filter(function (s) { return s.type === "village"; }).length, f = list.length - v;
      out.textContent = list.length
        ? load[mainOutlet].toFixed(1) + " tons of nitrogen per year at the outlet, from " + v + (v === 1 ? " village" : " villages") + " and " + f + (f === 1 ? " area" : " areas") + " of farmland"
        : "No sources yet. Choose a type and click inside the basin.";
      dots = [];
      draw();
    }
    function draw() {
      sheet.paint(function (ctx) {
        ctx.fillStyle = "rgba(255,255,255,0.28)"; ctx.fill(rim.area);
        list.forEach(function (s) { if (s.shape) { ctx.fillStyle = "rgba(202,168,52,0.45)"; ctx.fill(s.shape.area); ctx.strokeStyle = "#8a6d12"; ctx.lineWidth = 0.5; ctx.stroke(s.shape.line); } });
        ctx.lineCap = "round";
        basin.cells.forEach(function (c) {
          var n = down[c];
          if (load[c] < 0.02 || n < 0 || c === mainOutlet) return;
          ctx.strokeStyle = tint(load[c]); ctx.lineWidth = Math.min(3.2, 0.7 + 0.85 * Math.sqrt(load[c]));
          ctx.beginPath(); ctx.moveTo(c % W + 0.5, ((c / W) | 0) + 0.5); ctx.lineTo(n % W + 0.5, ((n / W) | 0) + 0.5); ctx.stroke();
        });
        ctx.strokeStyle = "#1f3864"; ctx.lineWidth = 0.9; ctx.lineCap = "square"; ctx.stroke(rim.line);
        ctx.fillStyle = "#ffffff"; ctx.strokeStyle = "#7c1020"; ctx.lineWidth = 0.35;
        dots.forEach(function (p) {
          var n = down[p.c] < 0 ? p.c : down[p.c];
          var x = p.c % W + (n % W - p.c % W) * p.t + 0.5, y = ((p.c / W) | 0) + (((n / W) | 0) - ((p.c / W) | 0)) * p.t + 0.5;
          ctx.beginPath(); ctx.arc(x, y, 1.05, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
        });
        list.forEach(function (s) {
          if (s.type !== "village") return;
          var x = s.at % W + 0.5, y = ((s.at / W) | 0) + 0.5;
          ctx.fillStyle = "#ffffff"; ctx.strokeStyle = "#7c1020"; ctx.lineWidth = 1; ctx.lineJoin = "round";
          ctx.beginPath(); ctx.moveTo(x - 4, y + 3.4); ctx.lineTo(x - 4, y - 1); ctx.lineTo(x, y - 4.6); ctx.lineTo(x + 4, y - 1); ctx.lineTo(x + 4, y + 3.4); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = "#7c1020"; ctx.fillRect(x - 1, y + 0.4, 2, 3);
        });
        outletMark(ctx, mainOutlet);
        if (focus) { ctx.strokeStyle = "#1f3864"; ctx.lineWidth = 0.9; ctx.strokeRect(cursor % W - 4, ((cursor / W) | 0) - 4, 9, 9); }
      });
    }
    function tick(now) {
      if (!running) return;
      var dt = Math.min(60, now - last); last = now;
      list.forEach(function (s) {
        if (dots.length < 260 && Math.random() < dt / 1000 * (1.2 + 2.2 * s.load)) dots.push({ c: s.cells[(Math.random() * s.cells.length) | 0], t: 0 });
      });
      dots.forEach(function (p) {
        p.t += dt / 1000 * (load[p.c] > 0.02 ? 34 : 18);
        while (p.t >= 1) { p.t -= 1; if (p.c === mainOutlet || down[p.c] < 0) { p.done = true; break; } p.c = down[p.c]; }
      });
      dots = dots.filter(function (p) { return !p.done; });
      draw();
      requestAnimationFrame(tick);
    }
    function start() { if (!running && !calm.matches) { running = true; last = performance.now(); requestAnimationFrame(tick); } }
    function stop() { running = false; }

    box.querySelectorAll("[data-kind]").forEach(function (b) {
      b.addEventListener("click", function () {
        kind = b.dataset.kind;
        box.querySelectorAll("[data-kind]").forEach(function (o) { o.setAttribute("aria-pressed", String(o === b)); });
      });
    });
    box.querySelector("[data-clear]").addEventListener("click", function () { list = []; update(); });
    canvas.addEventListener("click", function (e) { cursor = sheet.cellAt(e); add(kind, cursor); });
    canvas.addEventListener("focus", function () { focus = canvas.matches(":focus-visible"); draw(); });
    canvas.addEventListener("blur", function () { focus = false; draw(); });
    canvas.addEventListener("keydown", function (e) {
      var c = moved(cursor, e.key);
      if (c >= 0) { e.preventDefault(); cursor = c; focus = true; draw(); }
      else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); add(kind, cursor); }
    });
    sheet.onResize(draw);

    // Start with two villages and one area of farmland in different parts of the basin
    function pick(share, side) {
      var far = basin.steps[basin.cells[basin.cells.length - 1]], best = -1, score = -Infinity;
      basin.cells.forEach(function (c) {
        if (acc[c] > 60) return;
        var v = -Math.abs(basin.steps[c] - far * share) + side * (c % W) * 0.5;
        if (v > score) { score = v; best = c; }
      });
      return best;
    }
    [["village", pick(0.86, 1)], ["field", pick(0.55, -1)], ["village", pick(0.5, 1)]].forEach(function (s) { add(s[0], s[1]); });
    whenVisible(canvas, start, stop);
  })();
})();
