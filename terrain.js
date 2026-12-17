/*
  Güzelhisar basin in three dimensions. No libraries. The grids are in terrain-data.js and come from the
  maps of the master's thesis of 2023: relief, stream network, land cover, settlements and sources.

  Analysis: D8 flow direction, flow accumulation, upstream search, nitrogen load of every cell,
            travel time to the outlet, discharge after a storm (time-area method)
  Drawing:  WebGL. Without WebGL the same map is shown flat.
*/
(function () {
  "use strict";
  var box = document.getElementById("model");
  if (!box || !window.TERRAIN) return;
  var DE = document.documentElement.lang.slice(0, 2) === "de", TEXTS = window.TEXTS;
  function L(en, de, tr) { return DE ? de : TEXTS ? tr || TEXTS[en] || (/^[\d.,\s]+$/.test(en) ? de : en) : en; }   // Turkish texts come from tr/texts.js
  function num(v, d) { return v.toLocaleString(DE ? "de-DE" : TEXTS ? "tr-TR" : "en-US", { minimumFractionDigits: d, maximumFractionDigits: d }); }

  /* ---------- Analysis ---------- */

  var W = 330, H = 220, N = W * H, CELL = 148.8;         // grid size, cell size in meters
  var KM2 = CELL * CELL / 1e6;
  var STREAM = 100;                                       // cells needed to count as a stream
  var DX = [1, 1, 0, -1, -1, -1, 0, 1], DY = [0, 1, 1, 1, 0, -1, -1, -1];
  var DIST = DX.map(function (dx, i) { return Math.hypot(dx, DY[i]); });
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var DATA = window.TERRAIN, MASK = new Uint8Array(N), LAND = new Uint8Array(N), MOUTH = 0;   // land cover: 0 grassland, 1 forest, 2 farmland, 3 built-up, 4 shrubs, 5 water
  function bytes(t) { var s = atob(t), a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; }
  // Heights, flow directions (D8) and land cover of the cells inside the basin; order of the cells from the mouth to the divides
  function decode() {
    var m = bytes(DATA.mask), l = bytes(DATA.low), u = bytes(DATA.high), k = bytes(DATA.code), dem = new Float32Array(N), down = new Int32Array(N).fill(-1), acc = new Float32Array(N), j = 0, c, d;
    for (c = 0; c < N; c++) if (m[c >> 3] >> (7 - (c & 7)) & 1) { MASK[c] = 1; acc[c] = 1; dem[c] = (l[j] + 256 * u[j]) / 10; d = k[j] & 15; LAND[c] = k[j] >> 4; if (d < 8) down[c] = c + DY[d] * W + DX[d]; else MOUTH = c; j++; }
    var order = [MOUTH]; for (var i = 0; i < order.length; i++) { c = order[i]; for (d = 0; d < 8; d++) { var q = c + DY[d] * W + DX[d]; if (q >= 0 && q < N && down[q] === c) order.push(q); } }
    for (i = order.length - 1; i > 0; i--) acc[down[order[i]]] += acc[order[i]];
    return { dem: dem, order: order, down: down, acc: acc, w: W, h: H };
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

  var flow = decode(), dem = flow.dem, acc = flow.acc, down = flow.down, order = flow.order, lo = 0, hi = 0, M = order.length;
  for (var i0 = 0; i0 < N; i0++) hi = Math.max(hi, dem[i0]);
  var VE = 5.5 / CELL, FLOOR = -0.4, LIFT = 11;           // vertical exaggeration 5.5, foot of the block at sea level, height of the raised catchment
  var TOP = hi * VE + 1;
  function high(c) { return dem[c] * VE; }
  function inside(c, m) { var x = c % W, y = (c / W) | 0; return MASK[c] === 1 && x >= m && y >= m && x < W - m && y < H - m; }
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

  /* ---------- Geology: schematic layers after the lithology map of the thesis, cut by the Güzelhisar fault zone ---------- */

  var ROCK = [
    { c: [132, 178, 112], en: "Cretaceous limestone, melange", de: "Kreidekalk, Melange", tr: "Kretase kireçtaşı, melanj" }, { c: [218, 172, 134], en: "Oligocene tuff", de: "Oligozäner Tuff", tr: "Oligosen tüf" },
    { c: [198, 168, 92], en: "Miocene sandstone, mudstone", de: "Miozäner Sand- und Tonstein", tr: "Miyosen kumtaşı, çamurtaşı" }, { c: [226, 208, 106], en: "Miocene agglomerate", de: "Miozänes Agglomerat", tr: "Miyosen aglomera" },
    { c: [238, 228, 182], en: "Miocene andesite, tuff", de: "Miozäner Andesit, Tuff", tr: "Miyosen andezit, tüf" }, { c: [186, 190, 194], en: "Quaternary alluvium", de: "Quartäres Alluvium", tr: "Kuvaterner alüvyon" }];
  var LIMIT = [-5, -2.2, 2.6, 13.5, 1e9];                 // boundaries between the layers, in model units
  function foldX(x) { return 1.5 * Math.sin(x * 0.041 + 0.5) + 0.03 * (x - 180); }
  function foldZ(z) { return 1.2 * Math.sin(z * 0.055 + 1) + 0.06 * (z - 110); }
  function fault(x, y, z) { return z - 131 - 0.31 * (x - 79) - 0.35 * y; }
  function depthIn(x, y, z) { return x < 118 && y < 1.5 && y > -3.5 && fault(x, y, z) < 22 ? 2e9 : y - foldX(x) - foldZ(z) - (fault(x, y, z) > 0 ? 5 : 0); }
  function layer(t) { for (var i = 0; i < 5; i++) if (t < LIMIT[i]) return i; return 5; }
  function frac(v) { return v - Math.floor(v); }
  function sign(l, u, t) {                                // standard map patterns: bricks for limestone, dots for sandstone ...
    var a, r;
    if (l === 0) { r = Math.floor(t / 3); return frac(t / 3) < 0.11 || frac(u / 8 + (r % 2) * 0.5) < 0.04 ? 0.8 : 1; }
    if (l === 2 || l === 3 || l === 5) { r = Math.floor(t / 2.1); a = Math.floor(u / 2.6 + (r % 2) * 0.5); return Math.hypot(frac(u / 2.6 + (r % 2) * 0.5) * 2.6 - 1 - hash(a, r) * 0.6, frac(t / 2.1) * 2.1 - 1) < 0.36 ? 0.76 : 1; }
    if (l === 9) { r = Math.floor(t / 1.5); return frac(t / 1.5) < 0.2 && frac(u / 6 + r * 0.37) < 0.66 ? 0.78 : 1; }
    if (l === 9) { r = Math.floor(t / 2); return frac(t / 2) < 0.16 && frac(u / 9 + r * 0.41) < 0.5 || frac(t / 2) < 0.6 && frac(u / 9 + r * 0.41) > 0.74 && frac(u / 9 + r * 0.41) < 0.78 ? 0.8 : 1; }
    r = Math.floor(t / 5); a = frac(u / 8 + (r % 2) * 0.5) * 8 - 4; t = frac(t / 5) * 5 - 2.5;
    return Math.abs(a) < 0.2 && Math.abs(t) < 1.2 || Math.abs(t) < 0.2 && Math.abs(a) < 1.2 ? 0.78 : 1;
  }

  /* ---------- Land cover and sources of nitrogen, from the thesis ---------- */

  function near(i, d) { var q = i + d; return MASK[q] ? dem[q] : dem[i]; }
  var slope = new Float32Array(N), toStream = new Uint8Array(N).fill(255), field = new Uint8Array(N);
  (function () {
    var raw = new Float32Array(N), x, y, i, q = [];
    for (i = 0; i < N; i++) { x = i % W; y = (i / W) | 0; if (MASK[i]) raw[i] = Math.hypot(near(i, 1) - near(i, -1), near(i, W) - near(i, -W)) / (2 * CELL); }
    for (i = 0; i < N; i++) { x = i % W; y = (i / W) | 0; var s = 0, k = 0; for (var b = -2; b <= 2; b++) for (var a = -2; a <= 2; a++) if (x + a >= 0 && y + b >= 0 && x + a < W && y + b < H && MASK[i + b * W + a]) { s += raw[i + b * W + a]; k++; } slope[i] = k ? s / k : 0; if (acc[i] >= STREAM) { toStream[i] = 0; q.push(i); } }
    for (i = 0; i < q.length; i++) { var c = q[i]; if (toStream[c] > 14) continue; for (var d = 0; d < 8; d++) { x = c % W + DX[d]; y = ((c / W) | 0) + DY[d]; if (x < 0 || y < 0 || x >= W || y >= H) continue; var n = y * W + x; if (toStream[n] === 255) { toStream[n] = toStream[c] + 1; q.push(n); } } }
  })();
  var villages = DATA.places.map(function (p) { return { name: p[0], people: p[1], c: p[3] * W + p[2] }; });
  var DAM = -1; for (c0 = 0; c0 < N; c0++) if (LAND[c0] === 5 && MASK[c0] && LAND[down[c0]] !== 5 && (DAM < 0 || acc[c0] > acc[DAM])) DAM = c0;
  var plants = DATA.plants.map(function (p) { return { kind: p[0], load: p[1], c: p[3] * W + p[2] }; });
  var CA = Math.cos(0.5), SA = Math.sin(0.5);
  function parcel(x, z) { var u = (x * CA + z * SA) / 5, v = (z * CA - x * SA) / 3.4; return [Math.floor(u), Math.floor(v), u, v]; }
  // Nitrogen per year: unit loads of the thesis in kg per hectare and kg per person, fitted to its total of 453.8 t
  var UNIT = [5, 2, 9.5, 3, 5, 0].map(function (v) { return v * DATA.fit * CELL * CELL / 1e4; }), FARM = UNIT[2], PERSON = 0.005 * 365;
  for (c0 = 0; c0 < N; c0++) field[c0] = MASK[c0] && LAND[c0] === 2 ? 1 : 0;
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
    var dt = 0.1, end = last + 1, k = Math.ceil(end / dt) + 1, hist = new Float32Array(k + 1), q = [], run = 0, w = Math.round(1 / dt);
    for (i = 0; i < n; i++) hist[Math.min(k, Math.floor(t[cells[i]] / dt))] += 1;
    for (i = 0; i <= k; i++) { run += hist[i]; if (i >= w) run -= hist[i - w]; q.push(run * CELL * CELL * RAIN * SHARE / 1000 / 3600); }
    for (i = q.length - 1; i > 0 && q[i] < 0.02 * Math.max.apply(null, q); i--) end = i * dt;
    var peak = 0; q.forEach(function (v, j) { if (v > q[peak]) peak = j; });
    var line = []; for (c = far; c !== outlet; c = down[c]) line.push(c); line.push(outlet);
    function has(s) { return up.steps[s.c] >= 0; }
    var vs = villages.filter(has), ps = plants.filter(has), rest = 0;
    // Time at which the first polluted water passes each cell of the catchment
    var dirty = new Float32Array(N).fill(1e9), mass = new Float32Array(N);
    for (i = n - 1; i >= 0; i--) { var u0 = UNIT[LAND[cells[i]]]; mass[cells[i]] = u0; if (field[cells[i]]) dirty[cells[i]] = 0.3; else rest += u0; }
    vs.forEach(function (v) { dirty[v.c] = 0.2; mass[v.c] += v.people * PERSON; }); ps.forEach(function (v) { dirty[v.c] = 0.2; mass[v.c] += v.load; });
    for (i = n - 1; i > 0; i--) { c = cells[i]; var dn = down[c]; mass[dn] += mass[c]; if (dirty[c] < 1e9) dirty[dn] = Math.min(dirty[dn], dirty[c] + hours[c]); }
    // The way from the outlet to the sea, run through in at most half the time of the storm
    var tail = [], tt = [], sum2 = 0; for (c = down[outlet]; c >= 0; c = down[c]) { sum2 += hours[c]; tail.push(c); tt.push(sum2); }
    var pace = sum2 > 0 ? Math.min(1, end * 0.5 / sum2) : 1, sea = sum2 * pace; tt = tt.map(function (v) { return v * pace; });
    var people = vs.reduce(function (a, v) { return a + v.people; }, 0);
    function window(list) { return list.length ? [Math.min.apply(null, list), Math.max.apply(null, list) + 1] : null; }
    ft.sort(function (a, b) { return a - b; });
    return { outlet: outlet, cells: cells, steps: up.steps, t: t, d: d, area: n * KM2, low: dem[outlet], top: top, slope: sum / n * 180 / Math.PI, k: n > M * 0.6 ? 0 : 1, rest: rest, tail: tail, tt: tt, sea: sea, stop: Math.max(end, 1.5) + sea + end * 0.3, path: d[far] / 1000, line: line,
      q: q, dt: dt, end: Math.max(end, 1.5), peak: q[peak], when: peak * dt, farm: farm, villages: vs, plants: ps, people: people, dirty: dirty, mass: mass,
      windows: [farm ? [ft[Math.floor(ft.length * 0.1)], ft[Math.floor(ft.length * 0.9)] + 1] : null, window(vs.map(function (v) { return t[v.c]; })), window(ps.map(function (v) { return t[v.c]; }))] };
  }
  var KIND = [[28, 124, 125], [138, 63, 192], [207, 31, 31]]; // farmland, settlements, industry and treatment plant
  function css(c) { return "rgb(" + c.map(Math.round).join(",") + ")"; }

  /* ---------- Map texture: land cover, contours, rivers ---------- */

  var R = 3, TS = 6;
  function sheet() { var c = document.createElement("canvas"); c.width = W * TS; c.height = H * TS; return c; }
  var base = sheet(), farm = sheet(), pictures = {}, seaBits = null;
  function wet(x, z) {                                    // is this place sea on the base map?
    var a = DATA.around, u = Math.round((x - a[0]) * 2), v = Math.round((z - a[1]) * 2); if (!seaBits || u < 0 || v < 0 || u >= a[2] * 2 || v >= a[3] * 2) return false;
    var o = 4 * (v * a[2] * 2 + u); return seaBits[o + 2] > seaBits[o] + 24;
  }
  function paint() {
    var s = document.createElement("canvas"); s.width = W * R; s.height = H * R;
    var g = s.getContext("2d"), px, py; g.drawImage(pictures.land, 0, 0);
    var im = g.getImageData(0, 0, W * R, H * R), im2 = g.createImageData(W * R, H * R), CROP = [[240, 212, 112], [196, 208, 104], [226, 186, 106], [212, 214, 120]];
    for (py = 0; py < H * R; py++) for (px = 0; px < W * R; px++) {
      var x = (px + 0.5) / R - 0.5, z = (py + 0.5) / R - 0.5, c = Math.max(0, Math.min(H - 1, Math.round(z))) * W + Math.max(0, Math.min(W - 1, Math.round(x))), o = 4 * (py * W * R + px), col = [im.data[o], im.data[o + 1], im.data[o + 2]];
      var n = noise(x / 2.6, z / 2.6) * 0.6 + noise(x / 1.1, z / 1.1) * 0.4, forest = col[1] > col[0] + 40, k = 1 + (n - 0.5) * (forest ? 0.3 : 0.13) - Math.min(0.16, slope[c] * 0.28);
      if (col[0] > 228 && col[2] < 150) {                 // farmland with its parcels
        var p = parcel(x, z), f = CROP[Math.floor(hash(p[0], p[1] + 50) * 4)], e = frac(p[2]), h = frac(p[3]), q = (frac(p[3] * 4) < 0.35 ? 0.93 : 1.02) * (e < 0.07 || h < 0.1 ? 0.8 : 1);
        col = mix(col, f, 0.6); im2.data[o] = Math.min(255, f[0] * q); im2.data[o + 1] = Math.min(255, f[1] * q); im2.data[o + 2] = f[2] * q * 0.8; im2.data[o + 3] = 255; k *= q;
      }
      im.data[o] = Math.min(255, col[0] * k); im.data[o + 1] = Math.min(255, col[1] * k); im.data[o + 2] = Math.min(255, col[2] * k); im.data[o + 3] = 255;
    }
    g.putImageData(im2, 0, 0); var gf = farm.getContext("2d"); gf.imageSmoothingQuality = "high"; gf.drawImage(s, 0, 0, base.width, base.height);
    g.putImageData(im, 0, 0);
    g = base.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(s, 0, 0, base.width, base.height); g.scale(TS, TS);
    for (var level = 50; level < hi; level += 50) {
      g.strokeStyle = "rgba(110,72,38," + (level % 250 === 0 ? 0.5 : 0.17) + ")"; g.lineWidth = level % 250 === 0 ? 0.34 : 0.2; g.beginPath();
      for (var yy = 0; yy < H - 1; yy++) for (var xx = 0; xx < W - 1; xx++) {
        var j = yy * W + xx; if (!(MASK[j] && MASK[j + 1] && MASK[j + W] && MASK[j + W + 1])) continue;
        var a = dem[j], b = dem[j + 1], ee = dem[j + W + 1], ff = dem[j + W], t = [];
        if ((a < level) !== (b < level)) t.push(xx + (level - a) / (b - a), yy);
        if ((b < level) !== (ee < level)) t.push(xx + 1, yy + (level - b) / (ee - b));
        if ((ff < level) !== (ee < level)) t.push(xx + (level - ff) / (ee - ff), yy + 1);
        if ((a < level) !== (ff < level)) t.push(xx, yy + (level - a) / (ff - a));
        for (var m = 0; m + 3 < t.length; m += 4) { g.moveTo(t[m] + 0.5, t[m + 1] + 0.5); g.lineTo(t[m + 2] + 0.5, t[m + 3] + 0.5); }
      }
      g.stroke();
    }
    g.lineCap = "round"; g.lineJoin = "round";
    [["rgba(255,255,255,0.55)", 0.5], ["#1c6aa6", 0]].forEach(function (pen) {
      g.strokeStyle = pen[0];
      for (var c = 0; c < N; c++) { var nx = down[c]; if (nx < 0 || acc[c] < STREAM) continue; g.lineWidth = Math.min(2.3, 0.15 * Math.pow(acc[c], 0.27)) + pen[1]; g.beginPath(); g.moveTo(c % W + 0.5, ((c / W) | 0) + 0.5); g.lineTo(nx % W + 0.5, ((nx / W) | 0) + 0.5); g.stroke(); }
    });
    g.fillStyle = "#3f8fc4"; g.strokeStyle = "#1c6aa6"; g.lineWidth = 0.5;   // the reservoir: cells joined to a smooth shape
    var lake = document.createElement("canvas"); lake.width = W; lake.height = H; var gl0 = lake.getContext("2d"); gl0.fillStyle = "#2f83bd"; for (var c = 0; c < N; c++) if (LAND[c] === 5 && MASK[c]) gl0.fillRect(c % W, (c / W) | 0, 1, 1);
    g.drawImage(lake, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0);
    var a0 = DATA.around, cv = document.createElement("canvas"); cv.width = a0[2] * 2; cv.height = a0[3] * 2; var g2 = cv.getContext("2d"); g2.drawImage(pictures.around, 0, 0); seaBits = g2.getImageData(0, 0, cv.width, cv.height).data; pictures.sheet = cv;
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

  // Industry and treatment plant: solids that grow out of the ground. Every corner carries its origin and the moment at which it appears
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
      if (p.kind === "wwtp") { var w = solid(p.c, AT.plant + 0.3, 1.05, 0.2); w.box(0, 0, 5.2, 3.4, -3, 0.3, [0.66, 0.67, 0.64], [0.74, 0.76, 0.7]); w.drum(-2.6, 0, 1.9, 0.3, 1.3, white, 1.31, [0.36, 0.58, 0.62]); w.drum(1.8, 0, 1.9, 0.3, 1.3, white, 1.31, [0.36, 0.58, 0.62]); w.box(4.4, -2.2, 0.8, 0.9, 0.3, 2.2, white, dark); return; }
      var f = solid(p.c, AT.plant, 1.15, 0.32), i; f.box(0.6, 0.6, 6.4, 4.3, -3, 0.35, [0.62, 0.62, 0.6], [0.7, 0.7, 0.68]);
      for (i = 0; i < 3; i++) {                           // hall with a saw-tooth roof
        var x0 = -5 + i * 2.5, x1 = x0 + 2.5; f.quad([x0, 0.3, 2.4], [x1, 0.3, 2.4], [x1, 2.2, 2.4], [x0, 2.2, 2.4], steel, 1); f.quad([x0, 0.3, -2.4], [x1, 0.3, -2.4], [x1, 2.2, -2.4], [x0, 2.2, -2.4], steel, 0.66);
        f.tri([x0, 2.2, 2.4], [x1, 2.2, 2.4], [x0, 3.7, 2.4], steel, 0.96); f.tri([x0, 2.2, -2.4], [x1, 2.2, -2.4], [x0, 3.7, -2.4], steel, 0.62); f.quad([x0, 3.7, 2.4], [x1, 2.2, 2.4], [x1, 2.2, -2.4], [x0, 3.7, -2.4], dark, 1.1); f.quad([x0, 2.2, 2.4], [x0, 3.7, 2.4], [x0, 3.7, -2.4], [x0, 2.2, -2.4], glass, 1);
        f.quad([x0 + 0.5, 0.9, 2.45], [x1 - 0.5, 0.9, 2.45], [x1 - 0.5, 1.6, 2.45], [x0 + 0.5, 1.6, 2.45], glass, 0.8);
      }
      f.quad([-5, 0.3, 2.4], [-5, 0.3, -2.4], [-5, 2.2, -2.4], [-5, 2.2, 2.4], steel, 0.86); f.quad([2.5, 0.3, 2.4], [2.5, 0.3, -2.4], [2.5, 2.2, -2.4], [2.5, 2.2, 2.4], steel, 0.78);
      [[4, -1.6, 10.5], [5.6, -1.6, 8.6]].forEach(function (c) { for (var k = 0; k < 6; k++) f.box(c[0], c[1], 0.55 - k * 0.03, 0.55 - k * 0.03, k ? c[2] * k / 6 : 0, c[2] * (k + 1) / 6, k === 5 || k === 3 ? white : brick); });
      f.drum(4.6, 2.2, 1.35, 0.3, 2.5, white, 3.1, steel);
    });
    return new Float32Array(v);
  }
  // Houses: boxes with roofs, every corner carries the cell it stands on
  function buildings() {
    var v = [], cell = [];
    function tri(a, b, c, col, k) { [a, b, c].forEach(function (p) { v.push(p[0], p[1], p[2], col[0] * k, col[1] * k, col[2] * k); }); }
    function house(at, x, z, w, d, h, roof, turn, wall, tile) {
      var i = Math.max(0, Math.min(H - 1, Math.round(z))) * W + Math.max(0, Math.min(W - 1, Math.round(x))), y = high(MASK[i] ? i : at), co = Math.cos(turn), si = Math.sin(turn), from = v.length;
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
      var x = s.c % W, z = (s.c / W) | 0, n = Math.round(3 + Math.min(40, Math.pow(s.people, 0.5) * 0.36));
      for (var i = 0; i < n; i++) { var a = i * 2.4 + j, r = 0.7 + 0.98 * Math.sqrt(i); house(s.c, x + Math.cos(a) * r, z + Math.sin(a) * r * 0.9, 0.66, 0.46, 0.8, 0.6, hash(i, j) * 0.9 + j, [0.97, 0.94, 0.87], rgb([176, 78, 52], 0.92 + hash(j, i) * 0.16)); }
    });
    if (DAM >= 0) {                                       // Güzelhisar Dam: a bank across the valley at the end of the reservoir
      var e = DAM, dx, dz; for (var q = 0; q < 4; q++) e = down[e]; dx = e % W - DAM % W; dz = ((e / W) | 0) - ((DAM / W) | 0); var l = Math.hypot(dx, dz); dx /= l; dz /= l;
      var o = [DAM % W + dx * 0.6, high(DAM), ((DAM / W) | 0) + dz * 0.6], from = v.length, half = 3.1, S = [[-0.35, 0.95], [0.35, 0.95], [1.5, -2.4], [-1.2, -2.4]];
      function D(a, y, b) { return [o[0] - dz * a + dx * b, o[1] + y, o[2] + dx * a + dz * b]; }
      [[0, 1, [0.86, 0.84, 0.78], 1.05], [1, 2, [0.78, 0.74, 0.64], 0.95], [3, 0, [0.74, 0.7, 0.62], 0.8]].forEach(function (f) { var p = S[f[0]], q = S[f[1]]; tri(D(-half, p[1], p[0]), D(half, p[1], p[0]), D(half, q[1], q[0]), f[2], f[3]); tri(D(-half, p[1], p[0]), D(half, q[1], q[0]), D(-half, q[1], q[0]), f[2], f[3]); });
      for (var n = from; n < v.length; n += 6) cell.push(DAM);
    }
    return { v: new Float32Array(v), cell: cell };
  }

  var G = null;
  function build() {
    var pos = new Float32Array(N * 3), nor = new Float32Array(N * 2), x, y, i, idx = [], edge = {};
    for (i = 0; i < N; i++) { pos[3 * i] = i % W; pos[3 * i + 1] = high(i); pos[3 * i + 2] = (i / W) | 0; if (MASK[i]) { nor[2 * i] = (near(i, 1) - near(i, -1)) * VE / 2; nor[2 * i + 1] = (near(i, W) - near(i, -W)) * VE / 2; } }
    function face(a, b, c) { idx.push(a, b, c); [[a, b], [b, c], [c, a]].forEach(function (e) { var k = e[1] * N + e[0]; if (edge[k]) delete edge[k]; else edge[e[0] * N + e[1]] = e; }); }
    for (y = 0; y < H - 1; y++) for (x = 0; x < W - 1; x++) {
      i = y * W + x; var q = [i, i + W, i + W + 1, i + 1].filter(function (c) { return MASK[c]; });
      if (q.length === 4) { face(i, i + W, i + 1); face(i + 1, i + W, i + W + 1); } else if (q.length === 3) face(q[0], q[1], q[2]);
    }
    idx = new Uint32Array(idx);
    // Outline of the basin: smooth it, then set the cut faces along it
    var rim = Object.keys(edge).map(function (k) { return edge[k]; }), nextTo = {}; rim.forEach(function (e) { (nextTo[e[0]] = nextTo[e[0]] || []).push(e[1]); (nextTo[e[1]] = nextTo[e[1]] || []).push(e[0]); });
    for (var pass = 0; pass < 3; pass++) { var moved = {}; Object.keys(nextTo).forEach(function (k) { var a = nextTo[k]; if (a.length === 2) moved[k] = [0, 2].map(function (d) { return pos[3 * k + d] * 0.4 + (pos[3 * a[0] + d] + pos[3 * a[1] + d]) * 0.3; }); }); Object.keys(moved).forEach(function (k) { pos[3 * k] = moved[k][0]; pos[3 * k + 2] = moved[k][1]; }); }
    var wall = [], wcell = [];
    rim.forEach(function (e) {
      var a = e[0], b = e[1], A = [pos[3 * a], pos[3 * a + 1], pos[3 * a + 2]], B = [pos[3 * b], pos[3 * b + 1], pos[3 * b + 2]], nx = -(B[2] - A[2]), nz = B[0] - A[0], l = Math.hypot(nx, nz) || 1, light = 0.9 + 0.13 * (nx * -0.62 + nz * 0.5) / l;
      function put(P, up, c) { wall.push(P[0], up ? P[1] : FLOOR, P[2], light, P[1]); wcell.push(up ? c : -1); }
      put(A, 1, a); put(A, 0, a); put(B, 1, b); put(B, 1, b); put(A, 0, a); put(B, 0, b);
    });
    var things = buildings(), AR = DATA.around;
    G = { pos: buffer(pos), nor: buffer(nor), idx: buffer(idx, gl.ELEMENT_ARRAY_BUFFER), n: idx.length, wall0: buffer(new Float32Array(wall)), wcell: wcell, walls: wcell.length, wnow: buffer(new Float32Array(wcell.length)), wold: buffer(new Float32Array(wcell.length)), now: buffer(new Float32Array(N)), old: buffer(new Float32Array(N)), free: buffer(new Float32Array(8)),
      thing: buffer(things.v), things: things.cell.length, cell: things.cell, tnow: buffer(new Float32Array(things.cell.length)), told: buffer(new Float32Array(things.cell.length)),
      quad: buffer(new Float32Array([AR[0], AR[1], AR[0] + AR[2], AR[1], AR[0], AR[1] + AR[3], AR[0] + AR[2], AR[1] + AR[3]])), around: texture(pictures.sheet), map: texture(base), farm: texture(farm), way: buffer(new Float32Array(N)), prop: buffer(new Float32Array(10)), props: 0 };
    var CAM = "uniform mat4 cam;", L4 = LIMIT.map(function (v) { return Math.min(v, 999).toFixed(1); }), C = ROCK.map(function (r) { return "vec3(" + rgb(r.c).map(function (v) { return v.toFixed(3); }).join(",") + ")"; });
    var fine = gl.getExtension("OES_standard_derivatives");
    var ROCKS = "float fx(float x){ return 1.5 * sin(x * .041 + .5) + .03 * (x - 180.); } float fz(float z){ return 1.2 * sin(z * .055 + 1.) + .06 * (z - 110.); }" +
      "vec3 rock(vec3 q){ float f = q.z - 131. - .31 * (q.x - 79.) - .35 * q.y; if (abs(f) < .4) return vec3(.42, .09, .11); if (q.x < 118. && q.y < 1.5 && q.y > -3.5 && f < 22.) return " + C[5] + ";" +
      "float t = q.y - fx(q.x) - fz(q.z) - (f > 0. ? 5. : 0.); vec3 c = t < " + L4[0] + " ? " + C[0] + " : t < " + L4[1] + " ? " + C[1] + " : t < " + L4[2] + " ? " + C[2] + " : t < " + L4[3] + " ? " + C[3] + " : " + C[4] + ";" +
      "float n = min(min(abs(t - " + L4[0] + "), abs(t - " + L4[1] + ")), min(abs(t - " + L4[2] + "), abs(t - " + L4[3] + "))); return c * (.95 + .05 * sin(t * 4.2)) * (n < .14 ? .72 : 1.); }";
    G.land = program(CAM + "attribute vec3 p; attribute vec2 s; attribute float a, b, o; uniform float ra, rb, ka, kb; varying vec2 uv; varying vec3 n, w; varying float up, ina, inb, way;" +
      "void main(){ ina = a; inb = b; way = o; up = a * ra * ka + b * rb * kb; uv = (p.xz + .5) / vec2(" + W + ".," + H + ".); n = vec3(-s.x, 1., -s.y); w = vec3(p.x, p.y + up * " + LIFT + ".0, p.z); gl_Position = cam * vec4(w, 1.); }",
      (fine ? "#extension GL_OES_standard_derivatives : enable\n" : "") + "precision highp float; uniform sampler2D map, farm; uniform float ra, rb, ka, kb, sown; varying vec2 uv; varying vec3 n, w; varying float up, ina, inb, way;" +
      ROCKS +
      "void main(){ float m = max(ina, inb), top = ina > inb ? ra * ka : rb * kb; vec3 q = normalize(n); float d = max(0., dot(q, normalize(vec3(-.62, .62, -.48))));" +
      "if (m > .02 && m < .98 && top > .03) { float k = up / top; vec3 c = rock(vec3(w.x, w.y - top * " + LIFT + ".0, w.z)); float s = .9;" + (fine ? " vec3 e = normalize(cross(dFdx(w), dFdy(w))); s = .86 + .16 * abs(dot(e, normalize(vec3(-.25, .1, .95))));" : "") +
      " c *= s; if (k > .93) c = vec3(.122, .22, .392); gl_FragColor = vec4(c, 1.); return; }" +
      "vec3 c = texture2D(map, uv).rgb; vec4 f = texture2D(farm, uv); float age = sown * 1.25 - way; c = mix(c, f.rgb, f.a * step(.5, ina) * smoothstep(0., .06, age) * .94); c += vec3(.34, .24, .02) * f.a * ina * smoothstep(0., .05, age) * (1. - smoothstep(.05, .22, age));" +
      "c *= .42 + .9 * d; float g = dot(c, vec3(.33)); c = mix(mix(c, vec3(g * .62 + .42) * vec3(.985, 1., .965), .38 * ra), c * 1.07, ina > .97 ? 1. : 0.); gl_FragColor = vec4(c, 1.); }");
    G.wall = program(CAM + "attribute vec3 p; attribute vec2 k; attribute float a, b; uniform float ra, rb, ka, kb; varying vec3 q; varying vec2 l; void main(){ q = p; l = k; gl_Position = cam * vec4(p.x, p.y + (a * ra * ka + b * rb * kb) * " + LIFT + ".0, p.z, 1.); }",
      "varying vec3 q; varying vec2 l;" + ROCKS + "void main(){ vec3 c = rock(q); if (l.y - q.y < .42) c = vec3(.45, .38, .27); gl_FragColor = vec4(c * l.x, 1.); }");
    G.body = program(CAM + "attribute vec3 p, c; attribute float a, b; uniform float ra, rb, ka, kb; varying vec3 k; void main(){ k = mix(mix(c, vec3(dot(c, vec3(.33)) * .6 + .38), .3 * ra), c, a); gl_Position = cam * vec4(p.x, p.y + (a * ra * ka + b * rb * kb) * " + LIFT + ".0, p.z, 1.); }", "varying vec3 k; void main(){ gl_FragColor = vec4(k, 1.); }");
    G.grow = program(CAM + "attribute vec3 p, c, o; attribute float t; uniform float ra, ka, age; varying vec3 k; void main(){ k = c; float u = clamp((age - t) / .75, 0., 1.) - 1.; float g = 1. + 2.6 * u * u * u + 1.6 * u * u; gl_Position = cam * vec4(o + vec3(p.x * g, p.y * g + ra * ka * " + LIFT + ".0, p.z * g), 1.); }", "varying vec3 k; void main(){ gl_FragColor = vec4(k, 1.); }");
    G.dot = program(CAM + "attribute vec4 p; attribute vec3 c; uniform float size; varying vec3 k; void main(){ k = c; gl_Position = cam * vec4(p.xyz, 1.); gl_PointSize = size * p.w; }",
      "uniform float kind, fade; varying vec3 k; void main(){ float r = length(gl_PointCoord - .5) * 2.; float a = 1. - smoothstep(.74, 1., r); if (kind > 1.5) a *= smoothstep(.56, .74, r); if (a < .02) discard; vec3 c = kind > .5 && kind < 1.5 ? mix(vec3(1.), k, smoothstep(.38, .56, r)) : k; a *= fade; gl_FragColor = vec4(c * a, a); }");
    G.drop = program(CAM + "attribute vec4 p; varying float a; void main(){ a = p.w; gl_Position = cam * vec4(p.xyz, 1.); }", "varying float a; void main(){ gl_FragColor = vec4(vec3(.08, .40, .74) * a, a); }");
    // Base map: land and sea around the basin, and the plume that thins out with distance from the mouth
    G.soft = program(CAM + "attribute vec2 p; varying vec2 q; void main(){ q = p; gl_Position = cam * vec4(p.x, -.45, p.y, 1.); }",
      "uniform sampler2D map; uniform float plume, force, time; varying vec2 q;" +
      "void main(){ vec4 c = texture2D(map, (q - vec2(" + AR[0] + ".0, " + AR[1] + ".0)) / vec2(" + AR[2] + ".0, " + AR[3] + ".0)); float sea = smoothstep(.06, .14, c.b - c.r);" +
      "float wave = sin(q.x * .9 + q.y * .5 + time * .9 + 1.6 * sin(q.y * .31 - time * .3)); c.rgb += sea * .018 * wave;" +
      "vec2 d = q - vec2(" + (MOUTH % W) + ".0, " + ((MOUTH / W) | 0) + ".0); float r = length(d * vec2(1., 1.12)), n = sin(d.y * .24 + time * .22) * cos(d.x * .2 - time * .17) + .55 * sin(d.x * .52 + d.y * .43 + time * .35);" +
      "float w = force * exp(-r / 17.) * (1. - smoothstep(plume * 30., plume * 52. + 1., r + n * 2.6)) * (1. + .16 * n); vec3 dirt = mix(vec3(.91, .80, .47), vec3(.77, .30, .13), clamp(w * 1.25 - .18, 0., 1.));" +
      "c.rgb = mix(c.rgb, dirt, sea * clamp(w * 1.7, 0., .93)); gl_FragColor = vec4(c.rgb * c.a, c.a); }");
  }

  // Column-major 4 x 4 matrices
  function mul(a, b) { var o = new Float32Array(16); for (var i = 0; i < 4; i++) for (var j = 0; j < 4; j++) { var s = 0; for (var k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; }
  function inverse(m) {                                   // Gauss-Jordan, only needed for clicks
    var a = []; for (var r = 0; r < 4; r++) { a.push([]); for (var c = 0; c < 8; c++) a[r].push(c < 4 ? m[c * 4 + r] : c - 4 === r ? 1 : 0); }
    for (c = 0; c < 4; c++) { var p = c; for (r = c + 1; r < 4; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r; var t = a[c]; a[c] = a[p]; a[p] = t; var d = a[c][c]; a[c] = a[c].map(function (v) { return v / d; }); for (r = 0; r < 4; r++) if (r !== c) { var f = a[r][c]; a[r] = a[r].map(function (v, i) { return v - f * a[c][i]; }); } }
    var o = new Float32Array(16); for (r = 0; r < 4; r++) for (c = 0; c < 4; c++) o[c * 4 + r] = a[r][c + 4]; return o;
  }
  var yaw = -0.16, pitch = 0.72, camera = null, aspect = 1.3, shift = [0, 0], zoom = 1, scale = 1, want = 1, HOME = [158, 112], focus = HOME.slice(), hold0 = null;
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
    if (hold0 && want > old) { camera = aim(yaw + sway); var q = plane(hold0[0], hold0[1], hold0[3]); focus = [focus[0] + hold0[2][0] - q[0], focus[1] + hold0[2][1] - q[1]]; } else if (old > 1) { var u = Math.max(0, (scale - 1) / (old - 1)); focus = [HOME[0] + (focus[0] - HOME[0]) * u, HOME[1] + (focus[1] - HOME[1]) * u]; }
    focus = [Math.max(-20, Math.min(W - 10, focus[0])), Math.max(10, Math.min(H - 10, focus[1]))]; if (scale < 1.004 && want === 1) { scale = 1; focus = HOME.slice(); }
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
      if (MASK[c] && y < ground(x, z) + (now && now.steps[c] >= 0 ? raised() : 0)) return c;
    }
    return -1;
  }

  /* ---------- Storm: rain, runoff, pollution and the clock of the model ---------- */

  var now = null, before = null, rise = 0, fall = 0, clock = -1, drops = [], dirt = [], trace = [], ambient = [], smoke = [], PACE = 0.34, time = 0, AT = { farm: 0.8, village: 2, plant: 2.6, storm: 3.9 };   // PACE: model hours per second
  var river = []; for (var c1 = 0; c1 < N; c1++) if (acc[c1] > STREAM * 1.5 && down[c1] >= 0 && inside(c1, 2)) river.push(c1);
  for (var a1 = 0; a1 < 420; a1++) ambient.push({ c: river[(Math.random() * river.length) | 0], u: Math.random() });
  function raised() { return LIFT * rise * (now ? now.k : 0); }
  function spot(c, u, lift) {                             // point between a cell and the next one downstream
    var n = down[c] < 0 ? c : down[c], x = c % W + (n % W - c % W) * u, z = ((c / W) | 0) + (((n / W) | 0) - ((c / W) | 0)) * u;
    return [x, high(c) + (high(n) - high(c)) * u + 0.5 + lift, z];
  }
  function storm() {
    drops = []; dirt = []; var n = Math.min(1300, 260 + now.cells.length / 10), i, farm = now.cells.filter(function (c) { return field[c]; });
    for (i = 0; i < n; i++) drops.push({ c: now.cells[(Math.random() * now.cells.length) | 0], t: Math.random(), at: -1 });
    for (i = 0; i < Math.min(460, farm.length / 2); i++) dirt.push({ c: farm[(Math.random() * farm.length) | 0], t: 0.25 + Math.random() * 0.8, at: -1, k: 0 });
    now.villages.forEach(function (v) { var m = Math.min(34, 340 / now.villages.length); for (var j = 0; j < m; j++) dirt.push({ c: v.c, t: 0.15 + Math.random() * 0.95, at: -1, k: 1 }); });
    now.plants.forEach(function (v) { for (var j = 0; j < 34; j++) dirt.push({ c: v.c, t: 0.15 + Math.random() * 0.95, at: -1, k: 2 }); });
    clock = 0;
  }
  function polluted() {                                   // river reaches that carry nitrogen, weighted as in the thesis of 2023
    trace = now.cells.filter(function (c) { return acc[c] >= STREAM * 0.7 && now.dirty[c] < 1e8; }).map(function (c) { return reach(c, now.dirty[c], now.mass[c]); });
    now.tail.forEach(function (c, i) { trace.push(reach(c, now.dirty[now.outlet] + now.tt[i], now.mass[now.outlet])); });   // on to the sea, thinned by the water from other valleys
    function reach(c, at, mass) { var q = mass / acc[c], col = mix([240, 176, 214], [150, 18, 96], (q - 7) / 14); return [c, at, Math.min(1.35, 0.34 + Math.pow(mass, 0.3) * 0.021), col[0] / 255, col[1] / 255, col[2] / 255]; }
  }
  function rainfall() {                                   // one thin ribbon per drop
    var o = []; if (clock < 0 || clock > 1.2) return o;
    var a = yaw + sway, rx = Math.cos(a) * 0.34, rz = Math.sin(a) * 0.34;
    drops.forEach(function (d) {
      var left = (d.t - clock) / PACE; if (left <= 0 || left > 0.8) return;
      var x = d.c % W, z = (d.c / W) | 0, y = high(d.c) + raised() + left * 105;
      o.push(x, y, z, 0.9, x - rx, y + 9, z - rz, 0.1, x + rx, y + 9, z + rz, 0.1);
    });
    return o;
  }
  function travel(list, o, color, size) {                 // points on their way to the outlet
    if (clock < 0) return;
    list.forEach(function (d) {
      if (clock < d.t) { d.at = -1; d.s = 0; return; }
      var left = now.t[d.c] - (clock - d.t), c = color || KIND[d.k], p;
      if (left <= 0) {                                    // past the outlet: down to the mouth, then out into the sea
        left = -left; if (left < now.sea) { while ((d.s = d.s || 0) < now.tt.length - 1 && now.tt[d.s] < left) d.s++; p = spot(now.tail[d.s], 0, lifted(now.tail[d.s])); o.push(p[0], p[1] + 0.3, p[2], 0.8 * size, c[0] / 255, c[1] / 255, c[2] / 255); return; }
        var v = (left - now.sea) / (now.end * 0.5), a = Math.PI * (0.62 + 0.72 * hash(d.c, Math.round(d.t * 997))), far = 34 * (1 - Math.exp(-2.2 * v)), x = MOUTH % W + Math.cos(a) * far, z = ((MOUTH / W) | 0) + Math.sin(a) * far; if (v > 1 || !wet(x, z)) return;
        o.push(x, 0.1, z, size * 0.8 * (1 - v), c[0] / 255, c[1] / 255, c[2] / 255); return;
      }
      if (d.at < 0) d.at = d.c;
      while (d.at !== now.outlet && now.t[down[d.at]] > left) d.at = down[d.at];
      var u = d.at === now.outlet ? 0 : (now.t[d.at] - left) / Math.max(1e-6, hours[d.at]), p = spot(d.at, Math.min(1, u), raised());
      o.push(p[0], p[1] + (color ? 0 : 0.5), p[2], (acc[d.at] > STREAM ? 1 : 0.72) * size, c[0] / 255, c[1] / 255, c[2] / 255);
    });
  }
  function currents(dt, o) {
    ambient.forEach(function (a) {
      a.u += dt * (1.6 + 1.3 * Math.log(acc[a.c] / STREAM));
      while (a.u >= 1) { a.u -= 1; a.c = down[a.c]; if (a.c < 0 || down[a.c] < 0) a.c = river[(Math.random() * river.length) | 0]; }
      var p = spot(a.c, a.u, lifted(a.c)); o.push(p[0], p[1], p[2], 0.6, 0.7, 0.89, 0.99);
    });
  }

  function points(list, size, kind, fade) {
    if (!list.length) return; var p = G.dot;
    gl.useProgram(p.program); gl.uniformMatrix4fv(p.cam, false, camera); gl.uniform1f(p.size, size); gl.uniform1f(p.kind, kind || 0); gl.uniform1f(p.fade, fade === undefined ? 1 : fade);
    refill(G.free, new Float32Array(list)); attrib(p.p, G.free, 4, 28, 0); attrib(p.c, G.free, 3, 28, 16); gl.drawArrays(gl.POINTS, 0, list.length / 7);
  }
  function lifted(c) { return now && now.steps[c] >= 0 ? raised() : 0; }
  function ringAt(c, size, col, fade) { var o = spot(c, 0, lifted(c) + 0.8); points([o[0], o[1], o[2], 1, col[0] / 255, col[1] / 255, col[2] / 255], size, 2, fade); }
  var flood = 0;
  function draw(dt) {
    time += dt; if (!gl) { flat(); tags(); return; }
    follow3(dt); camera = aim(yaw + sway);
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    var p = G.soft, o, s = canvas.width / 780 * Math.max(1, 560 / canvas.clientWidth) * Math.pow(scale, 0.5);
    function begin(q) { p = q; gl.useProgram(q.program); gl.uniformMatrix4fv(q.cam, false, camera); if (q.ra) { gl.uniform1f(q.ra, rise); gl.uniform1f(q.rb, fall); gl.uniform1f(q.ka, now ? now.k : 0); gl.uniform1f(q.kb, before ? before.k : 0); } }
    var out0 = now && clock >= 0 ? Math.max(0, Math.min(1, (clock - now.dirty[now.outlet] - now.sea) / (now.end * 0.75))) : 0; if (calm && now) out0 = 1; flood = out0;
    begin(G.soft); gl.depthMask(false); gl.uniform1i(p.map, 0); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, G.around); gl.uniform1f(p.plume, out0); gl.uniform1f(p.force, now ? 0.35 + 0.65 * Math.sqrt(now.mass[now.outlet] / 453800) : 0); gl.uniform1f(p.time, calm ? 0 : time);
    attrib(p.p, G.quad, 2); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.depthMask(true);
    begin(G.wall); attrib(p.p, G.wall0, 3, 20, 0); attrib(p.k, G.wall0, 2, 20, 12); attrib(p.a, G.wnow, 1); attrib(p.b, G.wold, 1); gl.drawArrays(gl.TRIANGLES, 0, G.walls);
    [p.k, p.a, p.b].forEach(function (l) { gl.disableVertexAttribArray(l); });
    begin(G.land); gl.uniform1i(p.map, 0); gl.uniform1i(p.farm, 1); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, G.farm); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, G.map); gl.uniform1f(p.sown, calm ? 1 : Math.max(0, Math.min(1, (age - AT.farm) / 1.5))); attrib(p.o, G.way, 1); attrib(p.p, G.pos, 3); attrib(p.s, G.nor, 2); attrib(p.a, G.now, 1); attrib(p.b, G.old, 1);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, G.idx); gl.drawElements(gl.TRIANGLES, G.n, gl.UNSIGNED_INT, 0);
    [p.s, p.a, p.b, p.o].forEach(function (l) { gl.disableVertexAttribArray(l); });
    begin(G.body); attrib(p.p, G.thing, 3, 24, 0); attrib(p.c, G.thing, 3, 24, 12); attrib(p.a, G.tnow, 1); attrib(p.b, G.told, 1); gl.drawArrays(gl.TRIANGLES, 0, G.things);
    [p.c, p.a, p.b].forEach(function (l) { gl.disableVertexAttribArray(l); });
    if (now && G.props) { begin(G.grow); gl.uniform1f(p.age, calm ? 1e3 : age); attrib(p.p, G.prop, 3, 40, 0); attrib(p.c, G.prop, 3, 40, 12); attrib(p.o, G.prop, 3, 40, 24); attrib(p.t, G.prop, 1, 40, 36); gl.drawArrays(gl.TRIANGLES, 0, G.props); [p.c, p.o, p.t].forEach(function (l) { gl.disableVertexAttribArray(l); }); }
    o = []; currents(dt, o); points(o, 4.4 * s);
    if (now && !calm && age > AT.plant + 0.7) { o = []; now.plants.forEach(function (v) { if (v.kind !== "osb") return; for (var k = 0; k < 16; k++) { var u = (time * 0.22 + k / 16) % 1, c = k % 2, co = Math.cos(0.32) * 1.15, si = Math.sin(0.32) * 1.15, lx = c ? 5.6 : 4, lz = -1.6; o.push(v.c % W + lx * co - lz * si + u * 9, high(v.c) + raised() + (c ? 9.9 : 12.1) + u * 7, ((v.c / W) | 0) + lx * si + lz * co - u * 3, 0.7 + u * 2.2, 0.52, 0.54, 0.57); } }); gl.depthMask(false); points(o, 8 * s, 0, 0.16); gl.depthMask(true); }
    if (now) {
      var dirty = clock < 0 ? -1 : clock;
      o = []; trace.forEach(function (q) { if (q[1] > dirty) return; var a = spot(q[0], 0, lifted(q[0]) + 0.35), b = spot(q[0], 0.5, lifted(q[0]) + 0.35); o.push(a[0], a[1], a[2], q[2], q[3], q[4], q[5], b[0], b[1], b[2], q[2], q[3], q[4], q[5]); if (scale > 1.8) [0.25, 0.75].forEach(function (u) { a = spot(q[0], u, lifted(q[0]) + 0.35); o.push(a[0], a[1], a[2], q[2], q[3], q[4], q[5]); }); }); points(o, 7 * s, 0, 0.8);
      o = []; travel(drops, o, [34, 150, 240], 1); points(o, 6 * s);
      o = []; travel(dirt, o, null, 1); points(o, 8 * s);
      o = rainfall(); if (o.length) { begin(G.drop); refill(G.free, new Float32Array(o)); attrib(p.p, G.free, 4); gl.drawArrays(gl.TRIANGLES, 0, o.length / 4); }
      gl.disable(gl.DEPTH_TEST);
      var pulse = calm ? 0.3 : (time * 0.7) % 1;
      if (clock > 0.1) { now.villages.slice(0, 12).forEach(function (v) { ringAt(v.c, (12 + 22 * pulse) * s, KIND[1], 1 - pulse); }); now.plants.forEach(function (v) { ringAt(v.c, (22 + 34 * pulse) * s, KIND[2], 1 - pulse); }); }
      if (guided && rise > 0.9) tour.forEach(function (c) { if (c !== now.outlet) { ringAt(c, (12 + 30 * pulse) * s, [31, 56, 100], 1 - pulse); ringAt(c, 13 * s, [31, 56, 100], 0.9); } });
      if (hover >= 0 && hover !== now.outlet) { ringAt(hover, 20 * s, [31, 56, 100], 1); ringAt(hover, 12 * s, [255, 255, 255], 1); }
      var w = spot(now.outlet, 0, raised() + 1.2); points([w[0], w[1], w[2], 1, 31 / 255, 56 / 255, 100 / 255], 14 * s, 1);
      gl.enable(gl.DEPTH_TEST);
    }
    tags();
  }
  function flat() {                                       // without WebGL: the same map from above
    var g = canvas.getContext("2d"); if (!g) return;
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(base, 0, 0, canvas.width, canvas.height);
    var k = canvas.width / W; g.scale(k, k);
    if (now) { g.fillStyle = "rgba(31,56,100,0.3)"; now.cells.forEach(function (c) { g.fillRect(c % W, (c / W) | 0, 1.05, 1.05); }); g.fillStyle = "rgba(212,227,63,0.85)"; now.cells.forEach(function (c) { if (field[c]) g.fillRect(c % W, (c / W) | 0, 1.05, 1.05); }); }
    function disc(c, r, col) { g.fillStyle = col; g.beginPath(); g.arc(c % W, (c / W) | 0, r, 0, 7); g.fill(); }
    villages.forEach(function (v) { disc(v.c, 2.4, css(KIND[1])); }); if (now) { now.plants.forEach(function (v) { disc(v.c, 2.8, css(KIND[2])); }); disc(now.outlet, 2.8, "#1f3864"); }
  }

  /* ---------- Labels in the model ---------- */

  var layerBox = document.createElement("div"); layerBox.className = "tags"; layerBox.setAttribute("aria-hidden", "true"); box.insertBefore(layerBox, canvas.nextSibling);
  function tag(cls) { var e = document.createElement("div"); e.className = "tag " + cls; e.innerHTML = "<b></b><span></span>"; layerBox.appendChild(e); return e; }
  var tOut = tag("out"), tKind = [tag("k0"), tag("k1"), tag("k2")], tSea = tag("sea"), tDam = tag("dam"), spots = [], taken = [];
  function words(e, a, b) { if (e._a !== a) { e._a = a; e.firstChild.textContent = a; } if (e._b !== b) { e._b = b; e.lastChild.textContent = b; } }
  function place(e, c, on, lift, up, tall, w) {
    if (!on || !c.length && c < 0 || !gl) { if (e._on !== 0) { e._on = 0; e.style.opacity = 0; } return; }
    var p = c.length ? c : spot(c, 0, lifted(c) + lift), q = screen(p), x = q[0] * canvas.clientWidth, y = q[1] * canvas.clientHeight, x0 = x, mid = false, flip = false;
    if (!w) { if (!e._w || e._for !== e._a + e._b) { e._for = e._a + e._b; e._w = Math.max(e.firstChild.offsetWidth, e.lastChild.offsetWidth) + 6; } w = e._w; } else { x0 = x - w / 2; mid = true; }
    function free(x, u) { return taken.every(function (k) { return x >= k[0] + k[2] || x + w <= k[0] || y - u - tall >= k[1] || y - u <= k[1] - k[3]; }); }
    for (var i = 0, u0 = up; i < 9; i++) { up = u0 + i * 13; if (free(x0, up)) break; if (!mid && free(x - w, up)) { flip = true; x0 = x - w; break; } }   // right, left, then higher
    if (!mid && e._flip !== flip) { e._flip = flip; e.classList.toggle("flip", flip); }
    taken.push([x0, y - up, w, tall]); e.style.setProperty("--up", up.toFixed(0) + "px");
    e.style.transform = "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px)"; if (e._on !== 1) { e._on = 1; e.style.opacity = 1; }
  }
  function tags() {
    if (!now) return; taken = []; var wide = canvas.clientWidth > 520, a = calm ? 1e3 : age;
    words(tOut, L("Chosen point", "Gewählter Punkt", "Seçilen nokta"), num(now.area, 0) + " km²"); place(tOut, now.outlet, wide && rise > 0.8 && now.k > 0, 1.6, 20, 36);
    words(tSea, L("Aegean Sea", "Ägäis", "Ege Denizi"), flood > 0.25 ? L("dilution with distance", "Verdünnung mit der Entfernung", "uzaklıkla seyrelme") : L("Gulf of Çandarlı", "Golf von Çandarlı", "Çandarlı Körfezi")); place(tSea, [MOUTH % W - 21, 0, ((MOUTH / W) | 0) + 2], wide, 0, 24, 36);
    words(tDam, L("Güzelhisar Dam", "Güzelhisar-Talsperre", "Güzelhisar Barajı"), L("reservoir, 107 m a.s.l.", "Stausee, 107 m ü. M.", "baraj gölü, 107 m kot")); place(tDam, DAM, wide && rise > 0.8, 1.2, 30, 36);
    [AT.farm + 0.5, AT.village, AT.plant + 0.4].forEach(function (s, i) { place(tKind[i], spots[i], wide && a > s && clock < now.end * 0.97, i === 2 ? 8 : 2, 24, 36); });
  }
  function grown() { var v = props(); refill(G.prop, v); G.props = v.length / 10; }
  function mark() {                                       // one example of each kind of source gets a label
    var field1 = -1, best = -1; now.cells.forEach(function (c) { if (!field[c] || !inside(c, 6)) return; var s = 0; for (var d = 0; d < 8; d++) { var n = c + 5 * (DY[d] * W + DX[d]); if (field[n] && now.steps[n] >= 0) s++; } s += toStream[c] * 0.05; if (s > best) { best = s; field1 = c; } });
    var v = now.villages.slice().sort(function (a, b) { return b.people - a.people; })[0], p = now.plants[0]; spots = [field1, v ? v.c : -1, p ? p.c : -1];
    words(tKind[0], L("Farmland", "Ackerland"), L("diffuse source", "diffuse Quelle")); if (v) words(tKind[1], v.name, num(v.people, 0) + L(" people", " Einwohner")); words(tKind[2], L("Industrial zone, Aliağa", "Industriegebiet, Aliağa", "Aliağa OSB"), L("point source", "Punktquelle"));
  }

  /* ---------- Panel: text that types itself, charts that draw themselves ---------- */

  var NS = "http://www.w3.org/2000/svg", panel = box.querySelector(".panel"), typed = [];
  function el(name, attrs, parent, text) { var e = document.createElementNS(NS, name); for (var k in attrs) e.setAttribute(k, attrs[k]); if (text !== undefined) e.textContent = text; if (parent) parent.appendChild(e); return e; }
  function div(cls, parent, tagName) { var e = document.createElement(tagName || "div"); if (cls) e.className = cls; parent.appendChild(e); return e; }
  var colA = div("p-col", panel), colB = div("p-col", panel), left = div("p-text", colA), right = div("p-charts", colA);
  var pArea = div("p-area", left, "p"), pRows = [0, 1, 2].map(function () { return div("p-row", left, "p"); }), pHead = div("p-head", right, "p"), pSrc = [0, 1, 2, 3].map(function (i) { return div("p-row p-src s" + i, right, "p"); });
  var fHead = div("p-head", colB, "p"), fSvg = el("svg", { viewBox: "0 0 372 82" }, colB);
  var gHead = div("p-head", colB, "p"), plot = div("plot", colB), gCan = div("", plot, "canvas"), gSvg = el("svg", {}, plot), key = div("rocks", colB, "ul");
  function type(e, text, at, value) { var a = div("", e, "span"), b = value ? div("v", e, "span") : null; typed.push([a, text, at, b, value || ""]); }
  function typing() {                                     // 42 characters per second, with a cursor
    typed.forEach(function (q) {
      var full = q[1] + q[4], n = calm ? full.length : Math.max(0, Math.min(full.length, Math.floor((age - q[2]) * 42))); if (q.n === n) return; q.n = n;
      q[0].textContent = full.slice(0, Math.min(n, q[1].length)); if (q[3]) q[3].textContent = n > q[1].length ? full.slice(q[1].length, n) : ""; q[0].parentNode.classList.toggle("on", n > 0);
      var c = n > 0 && n < full.length; q[0].classList.toggle("cur", c && n <= q[1].length); if (q[3]) q[3].classList.toggle("cur", c && n > q[1].length);
    });
  }
  function nice(v) { var p = Math.pow(10, Math.floor(Math.log10(v))), m = v / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; }
  var X0 = 24, X1 = 368, Y0 = 44, Y1 = 5, tip = {}, rocks = null;
  function tons(kg) { return kg < 100 ? num(kg, 0) + " kg" : num(kg / 1000, 1) + " t"; }
  function report() {
    typed = []; [pArea, fHead, pHead, gHead].concat(pRows, pSrc).forEach(function (e) { e.textContent = ""; e.classList.remove("on"); });
    type(pArea, num(now.area, now.area < 100 ? 1 : 0) + " km²", 0.25);
    type(pRows[0], L("Mean slope ", "Neigung "), 0.5, num(now.slope, 1) + "°"); type(pRows[1], L("Longest flow path ", "Längster Fließweg "), 0.8, num(now.path, 1) + " km"); type(pRows[2], L("Peak flow ", "Abflussspitze "), 1.2, num(now.peak, now.peak < 10 ? 1 : 0) + " m³/s");
    type(pHead, L("Nitrogen per year from", "Stickstoff pro Jahr aus"), AT.farm);
    type(pSrc[0], L("Farmland ", "Ackerland ") + num(now.farm * CELL * CELL / 1e4, 0) + " ha ", AT.farm + 0.5, tons(now.farm * FARM));
    if (now.villages.length) type(pSrc[1], now.villages.length + (now.villages.length === 1 ? L(" settlement ", " Ort ", " yerleşim ") : L(" settlements ", " Orte ", " yerleşim ")), AT.village, tons(now.people * PERSON));
    if (now.plants.length) type(pSrc[2], L("Industry, treatment plant ", "Industrie, Kläranlage ", "Sanayi, arıtma tesisi "), AT.plant, tons(now.plants.reduce(function (s, p) { return s + p.load; }, 0)));
    type(pSrc[3], L("Grassland, forest ", "Grünland, Wald ", "Mera, orman "), AT.plant + 0.4, tons(now.rest));
    type(fHead, L("Flow in m³/s, hours after the rain begins", "Abfluss in m³/s, Stunden nach Regenbeginn", "Debi, m³/s; yağış başlangıcından sonraki saat"), 1.5); type(gHead, L("Schematic geological section, m above sea level", "Schematischer geologischer Schnitt, m ü. M.", "Şematik jeolojik kesit, kot (m)"), 1.8);
    // Flow, and below it the time in which water from each source passes the outlet
    var s = fSvg, top = nice(now.peak * 1.02), T = Math.max(2, Math.ceil(now.end * 2) / 2), step = T > 30 ? 10 : T > 12 ? 5 : T > 5 ? 2 : 1, d = "", i; s.textContent = "";
    function X(t) { return X0 + (X1 - X0) * t / T; }
    [0, top / 2, top].forEach(function (v) { var y = Y0 + (Y1 - Y0) * v / top; el("line", { x1: X0, x2: X1, y1: y, y2: y, class: v ? "grid" : "axis" }, s); if (v !== top / 2) el("text", { x: X0 - 5, y: y + 3.5, class: "end" }, s, num(v, v % 1 ? 1 : 0)); });
    for (i = 0; i <= T + 1e-6; i += step) { el("line", { x1: X(i), x2: X(i), y1: Y0, y2: Y0 + 4, class: "axis" }, s); el("text", { x: X(i), y: 81, class: i > T * 0.97 ? "end" : "mid" }, s, num(i, 0)); }
    for (i = 0; i < now.q.length && i * now.dt <= T; i++) d += (i ? "L" : "M") + X(i * now.dt).toFixed(1) + " " + (Y0 + (Y1 - Y0) * now.q[i] / top).toFixed(1);
    var id = el("clipPath", { id: "storm-clip" }, s); tip.clip = el("rect", { x: 0, y: 0, width: 0, height: 88 }, id);
    tip.ghost = el("path", { d: d, class: "ghost", pathLength: 1 }, s);
    now.windows.forEach(function (w, j) { if (w) el("line", { x1: X(Math.min(T, w[0])), x2: X(Math.min(T, w[1])), y1: 52 + j * 6, y2: 52 + j * 6, class: "win", stroke: css(KIND[j]), opacity: 0.28 }, s); });
    var g = el("g", { "clip-path": "url(#storm-clip)" }, s); el("path", { d: d + "L" + X(now.q.length * now.dt) + " " + Y0 + "L" + X0 + " " + Y0 + "Z", class: "fill" }, g); el("path", { d: d, class: "line" }, g);
    now.windows.forEach(function (w, j) { if (w) el("line", { x1: X(Math.min(T, w[0])), x2: X(Math.min(T, w[1])), y1: 52 + j * 6, y2: 52 + j * 6, class: "win", stroke: css(KIND[j]) }, g); });
    tip.q = el("circle", { r: 3.4, class: "dot" }, s); tip.T = T; tip.top = top; tip.X = X; rocks = null;
    var n = now.mass[now.outlet] / 1000;
    say.textContent = L("Catchment of ", "Einzugsgebiet von ") + num(now.area, 2) + L(" square kilometers. Nitrogen from all sources upstream: ", " Quadratkilometern. Stickstoff aus allen Quellen oberhalb: ", " kilometrekarelik havza. Yukarıdaki tüm kaynaklardan gelen azot: ") + num(n, 1) + L(" tons per year.", " Tonnen pro Jahr.");
    follow();
  }

  /* ---------- Geological section with scales: the rock under the longest flow path ---------- */

  function swatch(l) { var c = document.createElement("canvas"), g, im; c.width = 60; c.height = 32; g = c.getContext("2d"); im = g.createImageData(60, 32); for (var y = 0; y < 32; y++) for (var x = 0; x < 60; x++) { var m = sign(l, x * 0.42, (32 - y) * 0.42 + (l && l < 5 ? LIMIT[l - 1] : -60)), o = 4 * (y * 60 + x); for (var i = 0; i < 3; i++) im.data[o + i] = ROCK[l].c[i] * m; im.data[o + 3] = 255; } g.putImageData(im, 0, 0); return c; }
  function build2(w, h, r) {
    var L0 = now.line, K = now.path * 1000, c = document.createElement("canvas"); c.width = w * r; c.height = h * r;
    var g = c.getContext("2d"), im = g.createImageData(c.width, c.height), span = Math.max(220, (now.top - now.low) * 0.9), step = nice((now.top - now.low + span) / 3.4), m0 = now.low - span, m1 = now.top + (now.top - m0) * 0.1;   // meters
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
    return { w: w, h: h, r: r, c: c, surf: surf, table: table, joins: joins, m0: m0, m1: m1, step: step, used: used, km: now.path };
  }
  var ML = 25, MB = 15, MT = 3;
  function frameOf(R) {                                   // axes, grid and names around the rock
    var s = gSvg, w = ML + R.w + 2, h = MT + R.h + MB, v, km = nice(R.km / 5), over = (R.h / (R.m1 - R.m0)) / (R.w / (R.km * 1000)); s.textContent = ""; s.setAttribute("viewBox", "0 0 " + w + " " + h);
    function Y(m) { return MT + (R.m1 - m) / (R.m1 - R.m0) * R.h; }
    for (v = Math.ceil(R.m0 / R.step) * R.step; v <= R.m1; v += R.step) { el("line", { x1: ML - 3, x2: ML, y1: Y(v), y2: Y(v), class: "axis" }, s); el("text", { x: ML - 5, y: Y(v) + 3.5, class: "end" }, s, num(Math.abs(v) < 1 ? 0 : v, 0)); }
    el("path", { d: "M" + ML + " " + MT + "V" + (MT + R.h) + "H" + (ML + R.w), class: "axis frame" }, s);
    for (v = 0; v <= R.km + 1e-6; v += km) { var x = ML + R.w * v / R.km; el("line", { x1: x, x2: x, y1: MT + R.h, y2: MT + R.h + 3, class: "axis" }, s); if (R.w * (R.km - v) / R.km > 44 || v === 0) el("text", { x: x, y: MT + R.h + 13, class: "mid" }, s, num(v, km < 1 ? 1 : 0)); }
    el("text", { x: ML + R.w, y: MT + R.h + 13, class: "end" }, s, num(R.km, 1) + " km");
    el("text", { x: ML + R.w - 4, y: MT + R.h - 5, class: "end over" }, s, num(over, 1) + "×");
    [["A", 9, R.surf[Math.round(9 * R.r)]], ["B", R.w - 7, R.surf[R.surf.length - 4]]].forEach(function (q) { el("text", { x: ML + q[1], y: Math.max(MT + 11, Y(q[2]) - 6), class: "mid end-name" }, s, q[0]); });
    var i = Math.round(R.table.length * 0.12), tx = ML + i / R.r, ty = Y(R.table[i]); el("path", { d: "M" + (tx - 4) + " " + (ty - 7) + "H" + (tx + 4) + "L" + tx + " " + (ty - 1) + "Z", class: "level" }, s);
    key.textContent = "";
    function item(html, text) { var li = div("", key, "li"); if (typeof html === "string") li.innerHTML = html; else li.appendChild(html); li.appendChild(document.createTextNode(text)); }
    [5, 4, 3, 2, 1, 0].forEach(function (l) { if (R.used[l]) item(swatch(l), L(ROCK[l].en, ROCK[l].de, ROCK[l].tr).split(",")[0]); });
    item('<svg viewBox="0 0 30 16"><path d="M0 9H30" stroke="#0f5fae" stroke-width="2" stroke-dasharray="6 4"/><path d="M10 0H20L15 8Z" fill="#0f5fae"/></svg>', L("Groundwater", "Grundwasser"));
    item('<svg viewBox="0 0 30 16"><path d="M10 16L20 0" stroke="#78141a" stroke-width="2.600"/></svg>', L("Fault", "Störung"));
  }
  function section() {
    var r = Math.min(2, window.devicePixelRatio || 1), w = plot.clientWidth - ML - 2, h = plot.clientHeight - MB - MT; if (w < 60) return;
    if (!rocks || rocks.w !== w || rocks.h !== h) { rocks = build2(w, h, r); gCan.width = w * r; gCan.height = h * r; frameOf(rocks); }
    var ctx = gCan.getContext("2d"), R = rocks, S = R.r, show = calm ? 1 : Math.max(0, Math.min(1, (age - 1.9) / 1.6)), PW = w * r, Y = function (v) { return (R.m1 - v) / (R.m1 - R.m0) * h * r; };
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, PW, h * r); gSvg.style.opacity = Math.min(1, show * 2); if (!show) return;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, PW * show, h * r); ctx.clip(); ctx.drawImage(R.c, 0, 0);
    ctx.strokeStyle = "#0f5fae"; ctx.lineWidth = 1.2 * S; ctx.setLineDash([5 * S, 3 * S]); ctx.beginPath(); for (var i = 0; i < PW; i += 3) ctx.lineTo(i, Y(R.table[i])); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = "#2f4a22"; ctx.lineWidth = 1.5 * S; ctx.beginPath(); for (i = 0; i < PW; i += 2) ctx.lineTo(i, Y(R.surf[i])); ctx.stroke();
    // Seepage: down to the groundwater, then with it toward the outlet
    if (clock > 0.2 || calm) R.joins.forEach(function (j, n) {
      var x0 = Math.min(0.94, j[0]) * PW, a = R.surf[Math.floor(x0)], b = R.table[Math.floor(x0)] - 8, x1 = Math.min(PW * 0.985, x0 + PW * 0.3); ctx.fillStyle = css(KIND[j[1]]);
      ctx.beginPath(); ctx.arc(x0, Y(a) - 1 * S, 2.6 * S, 0, 7); ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 0.9 * S; ctx.stroke();
      for (var m = 0; m < 5; m++) { var u = calm ? (m + 0.5) / 5 : ((time * 0.09 + m / 5 + n * 0.13) % 1), x, y; if (u < 0.2) { x = x0; y = a + (b - a) * u / 0.2; } else { x = x0 + (x1 - x0) * (u - 0.2) / 0.8; y = R.table[Math.min(R.table.length - 1, Math.floor(x))] - 8 - 16 * Math.sin((u - 0.2) / 0.8 * Math.PI) * (1 + (n % 3)); } ctx.globalAlpha = 0.85 * Math.min(1, (1 - u) * 4); ctx.beginPath(); ctx.arc(x, Y(y), 1.4 * S, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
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
    while (best >= 0 && acc[best] < 300 && down[best] >= 0) best = down[best];   // follow a brook down to the next river
    return best;
  }
  function choose(c) {
    if (c < 0 || now && now.outlet === c) return;
    before = now; now = study(c); fall = before ? rise : 0; rise = calm ? 1 : 0;
    if (gl) {
      var a = new Float32Array(N), b = new Float32Array(N); now.cells.forEach(function (q) { a[q] = 1; }); if (before) before.cells.forEach(function (q) { if (!a[q]) b[q] = 1; });
      refill(G.now, a); refill(G.old, b); refill(G.wnow, new Float32Array(G.wcell.map(function (q) { return q < 0 ? 0 : a[q]; }))); refill(G.wold, new Float32Array(G.wcell.map(function (q) { return q < 0 ? 0 : b[q]; }))); refill(G.tnow, new Float32Array(G.cell.map(function (q) { return a[q]; }))); refill(G.told, new Float32Array(G.cell.map(function (q) { return b[q]; })));
      var way = new Float32Array(N).fill(1), far = 0; now.cells.forEach(function (q) { far = Math.max(far, now.d[q]); }); now.cells.forEach(function (q) { way[q] = now.d[q] / Math.max(1, far); }); refill(G.way, way);
    }
    clock = -1; age = 0; polluted(); mark(); report(); if (gl) grown();
    if (calm) { fall = 0; clock = now.stop; typing(); follow(); section(); draw(0); }
  }
  // Points of the opening tour: the main river above the reservoir, the mouth, the southern tributary
  var tour = (function () { var inflow = []; for (var c = 0; c < N; c++) if (MASK[c] && LAND[c] !== 5 && down[c] >= 0 && LAND[down[c]] === 5) inflow.push(c); inflow.sort(function (a, b) { return acc[b] - acc[a]; }); return [inflow[0], MOUTH, inflow[1]]; })();
  window.MODEL = { choose: choose, mouth: MOUTH, at: function (v) { clock = v < 0 ? now.stop : v; age = 99; }, turn: function (a, b) { yaw = a; pitch = b; } };   // for tests
  var next = 0, guided = true, running = false, last = 0, drag = null, hold = 0;

  var quality = 2, slow = 0;
  function frame(ms) {
    if (!running) return;
    var dt = Math.min(0.06, (ms - last) / 1000); slow += ((ms - last) - slow) * 0.06; last = ms; age += dt;
    if (slow > 55 && quality > 0.6) { quality = quality > 1 ? 1 : 0.6; slow = 0; size(); }
    rise += (1 - rise) * Math.min(1, dt * 4.5); fall *= Math.max(0, 1 - dt * 6); if (fall < 0.004) fall = 0;
    if (!drag) sway = 0.09 * Math.sin(ms / 5200) / Math.pow(scale, 2);
    if (clock < 0 && age > AT.storm) { storm(); hold = 0; }
    if (clock >= 0 && clock < now.stop) clock += dt * PACE * Math.max(1, now.end / 4.5); else if (clock >= 0) { hold += dt; if (hold > 5) { if (guided) { next = (next + 1) % tour.length; choose(tour[next]); } else { clock = -1; age = 6; } } }
    typing(); follow(); section(); draw(dt); requestAnimationFrame(frame);
  }
  function start() { if (!running && !calm) { running = true; last = performance.now(); requestAnimationFrame(frame); } }
  function size() {
    var w = canvas.clientWidth, h = canvas.clientHeight, r = Math.min(quality, window.devicePixelRatio || 1); if (!w) return;
    canvas.width = Math.round(w * r); canvas.height = Math.round(h * r); aspect = w / h;
    var narrow = w < 560; if (w > 720) { var side = 290, k = Math.min(0.95 * (w - side), 1.62 * h); zoom = h / k; shift = [(side + 165) / w, -0.02]; } else { zoom = narrow ? Math.max(1, 1.42 / aspect) * 0.76 : h / Math.min(1.02 * w, 1.5 * h); shift = [narrow ? 0.14 : 0.08, narrow ? 0 : 0.05]; } draw(0); if (calm) section();
  }
  function at(ev) { var b = canvas.getBoundingClientRect(); return [(ev.clientX - b.left) / b.width, (ev.clientY - b.top) / b.height]; }
  function under(ev) { var p = at(ev), c = pick(p[0], p[1]); return c < 0 ? -1 : snap(c, 20); }
  canvas.addEventListener("pointerdown", function (ev) {
    touch[ev.pointerId] = [ev.clientX, ev.clientY]; var ids = Object.keys(touch);
    if (ids.length === 2) { drag = null; pinch = { d: gap(), from: want, at: middle(), p: null }; return; }
    var p = at(ev); drag = { x: ev.clientX, y: ev.clientY, yaw: yaw + sway, pitch: pitch, moved: false, pan: gl && (ev.shiftKey || ev.button === 2 || ev.button === 1) ? plane(p[0], p[1], TOP / 2) : null };
  });
  canvas.addEventListener("contextmenu", function (ev) { ev.preventDefault(); });
  function middle() { var k = Object.keys(touch), a = touch[k[0]], b = touch[k[1]]; return at({ clientX: (a[0] + b[0]) / 2, clientY: (a[1] + b[1]) / 2 }); }
  function slide(from, p) { var q = plane(p[0], p[1], TOP / 2); focus = [Math.max(-20, Math.min(W - 10, focus[0] + from[0] - q[0])), Math.max(10, Math.min(H - 10, focus[1] + from[1] - q[1]))]; hold0 = null; camera = aim(yaw + sway); }
  function gap() { var k = Object.keys(touch), a = touch[k[0]], b = touch[k[1]]; return Math.hypot(a[0] - b[0], a[1] - b[1]); }
  canvas.addEventListener("pointermove", function (ev) { if (drag || ev.pointerType !== "mouse") return; hover = under(ev); canvas.style.cursor = hover >= 0 ? "pointer" : "grab"; if (calm) draw(0); });
  canvas.addEventListener("pointerleave", function () { hover = -1; });
  window.addEventListener("pointermove", function (ev) {
    if (touch[ev.pointerId]) touch[ev.pointerId] = [ev.clientX, ev.clientY];
    if (pinch && Object.keys(touch).length === 2) { var m1 = middle(); if (want > 1) { slide(plane(pinch.at[0], pinch.at[1], TOP / 2), m1); } pinch.at = m1; var f0 = pinch.from * gap() / pinch.d / want; if (Math.abs(f0 - 1) > 0.01) closer(f0, null, true); return; }
    if (!drag || !gl) return;
    var dx = ev.clientX - drag.x, dy = ev.clientY - drag.y; if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    drag.moved = true; hover = -1;
    if (drag.pan) { slide(drag.pan, at(ev)); if (calm) draw(0); return; }
    yaw = drag.yaw + dx * 0.007; sway = 0; pitch = Math.max(0.35, Math.min(1.25, drag.pitch + dy * 0.005)); if (calm) draw(0);
  });
  window.addEventListener("pointerup", function (ev) {
    delete touch[ev.pointerId]; if (pinch) { if (!Object.keys(touch).length) pinch = null; return; } if (!drag) return; var d = drag; drag = null; if (d.moved || ev.target !== canvas) return;
    var s = under(ev); if (s < 0) return; guided = false; box.classList.add("used"); if (now.outlet === s) { clock = -1; age = 0; typed.forEach(function (q) { q.n = -1; }); } else choose(s);
  });
  window.addEventListener("pointercancel", function (ev) { drag = null; pinch = null; delete touch[ev.pointerId]; });

  // Zoom: wheel, two fingers, buttons, plus and minus keys. The wheel zooms only after a click on the model, so scrolling past it is never blocked
  var touch = {}, pinch = null, armed = false, out = box.querySelector("[data-zoom='-1']"), into = box.querySelector("[data-zoom='1']");
  canvas.addEventListener("pointerdown", function () { armed = true; }); canvas.addEventListener("pointerleave", function () { armed = false; });
  function closer(f, p, still) {
    want = Math.max(1, Math.min(6, want * f)); if (want < 1.02) want = 1; hold0 = null;
    if (f > 1 && !still) { var c = p || (now && gl ? screen(spot(now.line[Math.round(now.line.length * 0.6)], 0, LIFT * rise)) : [0.5, 0.5]); if (p) hold0 = [p[0], p[1], plane(p[0], p[1], TOP / 2), TOP / 2]; else { var q = plane(c[0], c[1], TOP / 2); focus = [focus[0] + (q[0] - focus[0]) * 0.45, focus[1] + (q[1] - focus[1]) * 0.45]; } }
    box.classList.toggle("near", want > 1); out.disabled = want <= 1; into.disabled = want >= 6; if (calm) draw(0);
  }
  canvas.addEventListener("wheel", function (ev) {
    if (!gl) return; var f = Math.exp(-ev.deltaY * (ev.deltaMode ? 0.05 : ev.ctrlKey ? 0.01 : 0.0022)), close = f > 1;
    if (!ev.ctrlKey && (!armed || !close && want <= 1)) return;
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
  // The two pictures in terrain-data.js are decoded first
  Promise.all([["land", DATA.land], ["around", DATA.around[4]]].map(function (p) { return new Promise(function (ok) { var i = new Image(); i.onload = ok; i.onerror = ok; i.src = p[1]; pictures[p[0]] = i; }); })).then(function () { paint(); begin(); });
  if (!gl) box.classList.add("flat");
  canvas.addEventListener("webglcontextlost", function (ev) { ev.preventDefault(); running = false; });
  canvas.addEventListener("webglcontextrestored", function () { var c = now.outlet; build(); now = null; choose(c); start(); });
})();
