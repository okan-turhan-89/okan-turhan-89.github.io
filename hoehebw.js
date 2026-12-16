/*
  Guided tour of HöheBW. No libraries.
  Still images of the real application, with the pointer, the outlines, the rectangles and the tiles drawn on top as SVG.
  Every step is a function of time, so a step can be played, paused or shown as a still.
  Tile positions: UTM zone 32N kilometer grid, fitted to the map on the screen.
*/
(function () {
  "use strict";
  var box = document.getElementById("hoehebw");
  if (!box) return;
  var D = {"far":{"state":[0,0,1920,993],"years":[0,0,1920,993],"dates":[0,0,1920,993],"green":[676,150,574,662],"from":[50,250,262,52],"from2":[50,250,262,52]},"near":{"zoom":[0,0,1920,993],"p60":[0,566,318,364],"p244":[0,566,318,364],"p220":[0,566,318,364],"tiled":[0,566,318,364],"res":[0,566,318,364],"tiled2":[0,566,318,364],"tilesize":[0,566,318,364],"tiled5":[0,566,318,364],"laz":[0,566,318,364],"pop":[726,254,202,137],"dark":[0,0,1920,993],"k0":[600,310,720,340],"k1":[600,310,720,340],"k2":[600,310,720,340],"k3":[600,310,720,340],"k4":[600,310,720,340],"k5":[600,310,720,340],"k6":[600,310,720,340],"k7":[600,310,720,340],"k9":[600,310,720,340]},"grid":[[754.80564,443.86174],[19.81272,-0.10645],[-0.10614,-19.87064],[0.00353,-6e-05],[3e-05,0.00177],[-3e-05,-0.00176]],"cols":[[449,5376,5415],[450,5376,5416],[451,5376,5416],[452,5376,5416],[453,5376,5416],[454,5376,5416],[455,5376,5416],[456,5376,5416],[457,5376,5416],[458,5376,5416],[459,5376,5416],[460,5376,5416],[461,5376,5416],[462,5376,5416],[463,5376,5416],[464,5376,5416],[465,5376,5416],[466,5376,5416],[467,5376,5416],[468,5376,5416],[469,5376,5416],[470,5376,5416],[471,5376,5416],[472,5376,5417],[473,5376,5417],[474,5376,5416],[476,5376,5404],[477,5376,5404],[478,5376,5404],[479,5376,5404],[480,5376,5404],[481,5376,5404]],"state":"M1107 183L1095 187L1088 187L1087 185L1078 187L1077 180L1081 177L1080 169L1066 169L1064 165L1063 169L1023 169L1017 173L1010 173L1008 186L1014 189L1018 196L1025 196L1026 202L1010 203L1010 206L1004 211L1004 220L1000 221L997 226L970 227L968 229L968 240L963 245L952 245L947 249L929 249L929 241L912 241L906 233L905 213L903 211L888 213L878 221L877 225L864 225L862 221L857 225L848 225L850 248L852 249L852 268L858 281L858 292L856 293L856 302L852 303L846 322L842 323L842 334L838 345L838 362L834 370L830 371L828 375L828 382L824 387L824 392L809 400L802 401L802 407L796 413L790 434L786 435L786 444L780 445L780 450L777 451L776 455L768 455L768 462L760 471L758 478L746 483L746 486L742 489L742 494L738 499L738 520L732 529L732 540L726 545L724 574L722 580L718 581L716 600L708 607L706 616L700 619L696 627L696 662L700 663L702 676L692 693L692 712L688 717L690 738L686 743L686 760L692 763L698 773L696 788L707 788L714 793L714 796L724 796L726 792L741 790L746 781L755 781L758 783L760 792L789 790L790 787L795 787L798 782L803 782L804 778L808 778L812 774L823 774L824 780L829 780L830 784L839 784L840 786L854 787L860 784L869 784L870 788L883 788L883 785L886 784L888 768L893 766L893 754L911 752L912 754L921 754L924 760L934 764L946 764L956 760L960 754L977 755L984 762L1011 762L1023 766L1024 770L1035 776L1044 788L1051 788L1052 792L1062 792L1068 782L1077 780L1077 776L1080 774L1099 774L1099 771L1112 758L1117 758L1126 763L1137 763L1139 758L1147 758L1150 761L1150 766L1157 768L1157 761L1163 760L1167 756L1163 723L1167 722L1168 715L1163 711L1163 691L1166 688L1163 673L1166 672L1169 663L1171 637L1166 632L1163 614L1159 610L1157 586L1160 585L1152 583L1148 571L1143 568L1143 561L1148 558L1148 554L1153 550L1156 543L1161 543L1162 546L1168 546L1170 542L1180 543L1180 537L1188 534L1189 529L1200 526L1203 522L1203 512L1200 510L1200 503L1203 502L1202 488L1225 486L1229 482L1233 482L1233 469L1224 458L1227 407L1222 399L1217 396L1215 389L1208 385L1205 379L1199 379L1190 373L1187 345L1183 341L1179 341L1178 338L1172 337L1166 327L1166 323L1169 322L1171 309L1169 308L1169 297L1164 294L1164 287L1172 286L1172 277L1169 274L1167 265L1164 263L1165 245L1160 242L1160 237L1150 235L1146 237L1144 246L1140 250L1129 251L1130 233L1127 231L1127 225L1120 223L1120 215L1117 214L1115 208L1115 197L1112 195Z","years":"M910 241L910 304L920 305L920 330L926 331L926 360L936 361L936 382L953 382L954 384L961 384L962 388L981 390L982 384L1007 382L1007 379L1011 378L1012 370L1025 370L1029 368L1030 362L1041 362L1042 370L1073 370L1073 363L1071 362L1072 346L1101 346L1106 342L1119 344L1119 331L1125 330L1128 326L1147 326L1148 336L1167 336L1169 334L1167 323L1171 318L1171 307L1169 305L1150 305L1149 295L1128 295L1123 287L1110 285L1109 283L1100 283L1099 279L1095 278L1095 275L1076 275L1073 281L1060 281L1058 294L1054 295L1054 302L1048 305L1047 309L1022 309L1021 315L1002 315L1001 319L996 319L993 297L995 296L995 285L1007 280L1007 253L1000 253L999 247L996 247L993 243L986 243L983 239L974 237L973 227L970 229L970 240L965 241L963 247L956 245L948 249L947 253L942 253L941 249L930 249L929 241L922 241L921 243L912 243Z M1145 435L1074 433L1073 425L1068 425L1067 427L1060 427L1059 429L1040 431L1037 435L1032 435L1031 437L1002 441L1001 445L992 445L985 449L978 449L976 451L976 462L970 463L970 474L983 474L984 480L958 483L956 506L975 506L978 509L980 524L976 525L976 530L972 531L972 536L980 537L980 542L984 543L984 548L992 551L992 558L1007 558L1007 551L1013 548L1014 536L1023 536L1032 541L1032 548L1037 548L1040 552L1047 552L1055 548L1058 524L1075 522L1076 520L1109 520L1110 512L1113 512L1118 506L1127 506L1127 491L1129 490L1129 485L1127 484L1127 461L1137 460L1138 454L1151 454L1151 445L1145 444Z M852 523L852 530L848 531L848 548L854 549L854 568L860 571L860 584L848 587L848 594L850 595L850 620L873 620L876 623L876 654L917 652L917 645L915 644L915 621L929 620L929 617L935 616L937 612L937 607L918 607L915 604L915 593L901 592L901 575L907 574L907 569L911 568L911 549L917 546L919 533L904 533L903 535L898 535L897 539L892 539L891 541L870 541L869 531L865 530L865 523Z M722 577L718 580L718 590L715 593L715 600L710 604L704 614L710 621L710 628L715 628L718 633L718 642L714 643L714 678L725 678L726 683L795 683L795 679L799 678L799 669L795 668L793 659L789 658L789 649L784 649L783 651L777 650L775 646L775 633L769 632L767 611L764 611L763 607L759 606L755 589L749 585L744 585L743 581L740 581L737 577L732 577L731 575L729 577Z M1034 465L1034 472L1028 473L1027 477L1022 477L1018 481L1017 487L987 486L988 474L997 474L998 472L1013 470L1014 462L1019 462L1020 466L1023 466L1023 461L1029 460L1030 464Z M1083 661L1078 661L1077 657L1070 657L1069 667L1052 667L1052 670L1046 673L1045 677L1040 677L1040 683L1083 683Z M1055 455L1085 454L1086 464L1092 469L1092 474L1096 475L1098 486L1066 491L1065 495L1056 495Z","green":"M834 417L832 421L832 444L806 445L806 472L802 473L800 490L794 493L794 500L790 505L790 510L778 523L778 536L774 537L774 542L770 543L764 549L762 558L756 563L756 572L752 573L749 579L744 579L746 682L718 711L718 762L710 763L710 768L718 769L718 792L737 790L743 786L744 780L757 782L757 790L770 790L771 788L785 790L786 786L796 786L798 780L809 777L804 777L803 775L799 777L782 775L781 767L779 766L779 749L783 746L783 737L787 736L787 691L799 690L800 688L806 689L806 702L808 703L808 742L825 742L827 744L830 740L835 740L836 732L865 732L873 730L874 728L887 728L888 732L890 730L899 730L900 732L949 732L950 746L954 749L954 754L959 754L960 752L977 754L986 762L993 762L1002 754L1017 756L1018 760L1045 762L1050 767L1054 776L1066 782L1077 780L1078 774L1097 774L1107 763L1060 763L1059 761L1052 761L1047 754L1047 743L1049 742L1049 719L1051 715L959 714L959 665L967 664L968 654L993 654L993 651L961 650L961 585L991 584L991 555L916 555L915 449L913 447L897 446L897 417L895 415L888 415L887 417Z M897 528L898 556L896 557L896 564L894 565L894 580L886 581L886 588L882 593L882 598L876 599L875 589L873 588L873 531L876 528Z M824 773L828 775L828 780L831 780L832 784L849 784L849 773Z M698 771L698 786L700 788L709 788L709 771Z M1052 595L1052 610L1157 612L1157 601L1155 597Z"};
  var DE = document.documentElement.lang.slice(0, 2) === "de", ROOT = document.currentScript.src.replace(/[^\/]*$/, "") + "assets/hoehebw/";
  function L(en, de) { return DE ? de : en; }
  var NS = "http://www.w3.org/2000/svg", calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  var stage = box.querySelector(".stage"), say = box.querySelector("output"), list = box.querySelector(".steps");
  var bDraw = box.querySelector("[data-draw]"), bClear = box.querySelector("[data-clear]");

  function el(name, attrs, parent, text) {
    var e = document.createElementNS(NS, name);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (text) e.textContent = text;
    parent.appendChild(e);
    return e;
  }
  function clamp(u) { return u < 0 ? 0 : u > 1 ? 1 : u; }
  function ease(t, a, b) { var u = clamp((t - a) / (b - a)); return u * u * (3 - 2 * u); }
  function alpha(e, v) {
    v = Math.round(v * 100) / 100;
    if (e._a === v) return;
    e._a = v; e.style.display = v ? "" : "none"; e.style.opacity = v;
  }

  /* ---------- Scene ---------- */

  var bPlay = window.playButton(stage, toggle);
  var svg = el("svg", { role: "img", "aria-label": L("Screens of the HöheBW web application. The steps below describe what happens.", "Ansichten der Webanwendung HöheBW. Die Schritte darunter beschreiben den Ablauf.") }, stage);
  var far = el("g", {}, svg), near = el("g", {}, svg), img = {}, loaded = false;
  // The close map covers this part of the map of the whole state, eight times enlarged
  var VIEW = [791.2, 404.4, 240, 124.1];
  ["far", "near"].forEach(function (g) {
    for (var n in D[g]) { var b = D[g][n]; img[n] = el("image", { x: b[0], y: b[1], width: b[2], height: b[3], preserveAspectRatio: "none" }, g === "far" ? far : near); alpha(img[n], 0); }
  });
  function load() { if (!loaded) { loaded = true; shots.forEach(function (q) { q[0].setAttribute("href", ROOT + q[1] + ".webp"); }); for (var n in img) img[n].setAttribute("href", ROOT + n + ".webp"); } }

  function line(d, cls, parent) { var e = el("path", { d: d, class: cls, pathLength: 1 }, parent); alpha(e, 0); return e; }
  var oState = line(D.state, "t-line", far), oYears = line(D.years, "t-line", far), oGreen = line(D.green, "t-line", far);
  var cells = [0, 1].map(function (r) { return [111, 179, 246].map(function (x) { return el("rect", { x: x, y: 142 + r * 30, width: 64, height: 26, rx: 2, class: "t-cell" }, far); }); });
  cells = cells[0].concat(cells[1]);
  var span = el("rect", { y: 820, height: 54, class: "t-add" }, far);

  var A = D.grid;
  function px(e, n) { e -= 470; n -= 5400; return [0, 1].map(function (i) { return A[0][i] + A[1][i] * e + A[2][i] * n + A[3][i] * e * n + A[4][i] * e * e + A[5][i] * n * n; }); }
  function shape(e, n, s) { return "M" + [px(e, n), px(e + s, n), px(e + s, n + s), px(e, n + s)].map(function (p) { return p[0].toFixed(1) + " " + p[1].toFixed(1); }).join("L") + "Z"; }
  function tiles(e0, e1, n0, n1) { var o = []; for (var n = n1; n >= n0; n--) for (var e = e0; e <= e1; e++) o.push([e, n]); return o; }
  function inHole(t) { return t[0] >= 468 && t[0] <= 471 && t[1] >= 5407 && t[1] <= 5409; }
  var first = tiles(467, 472, 5406, 5410), second = tiles(470, 481, 5393, 5401).filter(function (t) { return t[0] !== 475 && (t[1] > 5393 || t[0] > 477); });
  var gTiles = el("g", {}, near), gOwn = el("g", {}, near);
  function mark(t) { return el("path", { d: shape(t[0], t[1], 1), class: "t-tile" }, gTiles); }
  var m1 = first.map(mark), m2 = second.map(mark);
  // Merged tiles of 5 km, counted from the lower left corner of the selection. The application reports the same number: 10
  var big = [];
  for (var r = 0; r < 4; r++) for (var c = 0; c < 3; c++) {
    var e0 = 467 + c * 5, n0 = 5393 + r * 5;
    if (first.concat(second).some(function (t) { return !(inHole(t) && t[1] > 5405) && t[0] >= e0 && t[0] < e0 + 5 && t[1] >= n0 && t[1] < n0 + 5; })) {
      var g = el("g", { class: "t-big" }, near), m = px(e0 + 2.5, n0 + 2.5);
      el("path", { d: shape(e0 + 0.06, n0 + 0.06, 4.88) }, g); el("text", { x: m[0], y: m[1] + 6 }, g, "LAZ"); alpha(g, 0); big.push(g);
    }
  }
  var rect = el("rect", { class: "t-add" }, near), ring = el("rect", { x: 8, y: 721, width: 304, height: 46, rx: 5, class: "t-cell" }, near);
  /* ---------- Behind the screen: browser, server, database, Python ---------- */

  var back = el("g", {}, svg), shots = [], B = (function () {
    var all = [], o = { mods: [], wires: [], says: [], rows: [], jobs: [], raw: [], cloud: [] };
    function part() { var g = el("g", {}, back); all.push(g); return g; }
    function pic(file, g) { var e = el("image", { x: 84, y: 190, width: 492, height: 254, preserveAspectRatio: "none" }, g); shots.push([e, file]); }
    function chip(g, x, y, w, a, b) { el("rect", { x: x, y: y, width: w, height: 46, rx: 5, class: "a-chip" }, g); el("text", { x: x + 14, y: y + 31, class: "a-text" }, g, a); if (b) el("text", { x: x + w - 14, y: y + 31, class: "a-soft a-end" }, g, b); }
    el("rect", { x: -100, y: -100, width: 2120, height: 1200, fill: "#f5f8f3" }, back);
    o.browser = part(); el("rect", { x: 60, y: 110, width: 540, height: 660, rx: 12, class: "a-box", stroke: "#d9a400" }, o.browser); ["#e8685f", "#f0bd45", "#6cc067"].forEach(function (c, i) { el("circle", { cx: 92 + i * 26, cy: 148, r: 8, fill: c }, o.browser); }); el("text", { x: 180, y: 158, class: "a-head" }, o.browser, L("Browser, JavaScript", "Browser, JavaScript"));
    o.shot = part(); pic("state", o.shot); o.shot2 = part(); pic("years", o.shot2);
    [[L("map and drawing", "Karte und Zeichnen"), "Leaflet"], [L("tiles inside an area", "Kacheln im Gebiet"), "Turf.js"], [L("coordinate systems", "Koordinatensysteme"), "proj4"], [L("timeline and filters", "Zeitleiste und Filter"), ""], [L("German and English", "Deutsch und Englisch"), ""]].forEach(function (m, i) { var g = part(); chip(g, 84, 462 + i * 58, 492, m[0], m[1]); o.mods.push(g); });
    o.node = part(); el("rect", { x: 770, y: 250, width: 380, height: 420, rx: 12, class: "a-box", stroke: "#3f8a3c" }, o.node); el("text", { x: 960, y: 306, class: "a-head a-mid" }, o.node, L("Server, Node.js", "Server, Node.js")); [L("answers requests", "beantwortet Anfragen"), L("starts and stops jobs", "startet und stoppt Aufträge")].forEach(function (x, i) { chip(o.node, 794, 548 + i * 56, 332, x); });
    o.gear = part(); el("path", { d: (function () { var d = ""; for (var i = 0; i < 48; i++) { var a = i / 48 * 6.2832, r = i % 6 < 3 ? 78 : 60; d += (i ? "L" : "M") + (960 + Math.cos(a) * r).toFixed(1) + " " + (440 + Math.sin(a) * r).toFixed(1); } return d + "ZM990 440a30 30 0 1 0 -60 0a30 30 0 1 0 60 0Z"; })(), class: "a-gear" }, o.gear);
    o.db = part(); el("path", { d: "M1320 170C1320 120 1860 120 1860 170V730C1860 780 1320 780 1320 730Z", class: "a-box", stroke: "#2a5f97" }, o.db); el("path", { d: "M1320 170C1320 220 1860 220 1860 170", class: "a-rim" }, o.db); el("text", { x: 1590, y: 182, class: "a-head a-mid" }, o.db, "PostgreSQL + PostGIS");
    [L("tile", "Kachel"), L("campaign", "Befliegung"), L("flown", "Flugdatum"), L("outline", "Umriss")].forEach(function (x, i) { el("text", { x: [1350, 1480, 1612, 1762][i], y: 262, class: "a-soft" }, o.db, x); }); el("text", { x: 1590, y: 708, class: "a-soft a-mid" }, o.db, L("set up and checked in pgAdmin", "aufgebaut und geprüft in pgAdmin"));
    for (var i = 0; i < 8; i++) { var g = part(), y = 280 + i * 49, bar = el("rect", { x: 1340, y: y, width: 500, height: 42, rx: 4, fill: "#ffe48a" }, g); el("path", { d: "M1340 " + (y + 45) + "H1840", stroke: "#c8d6e2", "stroke-width": 2 }, g); el("text", { x: 1350, y: y + 30, class: "a-text" }, g, "#" + (i + 1)); el("text", { x: 1480, y: y + 30, class: "a-text" }, g, "ALS " + ([0, 3, 7].indexOf(i) >= 0 ? 1 : 2)); el("text", { x: 1612, y: y + 30, class: "a-text" }, g, String([2003, 2016, 2017, 2001, 2016, 2019, 2017, 2004][i])); el("path", { d: "M1772 " + (y + 8) + "h30l4 26h-30z", fill: "#8ec1ea", stroke: "#2a5f97", "stroke-width": 2 }, g); o.rows.push({ g: g, bar: bar }); }
    o.py = part(); el("rect", { x: 1290, y: 110, width: 570, height: 400, rx: 12, class: "a-box", stroke: "#7a4fb0" }, o.py); el("text", { x: 1320, y: 162, class: "a-head" }, o.py, L("Python service, Flask", "Python-Dienst, Flask"));
    [[L("read the raster files", "Rasterdateien lesen"), "Rasterio"], [L("resample, 0.25 to 100 m", "neu abtasten, 0,25 bis 100 m"), "Rasterio"], [L("join and cut into tiles", "zusammenfügen und kacheln"), "Rasterio"], [L("write GeoTIFF or LAZ", "GeoTIFF oder LAZ schreiben"), "laspy"]].forEach(function (m, i) { var g = part(); chip(g, 1316, 190 + i * 74, 518, m[0], m[1]); el("path", { d: "M1296 " + (214 + i * 74) + "l-14 -14M1296 " + (214 + i * 74), class: "a-none" }, g); o.jobs.push(g); });
    [["M600 400C680 400 690 380 766 380", 0], ["M1154 380C1230 380 1240 360 1316 360", 0], ["M1316 520C1240 520 1230 500 1154 500", 0], ["M766 500C690 500 680 520 600 520", 0], ["M1150 330C1220 330 1220 290 1286 290", 0], ["M1286 420C1220 420 1220 470 1154 470", 0]].forEach(function (d) { var g = part(); g.path = el("path", { d: d[0], class: "a-wire" }, g); o.wires.push(g); });
    [[683, 350, L("which flights?", "welche Flüge?")], [1236, 330, "SQL"], [1236, 556, L("rows", "Zeilen")], [683, 556, "GeoJSON"], [683, 350, L("export this", "bitte exportieren")], [1216, 262, L("job", "Auftrag")]].forEach(function (q) { var g = part(); el("text", { x: q[0], y: q[1], class: "a-say a-mid" }, g, q[2]); o.says.push(g); });
    o.job = part(); o.prog = part(); el("rect", { x: 90, y: 470, width: 480, height: 40, rx: 6, fill: "#dfe6e2" }, o.prog); o.bar = el("rect", { x: 90, y: 470, width: 0, height: 40, rx: 6, fill: "#3f9b2f" }, o.prog); el("text", { x: 90, y: 560, class: "a-text" }, o.prog, L("progress", "Fortschritt")); o.pct = el("text", { x: 570, y: 560, class: "a-head a-end" }, o.prog, "0 %"); el("text", { x: 90, y: 620, class: "a-soft" }, o.prog, L("asked for again every moment", "wird laufend neu abgefragt"));
    for (i = 0; i < 60; i++) { g = part(); el("rect", { x: 720 + (i % 10) * 34, y: 740 + Math.floor(i / 10) * 34, width: 30, height: 30, rx: 2, fill: ["#b9cf8c", "#8fb37a", "#e3d69a", "#cfa468"][(i * 7 + (i >> 2)) % 4], stroke: "#6f7f4a", "stroke-width": 1.5 }, g); o.raw.push(g); }
    o.rawText = part(); el("text", { x: 890, y: 722, class: "a-text a-mid" }, o.rawText, L("110 tiles of 1 km", "110 Kacheln zu 1 km"));
    o.plate = part(); el("path", { d: "M1330 800L1590 700L1850 800L1590 885Z", fill: "#e4eef5", stroke: "#2a5f97", "stroke-width": 3 }, o.plate); el("path", { d: "M1590 520V556", class: "a-wire" }, o.plate);
    for (i = 0; i < 330; i++) { var a = Math.sin(i * 12.9898) * 43758.5453, b = Math.sin(i * 78.233) * 12543.123; a -= Math.floor(a); b -= Math.floor(b); var h = 70 * Math.exp(-((a - 0.35) * (a - 0.35) + (b - 0.5) * (b - 0.5)) * 9) + 44 * Math.exp(-((a - 0.78) * (a - 0.78) + (b - 0.4) * (b - 0.4)) * 22) + (i % 9 === 0 ? 22 : 0); g = part(); el("circle", { cx: (1330 + 260 * (a + b)).toFixed(0), cy: (800 - 100 * a + 85 * b - h).toFixed(0), r: 4.2, fill: h > 70 ? "#d9481c" : h > 48 ? "#eba434" : h > 24 ? "#7cb85a" : "#3f86bf" }, g); o.cloud.push(g); }
    o.outText = part(); el("text", { x: 1590, y: 602, class: "a-text a-mid" }, o.outText, L("10 point clouds of 5 km", "10 Punktwolken zu 5 km"));
    o.on = function (g, v) { alpha(g, v); g._seen = true; }; o.hide = function () { all.forEach(function (g) { alpha(g, 0); }); dots.forEach(function (d) { alpha(d, 0); }); used = 0; };
    var dots = [], used = 0; for (i = 0; i < 40; i++) dots.push(el("circle", { r: 9, stroke: "#fff", "stroke-width": 2.5 }, back));
    o.send = function (w, t, a, b, color, n) { var p = o.wires[w].path, len = p._l || (p._l = p.getTotalLength()); for (var k = 0; k < (n || 5); k++) { var u = (t - a - k * 0.13) / (b - a - 0.5); if (u <= 0 || u >= 1 || used >= dots.length) continue; var q = p.getPointAtLength(len * u), d = dots[used++]; d.setAttribute("cx", q.x); d.setAttribute("cy", q.y); d.setAttribute("fill", color); alpha(d, 1); } };
    return o;
  })();
  // Strip below the picture: which part of the software is working right now
  var strip = document.createElement("ul"); strip.className = "stack"; strip.setAttribute("aria-hidden", "true");
  var lamps = [["JavaScript", L("map and tools", "Karte und Werkzeuge")], ["Node.js", L("requests and jobs", "Anfragen und Aufträge")], ["PostgreSQL / PostGIS", L("tiles and flight dates", "Kacheln und Flugdaten")], ["Python", L("rasters and point clouds", "Raster und Punktwolken")]].map(function (q) { var li = document.createElement("li"), b = document.createElement("b"), i = document.createElement("span"); b.textContent = q[0]; i.textContent = q[1]; li.appendChild(b); li.appendChild(i); strip.appendChild(li); return li; });
  stage.parentNode.insertBefore(strip, stage.nextSibling);
  function lights(bits) { lamps.forEach(function (l, i) { var on = !!(bits & (1 << i)); if (l._on !== on) { l._on = on; l.classList.toggle("on", on); } }); }

  var ripple = el("circle", { class: "t-ripple" }, svg), arrow = el("path", { d: "M0 0V17.2L4.1 13.4L6.9 19.8L9.7 18.6L6.9 12.3H12.6Z", class: "t-arrow" }, svg);

  /* ---------- Camera ---------- */

  // [wide screen, phone]. "area", "pick", "format", "work", "done" and "own" lie on the close map
  var CAM = {
    full: [[0, 0, 1920, 993], [465, 0, 993, 993]], data: [[0, 70, 640, 331], [0, 60, 325, 325]], time: [[322, 330, 1282, 663], [850, 440, 480, 480]],
    years: [[0, 0, 1920, 993], [640, 110, 660, 660]], dates: [[0, 200, 620, 321], [0, 185, 325, 325]], green: [[200, 60, 1500, 776], [640, 140, 660, 660]],
    area: [[480, 120, 900, 465], [620, 185, 420, 420]], pick: [[0, 190, 1290, 667], [0, 556, 330, 330]], format: [[0, 560, 720, 372], [0, 562, 368, 368]],
    work: [[500, 270, 920, 476], [635, 250, 650, 650]], done: [[430, 110, 1000, 517], [600, 170, 450, 450]], own: [[330, 85, 1130, 584], [560, 170, 440, 440]],
    wide: [[0, 0, 1920, 993], [40, 90, 640, 640]], mid: [[0, 0, 1920, 993], [640, 130, 640, 640]], base: [[0, 0, 1920, 993], [1260, 90, 640, 640]], work: [[500, 270, 920, 476], [635, 250, 650, 650]],
    python: [[0, 0, 1920, 993], [1010, 60, 860, 860]], files: [[0, 0, 1920, 993], [40, 560, 430, 430]]
  };
  var wide = 1920 / 993, width = 1120, phone = false;
  function cam(name, up) {                                // up: as seen on the map of the whole state
    var c = CAM[name][phone ? 1 : 0].slice(), h = c[2] / wide;
    if (h < c[3]) { var w = c[3] * wide; c[0] -= (w - c[2]) / 2; c[2] = w; } else { c[1] -= (h - c[3]) / 2; c[3] = h; }
    c[0] = Math.max(0, Math.min(1920 - c[2], c[0])); c[1] = Math.max(0, Math.min(993 - c[3], c[1]));
    return up ? [VIEW[0] + c[0] / 8, VIEW[1] + c[1] / 8, c[2] / 8, c[3] / 8] : c;
  }
  function move(a, b, u) {                                // zoom with even speed, centered on the target
    if (u <= 0) return a; if (u >= 1) return b;
    var w = a[2] * Math.pow(b[2] / a[2], u), s = Math.abs(b[2] - a[2]) < 1 ? u : (w - a[2]) / (b[2] - a[2]);
    return [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, w, a[3] + (b[3] - a[3]) * s];
  }
  function path(t, keys) {                                // keys: time, view, time, view ...
    var v = keys[1];
    for (var i = 2; i < keys.length; i += 2) v = move(v, keys[i + 1], ease(t, keys[i - 2], keys[i]));
    return v;
  }
  function pointer(t, keys) {                             // keys: [time, x, y]
    var p = [keys[0][1], keys[0][2]];
    for (var i = 1; i < keys.length; i++) { var u = ease(t, keys[i - 1][0], keys[i][0]); p = [p[0] + (keys[i][1] - p[0]) * u, p[1] + (keys[i][2] - p[1]) * u]; }
    return p;
  }

  /* ---------- Steps ---------- */

  var now;                                                // what the current moment shows
  function show(n, v) { now.img[n] = v === undefined ? 1 : v; }
  function outline(e, t, a, b, c) { now.line.push([e, ease(t, a, b), 1 - ease(t, c, c + 0.8)]); }
  function drag(e, p, q, t, a, b, cls) {
    var u = ease(t, a, b), on = t > a && t < b + 0.15;
    if (on) { var x = p[0] + (q[0] - p[0]) * u, y = p[1] + (q[1] - p[1]) * u; e.setAttribute("x", Math.min(p[0], x)); e.setAttribute("y", Math.min(p[1], y)); e.setAttribute("width", Math.abs(x - p[0])); e.setAttribute("height", Math.abs(y - p[1])); e.setAttribute("class", cls); }
    now.rect.push([e, on ? 1 : 0]);
  }
  function pop(set, t, a, b) { set.forEach(function (e, i) { now.tile.push([e, ease(t, a + (b - a) * 0.8 * i / set.length, a + (b - a) * (0.8 * i / set.length + 0.2))]); }); }
  var a1 = px(467.15, 5410.85), b1 = px(472.8, 5406.2), a2 = px(470.2, 5401.8), b2 = px(481.8, 5393.5), a3 = px(468.25, 5409.8), b3 = px(471.75, 5407.2);

  var steps = [
    { title: L("Everything on one map", "Alles auf einer Karte"), d: 6.5, text: L("Every blue square is a tile of one square kilometer. There are three laser scanning campaigns (ALS 1 to 3), each with a terrain model (DGM) and a surface model (DOM).", "Jedes blaue Quadrat ist eine Kachel von einem Quadratkilometer. Es gibt drei Laserscanning-Befliegungen (ALS 1 bis 3), jeweils mit einem Geländemodell (DGM) und einem Oberflächenmodell (DOM)."),
      draw: function (t) { now.on = t < 2.4 ? 7 : 1;
        show("state"); outline(oState, t, 0.3, 2.2, 2.4);
        now.cam = path(t, [2.4, cam("full"), 3.6, cam("data")]);
        cells.forEach(function (c, i) { now.rect.push([c, ease(t, 3.6 + 0.25 * i, 3.8 + 0.25 * i)]); });
      } },
    { title: L("Pick years", "Jahre wählen"), d: 8, text: L("The timeline shows how much was flown in each season. Dragging across 2016 and 2017 selects those flights and marks them on the map.", "Die Zeitleiste zeigt, wie viel in welcher Saison geflogen wurde. Ein Ziehen über 2016 und 2017 wählt diese Flüge aus und markiert sie auf der Karte."),
      draw: function (t) { now.on = t > 0.9 && t < 2 ? 7 : 1;
        show("state"); show("years", ease(t, 3.7, 4.2)); outline(oYears, t, 4.3, 5.8, 7);
        now.cam = path(t, [0, cam("data"), 1.3, cam("time"), 4.4, cam("time"), 5.8, cam("years")]);
        drag(span, [1040, 820], [1121, 874], t, 2.2, 3.4, "t-add");
        now.arrow = t > 0.9 && t < 5 ? pointer(t, [[0.9, 960, 700], [2, 1042, 824], [2.2, 1042, 824], [3.4, 1121, 872], [4.4, 1150, 890]]) : null; now.click = 2.15;
      } },
    { title: L("Or filter by date", "Oder nach Datum"), d: 8.5, text: L("Exact dates work too. In filter mode, every tile flown in that period turns green and the rest stays blue.", "Auch genaue Daten sind möglich. Im Filtermodus wird jede Kachel aus diesem Zeitraum grün, der Rest bleibt blau."),
      draw: function (t) {
        show("years", 1 - ease(t, 0, 0.6)); show("dates"); show("from", t < 2.4 ? 1 : 0); show("from2", t >= 2.4 && t < 3.5 ? 1 : 0);
        show("green", ease(t, 5, 5.5)); outline(oGreen, t, 5.6, 7.2, 7.6);
        now.cam = path(t, [0, cam("years"), 1.3, cam("dates"), 4.5, cam("dates"), 5.8, cam("green")]);
        now.arrow = t > 0.8 && t < 5.2 ? pointer(t, [[0.8, 330, 420], [1.7, 150, 268], [2.5, 150, 268], [3, 150, 292], [3.6, 150, 292], [4.2, 132, 322]]) : null; now.click = [1.8, 3.1, 4.3];
      } },
    { title: L("Draw the area", "Gebiet zeichnen"), d: 13, text: L("Pointing at a tile shows its flight dates. A rectangle selects tiles, a second one adds more, and a red one removes them. Polygons, lines, circles, coordinates and uploaded files work as well.", "Ein Zeigen auf eine Kachel nennt ihre Flugdaten. Ein Rechteck wählt Kacheln aus, ein zweites ergänzt weitere, ein rotes entfernt sie. Polygone, Linien, Kreise, Koordinaten und hochgeladene Dateien funktionieren ebenso."),
      draw: function (t) {
        var fly = t < 2.2;
        now.near = fly ? "in" : "on";
        if (fly) { show("dates"); show("green"); show("zoom", ease(t, 1.3, 2.1)); now.cam = path(t, [0, cam("green"), 2.2, cam("area", true)]); }
        else { show("zoom"); now.cam = path(t, [10.2, cam("area"), 11.5, cam("pick")]); }
        show("pop", ease(t, 2.9, 3.1) * (1 - ease(t, 4.2, 4.4)));
        drag(rect, t < 6 ? a1 : t < 8.6 ? a2 : a3, t < 6 ? b1 : t < 8.6 ? b2 : b3, t, t < 6 ? 4.7 : t < 8.6 ? 6.7 : 8.9, t < 6 ? 5.4 : t < 8.6 ? 7.6 : 9.5, t < 8.6 ? "t-add" : "t-cut");
        pop(m1, t, 5.4, 6); pop(m2, t, 7.6, 8.3);
        now.tile.forEach(function (x, i) { if (i < first.length && inHole(first[i])) x[1] *= 1 - ease(t, 9.5, 9.8); });
        show("p60", t >= 5.6 && t < 7.8 ? 1 : 0); show("p244", t >= 7.8 && t < 9.6 ? 1 : 0); show("p220", t >= 9.6 ? 1 : 0);
        now.rect.push([ring, ease(t, 11.5, 11.9)]);
        now.arrow = t > 2.2 && t < 10.4 ? pointer(t, [[2.2, 820, 420], [2.9, 722, 251], [4.4, 722, 251], [4.7].concat(a1), [5.4].concat(b1), [5.7].concat(b1), [6.7].concat(a2), [7.6].concat(b2), [7.9].concat(b2), [8.9].concat(a3), [9.5].concat(b3)]) : null;
      } },
    { title: L("Choose the format", "Format wählen"), d: 10.5, text: L("The files can be copied as they are, resampled and cut into new GeoTIFF tiles, or exported as LAZ point clouds. Resolution ranges from 0.25 to 100 m, tile size from 250 m to 10 km.", "Die Dateien lassen sich unverändert kopieren, neu abtasten und in neue GeoTIFF-Kacheln schneiden oder als LAZ-Punktwolken exportieren. Die Auflösung reicht von 0,25 bis 100 m, die Kachelgröße von 250 m bis 10 km."),
      draw: function (t) {
        now.near = "on"; show("zoom"); now.kept = 1; show("p220", t < 1.8 ? 1 : 0);
        [["tiled", 1.8, 2.8], ["res", 2.8, 4], ["tiled2", 4, 4.9], ["tilesize", 4.9, 6.2], ["tiled5", 6.2, 8], ["laz", 8, 99]].forEach(function (p) { show(p[0], t >= p[1] && t < p[2] ? 1 : 0); });
        now.cam = path(t, [0, cam("pick"), 1.1, cam("format")]);
        now.arrow = t > 0.4 ? pointer(t, [[0.4, 420, 600], [1.6, 162, 672], [1.9, 162, 672], [2.6, 96, 726], [2.9, 96, 726], [3.8, 100, 796], [4.1, 100, 796], [4.7, 236, 726], [5, 236, 726], [6, 240, 846], [6.8, 240, 846], [7.8, 264, 672], [8.2, 264, 672], [9.4, 176, 808]]) : null;
        now.click = [1.7, 2.7, 3.9, 4.8, 6.1, 7.9, 9.6];
      } },
    { title: L("Get the files", "Dateien erhalten"), d: 11.5, text: L("HöheBW merges the 220 selected files into tiles of 5 km: 10 point clouds for the terrain and 10 for the surface.", "HöheBW fasst die 220 gewählten Dateien zu Kacheln von 5 km zusammen: 10 Punktwolken für das Gelände und 10 für die Oberfläche."),
      draw: function (t) {
        now.near = "on"; now.kept = 1; now.on = t < 6.3 ? 11 : 1; show("zoom"); show("laz");
        var d = ease(t, 0, 0.5) * (1 - ease(t, 6.3, 6.9)); show("dark", d);
        [["k0", 0, 1.7], ["k1", 1.7, 2.2], ["k2", 2.2, 2.7], ["k3", 2.7, 3.2], ["k4", 3.2, 3.9], ["k5", 3.9, 4.5], ["k6", 4.5, 5], ["k7", 5, 5.5], ["k9", 5.5, 99]].forEach(function (p) { show(p[0], t >= p[1] && t < p[2] ? d : 0); });
        now.cam = path(t, [0, cam("format"), 1.3, cam("work"), 6.2, cam("work"), 7.4, cam("done")]);
        now.kept = t < 5 ? 1 - ease(t, 0, 0.4) : ease(t, 6.5, 6.9) - 0.65 * ease(t, 7.6, 9);
        big.forEach(function (g, i) { now.rect.push([g, ease(t, 7.6 + i * 0.2, 7.9 + i * 0.2)]); });
      } },
    { title: L("Behind the map", "Hinter der Karte"), d: 13, text: L("HöheBW is more than a web page. The browser draws the map and checks which tiles an area touches. It asks a Node.js server, the server asks the PostgreSQL database, and PostGIS sends the outlines and flight dates back.", "HöheBW ist mehr als eine Webseite. Der Browser zeichnet die Karte und prüft, welche Kacheln ein Gebiet berührt. Er fragt einen Node.js-Server, dieser fragt die PostgreSQL-Datenbank, und PostGIS schickt Umrisse und Flugdaten zurück."),
      draw: function (t) {
        now.near = "back"; now.cam = path(t, [2.2, cam("wide"), 3.4, cam("mid"), 4.4, cam("mid"), 5.4, cam("base"), 7, cam("base"), 8.2, cam("mid"), 8.8, cam("mid"), 9.8, cam("wide")]);
        now.on = t < 2.6 ? 1 : t < 4.2 ? 3 : t < 6.8 ? 6 : t < 9 ? 3 : 1;
        B.hide(); B.on(B.browser, ease(t, 0.1, 0.6)); B.on(B.shot, 1 - ease(t, 10, 10.6)); B.on(B.shot2, ease(t, 10, 10.6)); B.mods.forEach(function (m, i) { B.on(m, ease(t, 0.6 + i * 0.18, 1 + i * 0.18)); });
        B.on(B.node, ease(t, 1.4, 1.9)); B.on(B.db, ease(t, 1.9, 2.4)); [0, 1, 2, 3].forEach(function (i) { B.on(B.wires[i], ease(t, 1.8, 2.3)); });
        B.send(0, t, 2.6, 4, "#2a78b5"); B.send(1, t, 4.2, 5.4, "#2a78b5"); B.send(2, t, 6.8, 8, "#3f9b2f"); B.send(3, t, 8.2, 9.6, "#3f9b2f");
        [2.6, 4.2, 6.8, 8.2].forEach(function (a, i) { B.on(B.says[i], ease(t, a, a + 0.4)); });
        B.rows.forEach(function (q, i) { var hit = [1, 2, 4, 6].indexOf(i) >= 0 ? ease(t, 5.4 + i * 0.12, 5.7 + i * 0.12) : 0; B.on(q.g, ease(t, 2.2 + i * 0.07, 2.5 + i * 0.07)); q.bar.style.opacity = 0.9 * hit; });
        B.on(B.gear, 1); B.gear.setAttribute("transform", "rotate(" + (t * (now.on & 2 ? 70 : 12)).toFixed(1) + " 960 440)");
      } },
    { title: L("Behind the export", "Hinter dem Export"), d: 14, text: L("An export runs as a job. Node.js hands it to a Python service, which reads the raster files, resamples them, joins them into larger tiles and writes GeoTIFF or LAZ point clouds. The browser shows the progress and can cancel the job at any time.", "Ein Export läuft als Auftrag. Node.js übergibt ihn an einen Python-Dienst. Dieser liest die Rasterdateien, tastet sie neu ab, fügt sie zu größeren Kacheln zusammen und schreibt GeoTIFF oder LAZ-Punktwolken. Der Browser zeigt den Fortschritt und kann den Auftrag jederzeit abbrechen."),
      draw: function (t) {
        now.near = "back"; now.cam = path(t, [1.6, cam("wide"), 2.6, cam("mid"), 3.4, cam("mid"), 4.4, cam("python"), 11.4, cam("python"), 12.4, cam("wide")]); now.on = t < 1.8 ? 1 : t < 3.6 ? 11 : t < 11.4 ? 10 : 3;
        B.hide(); B.on(B.browser, 1); B.on(B.shot2, 1); B.on(B.node, 1); B.on(B.gear, 1); B.gear.setAttribute("transform", "rotate(" + (t * 70).toFixed(1) + " 960 440)");
        B.on(B.wires[0], 1); B.on(B.wires[3], 1); B.on(B.py, ease(t, 0.3, 0.9)); B.on(B.wires[4], ease(t, 0.6, 1)); B.on(B.wires[5], ease(t, 0.6, 1));
        B.send(0, t, 1.4, 2.6, "#2a78b5"); B.send(4, t, 2.8, 4, "#2a78b5"); B.on(B.says[4], ease(t, 1.4, 1.8)); B.on(B.says[5], ease(t, 2.8, 3.2));
        B.on(B.job, ease(t, 2.4, 2.8)); B.jobs.forEach(function (j, i) { B.on(j, ease(t, 3.8 + i * 1.7, 4.2 + i * 1.7)); });
        var u = Math.max(0, Math.min(1, (t - 4) / 7)), pct = Math.round(100 * u); B.bar.setAttribute("width", 480 * u); B.pct.textContent = pct + " %"; B.on(B.prog, ease(t, 3.4, 3.8)); for (var k = 0; k < 6; k++) B.send(3, t, 4.6 + k * 1.15, 5.6 + k * 1.15, "#3f9b2f", 1);
        B.raw.forEach(function (c, i) { var a = 4 + i * 0.05, v = ease(t, a, a + 1.1); c.setAttribute("transform", "translate(" + (560 * v).toFixed(1) + " " + (-470 * v * v).toFixed(1) + ")"); B.on(c, ease(t, 0.9 + i * 0.01, 1.2 + i * 0.01) * (1 - ease(t, a + 0.8, a + 1.1))); });
        B.on(B.rawText, ease(t, 1, 1.5)); B.on(B.outText, ease(t, 8, 8.5)); B.cloud.forEach(function (c, i) { B.on(c, t > 7.4 + i * 0.011 ? 1 : 0); }); B.on(B.plate, ease(t, 7.2, 7.7));
      } }
  ];

  var mode = "tour", at = 0, t = 0, playing = false, from = null, blend = 1, last = 0, view = cam("full");

  function render() {
    now = { img: {}, line: [], rect: [], tile: [], cam: null, near: null, arrow: null, click: null, kept: 0, on: 1 };
    if (mode === "tour") steps[at].draw(t);
    else { now.near = "on"; show("zoom"); now.cam = cam("own"); }
    for (var n in img) alpha(img[n], now.img[n] || 0);
    [oState, oYears, oGreen].forEach(function (e) { var l = now.line.filter(function (x) { return x[0] === e; })[0]; alpha(e, l && l[1] > 0 ? l[2] : 0); if (l) e.style.strokeDashoffset = 1 - l[1]; });
    cells.concat([span, rect, ring], big).forEach(function (e) { if (mode === "own" && e === rect) return; var l = now.rect.filter(function (x) { return x[0] === e; })[0]; alpha(e, l ? l[1] : 0); });
    far.style.display = now.near === "on" || now.near === "back" ? "none" : ""; near.style.display = now.near && now.near !== "back" ? "" : "none"; back.style.display = now.near === "back" ? "" : "none"; lights(now.on || 1);
    near.setAttribute("transform", now.near === "in" ? "translate(" + VIEW[0] + " " + VIEW[1] + ") scale(0.125)" : "");
    if (now.tile.length) now.tile.forEach(function (x) { alpha(x[0], x[1]); });
    else { m1.forEach(function (e, i) { alpha(e, inHole(first[i]) ? 0 : now.kept); }); m2.forEach(function (e) { alpha(e, now.kept); }); }
    view = blend < 1 && from ? move(from, now.cam, ease(blend, 0, 1)) : now.cam;
    svg.setAttribute("viewBox", view.map(function (v) { return v.toFixed(2); }).join(" "));
    var s = view[2] / width;
    if (now.arrow) {
      arrow.setAttribute("transform", "translate(" + now.arrow[0].toFixed(1) + " " + now.arrow[1].toFixed(1) + ") scale(" + (s * 1.45).toFixed(3) + ")");
      var k = [].concat(now.click || []).filter(function (c) { return t >= c && t < c + 0.5; })[0];
      alpha(ripple, k === undefined ? 0 : 1 - (t - k) / 0.5);
      if (k !== undefined) { ripple.setAttribute("cx", now.arrow[0]); ripple.setAttribute("cy", now.arrow[1]); ripple.setAttribute("r", s * (6 + 44 * (t - k))); }
    } else alpha(ripple, 0);
    alpha(arrow, now.arrow ? 1 : 0);
    if (mode === "tour") buttons[at].style.setProperty("--done", (t / steps[at].d).toFixed(3));
  }

  function tick(ms) {
    if (!playing) return;
    var dt = Math.min(0.1, (ms - last) / 1000); last = ms;
    if (blend < 1) blend = Math.min(1, blend + dt / 0.7);
    t += dt;
    if (t > steps[at].d + 0.9) {
      go((at + 1) % steps.length, at < steps.length - 1);
    }
    var hold = t; t = Math.min(t, steps[at].d); render(); t = hold;
    requestAnimationFrame(tick);
  }
  function label() { bPlay.state(playing); }
  function play() {
    if (playing || calm.matches) return;
    playing = true; last = performance.now(); label(); requestAnimationFrame(tick);
  }
  function pause() { playing = false; label(); }
  function go(i, smooth) {
    if (mode === "own") leave();
    var part = function (n) { return n > 5 ? 2 : n > 2 ? 1 : 0; }, sameMap = part(at) === part(i);
    from = smooth || !sameMap ? null : view; blend = from ? 0 : 1;
    at = i; t = calm.matches ? steps[i].d : 0;
    buttons.forEach(function (b, j) { if (j === i) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current"); b.style.setProperty("--done", j < i ? 1 : 0); });
    say.textContent = steps[i].text;
    if (calm.matches) blend = 1;
    render();
  }

  var buttons = steps.map(function (s, i) {
    var li = document.createElement("li"), b = document.createElement("button");
    b.type = "button"; b.textContent = s.title; li.appendChild(b); list.appendChild(li);
    b.addEventListener("click", function () { held = false; go(i); play(); });
    return b;
  });

  /* ---------- Try it: draw an own area ---------- */

  var own = {}, start = null, key = [472, 5402], corner = null, held = false;
  var all = [];
  D.cols.forEach(function (c) { for (var n = c[1]; n <= c[2]; n++) { var p = px(c[0], n), q = px(c[0] + 1, n + 1); all.push({ e: c[0], n: n, x0: p[0], x1: q[0], y0: q[1], y1: p[1] }); } });
  function count() {
    var n = Object.keys(own).length;
    say.textContent = n ? n + (n === 1 ? L(" tile", " Kachel") : L(" tiles", " Kacheln")) + L(" selected. Download: ", " gewählt. Download: ") + 2 * n + L(" GeoTIFF files, one terrain and one surface model for each tile.", " GeoTIFF-Dateien, je ein Gelände- und ein Oberflächenmodell pro Kachel.") : L("Drag a rectangle over the green tiles. With the keyboard, move with the arrow keys and press Enter for each corner.", "Ziehen Sie ein Rechteck über die grünen Kacheln. Mit der Tastatur: Pfeiltasten bewegen, Eingabetaste setzt jede Ecke.");
    bClear.hidden = !n;
  }
  function add(x0, y0, x1, y1) {
    all.forEach(function (c) {
      var id = c.e + "," + c.n;
      if (!own[id] && c.x1 > x0 && c.x0 < x1 && c.y1 > y0 && c.y0 < y1) own[id] = el("path", { d: shape(c.e, c.n, 1), class: "t-tile" }, gOwn);
    });
    count();
  }
  function clear() { own = {}; gOwn.textContent = ""; count(); }
  function enter() {
    pause(); load(); mode = "own"; blend = 1; from = null; bDraw.setAttribute("aria-pressed", "true"); bPlay.hidden = true; bDraw.textContent = L("Back to the tour", "Zurück zur Tour"); bPlay.hidden = true;
    stage.classList.add("drawing"); svg.setAttribute("tabindex", "0"); buttons.forEach(function (b) { b.removeAttribute("aria-current"); b.style.setProperty("--done", 0); });
    svg.setAttribute("aria-label", L("Map of HöheBW with green tiles. Drag a rectangle, or move with the arrow keys and press Enter for each corner.", "Karte von HöheBW mit grünen Kacheln. Ziehen Sie ein Rechteck oder nutzen Sie Pfeiltasten und Eingabetaste.")); clear(); render();
  }
  function leave() {
    mode = "tour"; clear(); alpha(rect, 0); corner = start = null; bDraw.setAttribute("aria-pressed", "false"); bDraw.textContent = L("Draw your own area", "Eigenes Gebiet zeichnen"); bPlay.hidden = false; bClear.hidden = true;
    stage.classList.remove("drawing"); svg.removeAttribute("tabindex");
  }
  function where(ev) { var p = svg.createSVGPoint(); p.x = ev.clientX; p.y = ev.clientY; p = p.matrixTransform(svg.getScreenCTM().inverse()); return [p.x, p.y]; }
  function frame(p, q) {
    rect.setAttribute("class", "t-add"); rect.setAttribute("x", Math.min(p[0], q[0])); rect.setAttribute("y", Math.min(p[1], q[1]));
    rect.setAttribute("width", Math.max(1, Math.abs(p[0] - q[0]))); rect.setAttribute("height", Math.max(1, Math.abs(p[1] - q[1]))); alpha(rect, 1);
  }
  function finish(p, q) { alpha(rect, 0); add(Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]) + 0.1, Math.max(p[1], q[1]) + 0.1); }
  svg.addEventListener("pointerdown", function (ev) { if (mode !== "own" || ev.button) return; start = where(ev); svg.setPointerCapture(ev.pointerId); frame(start, start); ev.preventDefault(); });
  svg.addEventListener("pointermove", function (ev) { if (start) frame(start, where(ev)); });
  svg.addEventListener("pointerup", function (ev) { if (start) { finish(start, where(ev)); start = null; } });
  svg.addEventListener("pointercancel", function () { start = null; alpha(rect, 0); });
  svg.addEventListener("keydown", function (ev) {
    if (mode !== "own") return;
    var d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[ev.key];
    if (!d && ev.key !== "Enter") return;
    ev.preventDefault();
    if (d) key = [Math.max(450, Math.min(481, key[0] + d[0])), Math.max(5389, Math.min(5416, key[1] + d[1]))];
    var p = px(key[0] + 0.5, key[1] + 0.5);
    if (!d) { if (corner) { finish(corner, p); corner = null; } else corner = p; }
    var h = corner || [p[0] - 9, p[1] - 9]; frame(h, corner ? p : [p[0] + 9, p[1] + 9]);
  });
  function toggle() { if (mode !== "tour") return; held = playing; playing ? pause() : play(); }
  stage.addEventListener("click", toggle);
  bDraw.addEventListener("click", function () { if (mode === "own") { go(0); held = false; play(); } else { held = true; enter(); } });
  bClear.addEventListener("click", clear);

  /* ---------- Start ---------- */

  function size() {
    var b = stage.getBoundingClientRect(); if (!b.width) return;
    width = b.width; wide = b.width / b.height; phone = wide < 1.4; blend = 1; render();
  }
  list.style.setProperty("--steps", Math.ceil(steps.length / 2));
  go(0); label(); size();
  if (window.ResizeObserver) new ResizeObserver(size).observe(stage); else window.addEventListener("resize", size);
  if (window.IntersectionObserver) {
    new IntersectionObserver(function (e) { if (e[e.length - 1].isIntersecting) load(); }, { rootMargin: "900px" }).observe(stage);
    new IntersectionObserver(function (e) {
      if (mode !== "tour") return;
      if (e[e.length - 1].intersectionRatio >= 0.45) { if (!held) play(); } else if (playing) pause();
    }, { threshold: [0, 0.45] }).observe(stage);
  } else { load(); play(); }
})();
