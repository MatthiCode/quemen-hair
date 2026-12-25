/* ============================================================
   QUEMEN'HAIR — page du sèche-cheveux : le défilement pilote la 3D
   ============================================================ */
(() => {
  "use strict";

  const $ = (s, c = document) => c.querySelector(s);
  const show = $(".dryer");
  if (!show) return;

  const stage = $(".dryer__stage", show);
  const canvas = $(".dryer__canvas", show);
  const chapters = [...show.querySelectorAll(".dryer__chapter")];
  const inners = chapters.map((c) => $(".dryer__inner", c));
  const modes = [...show.querySelectorAll(".dryer__modes li")];
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const NIGHT = chapters.findIndex((c) => c.classList.contains("dryer__chapter--night"));

  // couleur de fond de chaque chapitre
  const TINTS = [[251, 228, 253], [255, 255, 255], [255, 255, 255], [251, 228, 253], [10, 10, 10], [255, 255, 255], [251, 228, 253]];
  // mouvement réduit : une image fixe par étape, sans animation
  const RESTS = [0, 2.35, 4.12, 4.56, 4.95, 6.6, 8.6, 10.5, 12.5];

  let scene = null, H = 1;

  // sans WebGL, ou sur un navigateur trop ancien : photo et textes, sans défilement piloté
  const fallback = (err) => {
    console.error(err);
    show.classList.remove("is-live");
    show.classList.add("is-static");
    inners.forEach((el) => { el.style.opacity = ""; el.style.visibility = ""; });
    window.ScrollTrigger && window.ScrollTrigger.refresh();
  };
  if (!("DecompressionStream" in window) || !document.createElement("canvas").getContext("webgl2")) {
    fallback(new Error("3D indisponible"));
    return;
  }

  /* ---------------------------------------------------------- Défilement -> q
     Pour le chapitre n : texte en place de 2n à 2n+1, puis passage jusqu'à 2n+2. */
  function readScroll() {
    let q = 0;
    chapters.forEach((c, i) => {
      const r = c.getBoundingClientRect(), hold = r.height - H, y = -r.top;
      if (y >= 0) q = 2 * i + (y <= hold ? y / hold : 1 + (i === chapters.length - 1 ? 0 : Math.min(1, (y - hold) / H)));
    });
    return q;
  }
  function texts() {
    inners.forEach((el) => {
      const away = Math.abs(el.getBoundingClientRect().top) / H, o = Math.max(0, 1 - away * 2.6);
      el.style.opacity = o.toFixed(3);
      el.style.visibility = o > 0 ? "visible" : "hidden";
    });
  }
  function tint(q) {
    const i = Math.min(TINTS.length - 1, Math.floor(q / 2)), n = Math.min(TINTS.length - 1, i + 1);
    let t = Math.min(1, Math.max(0, (q - 2 * i - 1.15) / 0.6)); t = t * t * (3 - 2 * t);
    stage.style.backgroundColor = `rgb(${TINTS[i].map((v, k) => Math.round(v + (TINTS[n][k] - v) * t)).join(",")})`;
    stage.classList.toggle("is-night", Math.abs(q - 2 * NIGHT - 0.5) < 1);
  }
  function mode(q) {
    const k = q < 4.4 ? 0 : q < 4.8 ? 1 : 2;
    modes.forEach((li, i) => li.classList.toggle("is-on", i === k));
  }

  function fade(q) {
    const cut = scene.cut(q);
    const m = cut === null || cut > 1.1 ? "none" : `linear-gradient(#000 ${(cut * 100 - 9).toFixed(1)}%, transparent ${(cut * 100).toFixed(1)}%)`;
    canvas.style.maskImage = canvas.style.webkitMaskImage = m;
  }

  /* ---------------------------------------------------------- Étiquettes */
  const svg = $(".dryer__lines", show), tags = $(".dryer__tags", show);
  let marks = [];
  function drawLabels(q) {
    scene.labels(q).forEach((p, i) => {
      const { tag, line, dot } = marks[i], on = p.o > 0;
      tag.style.opacity = line.style.opacity = dot.style.opacity = on ? p.o : 0;
      if (!on) return;
      line.setAttribute("x1", p.x); line.setAttribute("y1", p.y); line.setAttribute("x2", p.x2); line.setAttribute("y2", p.y2);
      dot.setAttribute("cx", p.x); dot.setAttribute("cy", p.y);
      const side = Math.abs(p.vx) > Math.abs(p.vy);
      const ax = side ? (p.vx > 0 ? "0%" : "-100%") : "-50%", ay = side ? "-50%" : p.vy > 0 ? "0%" : "-100%";
      tag.style.transform = `translate(${p.x2.toFixed(1)}px, ${p.y2.toFixed(1)}px) translate(${ax}, ${ay})`;
    });
  }

  /* ---------------------------------------------------------- Boucle */
  let q = 0, last = 0, raf = 0, near = true, dirty = true;
  function frame(now) {
    raf = 0;
    if (!near || document.hidden) return;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
    let goal = readScroll();
    texts();
    if (reduceMotion) goal = RESTS.reduce((a, r) => (Math.abs(r - goal) < Math.abs(a - goal) ? r : a), 0);
    const gap = goal - q;
    q = reduceMotion || Math.abs(gap) < 0.0004 || Math.abs(gap) > 3 ? goal : q + gap * (1 - Math.exp(-dt * 12));
    if (dirty || gap !== 0) { tint(q); mode(q); fade(q); }
    if (dirty || gap !== 0 || alive) {
      dirty = false;
      alive = scene.render(q, dt);
      drawLabels(q);
    }
    raf = requestAnimationFrame(frame);
  }
  let alive = false;
  const wake = () => { if (scene && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };

  function fit() {
    H = stage.clientHeight;
    if (!scene) { texts(); return; }
    scene.resize(stage.clientWidth, H);
    svg.setAttribute("viewBox", `0 0 ${stage.clientWidth} ${H}`);
    dirty = true; wake();
  }

  /* ---------------------------------------------------------- Chargement */
  show.classList.add("is-live");
  fit();
  tint(readScroll());
  window.addEventListener("scroll", () => { if (!scene) { texts(); tint(readScroll()); } }, { passive: true });

  const script = (src) => new Promise((ok, ko) => {
    const s = document.createElement("script");
    s.src = src; s.onload = ok; s.onerror = () => ko(new Error(src)); document.head.append(s);
  });

  Promise.all([
    script("vendor/three.custom.min.js"),
    script("assets/js/seche-cheveux.data.js?v=1"),
    script("assets/js/seche-cheveux3d.js?v=1"),
  ]).then(() => window.createDryer3D(canvas, { reduceMotion })).then((s) => {
    scene = s;
    const NS = "http://www.w3.org/2000/svg";
    marks = s.names.map((name) => {
      const tag = document.createElement("span"), line = document.createElementNS(NS, "line"), dot = document.createElementNS(NS, "circle");
      tag.className = "dryer__tag"; tag.textContent = name; tag.style.opacity = 0; line.style.opacity = dot.style.opacity = 0;
      dot.setAttribute("r", 3);
      tags.append(tag); svg.append(line, dot);
      return { tag, line, dot };
    });
    q = readScroll();
    new ResizeObserver(fit).observe(stage);
    fit();
    new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) { dirty = true; wake(); } }).observe(stage);
    document.addEventListener("visibilitychange", () => { dirty = true; wake(); });
    if (!reduceMotion && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      window.addEventListener("pointermove", (e) => {
        s.look(e.clientX / window.innerWidth - 0.5, e.clientY / window.innerHeight - 0.5); alive = true;
      }, { passive: true });
    }
    show.classList.add("is-ready");
  }).catch(fallback);
})();
