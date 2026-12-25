/* ============================================================
   QUEMEN'HAIR — lisseur boucleur 3D qui s'ouvre au défilement (three.js)
   Chargé à la demande par produit3d.js, avec lisseur-boucleur.data.js.

   Repère du modèle, en mm : la barre est debout, z = 0 au pied, 285 à la pointe.
   Façade (écran) vers -y, bras arrière vers +y. Charnière : axe x, à y = 7, z = 40.
   Le temps de la scène s'appelle q. Pour le chapitre n (0 = ouverture) :
     de 2n   à 2n+1 : le texte du chapitre est en place
     de 2n+1 à 2n+2 : passage au chapitre suivant
   ============================================================ */
window.createProduit3D = async function createProduit3D(canvas, options) {
  "use strict";

  const T = window.THREE, SRC = window.QH_LISSEUR;
  const { reduceMotion } = options;
  const U = 0.01;                        // mm -> unités de la scène
  const BufferGeometry = Object.getPrototypeOf(T.BoxGeometry); // absent du sous-ensemble de three

  /* ---------------------------------------------------------- Outils */
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  // piste d'animation : [[q, valeur], …], adoucie entre deux clés
  const track = (keys) => (q) => {
    if (q <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      const [q1, b] = keys[i], [q0, a] = keys[i - 1];
      if (q <= q1) { const t = smooth(q0, q1, q); return Array.isArray(a) ? a.map((v, k) => lerp(v, b[k], t)) : lerp(a, b, t); }
    }
    return keys[keys.length - 1][1];
  };

  /* ---------------------------------------------------------- Décodage du maillage */
  const packed = Uint8Array.from(atob(SRC.data), (c) => c.charCodeAt(0));
  const bytes = new Uint8Array(await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
  const geos = {};
  let off = 0;
  for (const [name, n, ni, x, y, z, size] of SRC.pieces) {
    const pos = new Float32Array(n * 3), nor = new Int8Array(n * 3), idx = new Uint16Array(ni), min = [x, y, z];
    for (let k = 0; k < 3; k++) {
      let p = 0, m = 0;
      for (let i = 0; i < n; i++) {
        const d = bytes[off + k * 2 * n + i] | (bytes[off + (k * 2 + 1) * n + i] << 8);
        p = (p + ((d >>> 1) ^ -(d & 1))) & 65535;
        pos[i * 3 + k] = min[k] + (p / 65535) * size;
        m = (m + bytes[off + (6 + k) * n + i]) & 255;
        nor[i * 3 + k] = m;
      }
    }
    off += n * 9;
    let hi = 0;
    for (let i = 0; i < ni; i++) { const c = bytes[off + i] | (bytes[off + ni + i] << 8); idx[i] = hi - c; if (!c) hi++; }
    off += ni * 2;
    const g = new BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(pos, 3));
    g.setAttribute("normal", new T.BufferAttribute(nor, 3, true));
    g.setIndex(new T.BufferAttribute(idx, 1));
    geos[name] = g;
  }

  /* ---------------------------------------------------------- Rendu */
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;   // les ombres ne sont recalculées que si une pièce ou la vue bouge
  const scene = new T.Scene();
  const FOV = 22, TAN = Math.tan((FOV * Math.PI) / 360);
  const camera = new T.PerspectiveCamera(FOV, 1, 0.1, 100);

  /* Studio : boîtes à lumière et panneaux sombres, seulement pour les reflets */
  {
    const studio = new T.Scene();
    const box = (color, k, w, h, d, x, y, z) => {
      const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(k), toneMapped: false }));
      m.position.set(x, y, z); studio.add(m);
    };
    const room = new T.Mesh(new T.BoxGeometry(20, 14, 20), new T.MeshBasicMaterial({ color: new T.Color("#d9d2da").multiplyScalar(0.55), side: T.DoubleSide, toneMapped: false }));
    studio.add(room);
    box("#ffffff", 7, 8, 0.2, 5, -1, 6.6, 2);        // grande boîte au-dessus
    box("#ffffff", 5, 0.2, 7, 3, -9, 1.5, 4);        // côté gauche
    box("#ffeefe", 3.2, 0.2, 6, 2.2, 9, 1, 3);       // côté droit, un peu rose
    box("#ffffff", 2, 5, 3, 0.2, 4, 3, 9);           // face
    box("#2a262c", 1, 0.4, 9, 5, -8.8, 0, -4);       // panneaux sombres : ils dessinent les bords
    box("#2a262c", 1, 0.4, 9, 5, 8.8, 0, -4);
    box("#6d646f", 1, 14, 0.2, 14, 0, -6.6, 0);
    const pmrem = new T.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(studio, 0.03).texture;
    pmrem.dispose();
  }
  const sun = new T.DirectionalLight("#fffaf4", 1.5);
  sun.position.set(-3, 7, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(window.innerWidth < 900 ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -3.6, right: 3.6, top: 3.6, bottom: -3.6, near: 1, far: 18 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.012; sun.shadow.radius = 3;
  scene.add(sun);

  /* ---------------------------------------------------------- Matières */
  const mat = (color, roughness, metalness = 0, extra = {}) => new T.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  const M = {
    titane: mat("#d9d7d3", 0.42, 0.25),
    grave: mat("#a8a4a3", 0.6, 0.2),
    noir: mat("#15181b", 0.12, 0.1),
    ceramique: mat("#e4e1dc", 0.2, 0.45, { emissive: "#ff5a14", emissiveIntensity: 0 }),
    resistance: mat("#e8e2d2", 0.6, 0, { emissive: "#ff5210", emissiveIntensity: 0 }),
    gaine: mat("#c98b3a", 0.3, 0.1),
    cale: mat("#aeb4b8", 0.35, 0.8),
    acier: mat("#b9bdc0", 0.28, 0.95),
    fusible: mat("#b9473c", 0.45),
    halo: mat("#cdf4f6", 0.45, 0, { emissive: "#bff6fb", emissiveIntensity: 0.35 }),
    image: new T.MeshBasicMaterial({ color: "#f3fbfc", toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    carte: mat("#4f7a5a", 0.6),
    puce: mat("#5c6468", 0.5),
    champagne: mat("#dcb988", 0.25, 0.85),
    souple: mat("#50565a", 0.8),
    silicone: mat("#c4c3bf", 0.75),
    platine: mat("#cfcecb", 0.6),
    cheveu: mat("#5b3524", 0.38, 0.1),
  };
  const PAINT = {
    coque_avant: "titane", coque_avant_logo: "grave", coque_arriere: "titane", ecran: "noir", affichage: "image", affichage_chaleur: "image",
    bouton_marche: "titane", bouton_marche_symbole: "grave", carte: "carte", carte_composants: "puce", axe: "acier", jonc: "champagne",
    pied: "titane", bride: "souple", passe_cable: "souple", verrou: "titane", pastille: "titane", ferrure: "acier", ressort: "acier", etui: "silicone",
    platine: "platine", collier: "titane", halo: "halo", barre_chauffante: "ceramique", chauffe: "resistance", gaine: "gaine", cale: "cale",
    fusible: "fusible", tirant: "acier", pointe: "titane",
  };

  /* ---------------------------------------------------------- Montage */
  const root = new T.Group(), model = new T.Group();   // root : orientation à l'écran ; model : repère du modèle
  root.scale.setScalar(U);
  root.add(model); scene.add(root);
  root.rotation.order = "ZXY";

  const G = {};
  const group = (key, names, parent) => {
    const g = (G[key] = new T.Group());
    names.forEach((n) => {
      const m = new T.Mesh(geos[n], M[PAINT[n]]);
      m.castShadow = PAINT[n] !== "image"; m.receiveShadow = !["image", "halo"].includes(PAINT[n]);
      g.add(m);
    });
    parent.add(g);
    return g;
  };
  // bras avant : fixe ; bras arrière : tourne autour de la charnière
  const avant = new T.Group(), arriere = new T.Group(), dedans = new T.Group(), retourne = new T.Group();
  arriere.position.set(0, 7, 40); dedans.position.set(0, -7, -40);
  retourne.rotation.z = Math.PI;                       // les pièces communes sont montées d'un demi-tour
  arriere.add(dedans); dedans.add(retourne); model.add(avant, arriere);

  group("coque_av", ["coque_avant", "coque_avant_logo"], avant);
  group("ecran", ["ecran", "affichage", "affichage_chaleur"], avant);
  group("bouton", ["bouton_marche", "bouton_marche_symbole"], avant);
  group("carte", ["carte", "carte_composants"], avant);
  group("axe", ["axe"], avant);
  group("jonc", ["jonc"], avant);
  group("pied", ["pied", "bride", "passe_cable"], avant);
  group("verrou", ["verrou"], avant);
  group("pastille", ["pastille"], avant);
  group("coque_ar", ["coque_arriere"], dedans);
  group("ferrure", ["ferrure"], dedans);
  group("ressort", ["ressort"], dedans);
  group("etui", ["etui"], model);
  G.etui.rotation.x = Math.PI;                         // il se glisse par la pointe
  const COMMUNES = ["platine", "collier", "halo", "barre_chauffante", "chauffe", "gaine", "cale", "fusible", "tirant", "pointe"];
  COMMUNES.forEach((n) => { group(`${n}_av`, [n], avant); group(`${n}_ar`, [n], retourne); });

  // cordon : il s'efface en descendant
  {
    const curve = new T.CatmullRomCurve3([[0, 2], [0, -34], [1, -62], [6, -105], [18, -155], [38, -215]].map(([y, z]) => new T.Vector3(0, y, z)));
    const g = new T.TubeGeometry(curve, 60, 3.2, 12), p = g.attributes.position, c = new Float32Array(p.count * 4).fill(1);
    for (let i = 0; i < p.count; i++) c[i * 4 + 3] = smooth(-180, -75, p.getZ(i));
    g.setAttribute("color", new T.BufferAttribute(c, 4));
    G.pied.add(new T.Mesh(g, mat("#50565a", 0.7, 0, { vertexColors: true, transparent: true })));
  }

  // lueur derrière les résistances
  const glow = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 256;
    const x = c.getContext("2d"), g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, "rgba(255,120,50,.7)"); g.addColorStop(0.35, "rgba(255,96,40,.26)"); g.addColorStop(1, "rgba(255,80,30,0)");
    x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
    const m = new T.Mesh(new T.PlaneGeometry(2.7, 2.7), new T.MeshBasicMaterial({ map: t, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
    m.renderOrder = -1; scene.add(m);
    return m;
  })();

  /* ---------------------------------------------------------- La mèche
     Des fils recalculés à chaque image : d'abord pris entre les deux faces plates
     (ondulés avant, lisses après), puis enroulés autour du dos rond. */
  const FILS = window.innerWidth < 900 ? 64 : 90, PAS_FIL = 130, COTES = 4;
  const meche = (() => {
    const n = FILS * (PAS_FIL + 1) * COTES, g = new BufferGeometry(), idx = new Uint32Array(FILS * PAS_FIL * COTES * 6);
    let k = 0;
    for (let f = 0; f < FILS; f++) for (let i = 0; i < PAS_FIL; i++) for (let c = 0; c < COTES; c++) {
      const a = (f * (PAS_FIL + 1) + i) * COTES + c, b = (f * (PAS_FIL + 1) + i) * COTES + ((c + 1) % COTES);
      idx.set([a, a + COTES, b, b, a + COTES, b + COTES], k); k += 6;
    }
    g.setAttribute("position", new T.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute("normal", new T.BufferAttribute(new Float32Array(n * 3), 3));
    g.setIndex(new T.BufferAttribute(idx, 1));
    const m = new T.Mesh(g, M.cheveu);
    m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.visible = false; model.add(m);
    return m;
  })();
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const fils = Array.from({ length: FILS }, (_, i) => ({ u: ((i + rnd()) / FILS) * 2 - 1, v: rnd() * 2 - 1, ph: rnd() * 0.7, r: 0.42 + rnd() * 0.3, l: rnd() }));
  const Z0 = 214;                                      // milieu de la mèche sur la barre
  // lissage : x va de la racine (+) à la pointe (-) ; y suit le milieu de la pince
  function lisse(f, t, w, out) {
    const x = lerp(150, -150 - f.l * 26, t) + w.glisse, bas = smooth(-14, -58, x), y = w.milieu;
    const onde = Math.sin(x * 0.078 + w.temps * 1.8 + f.ph) * bas;
    out[0] = x; out[1] = y + f.v * lerp(0.9, 4, smooth(16, 44, Math.abs(x))) + onde * 2.5;
    out[2] = Z0 + f.u * 21 * (1 - 0.25 * bas) + onde * 8 + Math.cos(x * 0.05 + f.ph * 5) * bas * 2.5;
  }
  // boucle : arrive tangente au dos du bras arrière, puis tourne autour de la barre
  const RB = 18.6, ARC = 2 * Math.PI;
  function boucle(f, t, w, out) {
    const s = t * (400 - f.l * 14) - 150 + w.glisse, r = RB + (f.v + 1) * 0.55, tour = w.tours * ARC, z = Z0 + 34 + f.u * 7.5;
    const a = clamp(s / r, 0, tour), reste = Math.max(0, s - tour * r), av = Math.min(0, s);
    const dx = -Math.cos(a), dy = -Math.sin(a);        // sens du fil à cet angle
    out[0] = -r * Math.sin(a) + dx * reste - av;
    out[1] = r * Math.cos(a) + dy * reste;
    out[2] = z - (a / ARC) * 19 - reste * 0.05;
  }
  const A = [0, 0, 0], B = [0, 0, 0];
  function coiffe(forme, w) {
    const P = meche.geometry.attributes.position, N = meche.geometry.attributes.normal, p = P.array, no = N.array;
    let o = 0;
    for (const f of fils) for (let i = 0; i <= PAS_FIL; i++) {
      const t = i / PAS_FIL;
      forme(f, t, w, A); forme(f, t + 0.004, w, B);
      let tx = B[0] - A[0], ty = B[1] - A[1], tz = B[2] - A[2]; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      // repère autour du fil : z du modèle n'est jamais dans son axe
      let ux = ty, uy = -tx; const m = Math.hypot(ux, uy) || 1; ux /= m; uy /= m;
      const vx = -tz * uy, vy = tz * ux, vz = tx * uy - ty * ux, r = f.r * (0.25 + 0.75 * smooth(0, 0.12, 1 - t));
      for (let c = 0; c < COTES; c++, o += 3) {
        const a = (c / COTES) * ARC, cs = Math.cos(a), sn = Math.sin(a), nx = ux * cs + vx * sn, ny = uy * cs + vy * sn, nz = vz * sn;
        p[o] = A[0] + nx * r; p[o + 1] = A[1] + ny * r; p[o + 2] = A[2] + nz * r; no[o] = nx; no[o + 1] = ny; no[o + 2] = nz;
      }
    }
    P.needsUpdate = N.needsUpdate = true;
  }

  /* ---------------------------------------------------------- Partition : qui bouge, et quand
     Décalages en mm. Chapitre 2 (q 4-5) : la charnière. Chapitre 3 (6-7) : les barres chauffantes.
     Chapitre 4 (8-9) : l'écran. Chapitre 5 (10-11) : l'étui. Chapitre 6 (12-13) : tout, puis se referme. */
  const all = (v) => [[11.3, 0], [12.25, v], [12.72, v], [12.98, 0]];
  const gond = (v, w = 0) => track([[3.2, 0], [4.15, v], [5.05, v], [5.8, 0], ...all(w)]);
  const feu = (v, w = 0) => track([[5.25, 0], [6.2, v], [7.05, v], [7.75, 0], ...all(w)]);
  const face = (v, w = 0) => track([[7.4, 0], [8.3, v], [9.0, v], [9.6, 0], ...all(w)]);
  const fin = (w) => track(all(w));
  const deux = (n, moves) => ({ [`${n}_av`]: moves[0], [`${n}_ar`]: moves[1] });
  const MOVES = {
    coque_av: { y: fin(-34) }, ecran: { y: face(-26, -78) }, bouton: { y: face(-40, -98) }, carte: { y: fin(-8) },
    pastille: { y: gond(-16, -62) }, verrou: { y: fin(-52) }, axe: { x: gond(46, 0), y: fin(8) },
    jonc: { z: fin(-34) }, pied: { z: fin(-62) },
    coque_ar: { y: gond(74, 72) }, ferrure: { y: gond(34, 40) }, ressort: { y: gond(20, 26), z: gond(-26, -14) },
    ...deux("platine", [{ y: fin(10) }, { y: gond(-74, -22) }]),
    ...deux("collier", [{ y: fin(-16), z: fin(16) }, { y: gond(-74, -16), z: fin(16) }]),
    ...deux("halo", [{ y: fin(-16), z: feu(9, 32) }, { y: gond(-74, -16), z: feu(9, 32) }]),
    ...deux("barre_chauffante", [{ y: fin(-16), z: feu(128, 142) }, { y: gond(-74, -16), z: feu(128, 142) }]),
    ...deux("pointe", [{ y: fin(-16), z: feu(147, 164) }, { y: gond(-74, -16), z: feu(147, 164) }]),
    ...deux("chauffe", [{ y: feu(-4, -12), z: feu(34, 60) }, { y: (q) => gond(-74)(q) + feu(-4, -12)(q), z: feu(34, 60) }]),
    ...deux("gaine", [{ y: feu(-4, -12), z: feu(2, 34) }, { y: (q) => gond(-74)(q) + feu(-4, -12)(q), z: feu(2, 34) }]),
    ...deux("cale", [{ y: feu(-22, -28), z: feu(4, 44) }, { y: (q) => gond(-74)(q) + feu(-22, -28)(q), z: feu(4, 44) }]),
    ...deux("fusible", [{ y: feu(-38, -44), z: feu(4, 44) }, { y: (q) => gond(-74)(q) + feu(-38, -44)(q), z: feu(4, 44) }]),
    ...deux("tirant", [{ y: fin(-46), z: fin(36) }, { y: gond(-74, -46), z: fin(36) }]),
  };
  const angle = track([[0, 0], [0.9, 9], [1.2, 9], [1.95, 0.75], [2.5, 0.75], [2.6, 5], [2.7, 0], [3.3, 0], [4.15, 2], [5.05, 2], [6.2, 10], [7.05, 10], [7.7, 0], [11.4, 0], [12.25, 0], [12.98, 0]]);
  const etui = track([[9.5, 210], [10.12, 84], [10.35, 84], [10.72, 0], [10.95, 0], [11.45, 210]]);
  // mèche : entre par le haut de l'écran, ressort, puis revient s'enrouler
  const lissage = { on: [1.35, 2.6], glisse: track([[1.35, 260], [1.9, 0], [2.46, 0], [2.6, 330]]) };
  const bouclage = { on: [2.6, 3.75], glisse: track([[2.6, 0], [2.601, -330], [2.7, 0]]), tours: track([[2.68, 0], [2.9, 3.1], [3.15, 3.1], [3.6, 0]]), sort: track([[3.45, 0], [3.75, 330]]) };

  /* ---------------------------------------------------------- Cadrage
     yaw 0° : écran de face. roll : penche la barre (90° = couchée, pointe à gauche ; -90° = pointe à droite).
     cible : point du modèle [y, z] placé au centre du cadre.
     vue : largeur et hauteur en mm à faire tenir. cadre : [gauche, haut, droite, bas] de l'écran, 0..1. */
  const D = Math.PI / 180;
  const SHOTS = {
    wide: [
      [0, { yaw: -42, pitch: 8, roll: -20, cible: [4, 128], vue: [230, 330], cadre: [0.42, 0.08, 1, 1] }],
      [1, { yaw: -52, pitch: 8, roll: -16, cible: [10, 128], vue: [230, 330], cadre: [0.42, 0.08, 1, 1] }],
      [2, { yaw: -48, pitch: 14, roll: 78, cible: [0, 196], vue: [250, 200], cadre: [0.38, 0.06, 1, 1] }],
      [2.5, { yaw: -44, pitch: 14, roll: 76, cible: [0, 196], vue: [250, 200], cadre: [0.38, 0.06, 1, 1] }],
      [3, { yaw: -36, pitch: 14, roll: 74, cible: [0, 196], vue: [250, 200], cadre: [0.38, 0.06, 1, 1] }],
      [4.15, { yaw: -58, pitch: 12, roll: 0, cible: [30, 78], vue: [210, 185], cadre: [0.38, 0.06, 1, 1] }],
      [5, { yaw: -64, pitch: 14, roll: 0, cible: [30, 78], vue: [210, 185], cadre: [0.38, 0.06, 1, 1] }],
      [6.2, { yaw: -58, pitch: 10, roll: -8, cible: [18, 280], vue: [250, 325], cadre: [0.38, 0.06, 1, 1] }],
      [7, { yaw: -48, pitch: 10, roll: -8, cible: [18, 280], vue: [250, 325], cadre: [0.38, 0.06, 1, 1] }],
      [8.2, { yaw: 40, pitch: 10, roll: -6, cible: [-10, 112], vue: [170, 150], cadre: [0.38, 0.06, 1, 1] }],
      [9, { yaw: 32, pitch: 10, roll: -6, cible: [-10, 112], vue: [170, 150], cadre: [0.38, 0.06, 1, 1] }],
      [10.1, { yaw: -26, pitch: 8, roll: -12, cible: [0, 214], vue: [250, 360], cadre: [0.4, 0.06, 1, 1] }],
      [11, { yaw: -34, pitch: 8, roll: -12, cible: [0, 170], vue: [250, 360], cadre: [0.4, 0.06, 1, 1] }],
      [12.2, { yaw: -72, pitch: 12, roll: -90, cible: [0, 184], vue: [575, 330], cadre: [0.02, 0.1, 0.98, 0.86] }],
      [12.72, { yaw: -64, pitch: 12, roll: -90, cible: [0, 184], vue: [575, 330], cadre: [0.02, 0.1, 0.98, 0.86] }],
      [13, { yaw: -40, pitch: 8, roll: -16, cible: [0, 128], vue: [230, 330], cadre: [0.05, 0.08, 0.62, 0.98] }],
    ],
    tall: [
      [0, { yaw: -42, pitch: 8, roll: -16, cible: [4, 126], vue: [190, 330], cadre: [0, 0.3, 1, 0.96] }],
      [1, { yaw: -52, pitch: 8, roll: -13, cible: [10, 126], vue: [190, 330], cadre: [0, 0.3, 1, 0.96] }],
      [2, { yaw: -48, pitch: 14, roll: 78, cible: [0, 206], vue: [178, 170], cadre: [0, 0.07, 1, 0.52] }],
      [2.5, { yaw: -44, pitch: 14, roll: 76, cible: [0, 206], vue: [178, 170], cadre: [0, 0.07, 1, 0.52] }],
      [3, { yaw: -36, pitch: 14, roll: 74, cible: [0, 206], vue: [178, 170], cadre: [0, 0.07, 1, 0.52] }],
      [4.15, { yaw: -58, pitch: 12, roll: 0, cible: [30, 84], vue: [184, 190], cadre: [0, 0.12, 1, 0.55] }],
      [5, { yaw: -64, pitch: 14, roll: 0, cible: [30, 84], vue: [184, 190], cadre: [0, 0.12, 1, 0.55] }],
      [6.2, { yaw: -58, pitch: 10, roll: -6, cible: [18, 284], vue: [200, 320], cadre: [0, 0.09, 1, 0.58] }],
      [7, { yaw: -48, pitch: 10, roll: -6, cible: [18, 284], vue: [200, 320], cadre: [0, 0.09, 1, 0.58] }],
      [8.2, { yaw: 40, pitch: 10, roll: -5, cible: [-10, 112], vue: [150, 135], cadre: [0, 0.09, 1, 0.56] }],
      [9, { yaw: 32, pitch: 10, roll: -5, cible: [-10, 112], vue: [150, 135], cadre: [0, 0.09, 1, 0.56] }],
      [10.1, { yaw: -26, pitch: 8, roll: -10, cible: [0, 232], vue: [190, 330], cadre: [0, 0.09, 1, 0.58] }],
      [11, { yaw: -34, pitch: 8, roll: -10, cible: [0, 190], vue: [190, 330], cadre: [0, 0.09, 1, 0.58] }],
      [12.2, { yaw: -66, pitch: 9, roll: 0, cible: [0, 192], vue: [300, 540], cadre: [0, 0.1, 1, 0.76] }],
      [12.72, { yaw: -58, pitch: 9, roll: 0, cible: [0, 192], vue: [300, 540], cadre: [0, 0.1, 1, 0.76] }],
      [13, { yaw: -40, pitch: 8, roll: -13, cible: [0, 126], vue: [190, 330], cadre: [0, 0.08, 1, 0.74] }],
    ],
  };
  const shotTracks = Object.fromEntries(Object.entries(SHOTS).map(([k, list]) =>
    [k, Object.fromEntries(Object.keys(list[0][1]).map((p) => [p, track(list.map(([q, s]) => [q, s[p]]))]))]));

  // en hauteur, le bas de l'image s'efface avant le texte : part de l'écran encore visible
  const coupe = track([[1.1, 1.12], [1.95, 0.53], [3.1, 0.53], [4, 0.59], [11.2, 0.59], [12.1, 0.8], [12.75, 0.8], [13, 0.79]]);

  const nuit = track([[5.35, 0], [6.05, 1], [7.1, 1], [7.7, 0]]);        // chapitre sombre
  const chauffe = track([[5.9, 0], [6.4, 1], [7.0, 1], [7.4, 0]]);
  const allume = track([[0, 0.2], [1.4, 0.2], [1.9, 1], [3.2, 1], [3.8, 0.2], [5.6, 0.2], [6.2, 1], [9.1, 1], [9.7, 0]]);

  /* ---------------------------------------------------------- Étiquettes
     at : point visé, dans le repère du groupe ; dir : sens du trait à l'écran (dirT en hauteur) ;
     len : longueur du trait en px ; q : période d'affichage ; tel : visible sur téléphone. */
  const up = [0, -1], down = [0, 1], left = [-1, 0], right = [1, 0];
  const LABELS = [
    { t: "Verrou", g: "pastille", at: [0, -19, 35], dir: left, len: 40, q: [4.1, 5.04], tel: 1 },
    { t: "Axe", g: "axe", at: [17, 7, 40], dir: down, len: 44, dirT: right, q: [4.1, 5.04], tel: 1 },
    { t: "Ressort", g: "ressort", at: [1, 10.2, 31], dir: down, len: 60, dirT: right, q: [4.1, 5.04], tel: 1 },
    { t: "Ferrure en acier", g: "ferrure", at: [0, 8, 138], dir: up, len: 64, q: [4.1, 5.04], tel: 1 },
    { t: "Bras arrière", g: "coque_ar", at: [0, 18, 118], dir: right, len: 40, q: [4.1, 5.04] },
    { t: "Barre alu", g: "barre_chauffante_ar", at: [-8, -16, 205], dir: right, len: 40, q: [6.15, 7.04], tel: 1 },
    { t: "Pointe", g: "pointe_av", at: [0, -17, 276], dir: left, len: 40, q: [6.15, 7.04], tel: 1 },
    { t: "Résistance", g: "chauffe_av", at: [-8, -5, 240], dir: left, len: 80, q: [6.15, 7.04], tel: 1 },
    { t: "Fusible", g: "fusible_av", at: [0, -10, 212], dir: left, len: 40, q: [6.15, 7.04], tel: 1 },
    { t: "Halo", g: "halo_av", at: [-10, -15, 153], dir: left, len: 40, q: [6.15, 7.04] },
    { t: "Écran", g: "ecran", at: [5, -17.6, 114], dir: right, len: 70, q: [8.2, 8.98], tel: 1 },
    { t: "Marche", g: "bouton", at: [4.6, -18, 85.5], dir: right, len: 56, q: [8.2, 8.98], tel: 1 },
    { t: "Halo", g: "halo_av", at: [-17.4, -4, 153], dir: left, len: 56, q: [8.2, 8.98], tel: 1 },
    { t: "Étui en silicone", g: "etui", at: [0, 21, 60], dir: left, len: 50, q: [10.05, 10.36], tel: 1 },
    { t: "Pied", g: "pied", at: [0, -18, 6], dir: up, len: 60, dirT: left, q: [12.2, 12.74], tel: 1 },
    { t: "Verrou", g: "pastille", at: [0, -19, 35], dir: up, len: 40, dirT: left, q: [12.2, 12.74], tel: 1 },
    { t: "Bouton", g: "bouton", at: [0, -18, 85], dir: up, len: 36, dirT: left, q: [12.2, 12.74], tel: 1 },
    { t: "Écran", g: "ecran", at: [0, -18, 118], dir: up, len: 44, dirT: left, q: [12.2, 12.74], tel: 1 },
    { t: "Collier isolant", g: "collier_av", at: [0, -18, 158], dir: up, len: 60, dirT: left, q: [12.2, 12.74], tel: 1 },
    { t: "Fusible", g: "fusible_av", at: [0, -10, 212], dir: up, len: 40, dirT: left, q: [12.2, 12.74], tel: 1 },
    { t: "Barre avant", g: "barre_chauffante_av", at: [0, -17, 225], dir: up, len: 56, dirT: left, q: [12.2, 12.74], tel: 1 },
    { t: "Pointe", g: "pointe_av", at: [0, -17, 274], dir: up, len: 44, dirT: left, q: [12.2, 12.74], tel: 1 },
    { t: "Bras arrière", g: "coque_ar", at: [0, 18, 80], dir: down, len: 40, dirT: right, q: [12.2, 12.74], tel: 1 },
    { t: "Ferrure", g: "ferrure", at: [0, 5, 36], dir: down, len: 70, dirT: right, q: [12.2, 12.74] },
    { t: "Résistance", g: "chauffe_ar", at: [0, -7, 246], dir: down, len: 66, dirT: right, q: [12.2, 12.74] },
    { t: "Barre arrière", g: "barre_chauffante_ar", at: [0, -17, 225], dir: down, len: 44, dirT: right, q: [12.2, 12.74] },
  ];

  /* ---------------------------------------------------------- Une image */
  let W = 1, H = 1, time = 0, lift = 0, sharp = 1, seen = "";
  const sway = { x: 0, y: 0, tx: 0, ty: 0 };
  const tmp = new T.Vector3();
  const isTall = () => W / H < 0.95;

  function cheveux(q) {
    const l = q > lissage.on[0] && q < lissage.on[1], b = q > bouclage.on[0] && q < bouclage.on[1];
    meche.visible = l || b;
    if (l) coiffe(lisse, { glisse: lissage.glisse(q), milieu: 0.4 + (Z0 - 40) * Math.tan((angle(q) * D) / 2), temps: reduceMotion ? 0 : time });
    if (b) coiffe(boucle, { glisse: bouclage.glisse(q) - bouclage.sort(q), tours: bouclage.tours(q) });
    return l && !reduceMotion;
  }

  function pose(q) {
    for (const key in MOVES) for (const ax in MOVES[key]) G[key].position[ax] = MOVES[key][ax](q);
    arriere.rotation.x = -angle(q) * D;
    G.verrou.position.z = G.pastille.position.z = track([[1.3, 0], [2.62, 0], [2.7, 3.3], [3.3, 3.3], [3.7, 0]])(q);
    G.etui.visible = q > 9.5 && q < 11.45;
    G.etui.position.z = 289 + etui(q);

    const S = shotTracks[isTall() ? "tall" : "wide"];
    const [ty, tz] = S.cible(q), [vw, vh] = S.vue(q), [l, haut, droite, bas] = S.cadre(q), roll = S.roll(q) * D;
    let t = H < 560 && !isTall() ? Math.max(haut, 0.2) : haut, b = bas, r = droite;   // téléphone couché : place pour les étiquettes
    if (H < 560 && !isTall()) { const k = smooth(11.4, 12.2, q) * (1 - smooth(12.72, 13, q)); b -= 0.14 * k; r -= 0.2 * k; }   // vue éclatée : à côté du texte
    if (isTall()) { const k = lift * (1 - smooth(1, 2, q)); t += k; b += k * 0.45; }   // ouverture : sous le texte
    root.rotation.set(S.pitch(q) * D + sway.y, S.yaw(q) * D + sway.x, roll);
    model.rotation.x = -Math.PI / 2;
    model.position.set(0, -tz, ty);                    // la cible vient à l'origine

    const ppm = Math.min(((r - l) * W) / vw, ((b - t) * H) / vh);   // px par mm
    const dist = (H / (2 * TAN * ppm)) * U;
    camera.position.set(0, 0, dist);
    camera.near = Math.max(0.1, dist - 7); camera.far = dist + 7;
    camera.setViewOffset(W, H, (0.5 - (l + r) / 2) * W, (0.5 - (t + b) / 2) * H, W, H);
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();

    const n = nuit(q), heat = chauffe(q), lit = allume(q);
    scene.environmentIntensity = lerp(0.84, 0.5, n);
    sun.intensity = lerp(1.5, 0.9, n);
    M.resistance.emissiveIntensity = heat * 1.5;
    M.ceramique.emissiveIntensity = heat * 0.16;
    M.halo.emissiveIntensity = lerp(0.08, 0.95, lit);
    root.updateMatrixWorld(true);
    glow.visible = heat > 0.01;
    if (glow.visible) {
      glow.position.copy(model.localToWorld(tmp.set(0, 20, 215)));
      glow.position.z -= 1.6;
      glow.material.opacity = heat * n * (reduceMotion ? 0.9 : 0.85 + Math.sin(time * 5) * 0.05);
    }
  }

  function labels(q) {
    const tall = isTall(), small = tall || H < 560;
    if (small && !tall && q > 12) return LABELS.map(() => ({ o: 0 }));   // téléphone couché : pas la place
    return LABELS.map((e) => {
      const o = !small || e.tel ? smooth(e.q[0], e.q[0] + 0.12, q) * (1 - smooth(e.q[1] - 0.06, e.q[1], q)) : 0;
      if (o < 0.01) return { o: 0 };
      G[e.g].localToWorld(tmp.fromArray(e.at)).project(camera);
      const [vx, vy] = (tall && e.dirT) || e.dir, len = tall && e.dirT ? 22 : e.len * (tall ? 0.6 : small ? 0.45 : 1);
      const x = ((tmp.x + 1) / 2) * W, y = ((1 - tmp.y) / 2) * H;
      return { o, x, y, x2: x + vx * len, y2: y + vy * len, vx, vy };
    });
  }

  function resize(w, h) {
    W = w; H = h;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, w < 700 ? 2 : 1.75) * sharp);
    renderer.setSize(w, h, false);
    seen = "";
  }

  // dessine l'instant q ; renvoie true tant que quelque chose bouge tout seul
  function render(q, dt) {
    let alive = false;
    if (!reduceMotion) {
      time += dt;
      const k = 1 - Math.exp(-dt * 5);
      sway.x += (sway.tx - sway.x) * k; sway.y += (sway.ty - sway.y) * k;
      alive = chauffe(q) > 0.01 || Math.abs(sway.tx - sway.x) + Math.abs(sway.ty - sway.y) > 0.0005;
    }
    pose(q);
    if (cheveux(q)) alive = true;
    const key = [q, sway.x, sway.y].map((v) => v.toFixed(4)).join();
    renderer.shadowMap.needsUpdate = key !== seen; seen = key;
    renderer.render(scene, camera);
    return alive;
  }

  return {
    render, resize, labels,
    // place prise par le texte d'ouverture en hauteur, en part de l'écran au-delà du cadrage prévu
    lift(v) { lift = v; seen = ""; },
    // finesse de l'image : 1 = pleine ; baissée si l'appareil ne suit pas
    quality(v) { sharp = v; sun.castShadow = v > 0.6; resize(W, H); },
    dispose() { renderer.dispose(); },
    cut: (q) => (isTall() ? coupe(q) : null),
    names: LABELS.map((e) => e.t),
    look(x, y) { sway.tx = x * 0.1; sway.ty = y * 0.05; },
  };
};
