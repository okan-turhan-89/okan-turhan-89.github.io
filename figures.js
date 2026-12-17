/*
  Tables of the thesis database and the references between them (#schema). No libraries.
  Walks through the main tables by itself until someone selects a table.
*/
(function () {
  "use strict";
  var DE = document.documentElement.lang.slice(0, 2) === "de", TEXTS = window.TEXTS;
  function L(en, de, tr) { return DE ? de : TEXTS ? tr || TEXTS[en] || (/^[\d.,\s]+$/.test(en) ? de : en) : en; }   // Turkish texts come from tr/texts.js
  var NS = "http://www.w3.org/2000/svg";
  function el(name, attrs, parent, text) {
    var e = document.createElementNS(NS, name);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (text) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }

  /* ---------- Tables of the database ---------- */

  (function () {
    var box = document.getElementById("schema");
    if (!box) return;
    // name: [schema, size, description, referenced tables]. Source: thesis, figure 5 and table 10
    var T = {
      rs_dataset: ["rs", L("5 coverages", "5 Raster"), L("Catalogue of the elevation models: sensor, product, version and footprint. The pixels of the two finest grids stay on disk.", "Katalog der Höhenmodelle: Sensor, Produkt, Version und Ausdehnung. Die Pixel der beiden feinsten Raster bleiben auf der Festplatte."), ["time_index"]],
      spatial_unit: ["base", L("159 rows", "159 Zeilen"), L("Every named area in one table: municipalities, river basin units, study area and data area. Boundaries are versioned by date.", "Alle benannten Flächen in einer Tabelle: Gemeinden, Flussgebietseinheiten, Untersuchungsgebiet und Datengebiet. Grenzen sind nach Datum versioniert."), ["code_list"]],
      monitoring_station: ["base", L("73 rows", "73 Zeilen"), L("Springs, boreholes, river gauges and rain gauges as points.", "Quellen, Brunnen, Pegel und Regenmesser als Punkte."), ["code_list"]],
      station_network: ["base", L("137 rows", "137 Zeilen"), L("Which station belongs to which monitoring network. One station can serve several.", "Welche Station zu welchem Messnetz gehört. Eine Station kann mehreren dienen."), ["monitoring_station", "code_list"]],
      observation: ["insitu", L("1,478,789 rows", "1.478.789 Zeilen"), L("All sensor series in one TimescaleDB hypertable, split into 87 chunks of 360 days. A new parameter is a new row, not a new table.", "Alle Zeitreihen in einer TimescaleDB-Hypertable, aufgeteilt in 87 Blöcke zu 360 Tagen. Ein neuer Parameter ist eine neue Zeile, keine neue Tabelle."), ["monitoring_station", "parameter", "time_index", "code_list"]],
      run: ["analysis", L("1 row", "1 Zeile"), L("Settings and software version of a calculation. Every derived row points here.", "Einstellungen und Softwareversion einer Berechnung. Jede abgeleitete Zeile verweist hierher."), []],
      derivative_dataset: ["analysis", L("16 coverages", "16 Raster"), L("Filled surface, flow direction, flow accumulation and watershed grid for each of the four elevation models.", "Gefüllte Oberfläche, Fließrichtung, Abflussakkumulation und Einzugsgebiet für jedes der vier Höhenmodelle."), ["rs_dataset", "run"]],
      pour_point: ["analysis", L("4 rows", "4 Zeilen"), L("The outlet, located separately on each elevation model.", "Der Auslass, auf jedem Höhenmodell einzeln bestimmt."), ["run"]],
      catchment: ["analysis", L("4 rows", "4 Zeilen"), L("One boundary per elevation model. The model is a column, so one query can compare all four.", "Eine Grenze pro Höhenmodell. Das Modell ist eine Spalte, deshalb vergleicht eine Abfrage alle vier."), ["pour_point", "spatial_unit", "run"]],
      observation_daily: ["analysis", L("daily aggregate", "Tagesaggregat"), L("Continuous aggregate that TimescaleDB keeps up to date. The monitoring queries read it instead of the raw series.", "Fortlaufendes Aggregat, das TimescaleDB aktuell hält. Die Abfragen lesen es anstelle der Rohdaten."), ["observation"]],
      code_list: ["metadata", L("179 rows", "179 Zeilen"), L("The vocabulary for all classifications, with links to the INSPIRE code lists.", "Das Vokabular für alle Klassifikationen, mit Verweisen auf die INSPIRE-Codelisten."), []],
      parameter: ["metadata", L("153 rows", "153 Zeilen"), L("Measured parameters with versioned definitions.", "Gemessene Parameter mit versionierten Definitionen."), ["code_list"]],
      time_index: ["metadata", L("47,847 rows", "47.847 Zeilen"), L("Calendar with year, month and season.", "Kalender mit Jahr, Monat und Jahreszeit."), []],
      dataset_metadata: ["metadata", L("28 rows", "28 Zeilen"), L("One INSPIRE record per dataset, exported as ISO 19139 XML by a query.", "Ein INSPIRE-Metadatensatz pro Datensatz, per Abfrage als ISO-19139-XML exportiert."), []],
      lineage: ["metadata", L("76 rows", "76 Zeilen"), L("What was done to which table, from which file, with which settings.", "Was mit welcher Tabelle gemacht wurde, aus welcher Datei und mit welchen Einstellungen."), []]
    };
    var groups = [["rs", L("Elevation", "Höhenmodelle")], ["base", L("Reference layers", "Grundlagendaten")], ["insitu", L("Observations", "Beobachtungen")], ["analysis", L("Derived results", "Abgeleitete Ergebnisse")], ["metadata", L("Descriptions and vocabulary", "Beschreibung und Vokabular")]];
    var info = document.getElementById("schema-info"), nodes = {}, current = "observation", touched = false;
    var svg = el("svg", { "aria-hidden": "true" }, null);
    box.appendChild(svg);
    groups.forEach(function (g) {
      var s = document.createElement("section"), h = document.createElement("h3"), small = document.createElement("span"), row = document.createElement("div");
      s.className = "g-" + g[0]; h.textContent = g[0]; small.textContent = g[1]; h.appendChild(small); s.appendChild(h); row.className = "tables"; s.appendChild(row);
      Object.keys(T).forEach(function (n) {
        if (T[n][0] !== g[0]) return;
        var b = document.createElement("button");
        b.type = "button"; b.textContent = n; b.addEventListener("click", function () { touched = true; select(n); });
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
      info.appendChild(b); info.appendChild(document.createTextNode(" (" + T[n][1] + "). " + T[n][2] + (T[n][3].length ? L(" Refers to ", " Verweist auf ") + T[n][3].join(", ") + "." : "")));
      draw();
    }
    select(current);
    if (window.ResizeObserver) new ResizeObserver(draw).observe(box);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
    // Walk through the main tables while the figure is visible
    var walk = ["observation", "monitoring_station", "spatial_unit", "catchment", "derivative_dataset", "dataset_metadata"], step = 0, seen = false;
    if (window.IntersectionObserver) new IntersectionObserver(function (e) { seen = e[e.length - 1].intersectionRatio > 0.5; }, { threshold: [0, 0.5] }).observe(box);
    box.addEventListener("pointerenter", function () { touched = true; }); box.addEventListener("focusin", function () { touched = true; });
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) setInterval(function () { if (seen && !touched) { step = (step + 1) % walk.length; select(walk[step]); } }, 5200);
  })();
})();
