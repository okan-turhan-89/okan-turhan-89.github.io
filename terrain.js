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
  function inside(c, m) { var x = c % W, y = (c / W) | 0; return x >= m && y >= m && x < W - m && y < H - m; }
  function length(c) { var n = down[c]; return CELL * Math.hypot(n % W - c % W, ((n / W) | 0) - ((c / W) | 0)); }

  // Speed of the water: v = k * sqrt(slope), after the upland method of the US Natural Resources Conservation Service.
  // k = 0.76 m/s on wooded slopes, 4.6 m/s in channels
  var hours = new Float32Array(N);                        // travel time to the next cell
  for (var c0 = 0; c0 < N; c0++) {
    if (down[c0] < 0) continue;
    var l0 = length(c0), s0 = Math.max(0.004, (dem[c0] - dem[down[c0]]) / l0);
    var v0 = acc[c0] < STREAM ? Math.max(0.08, 0.76 * Math.sqrt(s0)) : Math.max(0.5, Math.min(2.5, 4.6 * Math.sqrt(s0)));
    hours[c0] = l0 / v0 / 3600;
  }

  var RAIN = 20, SHARE = 0.3;                             // storm: 20 mm in one hour, 30 percent of it runs off
  function study(outlet) {
    var up = upstream(flow, outlet), cells = up.cells, n = cells.length, t = new Float32Array(N), d = new Float32Array(N);
    var top = -Infinity, sum = 0, far = outlet, last = 0;
    for (var i = 0; i < n; i++) {
      var c = cells[i], x = c % W, y = (c / W) | 0;
      if (i) { t[c] = t[down[c]] + hours[c]; d[c] = d[down[c]] + length(c); }
      top = Math.max(top, dem[c]); if (d[c] > d[far]) far = c; last = Math.max(last, t[c]);
      var gx = (dem[c + (x < W - 1 ? 1 : 0)] - dem[c - (x > 0 ? 1 : 0)]) / 60, gy = (dem[c + (y < H - 1 ? W : 0)] - dem[c - (y > 0 ? W : 0)]) / 60;
      sum += Math.atan(Math.hypot(gx, gy));
    }
    // Discharge: the area whose runoff from the last hour reaches the outlet at the same time
    var dt = 0.05, end = last + 1, k = Math.ceil(end / dt) + 1, hist = new Float32Array(k + 1), q = [], run = 0, w = Math.round(1 / dt);
    for (i = 0; i < n; i++) hist[Math.min(k, Math.floor(t[cells[i]] / dt))] += 1;
    for (i = 0; i <= k; i++) { run += hist[i]; if (i >= w) run -= hist[i - w]; q.push(run * CELL * CELL * RAIN * SHARE / 1000 / 3600); }
    for (i = q.length - 1; i > 0 && q[i] < 0.02 * Math.max.apply(null, q); i--) end = i * dt;
    var peak = 0; q.forEach(function (v, j) { if (v > q[peak]) peak = j; });
    var line = []; for (c = far; c !== outlet; c = down[c]) line.push(c); line.push(outlet);
    return { outlet: outlet, cells: cells, steps: up.steps, t: t, d: d, area: n * KM2, low: dem[outlet], top: top, slope: sum / n * 180 / Math.PI, path: d[far] / 1000, line: line, q: q, dt: dt, end: Math.max(end, 1.5), peak: q[peak], when: peak * dt };
  }

  /* ---------- Map texture ---------- */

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
  var TS = Math.min(2048, 1980) / W;
  function sheet() { var c = document.createElement("canvas"); c.width = W * TS; c.height = H * TS; return c; }

  var small = document.createElement("canvas"); small.width = W; small.height = H;
  (function () {                                          // meadows in the valleys, forest on the slopes, pale ridges
    var g = small.getContext("2d"), im = g.createImageData(W, H);
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      var i = y * W + x, e = dem[i + (x < W - 1 ? 1 : 0)] - dem[i - (x > 0 ? 1 : 0)], s = dem[i + (y < H - 1 ? W : 0)] - dem[i - (y > 0 ? W : 0)];
      var slope = Math.hypot(e, s) / 60, t = (dem[i] - lo) / (hi - lo), n = noise(x / 9, y / 9) * 0.6 + noise(x / 3.5, y / 3.5) * 0.4;
      var col = mix([206, 222, 158], [120, 158, 108], (slope - 0.12) * 4 + (n - 0.5) * 1.5);
      col = mix(col, [226, 214, 182], (t - 0.55) * 2.2 + (n - 0.5) * 0.7);
      var k = 0.95 + 0.1 * hash(x, y);
      for (var j = 0; j < 3; j++) im.data[4 * i + j] = Math.min(255, col[j] * k);
      im.data[4 * i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  })();

  function streams(g, color, k) {
    g.strokeStyle = color; g.lineCap = "round";
    for (var c = 0; c < N; c++) {
      var n = down[c]; if (n < 0 || acc[c] < STREAM) continue;
      g.lineWidth = Math.min(3, 0.15 * k * Math.pow(acc[c], 0.31));
      g.beginPath(); g.moveTo(c % W + 0.5, ((c / W) | 0) + 0.5); g.lineTo(n % W + 0.5, ((n / W) | 0) + 0.5); g.stroke();
    }
  }
  var base = sheet();
  (function () {
    var g = base.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(small, 0, 0, base.width, base.height); g.scale(TS, TS);
    for (var level = Math.ceil(lo / 20) * 20; level < hi; level += 20) {
      g.strokeStyle = "rgba(120,78,40," + (level % 100 === 0 ? 0.5 : 0.2) + ")"; g.lineWidth = level % 100 === 0 ? 0.42 : 0.26; g.beginPath();
      for (var y = 0; y < H - 1; y++) for (var x = 0; x < W - 1; x++) {
        var i = y * W + x, a = dem[i], b = dem[i + 1], e = dem[i + W + 1], f = dem[i + W], p = [];
        if ((a < level) !== (b < level)) p.push(x + (level - a) / (b - a), y);
        if ((b < level) !== (e < level)) p.push(x + 1, y + (level - b) / (e - b));
        if ((f < level) !== (e < level)) p.push(x + (level - f) / (e - f), y + 1);
        if ((a < level) !== (f < level)) p.push(x, y + (level - a) / (f - a));
        for (var j = 0; j + 3 < p.length; j += 4) { g.moveTo(p[j] + 0.5, p[j + 1] + 0.5); g.lineTo(p[j + 2] + 0.5, p[j + 3] + 0.5); }
      }
      g.stroke();
    }
    streams(g, "#1c6aa6", 1.25);
  })();

  /* ---------- Model in WebGL ---------- */

  var canvas = box.querySelector("canvas"), gl = null;
  try { gl = canvas.getContext("webgl", { alpha: true, antialias: true, premultipliedAlpha: true }); } catch (e) { gl = null; }
  if (gl && !gl.getExtension("OES_element_index_uint")) gl = null;
  var VE = 2.4 / CELL, FLOOR = -22, LIFT = 10;            // vertical exaggeration 2.4, block thickness, height of the raised catchment
  function high(c) { return (dem[c] - lo) * VE; }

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
  function buffer(data, kind, use) { var b = gl.createBuffer(); gl.bindBuffer(kind || gl.ARRAY_BUFFER, b); gl.bufferData(kind || gl.ARRAY_BUFFER, data, use || gl.STATIC_DRAW); return b; }
  function attrib(loc, buf, size) { gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0); }
  function texture(img) {
    var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    var a = gl.getExtension("EXT_texture_filter_anisotropic"); if (a) gl.texParameterf(gl.TEXTURE_2D, a.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return t;
  }

  var G = null;
  function build() {
    var pos = new Float32Array(N * 3), nor = new Float32Array(N * 2), x, y, i, k = 0, idx = new Uint32Array((W - 1) * (H - 1) * 6);
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      i = y * W + x; pos[3 * i] = x; pos[3 * i + 1] = high(i); pos[3 * i + 2] = y;
      nor[2 * i] = (high(i + (x < W - 1 ? 1 : 0)) - high(i - (x > 0 ? 1 : 0))) / 2; nor[2 * i + 1] = (high(i + (y < H - 1 ? W : 0)) - high(i - (y > 0 ? W : 0))) / 2;
    }
    for (y = 0; y < H - 1; y++) for (x = 0; x < W - 1; x++) { i = y * W + x; idx[k++] = i; idx[k++] = i + W; idx[k++] = i + 1; idx[k++] = i + 1; idx[k++] = i + W; idx[k++] = i + W + 1; }
    // Side walls: terrain height at the top, floor at the bottom. The groundwater table follows the lowest ground nearby
    var ring = [], side = [];
    for (x = 0; x < W; x++) ring.push(x); for (y = 1; y < H; y++) ring.push(y * W + W - 1);
    for (x = W - 2; x >= 0; x--) ring.push((H - 1) * W + x); for (y = H - 2; y >= 0; y--) ring.push(y * W);
    var water = ring.map(function (c, j) { var m = Infinity; for (var r = -16; r <= 16; r++) m = Math.min(m, high(ring[(j + r + ring.length) % ring.length]) + Math.abs(r) * 0.14); return m - 0.6; });
    water = water.map(function (w, j) { var s = 0; for (var r = -5; r <= 5; r++) s += water[(j + r + water.length) % water.length]; return Math.min(s / 11, high(ring[j])); });
    function wall(j, up) { var c = ring[j]; side.push(c % W, up ? high(c) : FLOOR, (c / W) | 0, high(c), water[j]); }
    for (i = 0; i < ring.length - 1; i++) { wall(i, 1); wall(i, 0); wall(i + 1, 1); wall(i + 1, 1); wall(i, 0); wall(i + 1, 0); }
    G = { pos: buffer(pos), nor: buffer(nor), idx: buffer(idx, gl.ELEMENT_ARRAY_BUFFER), n: idx.length, side: buffer(new Float32Array(side)), sides: side.length / 5,
      now: buffer(new Float32Array(N), 0, gl.DYNAMIC_DRAW), old: buffer(new Float32Array(N), 0, gl.DYNAMIC_DRAW), drops: buffer(new Float32Array(4), 0, gl.DYNAMIC_DRAW), dots: buffer(new Float32Array(4), 0, gl.DYNAMIC_DRAW),
      quad: buffer(new Float32Array([-60, -60, W + 60, -60, -60, H + 60, W + 60, H + 60])), map: texture(base) };
    var CAM = "uniform mat4 cam;";
    G.land = program(CAM + "attribute vec3 p; attribute vec2 s; attribute float a, b; uniform float ra, rb; varying vec2 uv; varying vec3 n; varying float up, ina;" +
      "void main(){ ina = a; up = a * ra + b * rb; uv = (p.xz + .5) / vec2(" + W + ".," + H + ".); n = vec3(-s.x, 1., -s.y); gl_Position = cam * vec4(p.x, p.y + up * " + LIFT + ".0, p.z, 1.); }",
      "uniform sampler2D map; uniform float ra; varying vec2 uv; varying vec3 n; varying float up, ina;" +
      "void main(){ vec3 m = texture2D(map, uv).rgb; vec3 q = normalize(n); float d = max(0., dot(q, normalize(vec3(-.62, .62, -.48))));" +
      "vec3 c = m * (.40 + .92 * d); float on = smoothstep(.96, 1., up); float g = dot(c, vec3(.33)); c = mix(mix(c, vec3(g * .62 + .42) * vec3(.975, 1., .955), .42 * ra), c * 1.06, ina > .97 ? 1. : 0.);" +
      "float cut = smoothstep(.02, .1, up) * (1. - smoothstep(.9, .98, up)); c = mix(c, vec3(.122, .22, .392), cut * step(.04, max(ina * ra, up))); gl_FragColor = vec4(c, 1.); }");
    G.rock = program(CAM + "attribute vec3 p; attribute vec2 h; varying vec3 q; varying vec2 k; void main(){ q = p; k = h; gl_Position = cam * vec4(p, 1.); }",
      "varying vec3 q; varying vec2 k; float w(float x){ return sin(x * .031) * 1.3 + sin(x * .083 + 1.) * .5; }" +
      "void main(){ float u = q.x + q.z; float y = q.y - q.x * .028 + q.z * .02 + w(u); vec3 c = vec3(.60, .55, .53);" +           // basement
      "if (y > -13.) c = vec3(.74, .50, .38); if (y > -5.) c = vec3(.79, .57, .44); if (y > 1.6) c = vec3(.73, .50, .40); if (y > 5.6) c = vec3(.86, .80, .66); if (y > 10.) c = vec3(.78, .74, .64); if (y > 14.5) c = vec3(.90, .86, .74); if (y > 20.) c = vec3(.80, .72, .56);" +
      "c *= .97 + .045 * sin(y * 1.9 + w(u * 2.)); float deep = k.x - q.y; if (deep < .8) c = vec3(.42, .36, .27);" +
      "if (q.y < k.y) c = mix(c, vec3(.24, .56, .82), .2); if (abs(q.y - k.y) < .16 && fract(u * .12) < .6) c = vec3(.11, .40, .66);" +
      "float shade = q.z > " + (H - 1.5) + " ? 1. : q.x > " + (W - 1.5) + " ? .86 : q.x < .5 ? .9 : .8; gl_FragColor = vec4(c * shade, 1.); }");
    G.drop = program(CAM + "attribute vec4 p; varying float a; void main(){ a = p.w; gl_Position = cam * vec4(p.xyz, 1.); }", "varying float a; uniform vec3 color; void main(){ gl_FragColor = vec4(color * a, a); }");
    G.dot = program(CAM + "attribute vec4 p; uniform float size; varying float k; void main(){ k = p.w; gl_Position = cam * vec4(p.xyz, 1.); gl_PointSize = size * p.w; }",
      "uniform vec3 color; uniform float hole; varying float k; void main(){ vec2 q = gl_PointCoord - .5; float r = length(q) * 2.; float a = 1. - smoothstep(.7, 1., r); if (a < .02) discard; gl_FragColor = vec4(mix(vec3(1.), color, max(1. - hole, smoothstep(.35, .55, r))) * a, a); }");
    G.soft = program(CAM + "attribute vec2 p; varying vec2 q; void main(){ q = p; gl_Position = cam * vec4(p.x, " + FLOOR + ".2, p.y, 1.); }",
      "varying vec2 q; void main(){ vec2 d = max(vec2(0.), max(-q, q - vec2(" + W + "., " + H + "."+"))); float a = .30 * exp(-dot(d, d) / 260.); gl_FragColor = vec4(vec3(.08, .13, .16) * a, a); }");
  }

  // Column-major 4 x 4 matrices
  function mul(a, b) { var o = new Float32Array(16); for (var i = 0; i < 4; i++) for (var j = 0; j < 4; j++) { var s = 0; for (var k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; }
  function inverse(m) {                                   // Gauss-Jordan, only needed for clicks
    var a = []; for (var r = 0; r < 4; r++) { a.push([]); for (var c = 0; c < 8; c++) a[r].push(c < 4 ? m[c * 4 + r] : c - 4 === r ? 1 : 0); }
    for (c = 0; c < 4; c++) { var p = c; for (r = c + 1; r < 4; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r; var t = a[c]; a[c] = a[p]; a[p] = t; var d = a[c][c]; a[c] = a[c].map(function (v) { return v / d; }); for (r = 0; r < 4; r++) if (r !== c) { var f = a[r][c]; a[r] = a[r].map(function (v, i) { return v - f * a[c][i]; }); } }
    var o = new Float32Array(16); for (r = 0; r < 4; r++) for (c = 0; c < 4; c++) o[c * 4 + r] = a[r][c + 4]; return o;
  }
  var yaw = -0.5, pitch = 0.7, camera = null, aspect = 1.4;
  function aim(y) {
    var f = 1 / Math.tan(0.30), near = 40, farz = 2000, dist = 520 * Math.max(1, 1.4 / aspect);
    var P = new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (farz + near) / (near - farz), -1, 0, 0, 2 * farz * near / (near - farz), 0]);
    var cy = Math.cos(y), sy = Math.sin(y), cp = Math.cos(pitch), sp = Math.sin(pitch);
    var R = new Float32Array([cy, sp * sy, -cp * sy, 0, 0, cp, sp, 0, sy, -sp * cy, cp * cy, 0, 0, 0, -dist, 1]);
    var T = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -W / 2, 4, -H / 2 - 6, 1]);
    return mul(P, mul(R, T));
  }
  function ground(x, z) {                                 // height of the surface between cells
    x = Math.max(0, Math.min(W - 1.001, x)); z = Math.max(0, Math.min(H - 1.001, z));
    var i = (z | 0) * W + (x | 0), u = x - (x | 0), v = z - (z | 0);
    return (high(i) * (1 - u) + high(i + 1) * u) * (1 - v) + (high(i + W) * (1 - u) + high(i + W + 1) * u) * v;
  }
  function pick(px, py) {                                 // cell under a point of the canvas, or -1
    if (!gl) return Math.floor(py * H) * W + Math.floor(px * W);
    var m = inverse(camera), p = [-1, 1].map(function (z) { var v = [px * 2 - 1, 1 - py * 2, z, 1], o = [0, 0, 0, 0]; for (var r = 0; r < 4; r++) for (var c = 0; c < 4; c++) o[r] += m[c * 4 + r] * v[c]; return [o[0] / o[3], o[1] / o[3], o[2] / o[3]]; });
    var d = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], n = 1600;
    for (var i = 0; i < n; i++) {
      var t = i / n, x = p[0][0] + d[0] * t, y = p[0][1] + d[1] * t, z = p[0][2] + d[2] * t;
      if (x < 0 || z < 0 || x > W - 1 || z > H - 1) continue;
      var c = Math.round(z) * W + Math.round(x);
      if (y < ground(x, z) + (now && now.steps[c] >= 0 ? LIFT * rise : 0)) return c;
    }
    return -1;
  }

  /* ---------- Storm: rain, runoff and the clock of the model ---------- */

  var now = null, before = null, rise = 0, fall = 0, clock = -1, drops = [], ambient = [], PACE = 0.34;   // model hours per second
  var river = []; for (var c1 = 0; c1 < N; c1++) if (acc[c1] > STREAM * 1.5 && down[c1] >= 0 && inside(c1, 2)) river.push(c1);
  for (var a1 = 0; a1 < 420; a1++) ambient.push({ c: river[(Math.random() * river.length) | 0], u: Math.random() });
  function spot(c, u, lift) {                             // point between a cell and the next one downstream
    var n = down[c] < 0 ? c : down[c], x = c % W + (n % W - c % W) * u, z = ((c / W) | 0) + (((n / W) | 0) - ((c / W) | 0)) * u;
    return [x, high(c) + (high(n) - high(c)) * u + 0.5 + lift, z];
  }
  function storm() {
    drops = []; var n = Math.min(1500, 260 + now.cells.length / 9);
    for (var i = 0; i < n; i++) drops.push({ c: now.cells[(Math.random() * now.cells.length) | 0], t: Math.random(), at: -1 });
    clock = 0;
  }
  function lines() {                                      // falling rain, one thin ribbon per drop
    var o = []; if (clock < 0) return o;
    var a = yaw + sway, rx = Math.cos(a) * 0.34, rz = Math.sin(a) * 0.34;
    drops.forEach(function (d) {
      var left = (d.t - clock) / PACE;                    // seconds until it hits the ground
      if (left <= 0 || left > 0.8) return;
      var x = d.c % W, z = (d.c / W) | 0, y = high(d.c) + LIFT * rise + left * 105;
      o.push(x, y, z, 0.9, x - rx, y + 9, z - rz, 0.1, x + rx, y + 9, z + rz, 0.1);
    });
    return o;
  }
  function runoff() {
    var o = []; if (clock < 0) return o;
    drops.forEach(function (d) {
      if (clock < d.t) { d.at = -1; return; }
      var left = now.t[d.c] - (clock - d.t);              // hours that remain to the outlet
      if (left <= 0) return;
      if (d.at < 0) d.at = d.c;
      while (d.at !== now.outlet && now.t[down[d.at]] > left) d.at = down[d.at];
      var u = d.at === now.outlet ? 0 : (now.t[d.at] - left) / Math.max(1e-6, hours[d.at]), p = spot(d.at, Math.min(1, u), LIFT * rise);
      o.push(p[0], p[1], p[2], acc[d.at] > STREAM ? 1 : 0.72);
    });
    return o;
  }
  function currents(dt) {
    var o = [];
    ambient.forEach(function (a) {
      a.u += dt * (1.6 + 1.3 * Math.log(acc[a.c] / STREAM));
      while (a.u >= 1) { a.u -= 1; a.c = down[a.c]; if (a.c < 0 || down[a.c] < 0 || !inside(a.c, 1)) { a.c = river[(Math.random() * river.length) | 0]; } }
      var p = spot(a.c, a.u, now && now.steps[a.c] >= 0 ? LIFT * rise : 0); o.push(p[0], p[1], p[2], 0.62);
    });
    return o;
  }

  function draw(dt) {
    if (!gl) { flat(); return; }
    camera = aim(yaw + sway);
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    var p = G.soft; gl.useProgram(p.program); gl.depthMask(false); gl.uniformMatrix4fv(p.cam, false, camera); attrib(p.p, G.quad, 2); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.depthMask(true);
    p = G.rock; gl.useProgram(p.program); gl.uniformMatrix4fv(p.cam, false, camera);
    gl.bindBuffer(gl.ARRAY_BUFFER, G.side); gl.enableVertexAttribArray(p.p); gl.vertexAttribPointer(p.p, 3, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(p.h); gl.vertexAttribPointer(p.h, 2, gl.FLOAT, false, 20, 12); gl.drawArrays(gl.TRIANGLES, 0, G.sides);
    p = G.land; gl.useProgram(p.program); gl.uniformMatrix4fv(p.cam, false, camera); gl.uniform1f(p.ra, rise); gl.uniform1f(p.rb, fall); gl.bindTexture(gl.TEXTURE_2D, G.map);
    attrib(p.p, G.pos, 3); attrib(p.s, G.nor, 2); attrib(p.a, G.now, 1); attrib(p.b, G.old, 1);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, G.idx); gl.drawElements(gl.TRIANGLES, G.n, gl.UNSIGNED_INT, 0);
    gl.disableVertexAttribArray(p.s); gl.disableVertexAttribArray(p.a); gl.disableVertexAttribArray(p.b);
    function points(list, prog, kind, color, size, buf, hole) {
      if (!list.length) return;
      gl.useProgram(prog.program); gl.uniformMatrix4fv(prog.cam, false, camera); gl.uniform3fv(prog.color, color); if (prog.size) { gl.uniform1f(prog.size, size); gl.uniform1f(prog.hole, hole || 0); }
      gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list), gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(prog.p); gl.vertexAttribPointer(prog.p, 4, gl.FLOAT, false, 0, 0); gl.drawArrays(kind, 0, list.length / 4);
    }
    var s = canvas.width / 740;
    points(currents(dt), G.dot, gl.POINTS, [0.62, 0.85, 0.98], 4.6 * s, G.dots);
    points(runoff(), G.dot, gl.POINTS, [0.16, 0.62, 0.96], 7 * s, G.dots);
    points(lines(), G.drop, gl.TRIANGLES, [0.08, 0.40, 0.74], 1, G.drops);
    if (now) { var o = spot(now.outlet, 0, LIFT * rise + 1.2); points([o[0], o[1], o[2], 1], G.dot, gl.POINTS, [0.12, 0.22, 0.39], 17 * s, G.dots, 1); }
  }
  function flat() {                                       // without WebGL: the same map from above
    var g = canvas.getContext("2d"); if (!g) return;
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(base, 0, 0, canvas.width, canvas.height);
    if (!now) return;
    var k = canvas.width / W; g.scale(k, k); g.fillStyle = "rgba(31,56,100,0.35)"; now.cells.forEach(function (c) { g.fillRect(c % W, (c / W) | 0, 1.05, 1.05); });
    g.fillStyle = "#1f3864"; runoffFlat(g);
  }
  function runoffFlat(g) { g.beginPath(); g.arc(now.outlet % W, (now.outlet / W) | 0, 2.6, 0, 7); g.fill(); }

  /* ---------- Panel ---------- */

  var NS = "http://www.w3.org/2000/svg", panel = box.querySelector(".panel");
  function el(name, attrs, parent, text) { var e = document.createElementNS(NS, name); for (var k in attrs) e.setAttribute(k, attrs[k]); if (text !== undefined) e.textContent = text; if (parent) parent.appendChild(e); return e; }
  var values = {}, live = {};
  (function () {
    var dl = document.createElement("dl");
    [["area", L("Catchment area", "Einzugsgebiet")], ["height", L("Elevation", "Höhe")], ["slope", L("Mean slope", "Mittlere Neigung")], ["path", L("Longest flow path", "Längster Fließweg")], ["peak", L("Peak flow", "Abflussspitze")], ["when", L("Peak after", "Spitze nach")]].forEach(function (d) {
      var div = document.createElement("div"), dt = document.createElement("dt"), dd = document.createElement("dd"); dt.textContent = d[1]; div.appendChild(dt); div.appendChild(dd); dl.appendChild(div); values[d[0]] = dd;
    });
    panel.appendChild(dl);
    [["flow", L("Flow at the outlet after 20 mm of rain, m³/s", "Abfluss am Auslass nach 20 mm Regen, m³/s")], ["line", L("Profile along the longest flow path, m", "Längsprofil des längsten Fließwegs, m")]].forEach(function (d) {
      var f = document.createElement("div"), h = document.createElement("p"); f.className = "chart"; h.textContent = d[1]; f.appendChild(h); live[d[0]] = el("svg", { viewBox: "0 0 330 132", role: "img", "aria-label": d[1] }, f); panel.appendChild(f);
    });
  })();
  function nice(v) { var p = Math.pow(10, Math.floor(Math.log10(v))), m = v / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; }
  var X0 = 34, X1 = 322, Y0 = 108, Y1 = 14, tip = {};
  function axes(svg, xmax, xstep, xunit, y0, y1, d) {
    svg.textContent = "";
    if ((y0 + y1) / 2 % 1 && !d) d = 1;
    [y0, (y0 + y1) / 2, y1].forEach(function (v, i) { var y = Y0 + (Y1 - Y0) * i / 2; el("line", { x1: X0, x2: X1, y1: y, y2: y, class: i ? "grid" : "axis" }, svg); el("text", { x: X0 - 5, y: y + 4, class: "end" }, svg, num(v, d)); });
    for (var x = 0; x <= xmax + 1e-6; x += xstep) el("text", { x: X0 + (X1 - X0) * x / xmax, y: Y0 + 16, class: x > xmax * 0.96 ? "end" : "mid" }, svg, num(x, xstep < 1 ? 1 : 0) + (x + xstep > xmax + 1e-6 ? " " + xunit : ""));
  }
  function report() {
    values.area.textContent = num(now.area, 2) + " km²"; values.height.textContent = num(now.low, 0) + L(" to ", " bis ") + num(now.top, 0) + " m"; values.slope.textContent = num(now.slope, 1) + "°";
    values.path.textContent = num(now.path, 1) + " km"; values.peak.textContent = num(now.peak, now.peak < 10 ? 1 : 0) + " m³/s"; values.when.textContent = num(now.when, 1) + " h";
    // Discharge
    var s = live.flow, top = nice(now.peak * 1.02), T = Math.max(2, Math.ceil(now.end * 2) / 2), step = T > 5 ? 2 : 1, d = "", i;
    axes(s, T, step, "h", 0, top, top < 4 ? 1 : 0);
    el("rect", { x: X0, y: Y1 - 10, width: (X1 - X0) / T, height: 7, class: "rain" }, s); el("text", { x: X0 + (X1 - X0) / T + 5, y: Y1 - 3 }, s, L("rain", "Regen"));
    for (i = 0; i < now.q.length && i * now.dt <= T; i++) d += (i ? "L" : "M") + (X0 + (X1 - X0) * i * now.dt / T).toFixed(1) + " " + (Y0 + (Y1 - Y0) * now.q[i] / top).toFixed(1);
    var id = el("clipPath", { id: "storm-clip" }, s); tip.clip = el("rect", { x: 0, y: 0, width: 0, height: 132 }, id);
    el("path", { d: d, class: "ghost" }, s); var g = el("g", { "clip-path": "url(#storm-clip)" }, s); el("path", { d: d + "L" + X1 + " " + Y0 + "L" + X0 + " " + Y0 + "Z", class: "fill" }, g); el("path", { d: d, class: "line" }, g);
    tip.q = el("circle", { r: 4, class: "dot" }, s); tip.T = T; tip.top = top;
    // Long profile
    s = live.line; var a = Math.floor(now.low / 50) * 50, b = Math.ceil(now.top / 50) * 50, K = Math.max(0.5, Math.ceil(now.path * 2) / 2); step = K > 6 ? 2 : K > 2 ? 1 : 0.5; d = "";
    axes(s, K, step, "km", a, b, 0);
    now.line.forEach(function (c, j) { d += (j ? "L" : "M") + (X0 + (X1 - X0) * (now.path - now.d[c] / 1000) / K).toFixed(1) + " " + (Y0 + (Y1 - Y0) * (dem[c] - a) / (b - a)).toFixed(1); });
    el("path", { d: d + "L" + (X0 + (X1 - X0) * now.path / K) + " " + Y0 + "L" + X0 + " " + Y0 + "Z", class: "land" }, s); el("path", { d: d, class: "edge" }, s); tip.p = el("circle", { r: 4, class: "dot" }, s); tip.a = a; tip.b = b; tip.K = K;
    say.textContent = L("Outlet at ", "Auslass auf ") + num(now.low, 0) + L(" m. The raised area drains to it: ", " m. Das angehobene Gebiet entwässert dorthin: ") + num(now.cells.length, 0) + L(" cells of 30 m.", " Zellen zu 30 m.");
    follow();
  }
  function follow() {                                     // the point that moves with the storm
    var t = clock < 0 ? tip.T : Math.min(tip.T, clock), i = Math.min(now.q.length - 1, Math.round(t / now.dt)), x = X0 + (X1 - X0) * t / tip.T;
    tip.clip.setAttribute("width", x); tip.q.setAttribute("cx", x); tip.q.setAttribute("cy", Y0 + (Y1 - Y0) * now.q[i] / tip.top); tip.q.style.display = clock < 0 ? "none" : "";
    var full = now.t[now.line[0]], left = Math.max(0, full - t), j = 0; while (j < now.line.length - 1 && now.t[now.line[j]] > left) j++;
    var c = now.line[j]; tip.p.setAttribute("cx", X0 + (X1 - X0) * (now.path - now.d[c] / 1000) / tip.K); tip.p.setAttribute("cy", Y0 + (Y1 - Y0) * (dem[c] - tip.a) / (tip.b - tip.a)); tip.p.style.display = clock < 0 || clock > full ? "none" : "";
  }

  /* ---------- Choosing an outlet ---------- */

  var say = box.querySelector("output"), sway = 0, age = 0;
  function snap(c, r) {                                   // strongest stream cell nearby
    var x = c % W, y = (c / W) | 0, best = -1, value = 0;
    for (var j = -r; j <= r; j++) for (var i = -r; i <= r; i++) {
      var q = (y + j) * W + x + i, d = Math.hypot(i, j);
      if (d > r || x + i < 3 || y + j < 3 || x + i > W - 4 || y + j > H - 4 || acc[q] < STREAM) continue;
      var v = 1 / (1 + d * d / 12) * Math.pow(acc[q], 0.25); if (v > value) { value = v; best = q; }
    }
    return best;
  }
  function choose(c) {
    if (c < 0 || now && now.outlet === c) return;
    before = now; now = study(c); fall = before ? rise : 0; rise = calm ? 1 : 0;
    if (gl) {
      var a = new Float32Array(N), b = new Float32Array(N); now.cells.forEach(function (q) { a[q] = 1; }); if (before) before.cells.forEach(function (q) { if (!a[q]) b[q] = 1; });
      gl.bindBuffer(gl.ARRAY_BUFFER, G.now); gl.bufferData(gl.ARRAY_BUFFER, a, gl.DYNAMIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, G.old); gl.bufferData(gl.ARRAY_BUFFER, b, gl.DYNAMIC_DRAW);
    }
    clock = -1; age = 0; report(); if (calm) { fall = 0; draw(0); }
  }
  // Outlets of the opening tour: the largest complete catchment, then two smaller ones elsewhere
  var tour = (function () {
    var open = new Uint8Array(N), list = [];
    for (var k = N - 1; k >= 0; k--) { var c = order[k]; if (!inside(c, 5)) open[c] = 1; if (open[c] && down[c] >= 0) open[down[c]] = 1; }
    var all = []; for (c = 0; c < N; c++) if (!open[c] && acc[c] > 2200) all.push(c);
    all.sort(function (a, b) { return acc[b] - acc[a]; });
    all.forEach(function (c) { if (list.length < 3 && list.every(function (q) { return Math.hypot(q % W - c % W, ((q / W) | 0) - ((c / W) | 0)) > 75; })) list.push(c); });
    return list;
  })();
  var next = 0, guided = true, running = false, last = 0, drag = null;

  function frame(ms) {
    if (!running) return;
    var dt = Math.min(0.06, (ms - last) / 1000); slow += ((ms - last) - slow) * 0.06; last = ms; age += dt;
    if (slow > 55 && quality > 0.6) { quality = quality > 1 ? 1 : 0.6; slow = 0; size(); }
    rise += (1 - rise) * Math.min(1, dt * 4.5); fall *= Math.max(0, 1 - dt * 6); if (fall < 0.004) fall = 0;
    if (!drag) sway = 0.11 * Math.sin(ms / 5200);
    if (clock < 0 && age > 0.9 && age < 1.2) storm();
    if (clock >= 0) { clock += dt * PACE * Math.max(1, now.end / 4.5); follow(); if (clock > now.end + 0.2) { clock = -1; follow(); age = 100; } }
    if (guided && age > 102.5) { next = (next + 1) % tour.length; choose(tour[next]); } 
    draw(dt); requestAnimationFrame(frame);
  }
  function start() { if (!running && !calm) { running = true; last = performance.now(); requestAnimationFrame(frame); } }
  var quality = 2, slow = 0;
  function size() {
    var w = canvas.clientWidth, h = canvas.clientHeight, r = Math.min(quality, window.devicePixelRatio || 1); if (!w) return;
    canvas.width = Math.round(w * r); canvas.height = Math.round(h * r); aspect = w / h; draw(0);
  }
  function at(ev) { var b = canvas.getBoundingClientRect(); return [(ev.clientX - b.left) / b.width, (ev.clientY - b.top) / b.height]; }
  canvas.addEventListener("pointerdown", function (ev) { drag = { x: ev.clientX, y: ev.clientY, yaw: yaw + sway, pitch: pitch, moved: false }; });
  window.addEventListener("pointermove", function (ev) {
    if (!drag || !gl) return;
    var dx = ev.clientX - drag.x, dy = ev.clientY - drag.y; if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    drag.moved = true; yaw = drag.yaw + dx * 0.007; sway = 0; pitch = Math.max(0.35, Math.min(1.25, drag.pitch + dy * 0.005)); if (calm) draw(0);
  });
  window.addEventListener("pointerup", function (ev) {
    if (!drag) return; var d = drag; drag = null; if (d.moved || ev.target !== canvas) return;
    var p = at(ev), c = pick(p[0], p[1]); if (c < 0) return;
    guided = false; var s = snap(c, 20); if (s >= 0) { if (now.outlet === s) { clock = -1; age = 0; } else choose(s); }
  });
  window.addEventListener("pointercancel", function () { drag = null; });
  canvas.addEventListener("keydown", function (ev) {
    var d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key]; if (!d) return;
    ev.preventDefault(); guided = false;
    for (var k = 8; k < 60; k += 8) { var x = now.outlet % W + d[0] * k, y = ((now.outlet / W) | 0) + d[1] * k; if (x < 3 || y < 3 || x > W - 4 || y > H - 4) return; var s = snap(y * W + x, 7); if (s >= 0 && s !== now.outlet) { choose(s); return; } }
  });

  if (gl) build();
  else { canvas.style.aspectRatio = "3 / 2"; box.querySelector("figcaption").firstChild.textContent = L("Click a river to choose an outlet. ", "Klicken Sie auf einen Fluss, um einen Auslass zu wählen. "); }
  choose(tour[0]); size();
  if (window.ResizeObserver) new ResizeObserver(size).observe(canvas); else window.addEventListener("resize", size);
  if (window.IntersectionObserver) new IntersectionObserver(function (e) { if (e[e.length - 1].isIntersecting) start(); else running = false; }).observe(canvas); else start();
  canvas.addEventListener("webglcontextlost", function (ev) { ev.preventDefault(); running = false; });
  canvas.addEventListener("webglcontextrestored", function () { build(); choose(now.outlet); start(); });
})();
