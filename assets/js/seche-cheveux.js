/* ============================================================
   QUEMEN'HAIR — page du sèche-cheveux : le défilement pilote la 3D
   ============================================================ */
(() => {
  "use strict";

  const $ = (s, c = document) => c.querySelector(s);
  const show = $(".dryer");
  if (!show) return;

  const stage = $(".dryer__stage", show);
  let canvas = $(".dryer__canvas", show);
  const poster = $(".dryer__poster", show), intro = $(".page-hero__intro", show);
  const chapters = [...show.querySelectorAll(".dryer__chapter")];
  const inners = chapters.map((c) => $(".dryer__inner", c));
  const modes = [...show.querySelectorAll(".dryer__modes li")];
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const NIGHT = chapters.findIndex((c) => c.classList.contains("dryer__chapter--night"));

  // couleur de fond de chaque chapitre
  const TINTS = [[251, 228, 253], [255, 255, 255], [255, 255, 255], [251, 228, 253], [10, 10, 10], [255, 255, 255], [251, 228, 253]];
  // ?rendu=3d ou ?rendu=images impose un mode, pour vérifier la page
  const forced = new URLSearchParams(location.search).get("rendu");

  let scene = null, H = 1;

  // dernier recours, si même les images ne se chargent pas : photo et textes
  const fallback = (err) => {
    console.error(err);
    scene = null;
    show.classList.remove("is-live", "is-ready");
    show.classList.add("is-static");
    inners.forEach((el) => { el.style.opacity = el.style.visibility = el.style.transform = ""; });
    window.ScrollTrigger && window.ScrollTrigger.refresh();
  };

  // la 3D demande une vraie carte graphique ; sinon on défile dans des images de la même scène
  const can3D = () => {
    if (forced) return forced === "3d";
    if (!("DecompressionStream" in window)) return false;
    const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
    if (!gl) return false;
    const free = gl.getExtension("WEBGL_lose_context");
    if (free) free.loseContext();
    return true;
  };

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
  const isTall = () => stage.clientWidth / H < 0.95;
  function texts() {
    const tall = isTall();
    inners.forEach((el, i) => {
      const r = chapters[i].getBoundingClientRect(), off = r.top > 0 ? r.top : Math.min(0, r.bottom - H);
      const o = Math.max(0, 1 - (Math.abs(off) / H) * (tall ? 3.6 : 2.6));
      // en hauteur, le texte s'efface sur place : il ne passe pas sur l'appareil
      el.style.transform = tall && o > 0 && off ? `translateY(${(-off * 0.85).toFixed(1)}px)` : "";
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
    if (!scene || !near || document.hidden) return;
    const ms = now - last, dt = Math.min(0.05, ms / 1000 || 0.016); last = now;
    const goal = readScroll();
    texts();
    const gap = goal - q;
    q = reduceMotion || Math.abs(gap) < 0.0004 || Math.abs(gap) > 3 ? goal : q + gap * (1 - Math.exp(-dt * 12));
    if (dirty || gap !== 0) { tint(q); mode(q); fade(q); }
    if (dirty || gap !== 0 || alive) {
      dirty = false;
      alive = scene.render(q, dt);
      drawLabels(q);
      if (watch) watch(ms);
    }
    raf = requestAnimationFrame(frame);
  }
  let alive = false;

  /* Fluidité : si l'appareil ne suit pas, l'image s'allège par paliers.
     Si alléger ne change rien (économie d'énergie à 30 images/s), on revient à la pleine finesse.
     Si c'est encore trop lent, les images prennent le relais. */
  const STEPS = [1, 0.75, 0.5];
  let watch = null;
  function watcher() {
    let step = 0, before = 0, times = [], skip = 12;
    return (ms) => {
      if (skip > 0) { skip--; return; }
      if (ms < 400) times.push(ms);                    // au-delà : onglet mis en pause
      if (times.length < 20) return;
      const mid = times.sort((a, b) => a - b)[10];
      times = [];
      if (mid < 28) return;
      const stuck = before && mid > before * 0.85;
      if (mid > 90 || (mid > 60 && (stuck || step === STEPS.length - 1))) { watch = null; if (!forced) images(); return; }
      if (stuck) { scene.quality(1); watch = null; return; }
      if (step === STEPS.length - 1) { watch = null; return; }
      before = mid; skip = 6;
      scene.quality(STEPS[++step]);
    };
  }

  const wake = () => { if (scene && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };

  function fit() {
    H = stage.clientHeight;
    // en hauteur, l'appareil commence sous le texte d'ouverture (même calcul que dans la scène)
    const W = stage.clientWidth, tall = isTall(), lift = tall ? Math.max(0, (intro.offsetTop + intro.offsetHeight) / H - 0.27) : 0;
    const top = 0.3 + lift, end = 0.94 + lift * 0.45;
    poster.style.width = tall ? `${340 * Math.min(W / 215, ((end - top) * H) / 285)}px` : "";
    poster.style.top = tall ? `${(top + end) * 50}%` : "";
    if (scene) scene.lift(lift);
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

  const NS = "http://www.w3.org/2000/svg";
  function start(s) {
    scene = s;
    tags.textContent = svg.textContent = "";
    marks = s.names.map((name) => {
      const tag = document.createElement("span"), line = document.createElementNS(NS, "line"), dot = document.createElementNS(NS, "circle");
      tag.className = "dryer__tag"; tag.textContent = name; tag.style.opacity = 0; line.style.opacity = dot.style.opacity = 0;
      dot.setAttribute("r", 3);
      tags.append(tag); svg.append(line, dot);
      return { tag, line, dot };
    });
    q = readScroll();
    fit();
    show.classList.add("is-ready");
  }

  const V = "?v=2";
  let onImages = false;
  function images() {
    if (onImages) return;
    onImages = true; watch = null;
    // un canvas déjà utilisé en 3D ne peut pas repasser en 2D ; l'ancien reste affiché jusqu'à l'arrivée des images
    const fresh = canvas.cloneNode(false); fresh.removeAttribute("style");
    script(`assets/js/seche-cheveux.images.js${V}`)
      .then(() => window.createDryerImages(fresh, { onload: () => { dirty = true; wake(); } }))
      .then((s) => {
        if (scene) scene.dispose();
        canvas.replaceWith(fresh); canvas = fresh;
        start(s);
      }).catch(fallback);
  }

  async function threeD() {
    await Promise.all([script("vendor/three.custom.min.js"), script(`assets/js/seche-cheveux.data.js${V}`), script(`assets/js/seche-cheveux3d.js${V}`)]);
    const s = await window.createDryer3D(canvas, { reduceMotion });
    canvas.addEventListener("webglcontextlost", () => images(), { once: true });
    // toutes les pièces passent une fois au dessin avant d'apparaître : pas d'à-coup au premier défilement
    s.resize(64, 64);
    for (const at of [2.3, 4.55, 5, 6.6, 8.6, 12.5]) { s.render(at, 0); await new Promise((ok) => setTimeout(ok)); }
    if (onImages) return;
    start(s);
    if (forced !== "3d") watch = watcher();
    if (!reduceMotion && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      window.addEventListener("pointermove", (e) => {
        s.look(e.clientX / window.innerWidth - 0.5, e.clientY / window.innerHeight - 0.5); alive = true;
      }, { passive: true });
    }
  }

  new ResizeObserver(fit).observe(stage);
  new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) { dirty = true; wake(); } }).observe(stage);
  document.addEventListener("visibilitychange", () => { dirty = true; wake(); });

  if (can3D()) threeD().catch((err) => { console.warn(err); images(); });
  else images();
})();
