/*
  Skills: draws the connections between skills and projects and lights up one project after another.
  Pointing at a skill or a project shows its own connections.
*/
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
