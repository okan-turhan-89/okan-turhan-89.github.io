/*
  Interactive figures for the database project. No libraries.
  .query-figure   one monitoring question in two systems or in one database
  #schema         tables of the thesis database and the references between them
*/
(function () {
  "use strict";
  var NS = "http://www.w3.org/2000/svg", calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  function el(name, attrs, parent, text) {
    var e = document.createElementNS(NS, name);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (text) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }

  /* ---------- One question, two arrangements ---------- */

  document.querySelectorAll(".query-figure").forEach(function (box) {
    var svg = el("svg", { viewBox: "0 0 420 344", role: "img", "aria-label": "Animated diagram of a query that combines a catchment with sensor series" });
    box.querySelector(".stage").appendChild(svg);
    var say = box.querySelector("output"), mode = "two";
    var frames = el("g", {}, svg), links = el("g", {}, svg), map = el("g", {}, svg), over = el("g", {}, svg), series = el("g", {}, svg), res = el("g", {}, svg), dots = el("g", {}, svg);

    // Containers
    var two = el("g", { class: "q-two" }, frames), one = el("g", { class: "q-one" }, frames);
    el("rect", { x: 8, y: 8, width: 196, height: 132, class: "q-box" }, two);
    el("rect", { x: 216, y: 8, width: 196, height: 132, class: "q-box" }, two);
    el("text", { x: 20, y: 30, class: "q-title" }, two, "Spatial database");
    el("text", { x: 228, y: 30, class: "q-title" }, two, "Time-series store");
    el("rect", { x: 132, y: 172, width: 156, height: 36, class: "q-script" }, two);
    el("text", { x: 210, y: 195, class: "q-mid" }, two, "Transfer script");
    el("rect", { x: 8, y: 8, width: 404, height: 132, class: "q-box q-strong" }, one);
    el("text", { x: 20, y: 30, class: "q-title" }, one, "PostgreSQL with PostGIS and TimescaleDB");

    // Map: a catchment with six stations inside and three outside
    el("path", { d: "M58 60 L80 44 L104 50 L128 42 L152 58 L158 82 L142 98 L136 122 L108 130 L84 124 L62 108 L50 84 Z", class: "q-basin" }, map);
    el("path", { d: "M150 62 L128 74 L112 90 L100 108 L88 126 M86 56 L98 76 L112 90 M66 96 L86 98 L100 108", class: "q-river" }, map);
    var inside = [[132, 60], [90, 62], [124, 78], [72, 94], [112, 96], [94, 118]], outside = [[30, 52], [34, 92], [28, 126]];
    var pins = inside.map(function (p) { return el("circle", { cx: p[0], cy: p[1], r: 4.6, class: "q-pin" }, map); });
    outside.forEach(function (p) { el("circle", { cx: p[0], cy: p[1], r: 4.6, class: "q-pin q-off" }, map); });

    // Series: nine rows, six of them belong to the stations inside
    var rows = [], used = [0, 1, 3, 4, 6, 7];
    for (var r = 0; r < 9; r++) {
      var d = "", y0 = 46 + r * 10.4;
      for (var i = 0; i <= 42; i++) {
        var v = Math.sin(i / 42 * Math.PI * 4 + r * 0.4) * 2.2 + Math.sin(i * 1.7 + r * 2.1) * 1.1 + Math.sin(i * 0.6 + r) * 0.9;
        d += (i ? "L" : "M") + (230 + i * 4.05).toFixed(1) + " " + (y0 - v).toFixed(1);
      }
      rows.push(el("path", { d: d, class: "q-row" }, series));
    }

    // Result: one bar per month, schematic values
    var months = [1, 0.95, 0.9, 0.72, 0.55, 0.45, 0.36, 0.3, 0.32, 0.42, 0.6, 0.85];
    el("text", { x: 210, y: 240, class: "q-mid q-title" }, res, "Mean discharge per month");
    el("line", { x1: 106, x2: 314, y1: 324, y2: 324, class: "q-axis" }, res);
    var bars = months.map(function (m, i) { return el("rect", { x: 108 + i * 17.3, y: 324 - 70 * m, width: 13, height: 70 * m, rx: 1.5, class: "q-bar" }, res); });
    el("text", { x: 114.5, y: 339, class: "q-small" }, res, "Jan");
    el("text", { x: 304.8, y: 339, class: "q-small" }, res, "Dec");

    // Routes
    var path = {
      a: el("path", { d: "M106 140 C106 166 118 190 132 190", class: "q-link q-two" }, links),
      b: el("path", { d: "M288 190 C302 190 314 166 314 140", class: "q-link q-two" }, links),
      c: el("path", { d: "M356 140 C372 220 350 290 318 296", class: "q-link q-two" }, links),
      d: el("path", { d: "M210 140 L210 222", class: "q-link q-one" }, links)
    };
    var joins = inside.map(function (p, i) { return el("path", { d: "M" + p[0] + " " + p[1] + " C" + (p[0] + 50) + " " + p[1] + " 190 " + (46 + used[i] * 10.4) + " 228 " + (46 + used[i] * 10.4), class: "q-join q-one" }, over); });

    function clamp(t) { return Math.max(0, Math.min(1, t)); }
    function ease(t) { t = clamp(t); return t * t * (3 - 2 * t); }
    function packets(route, t, n) {
      var len = route.getTotalLength();
      for (var i = 0; i < n; i++) {
        var u = t * 1.6 - i * 0.6 / n;
        if (u <= 0 || u >= 1) continue;
        var p = route.getPointAtLength(len * u);
        el("circle", { cx: p.x, cy: p.y, r: 4, class: "q-packet" }, dots);
      }
    }
    var text = {
      two: ["Step 1 of 3: select the stations inside the catchment and export their IDs", "Step 2 of 3: load the IDs into the second system and average the series there", "Step 3 of 3: bring the result back. Three steps, two systems, and a script to maintain"],
      one: ["One statement: the catchment and the series are joined where they are", "One statement, one system, nothing to transfer"]
    };
    function speak(s) { if (say.textContent !== s) say.textContent = s; }
    function show(t) {                                    // t in seconds since the start of a run
      dots.textContent = "";
      var pin, row, bar;
      if (mode === "two") {
        pin = ease(t / 0.8); row = ease((t - 4.1) / 0.8); bar = (t - 6.6) / 0.9;
        packets(path.a, (t - 0.9) / 1.3, 6); packets(path.b, (t - 2.7) / 1.3, 6); packets(path.c, (t - 5.2) / 1.4, 6);
        speak(text.two[t < 2.6 ? 0 : t < 5.1 ? 1 : 2]);
      } else {
        pin = ease(t / 0.6); row = ease((t - 0.9) / 0.7); bar = (t - 2.1) / 0.9;
        joins.forEach(function (j) { j.style.strokeDashoffset = String(1 - ease((t - 0.3) / 0.9)); });
        packets(path.d, (t - 1.5) / 0.9, 6);
        speak(text.one[t < 2.2 ? 0 : 1]);
      }
      pins.forEach(function (p) { p.style.fill = pin > 0.5 ? "var(--contour)" : ""; });
      rows.forEach(function (p, i) { p.style.stroke = row > 0.5 && used.indexOf(i) >= 0 ? "var(--contour)" : ""; });
      bars.forEach(function (b, i) { var h = 70 * months[i] * ease(bar * 2 - i / 12); b.setAttribute("height", h); b.setAttribute("y", 324 - h); });
    }
    joins.forEach(function (j) { j.setAttribute("pathLength", "1"); });

    var running = false, start = 0, length = { two: 10.5, one: 6.5 };
    function tick(now) {
      if (!running) return;
      var t = (now - start) / 1000;
      if (t > length[mode]) { start = now; t = 0; }
      show(t);
      requestAnimationFrame(tick);
    }
    function play() { if (calm.matches) { show(99); return; } if (!running) { running = true; start = performance.now(); requestAnimationFrame(tick); } }
    function set(m) {
      mode = m; svg.setAttribute("data-mode", m); start = performance.now();
      box.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.mode === m)); });
      show(calm.matches ? 99 : 0);
    }
    box.querySelectorAll("button").forEach(function (b) { b.addEventListener("click", function () { set(b.dataset.mode); }); });
    set("two");
    if (window.IntersectionObserver) new IntersectionObserver(function (e) { e[e.length - 1].isIntersecting ? play() : (running = false); }).observe(svg);
    else play();
  });

  /* ---------- Tables of the database ---------- */

  (function () {
    var box = document.getElementById("schema");
    if (!box) return;
    // name: [schema, size, description, referenced tables]. Source: thesis, figure 5 and table 10
    var T = {
      rs_dataset: ["rs", "5 coverages", "Catalogue of the elevation models: sensor, product, version and footprint. The pixels of the two finest grids stay on disk.", ["time_index"]],
      spatial_unit: ["base", "159 rows", "Every named area in one table: municipalities, river basin units, study area and data area. Boundaries are versioned by date.", ["code_list"]],
      monitoring_station: ["base", "73 rows", "Springs, boreholes, river gauges and rain gauges as points.", ["code_list"]],
      station_network: ["base", "137 rows", "Which station belongs to which monitoring network. One station can serve several.", ["monitoring_station", "code_list"]],
      observation: ["insitu", "1,478,789 rows", "All sensor series in one TimescaleDB hypertable, split into 87 chunks of 360 days. A new parameter is a new row, not a new table.", ["monitoring_station", "parameter", "time_index", "code_list"]],
      run: ["analysis", "1 row", "Settings and software version of a calculation. Every derived row points here.", []],
      derivative_dataset: ["analysis", "16 coverages", "Filled surface, flow direction, flow accumulation and watershed grid for each of the four elevation models.", ["rs_dataset", "run"]],
      pour_point: ["analysis", "4 rows", "The outlet, located separately on each elevation model.", ["run"]],
      catchment: ["analysis", "4 rows", "One boundary per elevation model. The model is a column, so one query can compare all four.", ["pour_point", "spatial_unit", "run"]],
      observation_daily: ["analysis", "daily aggregate", "Continuous aggregate that TimescaleDB keeps up to date. The monitoring queries read it instead of the raw series.", ["observation"]],
      code_list: ["metadata", "179 rows", "The vocabulary for all classifications, with links to the INSPIRE code lists.", []],
      parameter: ["metadata", "153 rows", "Measured parameters with versioned definitions.", ["code_list"]],
      time_index: ["metadata", "47,847 rows", "Calendar with year, month and season.", []],
      dataset_metadata: ["metadata", "28 rows", "One INSPIRE record per dataset, exported as ISO 19139 XML by a query.", []],
      lineage: ["metadata", "76 rows", "What was done to which table, from which file, with which settings.", []]
    };
    var groups = [["rs", "Elevation"], ["base", "Reference layers"], ["insitu", "Observations"], ["analysis", "Derived results"], ["metadata", "Descriptions and vocabulary"]];
    var info = document.getElementById("schema-info"), nodes = {}, current = "observation";
    var svg = el("svg", { "aria-hidden": "true" }, null);
    box.appendChild(svg);
    groups.forEach(function (g) {
      var s = document.createElement("section"), h = document.createElement("h3"), small = document.createElement("span"), row = document.createElement("div");
      s.className = "g-" + g[0]; h.textContent = g[0]; small.textContent = g[1]; h.appendChild(small); s.appendChild(h); row.className = "tables"; s.appendChild(row);
      Object.keys(T).forEach(function (n) {
        if (T[n][0] !== g[0]) return;
        var b = document.createElement("button");
        b.type = "button"; b.textContent = n; b.addEventListener("click", function () { select(n); });
        nodes[n] = b; row.appendChild(b);
      });
      box.appendChild(s);
    });
    function links(n) {
      var out = T[n][3].map(function (m) { return [n, m]; });
      Object.keys(T).forEach(function (m) { if (T[m][3].indexOf(n) >= 0) out.push([m, n]); });
      return out;
    }
    function draw() {
      var o = box.getBoundingClientRect();
      svg.setAttribute("viewBox", "0 0 " + o.width + " " + o.height); svg.textContent = "";
      links(current).forEach(function (l) {
        var a = nodes[l[0]].getBoundingClientRect(), b = nodes[l[1]].getBoundingClientRect();
        var ax = a.left + a.width / 2 - o.left, ay = a.top + a.height / 2 - o.top, bx = b.left + b.width / 2 - o.left, by = b.top + b.height / 2 - o.top, d;
        if (Math.abs(ay - by) < 12) {                     // same line: go around below
          var s = ax < bx ? 1 : -1; ay += a.height / 2; by += b.height / 2;
          d = "M" + ax + " " + ay + " C" + ax + " " + (ay + 26) + " " + bx + " " + (by + 26) + " " + bx + " " + by;
        } else {
          var v = ay < by ? 1 : -1; ay += v * a.height / 2; by -= v * b.height / 2;
          var m = Math.max(18, Math.abs(by - ay) / 2);
          d = "M" + ax + " " + ay + " C" + ax + " " + (ay + v * m) + " " + bx + " " + (by - v * m) + " " + bx + " " + by;
        }
        el("path", { d: d, class: "s-line" + (l[0] === current ? "" : " s-in") }, svg);
        el("circle", { cx: bx, cy: by, r: 4, class: "s-end" }, svg);
      });
    }
    function select(n) {
      current = n;
      var near = {}; links(n).forEach(function (l) { near[l[0]] = near[l[1]] = true; });
      Object.keys(nodes).forEach(function (m) { nodes[m].setAttribute("aria-pressed", String(m === n)); nodes[m].classList.toggle("near", !!near[m] && m !== n); });
      info.textContent = "";
      var b = document.createElement("strong"); b.textContent = T[n][0] + "." + n;
      info.appendChild(b); info.appendChild(document.createTextNode(" (" + T[n][1] + "). " + T[n][2] + (T[n][3].length ? " Refers to " + T[n][3].join(", ") + "." : "")));
      draw();
    }
    select(current);
    if (window.ResizeObserver) new ResizeObserver(draw).observe(box);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
  })();
})();
