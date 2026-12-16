/*
  Interactive terrain model. No libraries. The height grid is in terrain-data.js.

  Analysis: fill sinks (priority flood), D8 flow direction, flow accumulation, upstream search,
            travel time to the outlet, discharge after a storm (time-area method)
  Drawing:  WebGL. Without WebGL the same map is shown flat.
*/
(function () {
  "use strict";
  var box = document.getElementById("model");
  if (!box || !window.TERRAIN) return;
  var DE = document.documentElement.lang.slice(0, 2) === "de";
  function L(en, de) { return DE ? de : en; }
  function num(v, d) { return v.toLocaleString(DE ? "de-DE" : "en-US", { minimumFractionDigits: d, maximumFractionDigits: d }); }

  /* ---------- Analysis ---------- */

  var W = 330, H = 220, N = W * H, CELL = 30;            // grid size, cell size in meters
  var KM2 = CELL * CELL / 1e6;
  var STREAM = 260;                                       // cells needed to count as a stream
  var DX = [1, 1, 0, -1, -1, -1, 0, 1], DY = [0, 1, 1, 1, 0, -1, -1, -1];
  var DIST = DX.map(function (dx, i) { return Math.hypot(dx, DY[i]); });
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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

  var dem = decode(), flow = analyze(dem, W, H), acc = flow.acc, down = flow.down, order = flow.order;
  var lo = Infinity, hi = -Infinity;
  for (var i0 = 0; i0 < N; i0++) { lo = Math.min(lo, dem[i0]); hi = Math.max(hi, dem[i0]); }
  var VE = 2.4 / CELL, FLOOR = -46, LIFT = 17;            // vertical exaggeration 2.4, depth of the block, height of the raised catchment
  var TOP = (hi - lo) * VE + 1;
  function high(c) { return (dem[c] - lo) * VE; }
  function inside(c, m) { var x = c % W, y = (c / W) | 0; return x >= m && y >= m && x < W - m && y < H - m; }
  function length(c) { var n = down[c]; return CELL * Math.hypot(n % W - c % W, ((n / W) | 0) - ((c / W) | 0)); }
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
  function mix(a, b, t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

  // Speed of the water: v = k * sqrt(slope), after the upland method of the US Natural Resources Conservation Service.
  // k = 0.76 m/s on wooded slopes, 4.6 m/s in channels
  var hours = new Float32Array(N);                        // travel time to the next cell
  for (var c0 = 0; c0 < N; c0++) {
    if (down[c0] < 0) continue;
    var l0 = length(c0), s0 = Math.max(0.004, (dem[c0] - dem[down[c0]]) / l0);
    var v0 = acc[c0] < STREAM ? Math.max(0.08, 0.76 * Math.sqrt(s0)) : Math.max(0.5, Math.min(2.5, 4.6 * Math.sqrt(s0)));
    hours[c0] = l0 / v0 / 3600;
  }

  /* ---------- Geology: folded layers, tilted to the east and cut by a fault (invented) ---------- */

  var ROCK = [
    { c: [196, 160, 154], en: "Granite", de: "Granit" }, { c: [222, 156, 108], en: "Sandstone, aquifer", de: "Sandstein, Aquifer" },
    { c: [150, 124, 140], en: "Mudstone", de: "Tonstein" }, { c: [178, 198, 212], en: "Limestone, aquifer", de: "Kalkstein, Aquifer" },
    { c: [146, 168, 136], en: "Marl", de: "Mergel" }, { c: [232, 200, 124], en: "Sandstone", de: "Sandstein" }];
  var LIMIT = [-32, -17, -9.5, 8, 15];                    // boundaries between the layers, in model units
  function foldX(x) { return 2.8 * Math.sin(x * 0.023 + 0.5) - 0.045 * (x - 165); }
  function foldZ(z) { return 2 * Math.sin(z * 0.031 + 1) + 0.035 * (z - 110); }
  function fault(x, y, z) { return x - 214 - 0.3 * (z - 110) - 0.45 * y; }
  function depthIn(x, y, z) { return y - foldX(x) - foldZ(z) - (fault(x, y, z) > 0 ? 9 : 0); }
  function layer(t) { for (var i = 0; i < 5; i++) if (t < LIMIT[i]) return i; return 5; }
  function frac(v) { return v - Math.floor(v); }
  function sign(l, u, t) {                                // standard map patterns: bricks for limestone, dots for sandstone ...
    var a, r;
    if (l === 3) { r = Math.floor(t / 3); return frac(t / 3) < 0.11 || frac(u / 8 + (r % 2) * 0.5) < 0.04 ? 0.8 : 1; }
    if (l === 1 || l === 5) { r = Math.floor(t / 2.1); a = Math.floor(u / 2.6 + (r % 2) * 0.5); return Math.hypot(frac(u / 2.6 + (r % 2) * 0.5) * 2.6 - 1 - hash(a, r) * 0.6, frac(t / 2.1) * 2.1 - 1) < 0.36 ? 0.76 : 1; }
    if (l === 2) { r = Math.floor(t / 1.5); return frac(t / 1.5) < 0.2 && frac(u / 6 + r * 0.37) < 0.66 ? 0.78 : 1; }
    if (l === 4) { r = Math.floor(t / 2); return frac(t / 2) < 0.16 && frac(u / 9 + r * 0.41) < 0.5 || frac(t / 2) < 0.6 && frac(u / 9 + r * 0.41) > 0.74 && frac(u / 9 + r * 0.41) < 0.78 ? 0.8 : 1; }
    r = Math.floor(t / 5); a = frac(u / 8 + (r % 2) * 0.5) * 8 - 4; t = frac(t / 5) * 5 - 2.5;
    return Math.abs(a) < 0.2 && Math.abs(t) < 1.2 || Math.abs(t) < 0.2 && Math.abs(a) < 1.2 ? 0.78 : 1;
  }

  /* ---------- Land use and sources of pollution (invented) ---------- */

  var slope = new Float32Array(N), toStream = new Uint8Array(N).fill(255), field = new Uint8Array(N);
  (function () {
    var raw = new Float32Array(N), x, y, i, q = [];
    for (i = 0; i < N; i++) { x = i % W; y = (i / W) | 0; raw[i] = Math.hypot(dem[i + (x < W - 1 ? 1 : 0)] - dem[i - (x > 0 ? 1 : 0)], dem[i + (y < H - 1 ? W : 0)] - dem[i - (y > 0 ? W : 0)]) / 60; }
    for (i = 0; i < N; i++) { x = i % W; y = (i / W) | 0; var s = 0, k = 0; for (var b = -2; b <= 2; b++) for (var a = -2; a <= 2; a++) if (x + a >= 0 && y + b >= 0 && x + a < W && y + b < H) { s += raw[i + b * W + a]; k++; } slope[i] = s / k; if (acc[i] >= STREAM) { toStream[i] = 0; q.push(i); } }
    for (i = 0; i < q.length; i++) { var c = q[i]; if (toStream[c] > 14) continue; for (var d = 0; d < 8; d++) { x = c % W + DX[d]; y = ((c / W) | 0) + DY[d]; if (x < 0 || y < 0 || x >= W || y >= H) continue; var n = y * W + x; if (toStream[n] === 255) { toStream[n] = toStream[c] + 1; q.push(n); } } }
  })();
  var villages = [], plants = [];
  (function () {
    var list = []; for (var c = 0; c < N; c++) if (inside(c, 12) && slope[c] < 0.15 && toStream[c] >= 4 && toStream[c] <= 8) list.push(c);
    function far(a, set, d) { return set.every(function (s) { return Math.hypot(s.c % W - a % W, ((s.c / W) | 0) - ((a / W) | 0)) > d; }); }
    list.sort(function (a, b) { return slope[a] * 4 + hash(a, 3) * 0.7 - slope[b] * 4 - hash(b, 3) * 0.7; });
    list.forEach(function (c) { if (villages.length < 12 && far(c, villages, 42)) villages.push({ c: c, people: 400 + 100 * Math.round(hash(c, 9) * 8) }); });
    list.forEach(function (c) { var near = false; for (var r = 4; r < 9 && !near; r++) for (var d = 0; d < 8; d++) { var n = c + DY[d] * r * W + DX[d] * r; if (acc[n] > 2600) near = true; } if (near && plants.length < 3 && far(c, villages, 18) && far(c, plants, 95)) plants.push({ c: c }); });
  })();
  var CA = Math.cos(0.5), SA = Math.sin(0.5);
  function parcel(x, z) { var u = (x * CA + z * SA) / 15, v = (z * CA - x * SA) / 10; return [Math.floor(u), Math.floor(v), u, v]; }
  var FARM = 9.5 * CELL * CELL / 1e4, PERSON = 0.005 * 365; // kg of nitrogen per year: unit loads of the thesis of 2023
  (function () {
    for (var c = 0; c < N; c++) {
      var x = c % W, z = (c / W) | 0, p = parcel(x, z); if (slope[c] > 0.2 || toStream[c] < 2 || noise(x / 30, z / 30) < 0.36 || hash(p[0], p[1]) < 0.36) continue;
      if (villages.concat(plants).some(function (s) { return Math.hypot(s.c % W - x, ((s.c / W) | 0) - z) < 8; })) continue; field[c] = 1;
    }
  })();
  // Flow accumulation weighted with nitrogen, and the time at which the first polluted water passes
  var load = new Float32Array(N), first = new Float32Array(N).fill(1e9);
  (function () {
    for (var c = 0; c < N; c++) if (field[c]) { load[c] = FARM; first[c] = 0.3; }
    villages.forEach(function (v) { load[v.c] += v.people * PERSON; first[v.c] = 0.2; }); plants.forEach(function (p) { first[p.c] = 0.2; });
    for (var k = N - 1; k >= 0; k--) { c = order[k]; var d = down[c]; if (d < 0) continue; load[d] += load[c]; if (first[c] < 1e9) first[d] = Math.min(first[d], first[c] + hours[c]); }
  })();

  /* ---------- Study of one outlet ---------- */

  var RAIN = 20, SHARE = 0.3;                             // storm: 20 mm in one hour, 30 percent of it runs off
  function study(outlet) {
    var up = upstream(flow, outlet), cells = up.cells, n = cells.length, t = new Float32Array(N), d = new Float32Array(N);
    var top = -Infinity, sum = 0, far = outlet, last = 0, farm = 0, ft = [];
    for (var i = 0; i < n; i++) {
      var c = cells[i];
      if (i) { t[c] = t[down[c]] + hours[c]; d[c] = d[down[c]] + length(c); }
      top = Math.max(top, dem[c]); if (d[c] > d[far]) far = c; last = Math.max(last, t[c]); sum += Math.atan(slope[c]);
      if (field[c]) { farm++; ft.push(t[c]); }
    }
    // Discharge: the area whose runoff from the last hour reaches the outlet at the same time
    var dt = 0.05, end = last + 1, k = Math.ceil(end / dt) + 1, hist = new Float32Array(k + 1), q = [], run = 0, w = Math.round(1 / dt);
    for (i = 0; i < n; i++) hist[Math.min(k, Math.floor(t[cells[i]] / dt))] += 1;
    for (i = 0; i <= k; i++) { run += hist[i]; if (i >= w) run -= hist[i - w]; q.push(run * CELL * CELL * RAIN * SHARE / 1000 / 3600); }
    for (i = q.length - 1; i > 0 && q[i] < 0.02 * Math.max.apply(null, q); i--) end = i * dt;
    var peak = 0; q.forEach(function (v, j) { if (v > q[peak]) peak = j; });
    var line = []; for (c = far; c !== outlet; c = down[c]) line.push(c); line.push(outlet);
    function has(s) { return up.steps[s.c] >= 0; }
    function away(a, list, m) { return list.every(function (s) { return Math.hypot(s.c % W - a % W, ((s.c / W) | 0) - ((a / W) | 0)) > m; }); }
    function core(a, m) { for (var k = 0; k < 16; k++) { var e = Math.round(((a / W) | 0) + m * Math.sin(k * 0.3927)) * W + Math.round(a % W + m * Math.cos(k * 0.3927)); if (!(up.steps[e] >= 0)) return false; } return true; }   // not at the edge of the raised block
    var vs = villages.filter(has), ps = plants.filter(has).filter(function (s) { return core(s.c, 12); }), best = null;
    if (!ps.length) cells.forEach(function (a) {          // no factory yet: the model builds one on flat ground near a stream
      if (!inside(a, 9) || slope[a] > 0.16 || toStream[a] < 4 || toStream[a] > 8 || d[a] < d[far] * 0.3 || d[a] > d[far] * 0.8 || !away(a, vs, n > 4000 ? 24 : 14)) return;
      if (!core(a, 12) && (n > 4000 || !core(a, 6))) return;
      var v = -slope[a] * 4 - Math.abs(d[a] / d[far] - 0.6) - (field[a] ? 0.15 : 0) + hash(a, 21) * 0.1; if (!best || v > best[0]) best = [v, a];
    });
    if (best) ps = [{ c: best[1] }];
    // Time at which the first polluted water passes each cell of the catchment
    var dirty = new Float32Array(N).fill(1e9), mass = new Float32Array(N);
    for (i = n - 1; i >= 0; i--) if (field[cells[i]]) { dirty[cells[i]] = 0.3; mass[cells[i]] = FARM; }
    vs.forEach(function (v) { dirty[v.c] = 0.2; mass[v.c] += v.people * PERSON; }); ps.forEach(function (v) { dirty[v.c] = 0.2; mass[v.c] += 600; });
    for (i = n - 1; i > 0; i--) { c = cells[i]; var dn = down[c]; mass[dn] += mass[c]; if (dirty[c] < 1e9) dirty[dn] = Math.min(dirty[dn], dirty[c] + hours[c]); }
    // Up to three drinking water wells on the bank of the main river
    var wells = [], reach = line.filter(function (a) { return acc[a] >= STREAM && dirty[a] < 1e8 && inside(a, 7); });
    [0.2, 0.52, 0.84].forEach(function (f) {
      var r = reach[Math.round((reach.length - 1) * f)], top = null; if (r === undefined) return;
      for (var b = -4; b <= 4; b++) for (var a = -4; a <= 4; a++) { var m = Math.hypot(a, b), q = r + b * W + a; if (m < 2.6 || m > 4.4 || !core(q, 3) || toStream[q] < 2 || !away(q, vs, 9) || !away(q, ps, 14) || !away(q, wells, 17)) continue; var v = -Math.abs(dem[q] - dem[r]) - slope[q] * 20; if (!top || v > top[0]) top = [v, q]; }
      if (top) wells.push({ c: top[1], r: r, at: dirty[r] });
    });
    var people = vs.reduce(function (a, v) { return a + v.people; }, 0);
    function window(list) { return list.length ? [Math.min.apply(null, list), Math.max.apply(null, list) + 1] : null; }
    ft.sort(function (a, b) { return a - b; });
    return { outlet: outlet, cells: cells, steps: up.steps, t: t, d: d, area: n * KM2, low: dem[outlet], top: top, slope: sum / n * 180 / Math.PI, path: d[far] / 1000, line: line,
      q: q, dt: dt, end: Math.max(end, 1.5), peak: q[peak], when: peak * dt, farm: farm, villages: vs, plants: ps, people: people, dirty: dirty, mass: mass, wells: wells,
      windows: [farm ? [ft[Math.floor(ft.length * 0.1)], ft[Math.floor(ft.length * 0.9)] + 1] : null, window(vs.map(function (v) { return t[v.c]; })), window(ps.map(function (v) { return t[v.c]; }))] };
  }
  var KIND = [[217, 138, 18], [138, 63, 192], [207, 31, 31]]; // farmland, villages, factory
  function css(c) { return "rgb(" + c.map(Math.round).join(",") + ")"; }

  /* ---------- Map texture ---------- */

  var R = 3, TS = 6;
  function sheet() { var c = document.createElement("canvas"); c.width = W * TS; c.height = H * TS; return c; }
  var base = sheet(), farm = sheet();
  (function () {
    var s = document.createElement("canvas"); s.width = W * R; s.height = H * R;
    var g = s.getContext("2d"), im = g.createImageData(W * R, H * R), im2 = g.createImageData(W * R, H * R), fx = [], fz = [], px, py;
    for (px = 0; px < W * R; px++) fx.push(foldX(px / R)); for (py = 0; py < H * R; py++) fz.push(foldZ(py / R));
    var CROP = [[238, 208, 104], [186, 206, 92], [222, 178, 96], [206, 214, 108]];
    for (py = 0; py < H * R; py++) for (px = 0; px < W * R; px++) {
      var x = (px + 0.5) / R - 0.5, z = (py + 0.5) / R - 0.5, cx = Math.max(0, Math.min(W - 2, Math.floor(x))), cz = Math.max(0, Math.min(H - 2, Math.floor(z))), u = Math.max(0, x - cx), v = Math.max(0, z - cz), i = cz * W + cx;
      var y = ((dem[i] * (1 - u) + dem[i + 1] * u) * (1 - v) + (dem[i + W] * (1 - u) + dem[i + W + 1] * u) * v - lo) * VE, c = Math.round(z < 0 ? 0 : z) * W + Math.round(x < 0 ? 0 : x);
      var n = noise(x / 9, z / 9) * 0.6 + noise(x / 3.5, z / 3.5) * 0.4, col = mix([206, 222, 158], [112, 152, 102], (slope[c] - 0.12) * 4 + (n - 0.5) * 1.5);
      var fa = fault(x, y, z), rock = layer(y - fx[px] - fz[py] - (fa > 0 ? 9 : 0));
      col = mix(col, ROCK[rock].c, 0.34);
      if (toStream[c] < 3 && acc[c] < 1e9 && slope[c] < 0.2) col = mix(col, [238, 226, 170], 0.55);          // gravel of the valley floor
      if (field[c]) { var p = parcel(x, z), f = CROP[Math.floor(hash(p[0], p[1] + 50) * 4)], e = frac(p[2]), h = frac(p[3]); f = f.map(function (q) { return q * (frac(p[3] * 5) < 0.35 ? 0.9 : 1.02) * (e < 0.05 || h < 0.07 ? 0.74 : 1); }); var oo = 4 * (py * W * R + px); im2.data[oo] = f[0]; im2.data[oo + 1] = f[1]; im2.data[oo + 2] = f[2]; im2.data[oo + 3] = 255; }
      if (Math.abs(fa) < 0.55 && frac((z + x * 0.2) / 9) < 0.68) col = [120, 30, 34];                        // trace of the fault
      var k = 0.96 + 0.08 * hash(px, py), o = 4 * (py * W * R + px);
      im.data[o] = Math.min(255, col[0] * k); im.data[o + 1] = Math.min(255, col[1] * k); im.data[o + 2] = Math.min(255, col[2] * k); im.data[o + 3] = 255;
    }
    g.putImageData(im2, 0, 0); var gf = farm.getContext("2d"); gf.imageSmoothingQuality = "high"; gf.drawImage(s, 0, 0, base.width, base.height);
    g.putImageData(im, 0, 0);
    g = base.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(s, 0, 0, base.width, base.height); g.scale(TS, TS);
    for (var level = Math.ceil(lo / 20) * 20; level < hi; level += 20) {
      g.strokeStyle = "rgba(110,72,38," + (level % 100 === 0 ? 0.42 : 0.15) + ")"; g.lineWidth = level % 100 === 0 ? 0.4 : 0.25; g.beginPath();
      for (var yy = 0; yy < H - 1; yy++) for (var xx = 0; xx < W - 1; xx++) {
        var j = yy * W + xx, a = dem[j], b = dem[j + 1], ee = dem[j + W + 1], ff = dem[j + W], q = [];
        if ((a < level) !== (b < level)) q.push(xx + (level - a) / (b - a), yy);
        if ((b < level) !== (ee < level)) q.push(xx + 1, yy + (level - b) / (ee - b));
        if ((ff < level) !== (ee < level)) q.push(xx + (level - ff) / (ee - ff), yy + 1);
        if ((a < level) !== (ff < level)) q.push(xx, yy + (level - a) / (ff - a));
        for (var m = 0; m + 3 < q.length; m += 4) { g.moveTo(q[m] + 0.5, q[m + 1] + 0.5); g.lineTo(q[m + 2] + 0.5, q[m + 3] + 0.5); }
      }
      g.stroke();
    }
    g.strokeStyle = "#1c6aa6"; g.lineCap = "round";
    for (c = 0; c < N; c++) { var nx = down[c]; if (nx < 0 || acc[c] < STREAM) continue; g.lineWidth = Math.min(3, 0.19 * Math.pow(acc[c], 0.31)); g.beginPath(); g.moveTo(c % W + 0.5, ((c / W) | 0) + 0.5); g.lineTo(nx % W + 0.5, ((nx / W) | 0) + 0.5); g.stroke(); }
  })();

  /* ---------- Cut faces of the block ---------- */

  var SIDES = [                                           // seen from outside: length, size of the picture, position along the wall, brightness
    { n: W - 1, w: 2048, h: 512, at: function (u) { return [u, H - 1]; }, light: 1.02, names: 1 }, { n: H - 1, w: 1024, h: 512, at: function (u) { return [W - 1, H - 1 - u]; }, light: 0.86, names: 1 },
    { n: H - 1, w: 1024, h: 512, at: function (u) { return [0, u]; }, light: 0.94, names: 1 }, { n: W - 1, w: 1024, h: 256, at: function (u) { return [W - 1 - u, 0]; }, light: 0.8 }];
  function cut(s) {
    var c = document.createElement("canvas"), g = c.getContext("2d"), im = g.createImageData(s.w, s.h), span = TOP - FLOOR; c.width = s.w; c.height = s.h;
    for (var px = 0; px < s.w; px++) {
      var u = (px + 0.5) / s.w * s.n, p = s.at(u), b = foldX(p[0]) + foldZ(p[1]), f0 = p[0] - 214 - 0.3 * (p[1] - 110);
      for (var py = 0; py < s.h; py++) {
        var y = TOP - (py + 0.5) / s.h * span, f = f0 - 0.45 * y, t = y - b - (f > 0 ? 9 : 0), l = layer(t), k = sign(l, u, t) * (0.97 + 0.03 * Math.sin(t * 2.1)), col = ROCK[l].c, o = 4 * (py * s.w + px);
        for (var i = 0; i < 4 && k > 0.5; i++) if (Math.abs(t - LIMIT[i]) < 0.22) k = 0.62;
        if (Math.abs(f) < 0.42) { im.data[o] = 96; im.data[o + 1] = 22; im.data[o + 2] = 28; im.data[o + 3] = 255; continue; }
        im.data[o] = col[0] * k; im.data[o + 1] = col[1] * k; im.data[o + 2] = col[2] * k; im.data[o + 3] = 255;
      }
    }
    g.putImageData(im, 0, 0);
    if (s.names) {
      var sx = s.w / s.n, sy = s.h / span; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
      [[1, 0.3, 7.4], [3, 0.52, 5.4], [2, 0.16, 5.2], [0, 0.62, 7.4], [4, 0.84, 5]].forEach(function (d) {
        var name = DE ? ROCK[d[0]].de : ROCK[d[0]].en; g.font = "600 " + Math.round(d[2] * sy) + "px Barlow, sans-serif"; var wide = g.measureText(name).width / sx, best = null;
        for (var u = wide / 2 + 6; u < s.n - wide / 2 - 6; u += 3) {   // the widest place of the layer near the wanted position
          var top = 1e9, low = -1e9;
          for (var a = -wide / 2; a <= wide / 2; a += 4) { var q = s.at(u + a), cell = Math.round(q[1]) * W + Math.round(q[0]), bb = foldX(q[0]) + foldZ(q[1]) + (fault(q[0], -14, q[1]) > 0 ? 9 : 0); top = Math.min(top, high(cell) - 2.5, d[0] === 5 ? 1e9 : LIMIT[d[0]] + bb); low = Math.max(low, FLOOR + 1.5, d[0] ? LIMIT[d[0] - 1] + bb : -1e9); }
          var v = Math.min(top - low, d[2] + 2.5) - Math.abs(u / s.n - d[1]) * 9; if (!best || v > best[0]) best = [v, u, (top + low) / 2, top - low];
        }
        if (best && best[3] > d[2] * 0.95) { var X = best[1] * sx, Y = (TOP - best[2]) * sy; g.strokeStyle = css(mix(ROCK[d[0]].c, [255, 255, 255], 0.25)); g.lineWidth = 7; g.strokeText(name, X, Y); g.fillStyle = "#2b2530"; g.fillText(name, X, Y); }
      });
    }
    return c;
  }

  /* ---------- Model in WebGL ---------- */

  var canvas = box.querySelector("canvas"), gl = null;
  try { gl = canvas.getContext("webgl", { alpha: true, antialias: true, premultipliedAlpha: true }); } catch (e) { gl = null; }
  if (gl && !gl.getExtension("OES_element_index_uint")) gl = null;
  function program(v, f) {
    var p = gl.createProgram();
    [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].forEach(function (s) {
      var o = gl.createShader(s[0]); gl.shaderSource(o, "precision highp float;\n" + s[1]); gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o));
      gl.attachShader(p, o);
    });
    gl.linkProgram(p);
    var r = { program: p }, i, a, n = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES), m = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (i = 0; i < n; i++) { a = gl.getActiveAttrib(p, i).name; r[a] = gl.getAttribLocation(p, a); }
    for (i = 0; i < m; i++) { a = gl.getActiveUniform(p, i).name; r[a] = gl.getUniformLocation(p, a); }
    return r;
  }
  function buffer(data, kind) { var b = gl.createBuffer(); gl.bindBuffer(kind || gl.ARRAY_BUFFER, b); gl.bufferData(kind || gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; }
  function refill(b, data) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW); }
  function attrib(loc, buf, size, stride, off) { if (loc === undefined) return; gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride || 0, off || 0); }
  function texture(img, mip) {
    var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (mip) gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    var a = gl.getExtension("EXT_texture_filter_anisotropic"); if (a) gl.texParameterf(gl.TEXTURE_2D, a.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    return t;
  }
  function rgb(c, k) { return c.map(function (v) { return v / 255 * (k || 1); }); }

  // Factory, wells: solids that grow out of the ground. Every corner carries its origin and the moment at which it appears
  function props() {
    var v = []; if (!now) return new Float32Array(0);
    function solid(c, at, size, turn) {
      var x = c % W, z = (c / W) | 0, y = high(c), co = Math.cos(turn) * size, si = Math.sin(turn) * size;
      function tri(a, b, d, col, k) { [a, b, d].forEach(function (p) { v.push(p[0] * co - p[2] * si, p[1] * size, p[0] * si + p[2] * co, col[0] * k, col[1] * k, col[2] * k, x, y, z, at); }); }
      function quad(a, b, c, d, col, k) { tri(a, b, c, col, k); tri(a, c, d, col, k); }
      return { tri: tri, quad: quad,
        box: function (x, z, w, d, y0, y1, wall, roof) {
          var b = [[x - w, z - d], [x + w, z - d], [x + w, z + d], [x - w, z + d]], k = [0.62, 0.78, 1, 0.88];
          for (var s = 0; s < 4; s++) { var p = b[s], q = b[(s + 1) % 4]; quad([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]], wall, k[s]); }
          quad([b[3][0], y1, b[3][1]], [b[2][0], y1, b[2][1]], [b[1][0], y1, b[1][1]], [b[0][0], y1, b[0][1]], roof || wall, 1);
        },
        drum: function (x, z, r, y0, y1, wall, tip, roof) {
          for (var s = 0; s < 12; s++) { var a = s / 6 * Math.PI, b = (s + 1) / 6 * Math.PI, p = [x + Math.cos(a) * r, z + Math.sin(a) * r], q = [x + Math.cos(b) * r, z + Math.sin(b) * r], k = 0.8 + 0.2 * Math.sin(a + 0.6); quad([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]], wall, k); tri([p[0], y1, p[1]], [q[0], y1, q[1]], [x, tip, z], roof, k); }
        } };
    }
    var steel = [0.83, 0.86, 0.89], dark = [0.4, 0.46, 0.54], brick = [0.74, 0.36, 0.28], white = [0.96, 0.96, 0.95], glass = [0.36, 0.58, 0.74];
    now.plants.forEach(function (p) {
      var f = solid(p.c, AT.plant, 1.6, 0.32), i; f.box(0.6, 0.6, 6.4, 4.3, -3, 0.35, [0.62, 0.62, 0.6], [0.7, 0.7, 0.68]);
      for (i = 0; i < 3; i++) {                           // hall with a saw-tooth roof
        var x0 = -5 + i * 2.5, x1 = x0 + 2.5; f.quad([x0, 0.3, 2.4], [x1, 0.3, 2.4], [x1, 2.2, 2.4], [x0, 2.2, 2.4], steel, 1); f.quad([x0, 0.3, -2.4], [x1, 0.3, -2.4], [x1, 2.2, -2.4], [x0, 2.2, -2.4], steel, 0.66);
        f.tri([x0, 2.2, 2.4], [x1, 2.2, 2.4], [x0, 3.7, 2.4], steel, 0.96); f.tri([x0, 2.2, -2.4], [x1, 2.2, -2.4], [x0, 3.7, -2.4], steel, 0.62); f.quad([x0, 3.7, 2.4], [x1, 2.2, 2.4], [x1, 2.2, -2.4], [x0, 3.7, -2.4], dark, 1.1); f.quad([x0, 2.2, 2.4], [x0, 3.7, 2.4], [x0, 3.7, -2.4], [x0, 2.2, -2.4], glass, 1);
        f.quad([x0 + 0.5, 0.9, 2.45], [x1 - 0.5, 0.9, 2.45], [x1 - 0.5, 1.6, 2.45], [x0 + 0.5, 1.6, 2.45], glass, 0.8);
      }
      f.quad([-5, 0.3, 2.4], [-5, 0.3, -2.4], [-5, 2.2, -2.4], [-5, 2.2, 2.4], steel, 0.86); f.quad([2.5, 0.3, 2.4], [2.5, 0.3, -2.4], [2.5, 2.2, -2.4], [2.5, 2.2, 2.4], steel, 0.78);
      [[4, -1.6, 10.5], [5.6, -1.6, 8.6]].forEach(function (c) { for (var k = 0; k < 6; k++) f.box(c[0], c[1], 0.55 - k * 0.03, 0.55 - k * 0.03, k ? c[2] * k / 6 : 0, c[2] * (k + 1) / 6, k === 5 || k === 3 ? white : brick); });
      f.drum(4.6, 2.2, 1.35, 0.3, 2.5, white, 3.1, steel);
    });
    now.wells.forEach(function (q, i) { var f = solid(q.c, AT.wells + i * 0.2, 1.25, 0), col = q.bad ? [0.8, 0.13, 0.14] : [0.11, 0.42, 0.72]; f.drum(0, 0, 1.5, -2, 2.1, white, 3.5, col); f.drum(0, 0, 1.56, 0.5, 1, col, 1, col); });
    return new Float32Array(v);
  }
  // Houses: boxes with roofs, every corner carries the cell it stands on
  function buildings() {
    var v = [], cell = [];
    function tri(a, b, c, col, k) { [a, b, c].forEach(function (p) { v.push(p[0], p[1], p[2], col[0] * k, col[1] * k, col[2] * k); }); }
    function house(at, x, z, w, d, h, roof, turn, wall, tile) {
      var i = Math.max(0, Math.min(H - 1, Math.round(z))) * W + Math.max(0, Math.min(W - 1, Math.round(x))), y = high(i), co = Math.cos(turn), si = Math.sin(turn), from = v.length;
      function P(a, yy, b) { return [x + a * co - b * si, y + yy, z + a * si + b * co]; }
      var b = [[-w, -d], [w, -d], [w, d], [-w, d]], k = [0.66, 0.78, 1, 0.9];
      for (var s = 0; s < 4; s++) { var p = b[s], q = b[(s + 1) % 4]; tri(P(p[0], -2.5, p[1]), P(q[0], -2.5, q[1]), P(q[0], h, q[1]), wall, k[s]); tri(P(p[0], -2.5, p[1]), P(q[0], h, q[1]), P(p[0], h, p[1]), wall, k[s]); }
      if (roof) {
        var e = 1.18, r1 = P(-w * e, h + roof, 0), r2 = P(w * e, h + roof, 0);
        tri(P(-w * e, h, d * e), P(w * e, h, d * e), r2, tile, 1); tri(P(-w * e, h, d * e), r2, r1, tile, 1); tri(P(-w * e, h, -d * e), r1, r2, tile, 0.72); tri(P(-w * e, h, -d * e), r2, P(w * e, h, -d * e), tile, 0.72); tri(P(-w, h, -d), P(-w, h, d), r1, wall, 0.85); tri(P(w, h, -d), P(w, h, d), r2, wall, 0.85);
      } else { tri(P(-w, h, -d), P(w, h, -d), P(w, h, d), tile, 1); tri(P(-w, h, -d), P(w, h, d), P(-w, h, d), tile, 1); }
      for (var n = from; n < v.length; n += 6) cell.push(at);
    }
    villages.forEach(function (s, j) {
      var x = s.c % W, z = (s.c / W) | 0, n = 7 + Math.round(s.people / 130);
      for (var i = 0; i < n; i++) { var a = i * 2.4 + j, r = 1.3 + 1.62 * Math.sqrt(i); house(s.c, x + Math.cos(a) * r, z + Math.sin(a) * r * 0.9, 1.05, 0.72, 1.3, 0.95, hash(i, j) * 0.9 + j, [0.97, 0.94, 0.87], rgb([176, 78, 52], 0.92 + hash(j, i) * 0.16)); }
    });
    return { v: new Float32Array(v), cell: cell };
  }

  var G = null;
  function build() {
    var pos = new Float32Array(N * 3), nor = new Float32Array(N * 2), x, y, i, k = 0, idx = new Uint32Array((W - 1) * (H - 1) * 6);
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      i = y * W + x; pos[3 * i] = x; pos[3 * i + 1] = high(i); pos[3 * i + 2] = y;
      nor[2 * i] = (high(i + (x < W - 1 ? 1 : 0)) - high(i - (x > 0 ? 1 : 0))) / 2; nor[2 * i + 1] = (high(i + (y < H - 1 ? W : 0)) - high(i - (y > 0 ? W : 0))) / 2;
    }
    for (y = 0; y < H - 1; y++) for (x = 0; x < W - 1; x++) { i = y * W + x; idx[k++] = i; idx[k++] = i + W; idx[k++] = i + 1; idx[k++] = i + 1; idx[k++] = i + W; idx[k++] = i + W + 1; }
    var walls = SIDES.map(function (s) {
      var h = [], o = [], j;
      for (j = 0; j <= s.n; j++) { var p = s.at(j); h.push(high(p[1] * W + p[0])); }
      var table = h.map(function (v, j) { var m = 1e9; for (var r = -18; r <= 18; r++) if (h[j + r] !== undefined) m = Math.min(m, h[j + r] + Math.abs(r) * 0.16); return m - 0.8; });   // groundwater table
      table = table.map(function (v, j) { var a = 0, n = 0; for (var r = -6; r <= 6; r++) if (table[j + r] !== undefined) { a += table[j + r]; n++; } return Math.min(a / n, h[j] - 0.2); });
      function put(j, up) { var p = s.at(j), y = up ? h[j] : FLOOR; o.push(p[0], y, p[1], j / s.n, (TOP - y) / (TOP - FLOOR), h[j] - y, y - table[j], j); }
      for (j = 0; j < s.n; j++) { put(j, 1); put(j, 0); put(j + 1, 1); put(j + 1, 1); put(j, 0); put(j + 1, 0); }
      return { b: buffer(new Float32Array(o)), n: o.length / 8, t: texture(cut(s), true), light: s.light };
    });
    var things = buildings();
    G = { pos: buffer(pos), nor: buffer(nor), idx: buffer(idx, gl.ELEMENT_ARRAY_BUFFER), n: idx.length, walls: walls, now: buffer(new Float32Array(N)), old: buffer(new Float32Array(N)), free: buffer(new Float32Array(8)),
      thing: buffer(things.v), things: things.cell.length, cell: things.cell, tnow: buffer(new Float32Array(things.cell.length)), told: buffer(new Float32Array(things.cell.length)),
      quad: buffer(new Float32Array([-60, -60, W + 60, -60, -60, H + 60, W + 60, H + 60])), map: texture(base), farm: texture(farm), way: buffer(new Float32Array(N)), prop: buffer(new Float32Array(10)), props: 0 };
    var CAM = "uniform mat4 cam;", L4 = LIMIT.map(function (v) { return v.toFixed(1); }), C = ROCK.map(function (r) { return "vec3(" + rgb(r.c).map(function (v) { return v.toFixed(3); }).join(",") + ")"; });
    var fine = gl.getExtension("OES_standard_derivatives");
    G.land = program(CAM + "attribute vec3 p; attribute vec2 s; attribute float a, b, o; uniform float ra, rb; varying vec2 uv; varying vec3 n, w; varying float up, ina, inb, way;" +
      "void main(){ ina = a; inb = b; way = o; up = a * ra + b * rb; uv = (p.xz + .5) / vec2(" + W + ".," + H + ".); n = vec3(-s.x, 1., -s.y); w = vec3(p.x, p.y + up * " + LIFT + ".0, p.z); gl_Position = cam * vec4(w, 1.); }",
      (fine ? "#extension GL_OES_standard_derivatives : enable\n" : "") + "precision highp float; uniform sampler2D map, farm; uniform float ra, rb, sown; varying vec2 uv; varying vec3 n, w; varying float up, ina, inb, way;" +
      "float fx(float x){ return 2.8 * sin(x * .023 + .5) - .045 * (x - 165.); } float fz(float z){ return 2. * sin(z * .031 + 1.) + .035 * (z - 110.); }" +
      "vec3 rock(vec3 q){ float f = q.x - 214. - .3 * (q.z - 110.) - .45 * q.y; float t = q.y - fx(q.x) - fz(q.z) - (f > 0. ? 9. : 0.); if (abs(f) < .5) return vec3(.38, .09, .11);" +
      "vec3 c = t < " + L4[0] + " ? " + C[0] + " : t < " + L4[1] + " ? " + C[1] + " : t < " + L4[2] + " ? " + C[2] + " : t < " + L4[3] + " ? " + C[3] + " : t < " + L4[4] + " ? " + C[4] + " : " + C[5] + "; return c * (.95 + .05 * sin(t * 4.2)); }" +
      "void main(){ float m = max(ina, inb), top = ina > inb ? ra : rb; vec3 q = normalize(n); float d = max(0., dot(q, normalize(vec3(-.62, .62, -.48))));" +
      "if (m > .02 && m < .98 && top > .03) { float k = up / top; vec3 c = rock(vec3(w.x, w.y - top * " + LIFT + ".0, w.z)); float s = .9;" + (fine ? " vec3 e = normalize(cross(dFdx(w), dFdy(w))); s = .86 + .16 * abs(dot(e, normalize(vec3(-.25, .1, .95))));" : "") +
      " c *= s; if (k > .93) c = vec3(.122, .22, .392); gl_FragColor = vec4(c, 1.); return; }" +
      "vec3 c = texture2D(map, uv).rgb; vec4 f = texture2D(farm, uv); float age = sown * 1.25 - way; c = mix(c, f.rgb, f.a * step(.5, ina) * smoothstep(0., .06, age) * .94); c += vec3(.34, .24, .02) * f.a * ina * smoothstep(0., .05, age) * (1. - smoothstep(.05, .22, age));" +
      "c *= .42 + .9 * d; float g = dot(c, vec3(.33)); c = mix(mix(c, vec3(g * .62 + .42) * vec3(.985, 1., .965), .38 * ra), c * 1.07, ina > .97 ? 1. : 0.); gl_FragColor = vec4(c, 1.); }");
    G.wall = program(CAM + "attribute vec3 p; attribute vec2 t; attribute vec3 k; varying vec2 uv; varying vec3 q; void main(){ uv = t; q = k; gl_Position = cam * vec4(p, 1.); }",
      "uniform sampler2D map; uniform float light, time; varying vec2 uv; varying vec3 q;" +
      "void main(){ vec3 c = texture2D(map, uv).rgb; if (q.x < .9) c = vec3(.40, .33, .24); else if (q.y < 0.) c = mix(c, vec3(.16, .47, .75), .17);" +
      "if (abs(q.y) < .24 && q.x > .9 && fract(q.z * .1 - time * .18) < .62) c = vec3(.07, .37, .68); gl_FragColor = vec4(c * light, 1.); }");
    G.body = program(CAM + "attribute vec3 p, c; attribute float a, b; uniform float ra, rb; varying vec3 k; void main(){ k = mix(mix(c, vec3(dot(c, vec3(.33)) * .6 + .38), .3 * ra), c, a); gl_Position = cam * vec4(p.x, p.y + (a * ra + b * rb) * " + LIFT + ".0, p.z, 1.); }", "varying vec3 k; void main(){ gl_FragColor = vec4(k, 1.); }");
    G.grow = program(CAM + "attribute vec3 p, c, o; attribute float t; uniform float ra, age; varying vec3 k; void main(){ k = c; float u = clamp((age - t) / .75, 0., 1.) - 1.; float g = 1. + 2.6 * u * u * u + 1.6 * u * u; gl_Position = cam * vec4(o + vec3(p.x * g, p.y * g + ra *  " + LIFT + ".0, p.z * g), 1.); }", "varying vec3 k; void main(){ gl_FragColor = vec4(k, 1.); }");
    G.dot = program(CAM + "attribute vec4 p; attribute vec3 c; uniform float size; varying vec3 k; void main(){ k = c; gl_Position = cam * vec4(p.xyz, 1.); gl_PointSize = size * p.w; }",
      "uniform float kind, fade; varying vec3 k; void main(){ float r = length(gl_PointCoord - .5) * 2.; float a = 1. - smoothstep(.74, 1., r); if (kind > 1.5) a *= smoothstep(.56, .74, r); if (a < .02) discard; vec3 c = kind > .5 && kind < 1.5 ? mix(vec3(1.), k, smoothstep(.38, .56, r)) : k; a *= fade; gl_FragColor = vec4(c * a, a); }");
    G.drop = program(CAM + "attribute vec4 p; varying float a; void main(){ a = p.w; gl_Position = cam * vec4(p.xyz, 1.); }", "varying float a; void main(){ gl_FragColor = vec4(vec3(.08, .40, .74) * a, a); }");
    G.soft = program(CAM + "attribute vec2 p; varying vec2 q; void main(){ q = p; gl_Position = cam * vec4(p.x, " + (FLOOR - 0.2) + ", p.y, 1.); }",
      "varying vec2 q; void main(){ vec2 d = max(vec2(0.), max(-q, q - vec2(" + W + "., " + H + "."+"))); float a = .28 * exp(-dot(d, d) / 260.); gl_FragColor = vec4(vec3(.08, .13, .16) * a, a); }");
  }

  // Column-major 4 x 4 matrices
  function mul(a, b) { var o = new Float32Array(16); for (var i = 0; i < 4; i++) for (var j = 0; j < 4; j++) { var s = 0; for (var k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; }
  function inverse(m) {                                   // Gauss-Jordan, only needed for clicks
    var a = []; for (var r = 0; r < 4; r++) { a.push([]); for (var c = 0; c < 8; c++) a[r].push(c < 4 ? m[c * 4 + r] : c - 4 === r ? 1 : 0); }
    for (c = 0; c < 4; c++) { var p = c; for (r = c + 1; r < 4; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r; var t = a[c]; a[c] = a[p]; a[p] = t; var d = a[c][c]; a[c] = a[c].map(function (v) { return v / d; }); for (r = 0; r < 4; r++) if (r !== c) { var f = a[r][c]; a[r] = a[r].map(function (v, i) { return v - f * a[c][i]; }); } }
    var o = new Float32Array(16); for (r = 0; r < 4; r++) for (c = 0; c < 4; c++) o[c * 4 + r] = a[r][c + 4]; return o;
  }
  var yaw = -0.5, pitch = 0.66, camera = null, aspect = 1.3, shift = [0, 0], zoom = 1, scale = 1, want = 1, focus = [W / 2, H / 2], hold0 = null;
  function aim(y) {
    var f = 1 / Math.tan(0.30), near = 40, farz = 2000, dist = 560 * zoom / scale, k1 = 1 / Math.max(1, scale);
    var P = new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, shift[0] * k1, shift[1] * k1, (farz + near) / (near - farz), -1, 0, 0, 2 * farz * near / (near - farz), 0]);
    var cy = Math.cos(y), sy = Math.sin(y), cp = Math.cos(pitch), sp = Math.sin(pitch);
    var R = new Float32Array([cy, sp * sy, -cp * sy, 0, 0, cp, sp, 0, sy, -sp * cy, cp * cy, 0, 0, 0, -dist, 1]);
    return mul(P, mul(R, new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -focus[0], 12 - (1 - k1) * 16, -focus[1], 1])));
  }
  function plane(px, py, y) {                             // point of the ray through a pixel at height y
    var m = inverse(camera), p = [-1, 1].map(function (z) { var v = [px * 2 - 1, 1 - py * 2, z, 1], o = [0, 0, 0, 0]; for (var r = 0; r < 4; r++) for (var c = 0; c < 4; c++) o[r] += m[c * 4 + r] * v[c]; return [o[0] / o[3], o[1] / o[3], o[2] / o[3]]; }), t = (y - p[0][1]) / (p[1][1] - p[0][1]);
    return [p[0][0] + (p[1][0] - p[0][0]) * t, p[0][2] + (p[1][2] - p[0][2]) * t];
  }
  function follow3(dt) {                                  // smooth zoom; the point under the pointer stays where it is
    if (Math.abs(want - scale) < 0.002) { scale = want; return; }
    var old = scale; scale += (want - scale) * (calm ? 1 : Math.min(1, dt * 10));
    if (hold0 && want > old) { camera = aim(yaw + sway); var q = plane(hold0[0], hold0[1], hold0[3]); focus = [focus[0] + hold0[2][0] - q[0], focus[1] + hold0[2][1] - q[1]]; } else if (old > 1) { var u = Math.max(0, (scale - 1) / (old - 1)); focus = [W / 2 + (focus[0] - W / 2) * u, H / 2 + (focus[1] - H / 2) * u]; }
    focus = [Math.max(10, Math.min(W - 10, focus[0])), Math.max(10, Math.min(H - 10, focus[1]))]; if (scale < 1.004 && want === 1) { scale = 1; focus = [W / 2, H / 2]; }
  }
  function screen(p) { var m = camera, w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; return [((m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w + 1) / 2, (1 - (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w) / 2]; }
  function ground(x, z) {                                 // height of the surface between cells
    x = Math.max(0, Math.min(W - 1.001, x)); z = Math.max(0, Math.min(H - 1.001, z));
    var i = (z | 0) * W + (x | 0), u = x - (x | 0), v = z - (z | 0);
    return (high(i) * (1 - u) + high(i + 1) * u) * (1 - v) + (high(i + W) * (1 - u) + high(i + W + 1) * u) * v;
  }
  function pick(px, py) {                                 // cell under a point of the canvas, or -1
    if (!gl) return Math.floor(py * H) * W + Math.floor(px * W);
    var m = inverse(camera), p = [-1, 1].map(function (z) { var v = [px * 2 - 1, 1 - py * 2, z, 1], o = [0, 0, 0, 0]; for (var r = 0; r < 4; r++) for (var c = 0; c < 4; c++) o[r] += m[c * 4 + r] * v[c]; return [o[0] / o[3], o[1] / o[3], o[2] / o[3]]; });
    var d = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], a = (TOP + LIFT - p[0][1]) / d[1], b = (-1 - p[0][1]) / d[1], n = 260;
    for (var i = 0; i <= n; i++) {
      var t = a + (b - a) * i / n, x = p[0][0] + d[0] * t, y = p[0][1] + d[1] * t, z = p[0][2] + d[2] * t;
      if (x < 0 || z < 0 || x > W - 1 || z > H - 1) continue;
      var c = Math.round(z) * W + Math.round(x);
      if (y < ground(x, z) + (now && now.steps[c] >= 0 ? LIFT * rise : 0)) return c;
    }
    return -1;
  }

  /* ---------- Storm: rain, runoff, pollution and the clock of the model ---------- */

  var now = null, before = null, rise = 0, fall = 0, clock = -1, drops = [], dirt = [], trace = [], ambient = [], smoke = [], PACE = 0.34, time = 0, AT = { farm: 0.8, village: 2, plant: 2.6, wells: 3.4, storm: 4.3 };   // PACE: model hours per second
  var river = []; for (var c1 = 0; c1 < N; c1++) if (acc[c1] > STREAM * 1.5 && down[c1] >= 0 && inside(c1, 2)) river.push(c1);
  for (var a1 = 0; a1 < 420; a1++) ambient.push({ c: river[(Math.random() * river.length) | 0], u: Math.random() });
  function spot(c, u, lift) {                             // point between a cell and the next one downstream
    var n = down[c] < 0 ? c : down[c], x = c % W + (n % W - c % W) * u, z = ((c / W) | 0) + (((n / W) | 0) - ((c / W) | 0)) * u;
    return [x, high(c) + (high(n) - high(c)) * u + 0.5 + lift, z];
  }
  function storm() {
    drops = []; dirt = []; var n = Math.min(1300, 260 + now.cells.length / 10), i, farm = now.cells.filter(function (c) { return field[c]; });
    for (i = 0; i < n; i++) drops.push({ c: now.cells[(Math.random() * now.cells.length) | 0], t: Math.random(), at: -1 });
    for (i = 0; i < Math.min(460, farm.length / 2); i++) dirt.push({ c: farm[(Math.random() * farm.length) | 0], t: 0.25 + Math.random() * 0.8, at: -1, k: 0 });
    now.villages.forEach(function (v) { for (var j = 0; j < 34; j++) dirt.push({ c: v.c, t: 0.15 + Math.random() * 0.95, at: -1, k: 1 }); });
    now.plants.forEach(function (v) { for (var j = 0; j < 34; j++) dirt.push({ c: v.c, t: 0.15 + Math.random() * 0.95, at: -1, k: 2 }); });
    clock = 0;
  }
  function polluted() {                                   // river reaches that carry nitrogen, weighted as in the thesis of 2023
    trace = now.cells.filter(function (c) { return acc[c] >= STREAM * 0.6 && now.dirty[c] < 1e8 && now.mass[c] / acc[c] > 0.05; }).map(function (c) {
      var q = now.mass[c] / acc[c], col = mix([240, 178, 40], [196, 32, 36], (q - 0.1) / 0.45); return [c, now.dirty[c], Math.min(1.5, 0.42 + Math.pow(now.mass[c], 0.3) * 0.085), col[0] / 255, col[1] / 255, col[2] / 255];
    });
  }
  function rainfall() {                                   // one thin ribbon per drop
    var o = []; if (clock < 0 || clock > 1.2) return o;
    var a = yaw + sway, rx = Math.cos(a) * 0.34, rz = Math.sin(a) * 0.34;
    drops.forEach(function (d) {
      var left = (d.t - clock) / PACE; if (left <= 0 || left > 0.8) return;
      var x = d.c % W, z = (d.c / W) | 0, y = high(d.c) + LIFT * rise + left * 105;
      o.push(x, y, z, 0.9, x - rx, y + 9, z - rz, 0.1, x + rx, y + 9, z + rz, 0.1);
    });
    return o;
  }
  function travel(list, o, color, size) {                 // points on their way to the outlet
    if (clock < 0) return;
    list.forEach(function (d) {
      if (clock < d.t) { d.at = -1; return; }
      var left = now.t[d.c] - (clock - d.t); if (left <= 0) return;
      if (d.at < 0) d.at = d.c;
      while (d.at !== now.outlet && now.t[down[d.at]] > left) d.at = down[d.at];
      var u = d.at === now.outlet ? 0 : (now.t[d.at] - left) / Math.max(1e-6, hours[d.at]), p = spot(d.at, Math.min(1, u), LIFT * rise), c = color || KIND[d.k];
      o.push(p[0], p[1] + (color ? 0 : 0.5), p[2], (acc[d.at] > STREAM ? 1 : 0.72) * size, c[0] / 255, c[1] / 255, c[2] / 255);
    });
  }
  function currents(dt, o) {
    ambient.forEach(function (a) {
      a.u += dt * (1.6 + 1.3 * Math.log(acc[a.c] / STREAM));
      while (a.u >= 1) { a.u -= 1; a.c = down[a.c]; if (a.c < 0 || down[a.c] < 0 || !inside(a.c, 1)) a.c = river[(Math.random() * river.length) | 0]; }
      var p = spot(a.c, a.u, now && now.steps[a.c] >= 0 ? LIFT * rise : 0); o.push(p[0], p[1], p[2], 0.6, 0.7, 0.89, 0.99);
    });
  }

  function points(list, size, kind, fade) {
    if (!list.length) return; var p = G.dot;
    gl.useProgram(p.program); gl.uniformMatrix4fv(p.cam, false, camera); gl.uniform1f(p.size, size); gl.uniform1f(p.kind, kind || 0); gl.uniform1f(p.fade, fade === undefined ? 1 : fade);
    refill(G.free, new Float32Array(list)); attrib(p.p, G.free, 4, 28, 0); attrib(p.c, G.free, 3, 28, 16); gl.drawArrays(gl.POINTS, 0, list.length / 7);
  }
  function lifted(c) { return now && now.steps[c] >= 0 ? LIFT * rise : 0; }
  function ringAt(c, size, col, fade) { var o = spot(c, 0, lifted(c) + 0.8); points([o[0], o[1], o[2], 1, col[0] / 255, col[1] / 255, col[2] / 255], size, 2, fade); }
  function draw(dt) {
    time += dt; if (!gl) { flat(); tags(); return; }
    follow3(dt); camera = aim(yaw + sway);
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    var p = G.soft, o, s = canvas.width / 780 * Math.max(1, 560 / canvas.clientWidth) * Math.pow(scale, 0.5);
    function begin(q) { p = q; gl.useProgram(q.program); gl.uniformMatrix4fv(q.cam, false, camera); if (q.ra) { gl.uniform1f(q.ra, rise); gl.uniform1f(q.rb, fall); } }
    begin(G.soft); gl.depthMask(false); attrib(p.p, G.quad, 2); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.depthMask(true);
    begin(G.wall); gl.uniform1f(p.time, calm ? 0 : time);
    G.walls.forEach(function (w) { gl.uniform1f(p.light, w.light); gl.bindTexture(gl.TEXTURE_2D, w.t); attrib(p.p, w.b, 3, 32, 0); attrib(p.t, w.b, 2, 32, 12); attrib(p.k, w.b, 3, 32, 20); gl.drawArrays(gl.TRIANGLES, 0, w.n); });
    gl.disableVertexAttribArray(p.t); gl.disableVertexAttribArray(p.k);
    begin(G.land); gl.uniform1i(p.map, 0); gl.uniform1i(p.farm, 1); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, G.farm); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, G.map); gl.uniform1f(p.sown, calm ? 1 : Math.max(0, Math.min(1, (age - AT.farm) / 1.5))); attrib(p.o, G.way, 1); attrib(p.p, G.pos, 3); attrib(p.s, G.nor, 2); attrib(p.a, G.now, 1); attrib(p.b, G.old, 1);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, G.idx); gl.drawElements(gl.TRIANGLES, G.n, gl.UNSIGNED_INT, 0);
    [p.s, p.a, p.b, p.o].forEach(function (l) { gl.disableVertexAttribArray(l); });
    begin(G.body); attrib(p.p, G.thing, 3, 24, 0); attrib(p.c, G.thing, 3, 24, 12); attrib(p.a, G.tnow, 1); attrib(p.b, G.told, 1); gl.drawArrays(gl.TRIANGLES, 0, G.things);
    [p.c, p.a, p.b].forEach(function (l) { gl.disableVertexAttribArray(l); });
    if (now && G.props) { begin(G.grow); gl.uniform1f(p.age, calm ? 1e3 : age); attrib(p.p, G.prop, 3, 40, 0); attrib(p.c, G.prop, 3, 40, 12); attrib(p.o, G.prop, 3, 40, 24); attrib(p.t, G.prop, 1, 40, 36); gl.drawArrays(gl.TRIANGLES, 0, G.props); [p.c, p.o, p.t].forEach(function (l) { gl.disableVertexAttribArray(l); }); }
    o = []; currents(dt, o); points(o, 4.4 * s);
    if (now && !calm && age > AT.plant + 0.7) { o = []; now.plants.forEach(function (v) { for (var k = 0; k < 16; k++) { var u = (time * 0.22 + k / 16) % 1, c = k % 2, co = Math.cos(0.32) * 1.6, si = Math.sin(0.32) * 1.6, lx = c ? 5.6 : 4, lz = -1.6; o.push(v.c % W + lx * co - lz * si + u * 9, high(v.c) + LIFT * rise + (c ? 13.8 : 16.8) + u * 10, ((v.c / W) | 0) + lx * si + lz * co - u * 3, 0.7 + u * 2.2, 0.52, 0.54, 0.57); } }); gl.depthMask(false); points(o, 8 * s, 0, 0.16); gl.depthMask(true); }
    if (now) {
      var dirty = clock < 0 ? -1 : clock;
      o = []; trace.forEach(function (q) { if (q[1] > dirty) return; var a = spot(q[0], 0, LIFT * rise + 0.35), b = spot(q[0], 0.5, LIFT * rise + 0.35); o.push(a[0], a[1], a[2], q[2], q[3], q[4], q[5], b[0], b[1], b[2], q[2], q[3], q[4], q[5]); if (scale > 1.8) [0.25, 0.75].forEach(function (u) { a = spot(q[0], u, LIFT * rise + 0.35); o.push(a[0], a[1], a[2], q[2], q[3], q[4], q[5]); }); }); points(o, 7 * s, 0, 0.8);
      o = []; travel(drops, o, [34, 150, 240], 1); points(o, 6 * s);
      o = []; travel(dirt, o, null, 1); points(o, 8 * s);
      o = rainfall(); if (o.length) { begin(G.drop); refill(G.free, new Float32Array(o)); attrib(p.p, G.free, 4); gl.drawArrays(gl.TRIANGLES, 0, o.length / 4); }
      gl.disable(gl.DEPTH_TEST);
      var pulse = calm ? 0.3 : (time * 0.7) % 1;
      if (clock > 0.1) { now.villages.forEach(function (v) { ringAt(v.c, (22 + 34 * pulse) * s, KIND[1], 1 - pulse); }); now.plants.forEach(function (v) { ringAt(v.c, (22 + 34 * pulse) * s, KIND[2], 1 - pulse); }); }
      if (guided && rise > 0.9) tour.forEach(function (c) { if (c !== now.outlet) { ringAt(c, (12 + 30 * pulse) * s, [31, 56, 100], 1 - pulse); ringAt(c, 13 * s, [31, 56, 100], 0.9); } });
      if (hover >= 0 && hover !== now.outlet) { ringAt(hover, 20 * s, [31, 56, 100], 1); ringAt(hover, 12 * s, [255, 255, 255], 1); }
      now.wells.forEach(function (q) { if (q.bad) ringAt(q.c, (20 + 36 * pulse) * s, [196, 32, 36], 1 - pulse); });
      var w = spot(now.outlet, 0, LIFT * rise + 1.2); points([w[0], w[1], w[2], 1, 31 / 255, 56 / 255, 100 / 255], 14 * s, 1);
      gl.enable(gl.DEPTH_TEST);
    }
    tags();
  }
  function flat() {                                       // without WebGL: the same map from above
    var g = canvas.getContext("2d"); if (!g) return;
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(base, 0, 0, canvas.width, canvas.height);
    var k = canvas.width / W; g.scale(k, k);
    if (now) { g.fillStyle = "rgba(31,56,100,0.3)"; now.cells.forEach(function (c) { g.fillRect(c % W, (c / W) | 0, 1.05, 1.05); }); g.fillStyle = "rgba(232,196,96,0.85)"; now.cells.forEach(function (c) { if (field[c]) g.fillRect(c % W, (c / W) | 0, 1.05, 1.05); }); }
    function disc(c, r, col) { g.fillStyle = col; g.beginPath(); g.arc(c % W, (c / W) | 0, r, 0, 7); g.fill(); }
    villages.forEach(function (v) { disc(v.c, 2.4, css(KIND[1])); }); if (now) { now.plants.forEach(function (v) { disc(v.c, 2.8, css(KIND[2])); }); now.wells.forEach(function (v) { disc(v.c, 2.4, "#fff"); disc(v.c, 1.7, v.bad ? "#c42024" : "#1c6aa6"); }); disc(now.outlet, 2.8, "#1f3864"); }
  }

  /* ---------- Labels in the model ---------- */

  var layerBox = document.createElement("div"); layerBox.className = "tags"; layerBox.setAttribute("aria-hidden", "true"); box.insertBefore(layerBox, canvas.nextSibling);
  function tag(cls) { var e = document.createElement("div"); e.className = "tag " + cls; e.innerHTML = "<b></b><span></span>"; layerBox.appendChild(e); return e; }
  var DROP = '<svg viewBox="0 0 24 24"><path d="M12 3.500s6 6.700 6 10.700a6 6 0 0 1-12 0C6 10.200 12 3.500 12 3.500z"/></svg>';
  var tOut = tag("out"), tKind = [tag("k0"), tag("k1"), tag("k2")], tWell = [0, 1, 2].map(function () { var e = document.createElement("div"); e.className = "tag wp"; e.innerHTML = "<i>" + DROP + "</i><em></em>"; layerBox.appendChild(e); return e; }), spots = [], taken = [];
  function words(e, a, b) { if (e._a !== a) { e._a = a; e.firstChild.textContent = a; } if (e._b !== b) { e._b = b; e.lastChild.textContent = b; } }
  function place(e, c, on, lift, up, tall, w) {
    if (!on || c < 0 || !gl) { if (e._on !== 0) { e._on = 0; e.style.opacity = 0; } return; }
    var p = spot(c, 0, lifted(c) + lift), q = screen(p), x = q[0] * canvas.clientWidth, y = q[1] * canvas.clientHeight, x0 = x, mid = false, flip = false;
    if (!w) { if (!e._w || e._for !== e._a + e._b) { e._for = e._a + e._b; e._w = Math.max(e.firstChild.offsetWidth, e.lastChild.offsetWidth) + 6; } w = e._w; } else { x0 = x - w / 2; mid = true; }
    function free(x, u) { return taken.every(function (k) { return x >= k[0] + k[2] || x + w <= k[0] || y - u - tall >= k[1] || y - u <= k[1] - k[3]; }); }
    for (var i = 0, u0 = up; i < 9; i++) { up = u0 + i * 13; if (free(x0, up)) break; if (!mid && free(x - w, up)) { flip = true; x0 = x - w; break; } }   // right, left, then higher
    if (!mid && e._flip !== flip) { e._flip = flip; e.classList.toggle("flip", flip); }
    taken.push([x0, y - up, w, tall]); e.style.setProperty("--up", up.toFixed(0) + "px");
    e.style.transform = "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px)"; if (e._on !== 1) { e._on = 1; e.style.opacity = 1; }
  }
  function tags() {
    if (!now) return; taken = []; var wide = canvas.clientWidth > 520, a = calm ? 1e3 : age, fresh = false;
    now.wells.forEach(function (q) { var bad = clock > q.at; if (bad !== !!q.bad) { q.bad = bad; fresh = true; } });
    tWell.forEach(function (e, i) { var q = now.wells[i]; if (q) { e.classList.toggle("bad", !!q.bad); var m = q.bad ? num(q.at, 1) + " h" : ""; if (e._m !== m) { e._m = m; e.lastChild.textContent = m; } } place(e, q ? q.c : -1, q && a > AT.wells + 0.5 + i * 0.2, 4.4, 9, 24, q && q.bad ? 46 : 24); });
    words(tOut, L("Outlet", "Auslass"), num(now.area, 2) + " km²"); place(tOut, now.outlet, wide && rise > 0.8, 2, 20, 36);
    [AT.farm + 0.5, AT.village, AT.plant + 0.4].forEach(function (s, i) { place(tKind[i], spots[i], wide && a > s && clock < now.end * 0.97, i === 2 ? 17 : 3, 22, 36); });
    if (fresh && gl) grown();
  }
  function grown() { var v = props(); refill(G.prop, v); G.props = v.length / 10; }
  function mark() {                                       // one example of each kind of source gets a label
    var field1 = -1, best = -1; now.cells.forEach(function (c) { if (!field[c] || !inside(c, 6)) return; var s = 0; for (var d = 0; d < 8; d++) { var n = c + 5 * (DY[d] * W + DX[d]); if (field[n] && now.steps[n] >= 0) s++; } s += toStream[c] * 0.05; if (s > best) { best = s; field1 = c; } });
    var v = now.villages.slice().sort(function (a, b) { return b.people - a.people; })[0], p = now.plants[0]; spots = [field1, v ? v.c : -1, p ? p.c : -1];
    words(tKind[0], L("Farmland", "Ackerland"), L("diffuse source", "diffuse Quelle")); if (v) words(tKind[1], L("Village, ", "Dorf, ") + num(v.people, 0) + L(" people", " Einwohner"), L("point source", "Punktquelle")); words(tKind[2], L("Factory", "Fabrik"), L("point source", "Punktquelle"));
  }

  /* ---------- Panel: text that types itself, charts that draw themselves ---------- */

  var NS = "http://www.w3.org/2000/svg", panel = box.querySelector(".panel"), profile = document.getElementById("profile"), typed = [];
  function el(name, attrs, parent, text) { var e = document.createElementNS(NS, name); for (var k in attrs) e.setAttribute(k, attrs[k]); if (text !== undefined) e.textContent = text; if (parent) parent.appendChild(e); return e; }
  function div(cls, parent, tagName) { var e = document.createElement(tagName || "div"); if (cls) e.className = cls; parent.appendChild(e); return e; }
  var left = div("p-text", panel), right = div("p-charts", panel);
  var pArea = div("p-area", left, "p"), pRows = [0, 1, 2].map(function () { return div("p-row", left, "p"); }), pHead = div("p-head", right, "p"), pSrc = [0, 1, 2].map(function (i) { return div("p-row p-src s" + i, right, "p"); });
  var fHead = div("p-head wide", panel, "p"), fSvg = el("svg", { viewBox: "0 0 330 96", class: "wide" }, panel);
  var gHead = div("p-head", profile, "p"), plot = div("plot", profile), gCan = div("", plot, "canvas"), gSvg = el("svg", { "aria-hidden": "true" }, plot), key = div("rocks", profile, "ul"), note = div("scale", profile, "p");
  function type(e, text, at, value) { var a = div("", e, "span"), b = value ? div("v", e, "span") : null; typed.push([a, text, at, b, value || ""]); }
  function typing() {                                     // 42 characters per second, with a cursor
    typed.forEach(function (q) {
      var full = q[1] + q[4], n = calm ? full.length : Math.max(0, Math.min(full.length, Math.floor((age - q[2]) * 42))); if (q.n === n) return; q.n = n;
      q[0].textContent = full.slice(0, Math.min(n, q[1].length)); if (q[3]) q[3].textContent = n > q[1].length ? full.slice(q[1].length, n) : ""; q[0].parentNode.classList.toggle("on", n > 0);
      var c = n > 0 && n < full.length; q[0].classList.toggle("cur", c && n <= q[1].length); if (q[3]) q[3].classList.toggle("cur", c && n > q[1].length);
    });
  }
  function nice(v) { var p = Math.pow(10, Math.floor(Math.log10(v))), m = v / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; }
  var X0 = 24, X1 = 322, Y0 = 56, Y1 = 8, tip = {}, rocks = null;
  function tons(kg) { return kg < 100 ? num(kg, 0) + " kg" : num(kg / 1000, 1) + " t"; }
  function report() {
    typed = []; [pArea, fHead, pHead, gHead].concat(pRows, pSrc).forEach(function (e) { e.textContent = ""; e.classList.remove("on"); });
    type(pArea, num(now.area, 2) + " km²", 0.25);
    type(pRows[0], L("Mean slope ", "Neigung "), 0.5, num(now.slope, 1) + "°"); type(pRows[1], L("Longest flow path ", "Längster Fließweg "), 0.8, num(now.path, 1) + " km"); type(pRows[2], L("Peak flow ", "Abflussspitze "), 1.2, num(now.peak, now.peak < 10 ? 1 : 0) + " m³/s");
    type(pHead, L("Nitrogen per year from", "Stickstoff pro Jahr aus"), AT.farm);
    type(pSrc[0], L("Farmland ", "Ackerland ") + num(now.farm * CELL * CELL / 1e4, 0) + " ha ", AT.farm + 0.5, tons(now.farm * FARM));
    if (now.villages.length) type(pSrc[1], now.villages.length + (now.villages.length === 1 ? L(" village ", " Dorf ") : L(" villages ", " Dörfer ")), AT.village, tons(now.people * PERSON));
    if (now.plants.length) type(pSrc[2], now.plants.length + (now.plants.length === 1 ? L(" factory ", " Fabrik ") : L(" factories ", " Fabriken ")), AT.plant, now.plants.length ? L("n/a", "k. A.") : "");
    type(fHead, L("Flow at the outlet in m³/s, hours after the rain begins", "Abfluss am Auslass in m³/s, Stunden nach Regenbeginn"), 1.5); type(gHead, L("Geological section along the longest flow path, from the divide (A) to the outlet (B)", "Geologischer Schnitt entlang des längsten Fließwegs, von der Wasserscheide (A) zum Auslass (B)"), 1.8);
    // Flow, and below it the time in which water from each source passes the outlet
    var s = fSvg, top = nice(now.peak * 1.02), T = Math.max(2, Math.ceil(now.end * 2) / 2), step = T > 5 ? 2 : 1, d = "", i; s.textContent = "";
    function X(t) { return X0 + (X1 - X0) * t / T; }
    [0, top / 2, top].forEach(function (v) { var y = Y0 + (Y1 - Y0) * v / top; el("line", { x1: X0, x2: X1, y1: y, y2: y, class: v ? "grid" : "axis" }, s); if (v !== top / 2) el("text", { x: X0 - 5, y: y + 3.5, class: "end" }, s, num(v, v % 1 ? 1 : 0)); });
    for (i = 0; i <= T + 1e-6; i += step) { el("line", { x1: X(i), x2: X(i), y1: Y0, y2: Y0 + 4, class: "axis" }, s); el("text", { x: X(i), y: 94, class: i > T * 0.97 ? "end" : "mid" }, s, num(i, 0)); }
    for (i = 0; i < now.q.length && i * now.dt <= T; i++) d += (i ? "L" : "M") + X(i * now.dt).toFixed(1) + " " + (Y0 + (Y1 - Y0) * now.q[i] / top).toFixed(1);
    var id = el("clipPath", { id: "storm-clip" }, s); tip.clip = el("rect", { x: 0, y: 0, width: 0, height: 96 }, id);
    tip.ghost = el("path", { d: d, class: "ghost", pathLength: 1 }, s);
    now.windows.forEach(function (w, j) { if (w) el("line", { x1: X(Math.min(T, w[0])), x2: X(Math.min(T, w[1])), y1: 66 + j * 7, y2: 66 + j * 7, class: "win", stroke: css(KIND[j]), opacity: 0.28 }, s); });
    var g = el("g", { "clip-path": "url(#storm-clip)" }, s); el("path", { d: d + "L" + X(now.q.length * now.dt) + " " + Y0 + "L" + X0 + " " + Y0 + "Z", class: "fill" }, g); el("path", { d: d, class: "line" }, g);
    now.windows.forEach(function (w, j) { if (w) el("line", { x1: X(Math.min(T, w[0])), x2: X(Math.min(T, w[1])), y1: 66 + j * 7, y2: 66 + j * 7, class: "win", stroke: css(KIND[j]) }, g); });
    tip.q = el("circle", { r: 3.4, class: "dot" }, s); tip.T = T; tip.top = top; tip.X = X; rocks = null;
    var n = now.farm * FARM / 1000 + now.people * PERSON / 1000;
    say.textContent = L("Catchment of ", "Einzugsgebiet von ") + num(now.area, 2) + L(" square kilometers. Nitrogen from farmland and villages upstream: ", " Quadratkilometern. Stickstoff aus Ackerland und Dörfern oberhalb: ") + num(n, 1) + L(" tons per year.", " Tonnen pro Jahr.");
    follow();
  }

  /* ---------- Geological section with scales: the rock under the longest flow path ---------- */

  function swatch(l) { var c = document.createElement("canvas"), g, im; c.width = 60; c.height = 32; g = c.getContext("2d"); im = g.createImageData(60, 32); for (var y = 0; y < 32; y++) for (var x = 0; x < 60; x++) { var m = sign(l, x * 0.42, (32 - y) * 0.42 + (l ? LIMIT[l - 1] : -60)), o = 4 * (y * 60 + x); for (var i = 0; i < 3; i++) im.data[o + i] = ROCK[l].c[i] * m; im.data[o + 3] = 255; } g.putImageData(im, 0, 0); return c; }
  function build2(w, h, r) {
    var L0 = now.line, K = now.path * 1000, c = document.createElement("canvas"); c.width = w * r; c.height = h * r;
    var g = c.getContext("2d"), im = g.createImageData(c.width, c.height), span = Math.max(220, (now.top - now.low) * 0.9), step = nice((now.top - now.low + span) / 4.5), m0 = now.low - span, m1 = now.top + (now.top - m0) * 0.1;   // meters
    var surf = [], table = [], sky = new Float32Array(c.width), used = {}, k = 0, ref = 0, i, px, py;
    for (i = 0; i < L0.length; i++) if (acc[L0[i]] >= STREAM) { ref = i; break; }
    now.cells.forEach(function (q) { var x = Math.round((1 - now.d[q] / K) * (c.width - 1)); if (x >= 0) sky[x] = Math.max(sky[x], dem[q]); });
    for (var pass = 0; pass < 2; pass++) { var copy = sky.slice(), n = Math.round(c.width / (pass ? 22 : 45)); for (px = 0; px < c.width; px++) { var v = 0, cnt = 0; for (i = -n; i <= n; i++) if (copy[px + i] > 0) { v = pass ? v + copy[px + i] : Math.max(v, copy[px + i]); cnt++; } sky[px] = pass ? v / Math.max(1, cnt) : v; } }
    function row(m) { return (m1 - m) / (m1 - m0) * c.height; }
    for (px = 0; px < c.width; px++) {
      var left = K * (1 - px / c.width); while (k < L0.length - 1 && now.d[L0[k]] > left) k++;
      var q = L0[k], q2 = L0[Math.max(0, k - 1)], f = now.d[q2] > now.d[q] ? Math.max(0, Math.min(1, (left - now.d[q]) / (now.d[q2] - now.d[q]))) : 0, x = q % W + (q2 % W - q % W) * f, z = ((q / W) | 0) + (((q2 / W) | 0) - ((q / W) | 0)) * f, s = dem[q] + (dem[q2] - dem[q]) * f;
      surf.push(s); table.push(k < ref ? dem[L0[ref]] - 6 + (s - dem[L0[ref]]) * 0.5 : s - 6);
      var prev = -1, fsign = 0;
      for (py = Math.max(0, Math.floor(row(Math.max(s, sky[px])))); py < c.height; py++) {
        var m = m1 - py / c.height * (m1 - m0), y = (m - lo) * VE, o = 4 * (py * c.width + px), col, a = 1;
        if (m > s) { col = mix([206, 220, 206], [232, 240, 232], (m - s) / Math.max(30, sky[px] - s)); }   // slopes of the valley behind the section
        else {
          var t = depthIn(x, y, z), l = layer(t), ft = fault(x, y, z) > 0; used[l] = 1; col = ROCK[l].c; a = sign(l, px / r * 0.36, t * 1.15 + 60);
          if (prev >= 0 && ft !== fsign) { col = [120, 20, 26]; a = 1; } else if (prev >= 0 && l !== prev) { col = [70, 62, 72]; a = 1; } else { a *= 0.97 + 0.03 * Math.sin(t * 2.1); if (m < table[px]) col = mix(col, [52, 132, 200], 0.2); }
          prev = l; fsign = ft;
        }
        im.data[o] = col[0] * a; im.data[o + 1] = col[1] * a; im.data[o + 2] = col[2] * a; im.data[o + 3] = 255;
      }
    }
    g.putImageData(im, 0, 0);
    var at = {}; L0.forEach(function (q, i) { at[q] = i; });
    function join(c0) { var q = c0; while (at[q] === undefined) q = down[q]; return 1 - now.d[q] / K; }
    var joins = now.villages.map(function (v) { return [join(v.c), 1]; }).concat(now.plants.map(function (v) { return [join(v.c), 2]; }));
    if (now.farm) { var fs = now.cells.filter(function (q) { return field[q]; }); for (i = 0; i < 6; i++) joins.push([join(fs[Math.floor(fs.length * (i + 0.5) / 6)]), 0]); }
    return { w: w, h: h, r: r, c: c, surf: surf, table: table, joins: joins, m0: m0, m1: m1, step: step, used: used, wells: now.wells.map(function (v) { return 1 - now.d[v.r] / K; }), km: now.path };
  }
  var ML = 46, MB = 22, MT = 4;
  function frameOf(R) {                                   // axes, grid and names around the rock
    var s = gSvg, w = ML + R.w + 2, h = MT + R.h + MB, v, km = R.km > 12 ? 2 : R.km > 4 ? 1 : 0.5, over = (R.h / (R.m1 - R.m0)) / (R.w / (R.km * 1000)); s.textContent = ""; s.setAttribute("viewBox", "0 0 " + w + " " + h);
    function Y(m) { return MT + (R.m1 - m) / (R.m1 - R.m0) * R.h; }
    for (v = Math.ceil(R.m0 / R.step) * R.step; v <= R.m1; v += R.step) { el("line", { x1: ML - 5, x2: ML, y1: Y(v), y2: Y(v), class: "axis" }, s); el("text", { x: ML - 8, y: Y(v) + 4, class: "end" }, s, num(Math.abs(v) < 1 ? 0 : v, 0)); }
    el("path", { d: "M" + ML + " " + MT + "V" + (MT + R.h) + "H" + (ML + R.w), class: "axis frame" }, s);
    for (v = 0; v <= R.km + 1e-6; v += km) { var x = ML + R.w * v / R.km; el("line", { x1: x, x2: x, y1: MT + R.h, y2: MT + R.h + 5, class: "axis" }, s); if (R.w * (R.km - v) / R.km > 46 || v === 0) el("text", { x: x, y: MT + R.h + 17, class: "mid" }, s, num(v, km < 1 ? 1 : 0)); }
    el("text", { x: ML + R.w, y: MT + R.h + 17, class: "end" }, s, num(R.km, 1) + " km");
    note.textContent = (L("Distance from the divide. Heights in meters above sea level. Vertical exaggeration ", "Entfernung von der Wasserscheide. Höhen in Metern über dem Meer. Überhöhung ") + num(over, 1) + (DE ? "-fach." : " times."));
    [["A", 12, R.surf[Math.round(12 * R.r)]], ["B", R.w - 9, R.surf[R.surf.length - 4]]].forEach(function (q) { el("text", { x: ML + q[1], y: Y(q[2]) - 9, class: "mid end-name" }, s, q[0]); });
    var i = Math.round(R.table.length * 0.07), tx = ML + i / R.r, ty = Y(R.table[i]); el("path", { d: "M" + (tx - 6) + " " + (ty - 10) + "H" + (tx + 6) + "L" + tx + " " + (ty - 1) + "Z", class: "level" }, s);
    key.textContent = "";
    function item(html, text) { var li = div("", key, "li"); if (typeof html === "string") li.innerHTML = html; else li.appendChild(html); li.appendChild(document.createTextNode(text)); }
    [5, 4, 3, 2, 1, 0].forEach(function (l) { if (R.used[l]) item(swatch(l), DE ? ROCK[l].de : ROCK[l].en); });
    item('<svg viewBox="0 0 30 16"><path d="M0 9H30" stroke="#0f5fae" stroke-width="2" stroke-dasharray="6 4"/><path d="M10 0H20L15 8Z" fill="#0f5fae"/></svg>', L("Groundwater table", "Grundwasserspiegel"));
    item('<svg viewBox="0 0 30 16"><path d="M10 16L20 0" stroke="#78141a" stroke-width="2.600"/></svg>', L("Fault", "Störung"));
    item('<svg viewBox="0 0 30 16"><circle cx="5" cy="8" r="4.500" fill="' + css(KIND[0]) + '"/><circle cx="15" cy="8" r="4.500" fill="' + css(KIND[1]) + '"/><circle cx="25" cy="8" r="4.500" fill="' + css(KIND[2]) + '"/></svg>', L("Farmland, village, factory", "Ackerland, Dorf, Fabrik"));
    item('<svg viewBox="0 0 30 16"><path d="M4 0V16M11 0V16" stroke="#1c6aa6" stroke-width="2"/><path d="M19 0V16M26 0V16" stroke="#c42024" stroke-width="2"/></svg>', L("Well, clean or polluted", "Brunnen, sauber oder belastet"));
  }
  function section() {
    var r = Math.min(2, window.devicePixelRatio || 1), w = plot.clientWidth - ML - 2, h = plot.clientHeight - MB - MT; if (w < 60) return;
    if (!rocks || rocks.w !== w || rocks.h !== h) { rocks = build2(w, h, r); gCan.width = w * r; gCan.height = h * r; frameOf(rocks); }
    var ctx = gCan.getContext("2d"), R = rocks, S = R.r, show = calm ? 1 : Math.max(0, Math.min(1, (age - 1.9) / 1.6)), PW = w * r, Y = function (v) { return (R.m1 - v) / (R.m1 - R.m0) * h * r; };
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, PW, h * r); gSvg.style.opacity = Math.min(1, show * 2); if (!show) return;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, PW * show, h * r); ctx.clip(); ctx.drawImage(R.c, 0, 0);
    ctx.strokeStyle = "#0f5fae"; ctx.lineWidth = 1.4 * S; ctx.setLineDash([7 * S, 4.5 * S]); ctx.beginPath(); for (var i = 0; i < PW; i += 3) ctx.lineTo(i, Y(R.table[i])); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = "#2f4a22"; ctx.lineWidth = 2 * S; ctx.beginPath(); for (i = 0; i < PW; i += 2) ctx.lineTo(i, Y(R.surf[i])); ctx.stroke();
    // Wells: casing down to the groundwater, screen in its lower half
    R.wells.forEach(function (u, n) {
      var x = Math.min(0.985, u) * PW, j = Math.min(R.surf.length - 1, Math.floor(x)), a = Y(R.surf[j]) - 7 * S, b = Y(R.surf[j]) + h * r * 0.2, q = now.wells[n], col = q.bad ? "#c42024" : "#1c6aa6"; if (!calm && age < AT.wells + n * 0.2) return;
      ctx.fillStyle = "#fff"; ctx.fillRect(x - 3.4 * S, a, 6.8 * S, b - a); ctx.strokeStyle = col; ctx.lineWidth = 1.8 * S; ctx.strokeRect(x - 3.4 * S, a, 6.8 * S, b - a); ctx.beginPath(); for (var k = (a + b) / 2; k < b - 2 * S; k += 4 * S) { ctx.moveTo(x - 3.4 * S, k); ctx.lineTo(x + 3.4 * S, k); } ctx.stroke(); ctx.fillStyle = col; ctx.fillRect(x - 5 * S, a - 3 * S, 10 * S, 3.4 * S);
    });
    // Seepage: down to the groundwater, then with it toward the outlet
    if (clock > 0.2 || calm) R.joins.forEach(function (j, n) {
      var x0 = Math.min(0.94, j[0]) * PW, a = R.surf[Math.floor(x0)], b = R.table[Math.floor(x0)] - 8, x1 = Math.min(PW * 0.985, x0 + PW * 0.3); ctx.fillStyle = css(KIND[j[1]]);
      ctx.beginPath(); ctx.arc(x0, Y(a) - 2 * S, 3.6 * S, 0, 7); ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.2 * S; ctx.stroke();
      for (var m = 0; m < 5; m++) { var u = calm ? (m + 0.5) / 5 : ((time * 0.09 + m / 5 + n * 0.13) % 1), x, y; if (u < 0.2) { x = x0; y = a + (b - a) * u / 0.2; } else { x = x0 + (x1 - x0) * (u - 0.2) / 0.8; y = R.table[Math.min(R.table.length - 1, Math.floor(x))] - 8 - 16 * Math.sin((u - 0.2) / 0.8 * Math.PI) * (1 + (n % 3)); } ctx.globalAlpha = 0.85 * Math.min(1, (1 - u) * 4); ctx.beginPath(); ctx.arc(x, Y(y), 2 * S, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
    });
    ctx.restore();
  }
  function follow() {                                     // the point that moves with the storm
    var t = clock < 0 ? (calm ? tip.T : 0) : Math.min(tip.T, clock), i = Math.min(now.q.length - 1, Math.round(t / now.dt)), x = tip.X(t);
    tip.clip.setAttribute("width", x); tip.q.setAttribute("cx", x); tip.q.setAttribute("cy", Y0 + (Y1 - Y0) * now.q[i] / tip.top); tip.q.style.display = clock < 0 || clock >= now.end ? "none" : "";
    var u = calm ? 1 : Math.max(0, Math.min(1, (age - 1.2) / 1.1)); tip.ghost.style.strokeDasharray = u < 1 ? u + " 2" : "none"; tip.ghost.style.opacity = u > 0 ? 1 : 0;
  }

  /* ---------- Choosing an outlet ---------- */

  var say = box.querySelector("output"), sway = 0, age = 0, hover = -1;
  function snap(c, r) {                                   // strongest stream cell nearby
    var x = c % W, y = (c / W) | 0, best = -1, value = 0;
    for (var j = -r; j <= r; j++) for (var i = -r; i <= r; i++) {
      var q = (y + j) * W + x + i, d = Math.hypot(i, j);
      if (d > r || x + i < 3 || y + j < 3 || x + i > W - 4 || y + j > H - 4 || acc[q] < STREAM) continue;
      var v = 1 / (1 + d * d / 12) * Math.pow(acc[q], 0.25); if (v > value) { value = v; best = q; }
    }
    while (best >= 0 && acc[best] < 1000 && down[best] >= 0 && inside(down[best], 3)) best = down[best];   // follow a brook down to the next river
    return best;
  }
  function choose(c) {
    if (c < 0 || now && now.outlet === c) return;
    before = now; now = study(c); fall = before ? rise : 0; rise = calm ? 1 : 0;
    if (gl) {
      var a = new Float32Array(N), b = new Float32Array(N); now.cells.forEach(function (q) { a[q] = 1; }); if (before) before.cells.forEach(function (q) { if (!a[q]) b[q] = 1; });
      refill(G.now, a); refill(G.old, b); refill(G.tnow, new Float32Array(G.cell.map(function (q) { return a[q]; }))); refill(G.told, new Float32Array(G.cell.map(function (q) { return b[q]; })));
      var way = new Float32Array(N).fill(1), far = 0; now.cells.forEach(function (q) { far = Math.max(far, now.d[q]); }); now.cells.forEach(function (q) { way[q] = now.d[q] / Math.max(1, far); }); refill(G.way, way);
    }
    clock = -1; age = 0; polluted(); mark(); report(); if (gl) grown();
    if (calm) { fall = 0; clock = now.end * 0.9; typing(); follow(); section(); draw(0); }
  }
  // Outlets of the opening tour: large catchments with sources, far from each other
  var tour = (function () {
    var open = new Uint8Array(N), list = [], all = [], c;
    for (var k = N - 1; k >= 0; k--) { c = order[k]; if (!inside(c, 5)) open[c] = 1; if (open[c] && down[c] >= 0) open[down[c]] = 1; }
    for (c = 0; c < N; c++) if (!open[c] && acc[c] > 2200 && first[c] < 1e8) all.push(c);
    all.sort(function (a, b) { return acc[b] - acc[a]; });
    all.forEach(function (c) { if (list.length < 3 && list.every(function (q) { return Math.hypot(q % W - c % W, ((q / W) | 0) - ((c / W) | 0)) > 75; })) list.push(c); });
    return list;
  })();
  var next = 0, guided = true, running = false, last = 0, drag = null, hold = 0;

  var quality = 2, slow = 0;
  function frame(ms) {
    if (!running) return;
    var dt = Math.min(0.06, (ms - last) / 1000); slow += ((ms - last) - slow) * 0.06; last = ms; age += dt;
    if (slow > 55 && quality > 0.6) { quality = quality > 1 ? 1 : 0.6; slow = 0; size(); }
    rise += (1 - rise) * Math.min(1, dt * 4.5); fall *= Math.max(0, 1 - dt * 6); if (fall < 0.004) fall = 0;
    if (!drag) sway = 0.09 * Math.sin(ms / 5200) / Math.pow(scale, 2);
    if (clock < 0 && age > AT.storm) { storm(); hold = 0; }
    if (clock >= 0 && clock < now.end + 0.2) clock += dt * PACE * Math.max(1, now.end / 4.5); else if (clock >= 0) { hold += dt; if (hold > 7) { if (guided) { next = (next + 1) % tour.length; choose(tour[next]); } else { clock = -1; age = 6; } } }
    typing(); follow(); section(); draw(dt); requestAnimationFrame(frame);
  }
  function start() { if (!running && !calm) { running = true; last = performance.now(); requestAnimationFrame(frame); } }
  function size() {
    var w = canvas.clientWidth, h = canvas.clientHeight, r = Math.min(quality, window.devicePixelRatio || 1); if (!w) return;
    canvas.width = Math.round(w * r); canvas.height = Math.round(h * r); aspect = w / h;
    var narrow = w < 560; zoom = narrow ? Math.max(1, 1.42 / aspect) * 0.94 : Math.max(1, 1.24 / aspect) * 1.1; shift = narrow ? [0, 0] : [0, 0.095]; draw(0); if (calm) section();
  }
  function at(ev) { var b = canvas.getBoundingClientRect(); return [(ev.clientX - b.left) / b.width, (ev.clientY - b.top) / b.height]; }
  function under(ev) { var p = at(ev), c = pick(p[0], p[1]); return c < 0 ? -1 : snap(c, 20); }
  canvas.addEventListener("pointerdown", function (ev) {
    touch[ev.pointerId] = [ev.clientX, ev.clientY]; var ids = Object.keys(touch);
    if (ids.length === 2) { drag = null; pinch = { d: gap(), from: want }; return; }
    var p = at(ev); drag = { x: ev.clientX, y: ev.clientY, yaw: yaw + sway, pitch: pitch, moved: false, pan: gl && (scale > 1.05) !== ev.shiftKey ? plane(p[0], p[1], TOP / 2) : null };
  });
  function gap() { var k = Object.keys(touch), a = touch[k[0]], b = touch[k[1]]; return Math.hypot(a[0] - b[0], a[1] - b[1]); }
  canvas.addEventListener("pointermove", function (ev) { if (drag || ev.pointerType !== "mouse") return; hover = under(ev); canvas.style.cursor = hover >= 0 ? "pointer" : "grab"; if (calm) draw(0); });
  canvas.addEventListener("pointerleave", function () { hover = -1; });
  window.addEventListener("pointermove", function (ev) {
    if (touch[ev.pointerId]) touch[ev.pointerId] = [ev.clientX, ev.clientY];
    if (pinch && Object.keys(touch).length === 2) { closer(pinch.from * gap() / pinch.d / want, null); return; }
    if (!drag || !gl) return;
    var dx = ev.clientX - drag.x, dy = ev.clientY - drag.y; if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    drag.moved = true; hover = -1;
    if (drag.pan) { var p = at(ev), q = plane(p[0], p[1], TOP / 2); focus = [Math.max(10, Math.min(W - 10, focus[0] + drag.pan[0] - q[0])), Math.max(10, Math.min(H - 10, focus[1] + drag.pan[1] - q[1]))]; hold0 = null; camera = aim(yaw + sway); if (calm) draw(0); return; }
    yaw = drag.yaw + dx * 0.007; sway = 0; pitch = Math.max(0.35, Math.min(1.25, drag.pitch + dy * 0.005)); if (calm) draw(0);
  });
  window.addEventListener("pointerup", function (ev) {
    delete touch[ev.pointerId]; if (pinch) { if (!Object.keys(touch).length) pinch = null; return; } if (!drag) return; var d = drag; drag = null; if (d.moved || ev.target !== canvas) return;
    var s = under(ev); if (s < 0) return; guided = false; box.classList.add("used"); if (now.outlet === s) { clock = -1; age = 0; typed.forEach(function (q) { q.n = -1; }); } else choose(s);
  });
  window.addEventListener("pointercancel", function (ev) { drag = null; pinch = null; delete touch[ev.pointerId]; });

  // Zoom: wheel, two fingers, buttons, plus and minus keys. The wheel only zooms in while the page is at its top, so scrolling is never blocked
  var touch = {}, pinch = null, scrolled = 0, out = box.querySelector("[data-zoom='-1']"), into = box.querySelector("[data-zoom='1']");
  window.addEventListener("scroll", function () { scrolled = performance.now(); }, { passive: true });
  function closer(f, p) {
    want = Math.max(1, Math.min(3.6, want * f)); if (want < 1.02) want = 1; hold0 = null;
    if (f > 1) { var c = p || (now && gl ? screen(spot(now.line[Math.round(now.line.length * 0.6)], 0, LIFT * rise)) : [0.5, 0.5]); if (p) hold0 = [p[0], p[1], plane(p[0], p[1], TOP / 2), TOP / 2]; else { var q = plane(c[0], c[1], TOP / 2); focus = [focus[0] + (q[0] - focus[0]) * 0.45, focus[1] + (q[1] - focus[1]) * 0.45]; } }
    box.classList.toggle("near", want > 1); out.disabled = want <= 1; into.disabled = want >= 3.6; if (calm) draw(0);
  }
  canvas.addEventListener("wheel", function (ev) {
    if (!gl) return; var f = Math.exp(-ev.deltaY * (ev.deltaMode ? 0.05 : ev.ctrlKey ? 0.01 : 0.0022)), close = f > 1;
    if (!ev.ctrlKey && (close ? want <= 1 && (window.scrollY > 2 || performance.now() - scrolled < 350) : want <= 1)) return;
    ev.preventDefault(); closer(f, at(ev));
  }, { passive: false });
  [out, into].forEach(function (b) { b.addEventListener("click", function () { closer(b === into ? 1.6 : 1 / 1.6, null); }); });
  if (gl) out.disabled = true; else out.hidden = into.hidden = true;
  canvas.addEventListener("keydown", function (ev) {
    var d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key]; if (gl && (ev.key === "+" || ev.key === "-")) { ev.preventDefault(); closer(ev.key === "+" ? 1.6 : 1 / 1.6, null); } if (!d) return;
    ev.preventDefault(); guided = false; box.classList.add("used");
    for (var k = 8; k < 60; k += 8) { var x = now.outlet % W + d[0] * k, y = ((now.outlet / W) | 0) + d[1] * k; if (x < 3 || y < 3 || x > W - 4 || y > H - 4) return; var s = snap(y * W + x, 7); if (s >= 0 && s !== now.outlet) { choose(s); return; } }
  });

  function begin() {
    if (gl) build(); else canvas.style.aspectRatio = "3 / 2";
    choose(tour[0]); size();
    if (window.ResizeObserver) new ResizeObserver(size).observe(canvas); else window.addEventListener("resize", size);
    if (window.IntersectionObserver) {
      var seen = false, check = function () { if (seen && !box.closest(".under")) start(); else running = false; };
      new IntersectionObserver(function (e) { seen = e[e.length - 1].isIntersecting; check(); }).observe(canvas); document.addEventListener("cover", check);
    } else start();
  }
  // The names of the rocks are drawn with the font of the page
  if (document.fonts && document.fonts.load) Promise.race([document.fonts.load("600 30px Barlow"), new Promise(function (r) { setTimeout(r, 1200); })]).then(begin, begin); else begin();
  if (!gl) box.classList.add("flat");
  canvas.addEventListener("webglcontextlost", function (ev) { ev.preventDefault(); running = false; });
  canvas.addEventListener("webglcontextrestored", function () { var c = now.outlet; build(); now = null; choose(c); start(); });
})();
