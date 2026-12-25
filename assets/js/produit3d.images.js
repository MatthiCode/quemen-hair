/* ============================================================
   QUEMEN'HAIR — produit en images, quand la 3D n'est pas possible
   Même interface que createProduit3D. Les images viennent de la scène 3D :
   assets/img/<produit>/{large,haut}-NNN.webp, une tous les PAS de q.
   ============================================================ */
window.createProduitImages = async function createProduitImages(canvas, options) {
  "use strict";

  const { PAS, N, SETS, NAMES } = window.QH_IMAGES;
  const { slug, onload } = options;
  const ctx = canvas.getContext("2d");
  const clamp = (v) => Math.min(1, Math.max(0, v));
  let W = 1, H = 1, set = null, name = "", s = 1, ox = 0, oy = 0, ratio = 1;
  const packs = {};

  // d'abord une image sur seize, puis on affine : l'ouverture est visible tout de suite
  function load(key) {
    if (packs[key]) return packs[key];
    const imgs = new Array(N), order = [];
    for (let step = 16; step >= 1; step /= 2) for (let i = 0; i < N; i += step) if (!order.includes(i)) order.push(i);
    let first, fail, busy = 0, bad = 0;
    const ready = new Promise((ok, ko) => { first = ok; fail = ko; });
    const next = () => {
      while (busy < 6 && order.length) {
        const i = order.shift(), im = new Image();
        busy++;
        im.onload = () => { busy--; imgs[i] = im; first(); onload(); next(); };
        im.onerror = () => { busy--; if (++bad > 5) { order.length = 0; fail(new Error("images introuvables")); } next(); };
        im.src = `assets/img/${slug}/${key}-${String(i).padStart(3, "0")}.webp`;
      }
    };
    next();
    return (packs[key] = { imgs, ready });
  }

  function place(q) {
    const { w, h } = set;
    s = Math.min(W / w, H / h);
    if (name === "large") {
      const k = H < 560 ? clamp((q - 11.4) / 0.8) * (1 - clamp((q - 12.72) / 0.28)) : 0;   // téléphone couché : la vue éclatée se range à côté du texte
      s *= 1 - 0.14 * k; ox = (W - w * s) * (1 - k); oy = (H - h * s) * (1 - k * 0.6); return;
    }
    // en hauteur : calé en bas à l'ouverture, puis juste au-dessus du texte
    ox = (W - w * s) / 2; oy = (H - h * s) * (1 - 0.41 * clamp(q - 1));
  }
  function resize(w, h) {
    W = w; H = h; ratio = Math.min(window.devicePixelRatio || 1, 2, Math.max(1, 1600 / w));   // pas plus fin que les images
    canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
    name = w / h < 0.95 ? "haut" : "large"; set = SETS[name];
    load(name);
  }
  const at = (q) => Math.min(N - 1, Math.max(0, Math.round(q / PAS)));

  function render(q) {
    place(q);
    const { imgs } = load(name), i = at(q);
    let im = imgs[i];
    for (let d = 1; !im && d < N; d++) im = imgs[i - d] || imgs[i + d];
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (im) ctx.drawImage(im, ox * ratio, oy * ratio, set.w * s * ratio, set.h * s * ratio);
    if (im && ox > 1) {                                  // écran plus large que l'image : bords fondus
      const g = ctx.createLinearGradient(ox * ratio, 0, (W - (name === "haut" ? ox : 0)) * ratio, 0);
      g.addColorStop(0, "transparent"); g.addColorStop(0.07, "#000");
      g.addColorStop(name === "haut" ? 0.93 : 1, "#000"); if (name === "haut") g.addColorStop(1, "transparent");
      ctx.globalCompositeOperation = "destination-in"; ctx.fillStyle = g;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.globalCompositeOperation = "source-over";
    }
    return false;
  }

  // étiquettes : positions relevées sur la scène, [numéro, opacité, x, y, dx, dy]
  function labels(q) {
    const out = NAMES.map(() => ({ o: 0 }));
    for (const [n, o, x, y, dx, dy] of set.tags[at(q)] || []) {
      const px = ox + x * s, py = oy + y * s, k = Math.min(1, Math.max(0.6, s));
      out[n] = { o: s < 0.6 ? 0 : o, x: px, y: py, x2: px + dx * k, y2: py + dy * k, vx: dx, vy: dy };
    }
    return out;
  }
  function cut(q) {
    if (name !== "haut") return null;
    place(q);
    return (oy + set.cut[at(q)] * set.h * s) / H;
  }

  resize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight);
  await load(name).ready;
  return { render, resize, labels, cut, names: NAMES, look() {}, lift() {}, quality() {}, dispose() {} };
};
