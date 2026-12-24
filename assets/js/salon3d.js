/* ============================================================
   QUEMEN'HAIR — scène 3D du salon (three.js)
   Chargé à la demande par visite.js. Aucune image externe : les textures
   sont dessinées en canvas, la visite marche donc aussi en ouvrant
   directement le fichier HTML.
   Repère : mètres, x vers la droite, y vers le haut, l'entrée en z = +5.
   ============================================================ */
window.createSalon3D = function createSalon3D(canvas, options) {
  "use strict";

  const T = window.THREE;
  const { equipe, reduceMotion, onSelect, onWalk, onLabels } = options;
  const LOGO = "M14.928 -5.11555e-06C19.824 -4.68753e-06 23.536 1.376 26.064 4.128C28.56 6.88 29.808 11.056 29.808 16.656C29.808 22.192 28.576 26.352 26.112 29.136C23.616 31.952 19.888 33.36 14.928 33.36C10.032 33.36 6.32001 31.984 3.79201 29.232C1.26401 26.48 -9.39402e-07 22.288 -4.47037e-07 16.656C3.41379e-08 11.152 1.24801 6.992 3.74401 4.176C6.20801 1.392 9.93601 -5.55196e-06 14.928 -5.11555e-06ZM14.928 4.128C12.752 4.192 10.976 4.64 9.60001 5.472C8.19201 6.304 7.15201 7.616 6.48001 9.408C5.80801 11.232 5.47201 13.664 5.47201 16.704C5.47201 19.616 5.82401 21.952 6.52801 23.712C7.20001 25.504 8.24001 26.816 9.64801 27.648C11.024 28.48 12.784 28.896 14.928 28.896C17.04 28.896 18.8 28.48 20.208 27.648C21.616 26.816 22.672 25.504 23.376 23.712C24.048 21.92 24.384 19.568 24.384 16.656C24.384 13.648 24.048 11.216 23.376 9.36C22.672 7.536 21.616 6.208 20.208 5.376C18.8 4.544 17.04 4.128 14.928 4.128ZM11.432 5.448C10.952 5.448 10.504 5.51199 10.088 5.63999C9.67201 5.73599 9.12801 5.992 8.45601 6.408L8.45601 2.616C9.09601 2.264 9.752 2.02399 10.424 1.89599C11.064 1.76799 11.672 1.704 12.248 1.704C13.048 1.704 13.816 1.832 14.552 2.088C15.256 2.312 15.944 2.664 16.616 3.144C17.256 3.592 17.832 4.2 18.344 4.968C18.856 5.704 19.288 6.584 19.64 7.608C20.024 8.696 20.472 9.688 20.984 10.584C21.464 11.512 22.056 12.248 22.76 12.792C23.432 13.368 24.264 13.656 25.256 13.656C26.376 13.656 27.368 13.4 28.232 12.888C29.096 12.376 28.9225 13.688 29.5945 12.888L29.5945 16.968C29.0505 17.576 29.208 16.2 28.184 16.776C27.128 17.352 25.88 17.64 24.44 17.64C23.032 17.64 21.768 17.304 20.648 16.632C19.496 15.992 18.504 15.096 17.672 13.944C16.808 12.792 16.104 11.416 15.56 9.816C14.952 8.376 14.328 7.288 13.688 6.552C13.016 5.816 12.264 5.448 11.432 5.448Z";

  const W = 8, D = 10.5, H = 3.1;          // dimensions de la pièce
  const X0 = -4, X1 = 4, Z0 = -5.5, Z1 = 5;
  const EYE = 1.58;
  const CHAIR_Z = [1.75, -0.55, -2.85];    // fauteuils et miroirs

  /* ---------------------------------------------------------- Outils */
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const range = (a, b) => a + rnd() * (b - a);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const v3 = (x, y, z) => new T.Vector3(x, y, z);

  const paint = (w, h, draw) => {
    const c = document.createElement("canvas");
    c.width = Math.round(w); c.height = Math.round(h);
    draw(c.getContext("2d"), c.width, c.height);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  const mat = (color, roughness = 0.75, extra = {}) => new T.MeshStandardMaterial({ color, roughness, ...extra });
  const mesh = (geo, material, x = 0, y = 0, z = 0) => {
    const m = new T.Mesh(geo, material);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    return m;
  };
  const rbox = (w, h, d, r, material, x, y, z) => mesh(new T.RoundedBoxGeometry(w, h, d, 4, r), material, x, y, z);
  const lathe = (pts, material, seg = 32, a = 0, len = Math.PI * 2) =>
    mesh(new T.LatheGeometry(pts.map(([x, y]) => new T.Vector2(x, y)), seg, a, len), material);

  /* Tube à rayon variable, bouts arrondis : membres, mèches, tiges */
  function limb(points, radii, material, seg = 20, radial = 12) {
    const curve = new T.CatmullRomCurve3(points.map((p) => v3(...p)));
    const geo = new T.TubeGeometry(curve, seg, 1, radial, false);
    const pos = geo.attributes.position;
    const c = v3(), o = v3(), p = v3();
    for (let i = 0; i <= seg; i++) {
      const u = i / seg;
      const f = u * (radii.length - 1), k = Math.min(Math.floor(f), radii.length - 2);
      let r = radii[k] + (radii[k + 1] - radii[k]) * (f - k);
      const cap = Math.min(u, 1 - u) * seg;
      let at = u;                                  // les deux anneaux du bout forment l'arrondi
      if (cap < 0.5) r *= 0.05;
      else if (cap < 1.5) { r *= 0.86; at = u < 0.5 ? 0.25 / seg : 1 - 0.25 / seg; }
      curve.getPointAt(at, c);
      curve.getPointAt(u, o);
      for (let j = 0; j <= radial; j++) {
        const n = i * (radial + 1) + j;
        p.fromBufferAttribute(pos, n).sub(o).multiplyScalar(r).add(c);
        pos.setXYZ(n, p.x, p.y, p.z);
      }
    }
    geo.computeVertexNormals();
    return mesh(geo, material);
  }

  /* ---------------------------------------------------------- Rendu */
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new T.Scene();
  scene.background = new T.Color("#f6e6da");
  const camera = new T.PerspectiveCamera(50, 1, 0.08, 40);
  camera.rotation.order = "YXZ";

  const M = {
    leather: mat("#dfcdb9", 0.55),
    cabinet: mat("#e2d2c4", 0.7),
    slat: mat("#dcc6b6", 0.75),
    white: mat("#fbf7f2", 0.25),
    chrome: mat("#e9e6e3", 0.16, { metalness: 1 }),
    black: mat("#1c1a1a", 0.45),
    frame: mat("#8c6f55", 0.35, { metalness: 0.7 }),
    pot: mat("#a89684", 0.8),
    trunk: mat("#947962", 0.9),
    leaf: mat("#5c7a45", 0.7, { side: T.DoubleSide }),
    leafDark: mat("#48663b", 0.7, { side: T.DoubleSide }),
    petal: mat("#fbf6ec", 0.85),
    pink: mat("#fcb1ff", 0.6),
    paper: mat("#f3ece4", 0.8),
    glow: new T.MeshBasicMaterial({ color: "#fff3e2", toneMapped: false }),
  };
  M.marble = mat("#ffffff", 0.22, {
    map: paint(1024, 256, (g, w, h) => {
      g.fillStyle = "#f8f3ee"; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 46; i++) {
        g.strokeStyle = `rgba(160,140,125,${range(0.08, 0.35)})`;
        g.lineWidth = range(0.5, 2.4);
        let x = range(0, w), y = range(0, h);
        g.beginPath(); g.moveTo(x, y);
        for (let k = 0; k < 7; k++) { x += range(-15, 60); y += range(-32, 32); g.lineTo(x, y); }
        g.stroke();
      }
    }),
  });
  const boucleTex = paint(256, 256, (g, w, h) => {
    g.fillStyle = "#ece4da"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1500; i++) {
      g.strokeStyle = rnd() > 0.5 ? "rgba(255,252,246,.8)" : "rgba(214,203,190,.5)";
      g.lineWidth = 2.5;
      g.beginPath(); g.arc(range(0, w), range(0, h), range(2, 6), range(0, 6), range(6, 10)); g.stroke();
    }
  });
  boucleTex.wrapS = boucleTex.wrapT = T.RepeatWrapping;
  boucleTex.repeat.set(7, 4);
  M.boucle = mat("#fffaf2", 1, { map: boucleTex, bumpMap: boucleTex, bumpScale: 2.5 });

  const fixed = new T.Group();   // tout le mobilier, fusionné par matière ensuite
  scene.add(fixed);

  /* ---------------------------------------------------------- Murs (lumière peinte) */
  const PX = 150;
  const wall = (w, h, draw) => new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({ toneMapped: false, map: paint(w * PX, h * PX, (g, cw, ch) => { g.scale(cw / w, ch / h); draw(g); }) })
  );
  const base = (g, w, h, top = 0.95) => {
    let gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, "#f5e2d3"); gr.addColorStop(0.6, "#ecd5c4"); gr.addColorStop(1, "#dcc2af");
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    gr = g.createLinearGradient(0, 0, 0, 0.9);            // gorge lumineuse au plafond
    gr.addColorStop(0, `rgba(255,248,236,${top})`); gr.addColorStop(0.35, "rgba(255,240,222,.5)"); gr.addColorStop(1, "rgba(255,236,215,0)");
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (const [x, dir] of [[0, 1], [w, -1]]) {           // angles un peu plus sombres
      gr = g.createLinearGradient(x, 0, x + dir * 0.9, 0);
      gr.addColorStop(0, "rgba(150,105,80,.2)"); gr.addColorStop(1, "rgba(150,105,80,0)");
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }
  };
  const skirting = (g, w, h) => { g.fillStyle = "#e9d8ca"; g.fillRect(0, h - 0.1, w, 0.1); g.fillStyle = "rgba(120,85,65,.25)"; g.fillRect(0, h - 0.105, w, 0.008); };

  /* Fond : enseigne */
  const back = wall(W, H, (g) => {
    base(g, W, H); skirting(g, W, H);
    const gr = g.createLinearGradient(0, H - 1.42, 0, H - 0.98);  // bandeau lumineux sous l'étagère
    gr.addColorStop(0, "#fffaf0"); gr.addColorStop(1, "#f6e0cc");
    g.fillStyle = gr; g.fillRect(0.35, H - 1.42, 5, 0.6);
  });
  back.position.set(0, H / 2, Z0);
  scene.add(back);

  const sign = new T.Mesh(
    new T.PlaneGeometry(3.6, 0.9),
    new T.MeshBasicMaterial({
      transparent: true,
      map: paint(1536, 384, (g, w) => {
        g.fillStyle = "#171313"; g.textAlign = "center";
        g.font = '500 205px "Maven Pro", sans-serif'; g.fillText("QUEMEN’HAIR", w / 2, 215, w - 20);
        g.font = '500 74px "Maven Pro", sans-serif'; g.fillText("À en tomber par terre", w / 2, 335);
      }),
    })
  );
  sign.position.set(-1.15, 2.05, Z0 + 0.015);
  scene.add(sign);

  /* Droite : miroirs en arche rétroéclairés + niche */
  const MIRROR = { w: 0.6, y: 0.98, h: 1.05 };   // demi-largeur, bas, hauteur droite
  const NICHE_Z = -4.55;
  const archPath = (g, cx, bottom, straight, r) => {
    g.beginPath(); g.moveTo(cx - r, bottom); g.lineTo(cx - r, bottom - straight);
    g.arc(cx, bottom - straight, r, Math.PI, 0); g.lineTo(cx + r, bottom); g.closePath();
  };
  const right = wall(D, H, (g) => {
    base(g, D, H); skirting(g, D, H);
    const halo = (cx, y, hh, r, blur) => {
      g.save(); g.shadowColor = "rgba(255,246,228,1)"; g.fillStyle = "#fffaf0";
      for (const b of blur) { g.shadowBlur = b * PX; archPath(g, cx, H - y, hh, r); g.fill(); }
      g.restore();
    };
    // vu de l'intérieur, la gauche du mur est au fond (z négatif)
    CHAIR_Z.forEach((z) => halo(z - Z0, MIRROR.y, MIRROR.h, MIRROR.w + 0.015, [0.75, 0.45, 0.2]));
    halo(NICHE_Z - Z0, 0.75, 1.35, 0.42, [0.35, 0.15]);
    const gr = g.createLinearGradient(0, H - 2.5, 0, H - 0.75);
    gr.addColorStop(0, "#fff6e8"); gr.addColorStop(1, "#efd6bf");
    g.fillStyle = gr; archPath(g, NICHE_Z - Z0, H - 0.75, 1.35, 0.42); g.fill();
  });
  right.rotation.y = -Math.PI / 2;
  right.position.set(X1, H / 2, (Z0 + Z1) / 2);
  scene.add(right);

  /* Gauche : symbole du salon */
  const left = wall(D, H, (g) => {
    base(g, D, H); skirting(g, D, H);
    g.save(); g.translate(5.1, 0.72); g.scale(1.25 / 34, 1.25 / 34);
    g.shadowColor = "rgba(255,250,240,.95)"; g.shadowBlur = 30;
    g.fillStyle = "#f3a3f7"; g.fill(new Path2D(LOGO)); g.restore();
  });
  left.rotation.y = Math.PI / 2;
  left.position.set(X0, H / 2, (Z0 + Z1) / 2);
  scene.add(left);

  /* Entrée : vitrine et porte */
  const front = wall(W, H, (g) => {
    base(g, W, H, 0.6); skirting(g, W, H);
    const pane = (x, y, w, h) => {
      const gr = g.createLinearGradient(0, y, 0, y + h);
      gr.addColorStop(0, "#fdfbf8"); gr.addColorStop(0.55, "#f7f0ea"); gr.addColorStop(0.75, "#e6dcd2"); gr.addColorStop(1, "#d8cbbf");
      g.fillStyle = gr; g.fillRect(x, y, w, h);
      g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
      g.filter = "blur(14px)";
      for (let i = 0; i < 9; i++) {
        g.fillStyle = i % 3 ? "rgba(176,192,160,.45)" : "rgba(214,190,176,.55)";
        const s = range(0.25, 0.6); g.beginPath(); g.ellipse(x + range(0, w), y + h * range(0.5, 0.72), s, s * 0.9, 0, 0, 7); g.fill();
      }
      g.filter = "none"; g.fillStyle = "rgba(255,255,255,.28)";
      g.beginPath(); g.moveTo(x + w * 0.15, y); g.lineTo(x + w * 0.42, y); g.lineTo(x + w * 0.12, y + h); g.lineTo(x - w * 0.15, y + h); g.fill();
      g.restore();
    };
    pane(0.5, 0.35, 2.7, 2.3); pane(3.5, 0.35, 1.2, 2.7); pane(5, 0.35, 2.5, 2.3);
  });
  front.rotation.y = Math.PI;
  front.position.set(0, H / 2, Z1);
  scene.add(front);
  const bar = (w, h, x, y) => fixed.add(rbox(w, h, 0.07, 0.01, M.frame, x, y, Z1 - 0.03));
  // la texture est vue en miroir depuis l'intérieur : x = 4 - u
  [[0.5, 2.7, 2.3], [3.5, 1.2, 2.72], [5, 2.5, 2.3]].forEach(([u, w, h]) => {
    const cx = 4 - u - w / 2, top = H - 0.35, cy = top - h / 2;
    bar(w + 0.06, 0.06, cx, top); bar(w + 0.06, 0.06, cx, top - h);
    bar(0.06, h, cx - w / 2, cy); bar(0.06, h, cx + w / 2, cy);
  });
  fixed.add(rbox(0.03, 0.7, 0.03, 0.012, M.chrome, 0.38, 1.1, Z1 - 0.12));

  /* Sol et plafond */
  const floorTex = paint(1024, 1344, (g, w, h) => {
    g.fillStyle = "#dad0c8"; g.fillRect(0, 0, w, h);
    const nx = 7, nz = 9, tw = w / nx, th = h / nz;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      g.fillStyle = `rgba(${rnd() > 0.5 ? "255,244,232" : "176,146,122"},${range(0.02, 0.12)})`;
      g.fillRect(i * tw, j * th, tw, th);
    }
    for (let i = 0; i < 260; i++) {
      const r = range(20, 90), x = range(0, w), y = range(0, h);
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      const c = rnd() > 0.5 ? "255,246,236" : "170,140,118";
      gr.addColorStop(0, `rgba(${c},.10)`); gr.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    g.strokeStyle = "rgba(140,112,92,.35)"; g.lineWidth = 1.5;
    for (let i = 1; i < nx; i++) { g.beginPath(); g.moveTo(i * tw, 0); g.lineTo(i * tw, h); g.stroke(); }
    for (let j = 1; j < nz; j++) { g.beginPath(); g.moveTo(0, j * th); g.lineTo(w, j * th); g.stroke(); }
  });
  const floor = mesh(new T.PlaneGeometry(W, D), mat("#ffffff", 0.42, { map: floorTex }), 0, 0, (Z0 + Z1) / 2);
  floor.rotation.x = -Math.PI / 2;
  floor.castShadow = false;
  scene.add(floor);

  const ceiling = wall(W, D, (g) => {
    g.fillStyle = "#f3e0d2"; g.fillRect(0, 0, W, D);
    for (const [x0, y0, x1, y1] of [[0, 0, 1.3, 0], [W, 0, W - 1.3, 0], [0, 0, 0, 1.3], [0, D, 0, D - 1.3]]) {
      const gr = g.createLinearGradient(x0, y0, x1, y1);
      gr.addColorStop(0, "rgba(255,250,240,.95)"); gr.addColorStop(1, "rgba(255,246,232,0)");
      g.fillStyle = gr; g.fillRect(0, 0, W, D);
    }
    for (const x of [1.6, 4, 6.4]) for (const y of [1.6, 4, 6.4, 8.8]) {
      const gr = g.createRadialGradient(x, y, 0.05, x, y, 0.34);
      gr.addColorStop(0, "rgba(255,255,250,.9)"); gr.addColorStop(1, "rgba(255,250,240,0)");
      g.fillStyle = gr; g.fillRect(x - 0.4, y - 0.4, 0.8, 0.8);
      g.fillStyle = "#ffffff"; g.beginPath(); g.arc(x, y, 0.055, 0, 7); g.fill();
    }
  });
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, H, (Z0 + Z1) / 2);
  scene.add(ceiling);

  /* Ombres de contact */
  const blobMat = new T.MeshBasicMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
    map: paint(128, 128, (g) => {
      const gr = g.createRadialGradient(64, 64, 6, 64, 64, 64);
      gr.addColorStop(0, "rgba(84,54,38,.55)"); gr.addColorStop(0.55, "rgba(84,54,38,.24)"); gr.addColorStop(1, "rgba(84,54,38,0)");
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    }),
  });
  const blob = (x, z, w, d = w) => {
    const m = mesh(new T.PlaneGeometry(w, d), blobMat, x, 0.006, z);
    m.rotation.x = -Math.PI / 2; m.castShadow = m.receiveShadow = false;
    fixed.add(m);
  };

  /* ---------------------------------------------------------- Végétation */
  const leafGeo = new T.CircleGeometry(1, 8);
  leafGeo.scale(0.42, 1, 1); leafGeo.translate(0, 1, 0);
  const leaves = { leaf: [], leafDark: [] };
  const dummy = new T.Object3D();
  const addLeaf = (x, y, z, s) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(range(-1.3, 1.3), range(0, 6.28), range(-1.1, 1.1));
    dummy.scale.setScalar(s * range(0.7, 1.2));
    dummy.updateMatrix();
    leaves[rnd() > 0.45 ? "leaf" : "leafDark"].push(dummy.matrix.clone());
  };
  const pot = (x, y, z, r, h, m = M.pot) => {
    const p = lathe([[0, 0], [r * 0.72, 0], [r * 0.95, h * 0.35], [r, h * 0.8], [r * 0.92, h], [r * 0.8, h], [r * 0.75, h * 0.85], [0, h * 0.85]], m, 24);
    p.position.set(x, y, z); fixed.add(p);
  };
  function bush(x, y, z, r, n, s = 0.035) {
    for (let i = 0; i < n; i++) {
      const a = range(0, 6.28), k = Math.sqrt(rnd()) * r;
      addLeaf(x + Math.cos(a) * k, y + rnd() * r * 1.5, z + Math.sin(a) * k, s);
    }
  }
  function trailing(x, y, z, n) {
    for (let i = 0; i < n; i++) {
      const a = range(0, 6.28), l = range(0.15, 0.55);
      for (let k = 0; k < l * 26; k++) addLeaf(x + Math.cos(a) * 0.13 + range(-0.015, 0.015), y - k / 26, z + Math.abs(Math.sin(a)) * 0.1 + 0.04, 0.022);
    }
  }
  function tree(x, z, h) {
    blob(x, z, 1.1);
    pot(x, 0, z, 0.24, 0.42, M.paper);
    fixed.add(limb([[x, 0.3, z], [x + 0.03, h * 0.35, z], [x - 0.02, h * 0.62, z + 0.02]], [0.032, 0.026, 0.02], M.trunk));
    for (let i = 0; i < 15; i++) {
      const a = i * 2.4, r = range(0.25, 0.55), y0 = h * range(0.36, 0.62), y1 = y0 + range(0.35, h * 0.38);
      const ex = x + Math.cos(a) * r, ez = z + Math.sin(a) * r;
      fixed.add(limb([[x, y0, z], [(x * 1.2 + ex * 0.8) / 2, (y0 + y1) / 2 - 0.03, (z * 1.2 + ez * 0.8) / 2], [ex, y1, ez]], [0.012, 0.008, 0.005], M.trunk, 8, 5));
      for (let k = 0; k < 34; k++) {
        const t = range(0.3, 1.08);
        addLeaf(x + (ex - x) * t + range(-0.09, 0.09), y0 + (y1 - y0) * t + range(-0.09, 0.09), z + (ez - z) * t + range(-0.09, 0.09), 0.042);
      }
    }
  }
  function flowers(x, y, z, r, n) {
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, k = Math.sqrt(i / n) * r;
      const s = mesh(new T.SphereGeometry(r * 0.46, 12, 10), M.petal, x + Math.cos(a) * k, y + (1 - k / r) * r * 0.6, z + Math.sin(a) * k);
      fixed.add(s);
    }
    bush(x, y - r * 0.7, z, r * 0.9, 16, 0.04);
  }

  /* ---------------------------------------------------------- Flacons */
  const bottleM = [M.black, M.white, M.black, M.white, M.pink, mat("#b99a7d", 0.5)];
  function bottle(x, y, z, k = Math.floor(rnd() * 6), s = 1) {
    const h = range(0.13, 0.18) * s, r = 0.026 * s;
    const b = lathe([[0, 0], [r, 0], [r, h * 0.78], [r * 0.4, h * 0.88], [r * 0.4, h]], bottleM[k], 14);
    b.position.set(x, y, z);
    fixed.add(b, mesh(new T.CylinderGeometry(r * 0.5, r * 0.5, h * 0.16, 10), k === 1 ? M.black : bottleM[k], x, y + h * 1.05, z));
  }

  /* ---------------------------------------------------------- Mur du fond : bacs */
  fixed.add(rbox(5, 0.95, 0.42, 0.015, M.cabinet, -1.15, 0.475, Z0 + 0.21));
  fixed.add(rbox(5.04, 0.035, 0.46, 0.012, M.marble, -1.15, 0.965, Z0 + 0.23));
  fixed.add(rbox(5.04, 0.045, 0.28, 0.012, M.paper, -1.15, 1.44, Z0 + 0.14));
  fixed.add(rbox(4.9, 0.012, 0.03, 0.005, M.glow, -1.15, 1.412, Z0 + 0.05));
  [-2.95, -1.15, 0.65].forEach((x) => {
    blob(x, -4.35, 1.5, 1.9);
    const z = -4.3;
    fixed.add(
      rbox(0.52, 0.3, 0.72, 0.05, M.leather, x, 0.26, z + 0.12),
      rbox(0.56, 0.14, 0.66, 0.06, M.leather, x, 0.45, z + 0.16),
      rbox(0.13, 0.42, 0.78, 0.055, M.leather, x - 0.33, 0.42, z + 0.05),
      rbox(0.13, 0.42, 0.78, 0.055, M.leather, x + 0.33, 0.42, z + 0.05),
      rbox(0.42, 0.62, 0.34, 0.03, M.cabinet, x, 0.31, z - 0.5)
    );
    const dos = rbox(0.56, 0.6, 0.15, 0.065, M.leather, x, 0.72, z - 0.24);
    dos.rotation.x = -0.32; fixed.add(dos);
    const bac = lathe([[0, 0], [0.14, 0.01], [0.25, 0.1], [0.3, 0.21], [0.285, 0.215], [0.23, 0.12], [0.12, 0.05], [0, 0.045]], M.white, 36);
    bac.scale.set(1, 1, 0.85); bac.position.set(x, 0.85, z - 0.52); fixed.add(bac);
    fixed.add(limb([[x, 0.93, z - 0.77], [x, 1.14, z - 0.76], [x, 1.16, z - 0.65], [x, 1.1, z - 0.6]], [0.014, 0.012, 0.012], M.chrome, 14, 8));
    for (const [dx, dz] of [[-0.3, 0.38], [0.3, 0.38]]) fixed.add(mesh(new T.CylinderGeometry(0.022, 0.022, 0.12, 10), M.black, x + dx, 0.06, z + dz));
  });
  for (let i = 0; i < 9; i++) bottle(-1.75 + i * 0.13, 0.983, Z0 + 0.2, i % 5 === 4 ? 4 : i % 3 ? 0 : 1, 1.25);
  pot(-3.2, 1.46, Z0 + 0.15, 0.1, 0.16); bush(-3.2, 1.6, Z0 + 0.15, 0.15, 60, 0.03); trailing(-3.2, 1.62, Z0 + 0.15, 9);
  const vase = lathe([[0, 0], [0.07, 0], [0.1, 0.12], [0.07, 0.26], [0.085, 0.32]], M.pot, 24);
  vase.position.set(1.0, 1.46, Z0 + 0.15); fixed.add(vase); flowers(1.0, 1.86, Z0 + 0.16, 0.17, 12);

  /* Claustra */
  for (let i = 0; i < 27; i++) fixed.add(mesh(new T.BoxGeometry(0.05, H, 0.07), M.slat, 1.55 + i * 0.092, H / 2, Z0 + 0.05));
  for (let i = 0; i < 24; i++) fixed.add(mesh(new T.BoxGeometry(0.07, H, 0.05), M.slat, X0 + 0.05, H / 2, Z0 + 0.2 + i * 0.092));

  /* ---------------------------------------------------------- Mur de droite : coiffage */
  const cLen = 7.1, cMid = -0.55;
  fixed.add(rbox(0.36, 0.7, cLen - 0.1, 0.01, M.cabinet, X1 - 0.18, 0.47, cMid));
  fixed.add(rbox(0.5, 0.07, cLen, 0.015, M.marble, X1 - 0.25, 0.86, cMid));
  fixed.add(rbox(0.5, 0.86, 0.07, 0.015, M.marble, X1 - 0.25, 0.43, cMid + cLen / 2 - 0.035));
  fixed.add(rbox(0.02, 0.015, cLen - 0.3, 0.005, M.glow, X1 - 0.34, 0.12, cMid));

  const mirrorShape = (z) => {
    const s = new T.Shape(), r = MIRROR.w, y = MIRROR.y - H / 2;
    // repère local du mur de droite : x local = z monde - centre
    const cx = z - (Z0 + Z1) / 2;
    s.moveTo(cx - r, y); s.lineTo(cx + r, y); s.lineTo(cx + r, y + MIRROR.h);
    s.absarc(cx, y + MIRROR.h, r, 0, Math.PI, false); s.lineTo(cx - r, y);
    return s;
  };
  // Les trois miroirs sont coplanaires : une seule passe de réflexion suffit.
  const small = Math.min(window.innerWidth, window.innerHeight) < 700;
  const mirror = new T.Reflector(new T.ShapeGeometry(CHAIR_Z.map(mirrorShape), 32), {
    textureWidth: small ? 768 : 1400, textureHeight: small ? 768 : 1024, multisample: small ? 0 : 4, color: 0xb9b7b4,
  });
  mirror.rotation.y = -Math.PI / 2;
  mirror.position.set(X1 - 0.03, H / 2, (Z0 + Z1) / 2);
  scene.add(mirror);
  CHAIR_Z.forEach((z) => {
    const pts = [[X1 - 0.03, MIRROR.y, z - MIRROR.w], [X1 - 0.03, MIRROR.y + MIRROR.h, z - MIRROR.w]];
    for (const s of [-1, 1]) fixed.add(mesh(new T.CylinderGeometry(0.011, 0.011, MIRROR.h, 8), M.frame, pts[0][0], MIRROR.y + MIRROR.h / 2, z + s * MIRROR.w));
    const arc = mesh(new T.TorusGeometry(MIRROR.w, 0.011, 8, 40, Math.PI), M.frame, X1 - 0.03, MIRROR.y + MIRROR.h, z);
    arc.rotation.y = Math.PI / 2; fixed.add(arc);
    fixed.add(rbox(0.02, 0.02, MIRROR.w * 2, 0.005, M.frame, X1 - 0.03, MIRROR.y, z));
  });

  /* Plan de travail : flacons, plantes, sèche-cheveux */
  const topY = 0.895;
  [2.65, 0.6, -1.7, -3.75].forEach((z, i) => {
    for (let k = 0; k < 4; k++) bottle(X1 - 0.2 - (k % 2) * 0.09, topY, z - 0.18 + k * 0.09, (i + k) % 5);
    if (i < 3) { pot(X1 - 0.22, topY, z + 0.32, 0.065, 0.1); i === 0 ? flowers(X1 - 0.22, topY + 0.16, z + 0.32, 0.09, 8) : bush(X1 - 0.22, topY + 0.09, z + 0.32, 0.1, 40, 0.026); }
  });
  CHAIR_Z.forEach((z) => {
    const dryer = new T.Group();
    const body = mesh(new T.CylinderGeometry(0.038, 0.03, 0.17, 18), M.black, 0, 0.04, 0); body.rotation.z = Math.PI / 2;
    const handle = rbox(0.035, 0.035, 0.13, 0.012, M.black, 0.03, 0.03, 0.08);
    const nose = mesh(new T.CylinderGeometry(0.024, 0.018, 0.05, 14), M.pink, -0.11, 0.04, 0); nose.rotation.z = Math.PI / 2;
    dryer.add(body, handle, nose); dryer.position.set(X1 - 0.33, topY, z - 0.32); dryer.rotation.y = 0.6; fixed.add(dryer);
    fixed.add(rbox(0.05, 0.012, 0.19, 0.005, M.pink, X1 - 0.36, topY + 0.006, z + 0.2));
  });

  /* Niche à produits */
  for (const y of [0.76, 1.2, 1.62, 2.02]) {
    const w = y > 2 ? 0.76 : 0.84;
    fixed.add(rbox(0.24, 0.03, w, 0.008, M.white, X1 - 0.12, y, NICHE_Z));
    fixed.add(rbox(0.02, 0.01, w - 0.08, 0.004, M.glow, X1 - 0.03, y - 0.02, NICHE_Z));
    if (y < 2) for (let i = 0; i < 9; i++) bottle(X1 - 0.12 + (i % 2) * 0.05, y + 0.015, NICHE_Z - 0.33 + i * 0.082, i % 6, y > 1.5 ? 1.05 : 1.3);
  }
  pot(X1 - 0.12, 2.035, NICHE_Z, 0.08, 0.12); bush(X1 - 0.12, 2.13, NICHE_Z, 0.12, 45, 0.026); trailing(X1 - 0.16, 2.13, NICHE_Z + 0.1, 4);

  /* Fauteuils de coiffage, tournés vers les miroirs */
  CHAIR_Z.forEach((z, i) => {
    const c = new T.Group();
    c.add(lathe([[0, 0], [0.31, 0], [0.31, 0.018], [0.26, 0.035], [0.07, 0.055], [0.045, 0.09], [0.045, 0.3], [0.032, 0.3], [0.032, 0.48], [0, 0.48]], M.chrome, 40));
    c.add(rbox(0.54, 0.13, 0.54, 0.055, M.leather, 0, 0.53, 0));
    const dos = rbox(0.54, 0.56, 0.12, 0.055, M.leather, 0, 0.86, -0.28); dos.rotation.x = -0.14; c.add(dos);
    for (const s of [-1, 1]) c.add(rbox(0.085, 0.24, 0.5, 0.04, M.leather, s * 0.3, 0.65, -0.01));
    c.add(limb([[-0.17, 0.44, 0.18], [-0.17, 0.3, 0.38], [-0.17, 0.24, 0.46], [0.17, 0.24, 0.46], [0.17, 0.3, 0.38], [0.17, 0.44, 0.18]], [0.012, 0.012], M.chrome, 36, 8));
    c.position.set(2.72, 0, z); c.rotation.y = Math.PI / 2 + [0.25, 0.12, 0.2][i];
    fixed.add(c); blob(2.72, z, 1.15);
  });

  /* ---------------------------------------------------------- Coin détente */
  function armchair(x, z, ry) {
    const c = new T.Group();
    const seat = lathe([[0, 0.05], [0.37, 0.05], [0.41, 0.1], [0.41, 0.36], [0.37, 0.43], [0, 0.45]], M.boucle, 40);
    // dossier enveloppant : section arrondie balayée sur un arc
    const prof = [];
    for (let i = 0; i <= 20; i++) {
      const a = (i / 20) * Math.PI * 2 - Math.PI / 2, c0 = Math.cos(a), s0 = Math.sin(a);
      prof.push([0.47 + Math.sign(c0) * Math.abs(c0) ** 0.6 * 0.095, 0.41 + Math.sign(s0) * Math.abs(s0) ** 0.45 * 0.36]);
    }
    const A = 2.05;
    const dos = lathe(prof, M.boucle, 48, Math.PI - A, A * 2);
    c.add(seat, dos);
    for (const s of [-1, 1]) {
      const a = Math.PI + s * A, end = mesh(new T.SphereGeometry(1, 20, 16), M.boucle, Math.sin(a) * 0.47, 0.41, Math.cos(a) * 0.47);
      end.scale.set(0.094, 0.355, 0.094); c.add(end);
    }
    c.position.set(x, 0, z); c.rotation.y = ry; fixed.add(c); blob(x, z, 1.55);
  }
  armchair(-3.2, 3.55, Math.PI / 2 + 0.25);
  armchair(-3.15, 2.05, Math.PI / 2 - 0.3);
  const table = lathe([[0, 0], [0.46, 0], [0.47, 0.03], [0.47, 0.33], [0.5, 0.35], [0.5, 0.38], [0.48, 0.4], [0, 0.4]], M.marble, 56);
  table.position.set(-1.95, 0, 2.8); fixed.add(table); blob(-1.95, 2.8, 1.5);
  pot(-2.08, 0.4, 2.62, 0.09, 0.17); bush(-2.08, 0.55, 2.62, 0.19, 85, 0.036);
  const livre = rbox(0.32, 0.03, 0.23, 0.005, M.paper, -1.85, 0.415, 3.0); livre.rotation.y = 0.35;
  const livre2 = rbox(0.29, 0.025, 0.21, 0.005, M.pink, -1.86, 0.443, 3.0); livre2.rotation.y = 0.2; fixed.add(livre, livre2);
  fixed.add(mesh(new T.CylinderGeometry(0.04, 0.04, 0.09, 20), M.petal, -1.72, 0.445, 2.72));
  const flame = mesh(new T.SphereGeometry(0.012, 10, 10), M.glow, -1.72, 0.515, 2.72); flame.scale.y = 2; fixed.add(flame);
  tree(-3.45, 0.75, 2.75);
  tree(3.4, 4.15, 2.5);

  /* ---------------------------------------------------------- Fusion du mobilier */
  function mergeStatic(group) {
    group.updateMatrixWorld(true);
    const byMat = new Map();
    group.traverse((o) => {
      if (!o.isMesh) return;
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      g.applyMatrix4(o.matrixWorld);
      for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
      if (!byMat.has(o.material)) byMat.set(o.material, { list: [], cast: o.castShadow, receive: o.receiveShadow });
      byMat.get(o.material).list.push(g);
      o.geometry.dispose();
    });
    group.clear();
    byMat.forEach(({ list, cast, receive }, material) => {
      const m = new T.Mesh(T.mergeGeometries(list), material);
      m.castShadow = cast && material !== M.glow; m.receiveShadow = receive;
      group.add(m);
    });
  }
  mergeStatic(fixed);
  Object.entries(leaves).forEach(([k, list]) => {
    const im = new T.InstancedMesh(leafGeo, M[k], list.length);
    list.forEach((m, i) => im.setMatrixAt(i, m));
    im.castShadow = true; im.frustumCulled = false;
    scene.add(im);
  });

  /* ---------------------------------------------------------- Lumière */
  // La pièce elle-même sert d'environnement : lumière indirecte cohérente avec les murs.
  scene.add(new T.HemisphereLight("#fffaf5", "#e2d0c4", 1.05));
  const pmrem = new T.PMREMGenerator(renderer);
  mirror.visible = false;
  scene.environment = pmrem.fromScene(scene, 0.02, 0.1, 40, { position: v3(0, 1.7, 0) }).texture;
  scene.environmentIntensity = 0.85;
  mirror.visible = true;
  pmrem.dispose();

  const sun = new T.DirectionalLight("#fff0dc", 1.15);
  sun.position.set(-1.6, 8, 3.2); sun.target.position.set(0, 0, -0.4);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 6, bottom: -6, near: 1, far: 14 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.025; sun.shadow.radius = 5;
  scene.add(sun, sun.target);

  /* ---------------------------------------------------------- Coiffeurs */
  const LOOKS = {
    chignon: { skin: "#f0c3a2", hair: "#4a2c1f", top: "stripes", pants: "#7d9cc0", shoes: "#f5f1ec" },
    court: { skin: "#c98f68", hair: "#1f1715", top: "#f6f1ea", pants: "#2c2b30", shoes: "#f5f1ec" },
    long: { skin: "#f3cdb2", hair: "#b0623a", top: "#f7b4fa", pants: "#38363c", shoes: "#1d1b1c" },
  };
  const stripeTex = paint(8, 128, (g) => {
    g.fillStyle = "#f6eee2"; g.fillRect(0, 0, 8, 128);
    g.fillStyle = "#1d1a1a"; for (let i = 0; i < 5; i++) g.fillRect(0, 6 + i * 26, 8, 12);
  });

  function stylist(kind) {
    const L = LOOKS[kind] || LOOKS.court;
    const g = new T.Group();
    const skin = mat(L.skin, 0.62), hairM = mat("#ffffff", 0.5, { vertexColors: true });
    const top = L.top === "stripes" ? mat("#ffffff", 0.85, { map: stripeTex }) : mat(L.top, 0.85);
    const sleeve = L.top === "stripes" ? mat("#f8f4ee", 0.85) : top;
    const pants = mat(L.pants, 0.85), shoe = mat(L.shoes, 0.6), apron = mat("#232021", 0.8, { side: T.DoubleSide });

    // jambes et chaussures
    for (const s of [-1, 1]) {
      g.add(limb([[s * 0.085, 0.92, 0], [s * 0.1, 0.5, 0.012], [s * 0.105, 0.07, -0.01]], [0.098, 0.074, 0.056], pants, 22, 16));
      const f = mesh(new T.SphereGeometry(1, 20, 14), shoe, s * 0.112, 0.045, 0.045); f.scale.set(0.052, 0.05, 0.125); g.add(f);
    }
    // buste
    const bust = new T.Group(); g.add(bust);
    const P = [[0, 0.84], [0.13, 0.845], [0.162, 0.9], [0.16, 0.98], [0.142, 1.08], [0.15, 1.18], [0.168, 1.29], [0.166, 1.36], [0.13, 1.415], [0.07, 1.445], [0.045, 1.46]];
    const t = lathe(P, top, 40); t.scale.z = 0.7; bust.add(t);
    const layer = (pts, a) => { const m = lathe(pts, apron, 36, -a, a * 2); m.scale.z = 0.72; bust.add(m); };
    layer([[0.205, 0.56], [0.198, 0.72], [0.186, 0.88], [0.172, 0.98], [0.155, 1.08]], 1.75);
    layer([[0.153, 1.07], [0.16, 1.18], [0.176, 1.27], [0.176, 1.32]], 0.72);
    layer([[0.156, 1.055], [0.158, 1.1]], Math.PI);
    for (const s of [-1, 1]) bust.add(limb([[s * 0.108, 1.31, 0.098], [s * 0.095, 1.4, 0.078], [s * 0.06, 1.455, 0.0], [0, 1.455, -0.062]], [0.009, 0.009], apron, 16, 8));
    bust.add(rbox(0.13, 0.09, 0.012, 0.005, apron, 0, 0.83, 0.142));
    // peigne rose dans la poche
    const comb = rbox(0.022, 0.13, 0.008, 0.003, M.pink, 0.035, 0.89, 0.15); comb.rotation.z = -0.15; bust.add(comb);

    // bras : le droit est articulé (salut), le gauche tient les ciseaux
    const arm = (s) => {
      const a = new T.Group(); a.position.set(s * 0.162, 1.355, 0);
      a.add(limb([[-s * 0.02, 0.01, 0], [s * 0.035, -0.09, -0.005], [s * 0.055, -0.25, -0.01]], [0.054, 0.05, 0.042], sleeve, 16, 14));
      const fore = new T.Group(); fore.position.set(s * 0.055, -0.25, -0.01);
      fore.add(limb([[0, 0.02, 0], [0, -0.11, 0.008], [0, -0.225, 0.02]], [0.041, 0.036, 0.025], L.top === "stripes" ? sleeve : skin, 16, 14));
      const hand = mesh(new T.SphereGeometry(1, 18, 14), skin, 0, -0.262, 0.026); hand.scale.set(0.024, 0.046, 0.034); fore.add(hand);
      fore.add(limb([[0, -0.235, 0.045], [0, -0.262, 0.064], [0, -0.285, 0.066]], [0.012, 0.01], skin, 8, 8));
      for (let i = 0; i < 4; i++) fore.add(limb([[0, -0.285, 0.004 + i * 0.015], [0, -0.32, 0.004 + i * 0.016], [-s * 0.008, -0.342 + Math.abs(i - 1.5) * 0.006, 0.006 + i * 0.016]], [0.0105, 0.009], skin, 8, 8));
      a.add(fore); bust.add(a);
      return { a, fore };
    };
    const R = arm(-1), Lf = arm(1);
    Lf.a.rotation.set(-0.28, 0, 0.06); Lf.fore.rotation.set(-1.45, -0.45, 0);
    const ciseaux = new T.Group();
    for (const s of [-1, 1]) {
      const lame = rbox(0.008, 0.12, 0.004, 0.0015, M.chrome, s * 0.007, 0.07, 0); lame.rotation.z = -s * 0.14; ciseaux.add(lame);
      ciseaux.add(mesh(new T.TorusGeometry(0.017, 0.004, 8, 20), M.pink, s * 0.018, -0.012, 0));
    }
    ciseaux.position.set(-0.01, -0.33, 0.04); ciseaux.rotation.set(-1.7, 0, 0); Lf.fore.add(ciseaux);

    // tête
    bust.add(limb([[0, 1.42, -0.005], [0, 1.48, 0], [0, 1.55, 0.006]], [0.056, 0.047, 0.047], skin, 14, 16));
    const head = new T.Group(); head.position.set(0, 1.522, 0.004); bust.add(head);
    const HY = 0.105;
    const headR = (d, out) => {               // forme du crâne : ovale, menton plus fin
      const j = smooth(0.15, 1, -d.y);
      return out.set(d.x * 0.1 * (1 - j * 0.3), d.y * 0.133, d.z * 0.112 * (1 - j * 0.12) + j * 0.012);
    };
    const shell = (fn, m, tint) => {
      const geo = new T.SphereGeometry(1, 96, 72), p = geo.attributes.position, d = v3(), o = v3();
      const col = new Float32Array(p.count * 3), c = new T.Color();
      for (let i = 0; i < p.count; i++) {
        d.fromBufferAttribute(p, i).normalize(); headR(d, o);
        const k = fn ? fn(d) : 0;
        o.addScaledVector(d, k); p.setXYZ(i, o.x, o.y + HY, o.z);
        if (tint) { c.set(tint).multiplyScalar(1 + 0.16 * Math.sin(Math.atan2(d.x, d.z + 0.4) * 46 + d.y * 5)); c.toArray(col, i * 3); }
      }
      if (tint) geo.setAttribute("color", new T.BufferAttribute(col, 3));
      geo.computeVertexNormals();
      return mesh(geo, m);
    };
    head.add(shell(null, skin));
    // implantation : épaisseur positive = cheveux, négative = visage dégagé
    const hairline = (d, brow, side) => {
      const front = smooth(-0.05, 0.4, d.z);
      const line = brow * front + side * (1 - front);
      return smooth(line - 0.05, line + 0.1, d.y + Math.abs(d.x) * (kind === "long" ? -0.35 : -0.12) * front);
    };
    const thick = { chignon: 0.013, court: 0.012, long: 0.02 }[kind] || 0.014;
    head.add(shell((d) => {
      const h = hairline(d, 0.52, kind === "court" ? -0.3 : -0.55);
      let k = -0.012 + h * (0.012 + thick);
      if (kind === "court") k += h * smooth(0.35, 0.9, d.y) * (0.022 + 0.014 * smooth(-0.2, 0.7, d.z) + 0.004 * Math.sin(d.x * 22 + d.z * 9));
      if (kind === "court") k -= h * (1 - smooth(0.1, 0.5, d.y)) * 0.007;
      if (kind === "long") k += h * smooth(0.2, 0.9, d.y) * 0.008;
      return k;
    }, hairM, L.hair));

    const lockM = mat(L.hair, 0.5);
    if (kind === "chignon") {
      const bun = new T.Group(); bun.position.set(0, 0.255, -0.075);
      const b = mesh(new T.SphereGeometry(0.047, 28, 20), lockM); b.scale.y = 0.88; bun.add(b);
      for (let i = 0; i < 5; i++) { const r = mesh(new T.TorusGeometry(0.036, 0.0135, 10, 32), lockM); r.rotation.set(i * 1.25, i * 0.9, 0); bun.add(r); }
      head.add(bun);
      const band = mesh(new T.TorusGeometry(0.034, 0.008, 10, 28), M.pink, 0, 0.222, -0.062); band.rotation.x = Math.PI / 2 - 0.4; head.add(band);
      for (const s of [-1, 1]) head.add(limb([[s * 0.078, 0.175, 0.058], [s * 0.101, 0.125, 0.05], [s * 0.098, 0.06, 0.046], [s * 0.104, 0.025, 0.05]], [0.007, 0.006, 0.002], lockM, 16, 8));
    }
    if (kind === "long") {
      for (let i = 0; i < 19; i++) {
        const u = i / 18, a = Math.PI + (u - 0.5) * 3.9, x = Math.sin(a), z = Math.cos(a), w = i % 2 ? 0.012 : -0.01;
        const y0 = 0.17, l = 0.3 + 0.05 * Math.sin(i * 1.7);
        head.add(limb([
          [x * 0.088, y0, z * 0.1 - 0.004], [x * 0.112, y0 - l * 0.28, z * 0.115 - 0.004], [x * (0.118 + w), y0 - l * 0.52, z * 0.12 - 0.004],
          [x * (0.13 - w), y0 - l * 0.76, z * (0.125 + w) + 0.006], [x * (0.122 + w), y0 - l, z * 0.12 + 0.012],
        ], [0.02, 0.026, 0.026, 0.023, 0.006], lockM, 26, 10));
      }
    }
    if (kind === "court") {
      // barbe courte
      head.add(shell((d) => {
        const low = smooth(-0.22, -0.5, d.y - Math.abs(d.x) * 0.42), f = smooth(-0.25, 0.1, d.z);
        const mouth = Math.exp(-((d.x / 0.3) ** 2 + ((d.y + 0.42) / 0.1) ** 2) * 1.2) * smooth(0.5, 0.8, d.z);
        return -0.01 + 0.0145 * low * f - 0.012 * mouth;
      }, hairM, L.hair));
    }
    // visage
    const dark = mat("#2a1c18", 0.3), lip = mat(kind === "court" ? "#a8604c" : "#cf6f73", 0.5), brow = mat(L.hair, 0.8);
    for (const s of [-1, 1]) {
      const e = mesh(new T.SphereGeometry(1, 18, 14), dark, s * 0.038, HY + 0.012, 0.1035); e.scale.set(0.0085, 0.0115, 0.005); head.add(e);
      const gl = mesh(new T.SphereGeometry(0.0024, 8, 8), M.glow, s * 0.038 + 0.003, HY + 0.0165, 0.1085); gl.castShadow = false; head.add(gl);
      head.add(limb([[s * 0.022, HY + 0.037, 0.107], [s * 0.038, HY + 0.043, 0.104], [s * 0.054, HY + 0.037, 0.095]], [0.0032, 0.0038, 0.0018], brow, 12, 8));
      const ear = mesh(new T.SphereGeometry(1, 16, 12), skin, s * 0.1, HY - 0.002, -0.004); ear.scale.set(0.011, 0.026, 0.017); head.add(ear);
      if (kind !== "court") head.add(mesh(new T.SphereGeometry(0.006, 10, 10), M.pink, s * 0.106, HY - 0.032, -0.002));
    }
    const nz = mesh(new T.SphereGeometry(1, 16, 12), skin, 0, HY - 0.018, 0.114); nz.scale.set(0.0115, 0.0135, 0.013); head.add(nz);
    head.add(limb([[-0.023, HY - 0.05, 0.1015], [0, HY - 0.0585, 0.1105], [0.023, HY - 0.05, 0.1015]], [0.0025, 0.0045, 0.0025], lip, 14, 8));

    return { group: g, bust, head, right: R, wave: 0, look: 0 };
  }

  const team = equipe.map((e, i) => {
    const s = stylist(e.silhouette);
    const x = 1.95, z = CHAIR_Z[i % 3] - 0.98;
    s.group.position.set(x, 0, z);
    s.group.rotation.y = -0.75;
    s.id = e.id; s.phase = i * 2.1; s.baseY = -0.75;
    s.group.traverse((o) => { o.userData.stylist = i; });
    const b = new T.Mesh(new T.PlaneGeometry(0.95, 0.8), blobMat);
    b.rotation.x = -Math.PI / 2; b.position.y = 0.007; s.group.add(b);
    // anneau rose au sol
    s.ring = new T.Mesh(new T.TorusGeometry(0.36, 0.011, 8, 64), new T.MeshBasicMaterial({ color: "#f58cfa", transparent: true, opacity: 0 }));
    s.ring.rotation.x = Math.PI / 2; s.ring.position.y = 0.014; s.group.add(s.ring);
    scene.add(s.group);
    return s;
  });

  /* ---------------------------------------------------------- Caméra */
  const VIEWS = {
    entree: { p: [-0.75, 4.45], l: [0.75, 1.2, -2.2] },
    coiffeurs: { p: [-0.9, 1.9], l: [2.2, 1.2, -1.0] },
    bacs: { p: [-0.6, -1.3], l: [-1.15, 1.25, -5.4] },
    produits: { p: [1.55, -4.55], l: [4, 1.4, NICHE_Z] },
    detente: { p: [0.5, 0.9], l: [-3.0, 0.75, 3.0] },
  };
  // en portrait, on regarde la rangée en enfilade pour voir toute l'équipe
  const NARROW = {
    entree: { p: [-1.1, 4.45], l: [1.6, 1.25, -0.9] },
    coiffeurs: { p: [-1.1, 3.5], l: [1.95, 1.2, -1.0] },
  };
  const cam = { x: 0, z: 0, y: EYE, yaw: 0, pitch: 0, sx: 0, sy: 0, zoom: 1 };
  const goal = { ...cam };
  let view = "", tween = null, focus = -1, hover = -1, size = { w: 1, h: 1 };

  const aim = (px, py, pz, l) => {
    const dx = l[0] - px, dy = l[1] - py, dz = l[2] - pz;
    return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) };
  };
  const nearest = (a, ref) => a + Math.round((ref - a) / (Math.PI * 2)) * Math.PI * 2;

  function fly(to, now) {
    const from = { ...cam };
    to = { sx: 0, sy: 0, zoom: 1, y: EYE, ...to };
    to.yaw = nearest(to.yaw, from.yaw);
    const dist = Math.hypot(to.x - from.x, to.z - from.z) + Math.abs(to.yaw - from.yaw) * 0.8;
    tween = { from, to, t: 0, d: now || reduceMotion ? 0.0001 : clamp(0.7 + dist * 0.28, 0.9, 2.4) };
    wake();
  }
  function goView(name, now) {
    const v = (size.w < size.h && NARROW[name]) || VIEWS[name]; if (!v) return;
    focus = -1; view = name;
    fly({ x: v.p[0], z: v.p[1], ...aim(v.p[0], EYE, v.p[1], v.l) }, now);
  }
  function goStylist(i, now) {
    const s = team[i]; if (!s) return;
    if (focus !== i) s.wave = reduceMotion ? 0 : 1;
    focus = i; view = "";
    const p = s.group.position, narrow = size.w < 760, dist = narrow ? 1.95 : 2.15;
    const a = s.baseY, x = p.x + Math.sin(a) * dist, z = p.z + Math.cos(a) * dist;
    // décale le cadrage pour laisser la place à la fiche
    fly({ x, z, y: 1.45, ...aim(x, 1.45, z, [p.x, narrow ? 1.25 : 1.14, p.z]), sx: narrow ? 0 : -0.17, sy: narrow ? 0.2 : 0 }, now);
  }
  function walkable(x, z) {
    z = clamp(z, -4.2, 4.5);
    const min = z > 0.6 ? -1.1 : z < -2.9 ? -3.2 : -3.3;
    return [clamp(x, min, 1.25), z < -2.9 ? Math.max(z, -3.1) : z];
  }
  function walkTo(x, z) {
    [x, z] = walkable(x, z);
    focus = -1; view = "";
    fly({ x, z, yaw: goal.yaw, pitch: clamp(goal.pitch, -0.2, 0.1) });
    onWalk && onWalk();
  }
  function turn(dYaw, dPitch) {
    view = "";
    if (tween) { tween = null; Object.assign(goal, cam); }
    goal.yaw += dYaw; goal.pitch = clamp(goal.pitch + dPitch, -0.75, 0.6);
    if (reduceMotion) Object.assign(cam, goal);
    wake();
  }
  function step(d) {
    walkTo(goal.x - Math.sin(goal.yaw) * d, goal.z - Math.cos(goal.yaw) * d);
  }

  function resize(w, h) {
    size = { w, h };
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.75 : 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // garde un champ horizontal confortable en portrait
    camera.fov = clamp((2 * Math.atan(Math.tan(0.62) / Math.max(camera.aspect, 0.75)) * 180) / Math.PI, 48, 66);
    if (focus >= 0) goStylist(focus, true);
    else if (view) goView(view, true);
    wake();
  }

  /* ---------------------------------------------------------- Pointeur */
  const ray = new T.Raycaster(), ndc = new T.Vector2();
  function pick(px, py) {
    ndc.set((px / size.w) * 2 - 1, -(py / size.h) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects([...team.map((s) => s.group), fixed, floor, back, left, right, front], true)[0];
    if (!hit) return {};
    if (hit.object.userData.stylist !== undefined) return { stylist: hit.object.userData.stylist };
    // le mobilier regroupe aussi les ombres de contact, posées à plat sur le sol
    return hit.object === floor || hit.point.y < 0.02 ? { floor: hit.point } : {};
  }
  function tap(px, py) {
    const h = pick(px, py);
    if (h.stylist !== undefined) onSelect(h.stylist);
    else if (h.floor) walkTo(h.floor.x, h.floor.z);
  }
  function hoverAt(px, py) {
    const h = px === null ? {} : pick(px, py);
    hover = h.stylist === undefined ? -1 : h.stylist;
    wake();
    return h.stylist !== undefined || !!h.floor;
  }

  /* ---------------------------------------------------------- Boucle */
  const tmp = v3();
  let raf = 0, last = 0, running = false, time = 0, dirty = true;
  const wake = () => { dirty = true; };
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  function update(dt) {
    time += dt;
    if (tween) {
      tween.t = Math.min(1, tween.t + dt / tween.d);
      const e = ease(tween.t);
      for (const k in tween.to) goal[k] = cam[k] = tween.from[k] + (tween.to[k] - tween.from[k]) * e;
      if (tween.t >= 1) tween = null;
    } else {
      const k = 1 - Math.exp(-dt * 11);
      cam.yaw += (goal.yaw - cam.yaw) * k; cam.pitch += (goal.pitch - cam.pitch) * k;
    }
    camera.position.set(cam.x, cam.y, cam.z);
    camera.rotation.set(cam.pitch, cam.yaw, 0);
    camera.setViewOffset(size.w, size.h, cam.sx * size.w, cam.sy * size.h, size.w, size.h);
    camera.updateMatrixWorld();

    team.forEach((s, i) => {
      const active = i === focus, t = time + s.phase, k = 1 - Math.exp(-dt * 5);
      if (!reduceMotion) {
        s.bust.position.y = Math.sin(t * 1.7) * 0.0025;
        s.bust.rotation.z = Math.sin(t * 0.6) * 0.012;
      }
      // la tête suit le visiteur
      tmp.copy(camera.position).sub(s.group.position);
      let a = Math.atan2(tmp.x, tmp.z) - s.group.rotation.y; a = Math.atan2(Math.sin(a), Math.cos(a));
      const want = Math.abs(a) < 1.9 ? clamp(a, -0.75, 0.75) : 0;
      s.look += (want - s.look) * (reduceMotion ? 1 : k);
      s.head.rotation.y = s.look; s.head.rotation.z = reduceMotion ? 0 : Math.sin(t * 0.8) * 0.025;
      // salut
      if (s.wave > 0) s.wave = Math.max(0, s.wave - dt / 3.2);
      const up = smooth(0, 0.22, s.wave) * smooth(1, 0.72, s.wave);
      s.right.a.rotation.set(-0.35 * up + 0.04, 0, -0.07 - 0.75 * up);
      s.right.fore.rotation.set(-0.16 * (1 - up), 0, -1.95 * up + Math.sin(time * 9) * 0.22 * up);
      const o = s.ring.material, target = active ? 1 : i === hover ? 0.7 : 0;
      o.opacity += (target - o.opacity) * (reduceMotion ? 1 : k); s.ring.visible = o.opacity > 0.01;
    });
  }
  function labels() {
    onLabels(team.map((s) => {
      tmp.set(s.group.position.x, 1.93, s.group.position.z).project(camera);
      return { x: (tmp.x + 1) / 2 * size.w, y: (1 - tmp.y) / 2 * size.h, visible: tmp.z < 1 && Math.abs(tmp.x) < 0.98 && Math.abs(tmp.y) < 0.98 };
    }));
  }
  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
    if (reduceMotion && !dirty && !tween) return;   // image fixe : on ne redessine qu'au besoin
    dirty = false;
    update(dt); renderer.render(scene, camera); labels();
  }

  goView("entree", true);
  renderer.shadowMap.needsUpdate = true;

  return {
    canvas, goView, goStylist, turn, step, tap, hoverAt, resize,
    start() { if (!running) { running = true; dirty = true; last = performance.now(); raf = requestAnimationFrame(frame); } },
    stop() { running = false; cancelAnimationFrame(raf); },
    clearFocus() { focus = -1; wake(); },
  };
};
