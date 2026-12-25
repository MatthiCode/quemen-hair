/* ============================================================
   QUEMEN'HAIR — sèche-cheveux 3D qui s'ouvre au défilement (three.js)
   Chargé à la demande par produit3d.js, avec seche-cheveux.data.js.

   Repère du modèle, en mm : l'air sort vers -y, le haut est en +z.
   Le temps de la scène s'appelle q. Pour le chapitre n (0 = ouverture) :
     de 2n   à 2n+1 : le texte du chapitre est en place
     de 2n+1 à 2n+2 : passage au chapitre suivant
   ============================================================ */
window.createProduit3D = async function createProduit3D(canvas, options) {
  "use strict";

  const T = window.THREE, SRC = window.QH_DRYER;
  const { reduceMotion } = options;
  const AXE = 194;                       // hauteur de l'axe du souffle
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
    acier: mat("#b9bdc0", 0.28, 0.95),
    sombre: mat("#474d51", 0.5, 0.35),
    toile: mat("#3b4145", 0.35, 0.8, { side: T.DoubleSide }),
    conduit: mat("#cfd0cd", 0.6),
    mica: mat("#dccda9", 0.75),
    fil: mat("#d9763f", 0.4, 0.5, { emissive: "#ff5a14", emissiveIntensity: 0 }),
    halo: mat("#cdf4f6", 0.45, 0, { emissive: "#bff6fb", emissiveIntensity: 0.35 }),
    led: mat("#eefdff", 0.4, 0, { emissive: "#dffbff", emissiveIntensity: 0.8 }),
    circuit: mat("#e9ecec", 0.6),
    image: new T.MeshBasicMaterial({ color: "#f3fbfc", toneMapped: false }),
    carte: mat("#4f7a5a", 0.6),
    puce: mat("#5c6468", 0.5),
    cuivre: mat("#c0793f", 0.35, 0.7),
    champagne: mat("#dcb988", 0.25, 0.85),
    souple: mat("#50565a", 0.8),
  };
  const PAINT = {
    coque: "titane", capot_arriere: "titane", capot_arriere_logo: "grave", pied: "titane", concentrateur: "titane", diffuseur: "titane", peigne_afro: "titane",
    bouton_marche: "titane", bouton_marche_symbole: "sombre", bouton_froid: "titane", bouton_froid_symbole: "sombre",
    bague_verre: "noir", ecran: "noir", affichage: "image", affichage_chaleur: "image", aimant: "acier",
    halo: "halo", lumiere_concentrateur: "halo", lumiere_diffuseur: "halo", lumiere_peigne: "halo",
    acier_concentrateur: "acier", acier_diffuseur: "acier", acier_peigne: "acier",
    leds: "circuit", leds_puces: "led", grille_sortie: "sombre", conduit: "conduit",
    resistance: "mica", resistance_fil: "fil", resistance_securite: "acier",
    moteur: "acier", moteur_bobine: "cuivre", turbine: "acier", filtre: "toile", jonc: "champagne",
    carte: "carte", carte_composants: "puce", carte_condensateurs: "cuivre", passe_cable: "souple", serre_cable: "circuit",
  };

  /* ---------------------------------------------------------- Montage */
  const root = new T.Group(), model = new T.Group();   // root : orientation à l'écran ; model : repère du modèle
  root.scale.setScalar(U);
  root.add(model); scene.add(root);
  root.rotation.order = "ZXY";

  const G = {};
  const group = (key, names, parent = model) => {
    const g = (G[key] = new T.Group());
    names.forEach((n) => {
      const m = new T.Mesh(geos[n], M[PAINT[n]]);
      m.castShadow = PAINT[n] !== "image"; m.receiveShadow = !["image", "halo", "led"].includes(PAINT[n]);
      g.add(m);
    });
    parent.add(g);
    return g;
  };
  group("coque", ["coque"]);
  group("bague", ["bague_verre"]);
  group("halo", ["halo"]);
  group("leds", ["leds", "leds_puces"]);
  group("grille", ["grille_sortie"]);
  group("resistance", ["resistance", "resistance_fil", "resistance_securite"]);
  group("conduit", ["conduit"]);
  group("moteur", ["moteur", "moteur_bobine"]);
  group("filtre", ["filtre"]);
  group("jonc", ["jonc"]);
  group("capot", ["capot_arriere", "capot_arriere_logo"]);
  group("ecran", ["ecran", "affichage", "affichage_chaleur"]);
  group("marche", ["bouton_marche", "bouton_marche_symbole"]);
  group("froid", ["bouton_froid", "bouton_froid_symbole"]);
  group("carte", ["carte", "carte_composants", "carte_condensateurs"]);
  group("pied", ["pied", "passe_cable", "serre_cable"]);

  // la turbine tourne autour de l'axe du souffle
  group("turbine", []);
  const helice = new T.Group(); helice.position.z = AXE;
  { const m = new T.Mesh(geos.turbine, M.acier); m.position.z = -AXE; m.castShadow = m.receiveShadow = true; helice.add(m); }
  G.turbine.add(helice);

  // huit aimants dans la bague
  G.aimants = new T.Group(); model.add(G.aimants);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4, m = new T.Mesh(geos.aimant, M.acier);
    m.position.set(31.6 * Math.cos(a), -47.4, AXE + 31.6 * Math.sin(a));
    m.rotation.set(Math.PI / 2, 0, 0); m.rotation.order = "YXZ"; m.rotation.y = -a;
    m.castShadow = true; G.aimants.add(m);
  }

  // les embouts : leur propre axe z devient la direction du souffle
  const EMBOUTS = ["concentrateur", "diffuseur", "peigne"].map((key) => {
    const holder = new T.Group(); holder.rotation.x = Math.PI / 2; model.add(holder);
    const full = key === "peigne" ? "peigne_afro" : key;
    group(key, [full], holder); group(`${key}_lumiere`, [`lumiere_${key}`], holder); group(`${key}_acier`, [`acier_${key}`], holder);
    return holder;
  });

  // cordon : il s'efface en descendant
  {
    const curve = new T.CatmullRomCurve3([[20.4, 4], [20.4, -34], [20.6, -60], [24, -100], [34, -150], [52, -210]].map(([y, z]) => new T.Vector3(0, y, z)));
    const g = new T.TubeGeometry(curve, 60, 3.1, 12), p = g.attributes.position, c = new Float32Array(p.count * 4).fill(1);
    for (let i = 0; i < p.count; i++) c[i * 4 + 3] = smooth(-175, -70, p.getZ(i));
    g.setAttribute("color", new T.BufferAttribute(c, 4));
    const m = new T.Mesh(g, mat("#50565a", 0.7, 0, { vertexColors: true, transparent: true }));
    G.pied.add(m);
  }

  // lueur derrière la résistance
  const glow = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 256;
    const x = c.getContext("2d"), g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, "rgba(255,120,50,.75)"); g.addColorStop(0.35, "rgba(255,96,40,.28)"); g.addColorStop(1, "rgba(255,80,30,0)");
    x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
    const m = new T.Mesh(new T.PlaneGeometry(2.4, 2.4), new T.MeshBasicMaterial({ map: t, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
    m.renderOrder = -1; scene.add(m);
    return m;
  })();

  /* ---------------------------------------------------------- Souffle : filets d'air */
  const AIR = 84;
  const airMat = new T.MeshBasicMaterial({ color: "#f58cfa", transparent: true, opacity: 0.85, toneMapped: false });
  const air = new T.InstancedMesh(new T.SphereGeometry(1, 8, 6), airMat, AIR);
  air.frustumCulled = false; model.add(air);
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const filets = Array.from({ length: AIR }, (_, i) => ({ a: rnd() * Math.PI * 2, r: Math.sqrt(rnd()), ph: rnd(), v: 0.8 + rnd() * 0.5, s: rnd() * 2 - 1, k: i }));
  // chaque trajet : (filet, avancée 0..1) -> position dans le repère du modèle
  const PATHS = {
    fente: (f, u) => [f.s * lerp(27, 31, u), -96 - u * 130, AXE + (f.r - 0.5) * 5 * (1 + u)],
    corolle: (f, u) => { const r = f.r * 52 * (1 + u * 0.55); return [r * Math.cos(f.a), -92 - u * 60, AXE + r * Math.sin(f.a)]; },
    dents: (f, u) => [((f.k % 6) - 2.5) * 14 + f.s * 1.2, -92 - u * 85, AXE + Math.sin(f.a) * 6],
    traversee: (f, u) => {
      const y = lerp(210, -170, u), pinch = smooth(170, 40, y), r = lerp(46, 15, pinch) * lerp(0.55, 1, f.r) + smooth(-50, -170, y) * 10;
      return [r * Math.cos(f.a), y, AXE + r * Math.sin(f.a)];
    },
  };
  const FLOWS = [
    ["fente", track([[3.9, 0], [4.05, 1], [4.22, 1], [4.28, 0]])],
    ["corolle", track([[4.46, 0], [4.5, 1], [4.62, 1], [4.67, 0]])],
    ["dents", track([[4.84, 0], [4.88, 1], [5.15, 1], [5.3, 0]])],
    ["traversee", track([[5.95, 0], [6.25, 1], [7.0, 1], [7.4, 0]])],
  ];
  const mtx = new T.Matrix4(), quat = new T.Quaternion(), vA = new T.Vector3(), vB = new T.Vector3(), vS = new T.Vector3(), X = new T.Vector3(1, 0, 0);
  function blow(q, time) {
    let path = null, w = 0;
    for (const [name, on] of FLOWS) { const v = on(q); if (v > w) { w = v; path = PATHS[name]; } }
    air.visible = w > 0.01;
    if (!air.visible) return false;
    filets.forEach((f, i) => {
      const u = (f.ph + time * 0.55 * f.v) % 1;
      vA.fromArray(path(f, u)); vB.fromArray(path(f, u + 0.02)).sub(vA);
      const fade = Math.sin(Math.PI * u) * w;
      quat.setFromUnitVectors(X, vB.normalize());
      vS.set(11 * fade + 0.01, 0.55 * fade + 0.001, 0.55 * fade + 0.001);
      air.setMatrixAt(i, mtx.compose(vA, quat, vS));
    });
    air.instanceMatrix.needsUpdate = true;
    return true;
  }

  /* ---------------------------------------------------------- Partition : qui bouge, et quand
     Décalages en mm. y < 0 : vers l'avant (embout) ; y > 0 : vers l'arrière.
     Chapitre 3 (q 6-7) : l'arrière s'ouvre. Chapitre 4 (8-9) : l'avant s'ouvre.
     Chapitre 6 (12-13) : tout se sépare, puis se referme. */
  const all = (v) => [[11.3, 0], [12.25, v], [12.72, v], [12.98, 0]];
  const back = (v, w) => track([[5.35, 0], [6.15, v], [7.05, v], [7.75, 0], ...all(w)]);
  const front = (v, w) => track([[7.2, 0], [8.2, v], [9.05, v], [9.8, 0], ...all(w)]);
  const touch = (v, w) => track([[9.6, 0], [10.35, v], [10.8, v], [11.2, 0], ...all(w)]);
  // chapitre 1 : la bague s'avance pour montrer ses aimants, puis reprend sa place avec l'embout
  const plaque = (q) => 1 - Math.pow(clamp((q - 2.55) / 0.2), 3);
  const sort = track([[1.25, 0], [2.1, 1]]);
  const anneau = (v, suite) => (q) => (q < 4 ? v * sort(q) * plaque(q) : suite(q));
  const MOVES = {
    capot: { y: back(120, 138) }, filtre: { y: back(88, 97) }, turbine: { y: back(70, 74) }, moteur: { y: back(42, 44) }, jonc: { y: back(0, 122) },
    conduit: { y: front(-94, -96) }, resistance: { y: front(-146, -148) }, grille: { y: front(-162, -161) },
    leds: { y: front(-172, -176) }, halo: { y: front(-184, -194) }, aimants: { y: anneau(-20, front(-197, -204)) }, bague: { y: anneau(-36, front(-206, -216)) },
    ecran: { y: touch(15, 24), z: touch(1.2, 2) }, marche: { y: touch(26, 34), z: touch(2.1, 3) }, froid: { z: touch(13, 16) },
    carte: { y: track(all(58)) }, pied: { z: track(all(-26)) },
  };
  // concentrateur : il se décroche, puis se plaque d'un coup
  const decroche = track([[1.15, 0], [2.1, 92]]);
  const revient = track([[9.15, 1], [10.0, 0]]);
  const carrousel = track([[4.22, 0], [4.42, 1], [4.62, 1], [4.82, 2], [5.2, 2], [5.75, 3]]);
  const eclate = track(all(1));

  const ECART = 150;                                  // écart entre deux embouts en attente
  function nozzles(q) {
    const c = carrousel(q);
    EMBOUTS.forEach((h, k) => {
      let a = Math.abs(c - k), side = Math.sign(c - k), d = 0;
      if (k === 0 && q > 9) { a = revient(q); side = -1; }
      d = 78 * smooth(0, 0.4, a);
      if (k === 0 && q < 4) d = decroche(q) * plaque(q);
      h.position.set(0, -48.4 - d, AXE + side * ECART * smooth(0.25, 1, a));
      h.visible = a < 0.995 && (k === 0 || (q > 4 && q < 6));
    });
    const e = eclate(q);
    G.concentrateur.position.z = 262 * e; G.concentrateur_lumiere.position.z = 246 * e; G.concentrateur_acier.position.z = 231 * e - (q < 4 ? 24 * sort(q) * plaque(q) : 0);
  }

  /* ---------------------------------------------------------- Cadrage
     yaw 90° : l'embout regarde à droite. cible : point du modèle [y, z] placé au centre du cadre.
     vue : largeur et hauteur en mm à faire tenir. cadre : [gauche, haut, droite, bas] de l'écran, 0..1. */
  const D = Math.PI / 180;
  const SHOTS = {
    wide: [
      [0, { yaw: 58, pitch: 9, roll: 0, cible: [2, 118], vue: [250, 300], cadre: [0.42, 0.08, 1, 1] }],
      [1, { yaw: 66, pitch: 9, roll: 0, cible: [2, 118], vue: [250, 300], cadre: [0.42, 0.08, 1, 1] }],
      [2.15, { yaw: 42, pitch: 8, roll: 0, cible: [-74, 178], vue: [262, 190], cadre: [0.38, 0.06, 1, 0.98] }],
      [3, { yaw: 48, pitch: 8, roll: 0, cible: [-56, 176], vue: [230, 175], cadre: [0.4, 0.06, 1, 0.98] }],
      [4, { yaw: 62, pitch: 12, roll: 0, cible: [-78, 168], vue: [270, 215], cadre: [0.38, 0.04, 1, 1] }],
      [5.1, { yaw: 68, pitch: 12, roll: 0, cible: [-78, 168], vue: [270, 215], cadre: [0.38, 0.04, 1, 1] }],
      [6.1, { yaw: 112, pitch: 12, roll: 0, cible: [48, 172], vue: [290, 215], cadre: [0.36, 0.04, 1, 1] }],
      [7, { yaw: 122, pitch: 14, roll: 0, cible: [48, 172], vue: [290, 215], cadre: [0.36, 0.04, 1, 1] }],
      [8.15, { yaw: 58, pitch: 12, roll: 0, cible: [-112, 176], vue: [330, 220], cadre: [0.36, 0.04, 1, 1] }],
      [9, { yaw: 50, pitch: 12, roll: 0, cible: [-112, 176], vue: [330, 220], cadre: [0.36, 0.04, 1, 1] }],
      [10.1, { yaw: 146, pitch: 8, roll: 0, cible: [8, 152], vue: [240, 225], cadre: [0.4, 0.09, 1, 1] }],
      [11, { yaw: 154, pitch: 10, roll: 0, cible: [8, 152], vue: [240, 225], cadre: [0.4, 0.09, 1, 1] }],
      [12.2, { yaw: 78, pitch: 10, roll: 0, cible: [-88, 116], vue: [572, 300], cadre: [0.03, 0.14, 0.97, 0.97] }],
      [12.72, { yaw: 70, pitch: 10, roll: 0, cible: [-88, 116], vue: [572, 300], cadre: [0.03, 0.14, 0.97, 0.97] }],
      [13, { yaw: 60, pitch: 8, roll: 0, cible: [0, 112], vue: [280, 290], cadre: [0.05, 0.08, 0.62, 0.98] }],
    ],
    tall: [
      [0, { yaw: 58, pitch: 9, roll: 0, cible: [0, 100], vue: [215, 285], cadre: [0, 0.3, 1, 0.94] }],
      [1, { yaw: 64, pitch: 9, roll: 0, cible: [0, 100], vue: [215, 285], cadre: [0, 0.3, 1, 0.94] }],
      [2.15, { yaw: 42, pitch: 8, roll: 0, cible: [-72, 178], vue: [226, 160], cadre: [0, 0.08, 1, 0.54] }],
      [3, { yaw: 48, pitch: 8, roll: 0, cible: [-56, 176], vue: [215, 160], cadre: [0, 0.08, 1, 0.52] }],
      [4, { yaw: 58, pitch: 12, roll: 0, cible: [-58, 176], vue: [232, 180], cadre: [0, 0.07, 1, 0.48] }],
      [5.1, { yaw: 64, pitch: 12, roll: 0, cible: [-58, 176], vue: [232, 180], cadre: [0, 0.07, 1, 0.48] }],
      [6.1, { yaw: 118, pitch: 13, roll: 0, cible: [56, 180], vue: [256, 170], cadre: [0, 0.07, 1, 0.55] }],
      [7, { yaw: 126, pitch: 15, roll: 0, cible: [56, 180], vue: [256, 170], cadre: [0, 0.07, 1, 0.55] }],
      [8.15, { yaw: 46, pitch: 14, roll: 0, cible: [-100, 182], vue: [262, 190], cadre: [0, 0.07, 1, 0.55] }],
      [9, { yaw: 40, pitch: 14, roll: 0, cible: [-100, 182], vue: [262, 190], cadre: [0, 0.07, 1, 0.55] }],
      [10.1, { yaw: 146, pitch: 8, roll: 0, cible: [8, 160], vue: [150, 190], cadre: [0.16, 0.12, 1, 0.58] }],
      [11, { yaw: 154, pitch: 10, roll: 0, cible: [8, 160], vue: [150, 190], cadre: [0.16, 0.12, 1, 0.58] }],
      [12.2, { yaw: 80, pitch: 8, roll: 90, cible: [-88, 130], vue: [250, 560], cadre: [0.24, 0.07, 1, 0.76] }],
      [12.72, { yaw: 72, pitch: 8, roll: 90, cible: [-88, 130], vue: [250, 560], cadre: [0.24, 0.07, 1, 0.76] }],
      [13, { yaw: 60, pitch: 8, roll: 0, cible: [0, 112], vue: [215, 285], cadre: [0, 0.08, 1, 0.74] }],
    ],
  };
  const shotTracks = Object.fromEntries(Object.entries(SHOTS).map(([k, list]) =>
    [k, Object.fromEntries(Object.keys(list[0][1]).map((p) => [p, track(list.map(([q, s]) => [q, s[p]]))]))]));

  // en hauteur, le bas de l'image s'efface avant le texte : part de l'écran encore visible
  const coupe = track([[1.1, 1.12], [2.0, 0.59], [3, 0.59], [4, 0.52], [5.2, 0.52], [6, 0.59], [11.2, 0.59], [12.1, 0.95], [12.75, 0.95], [13, 0.79]]);

  const nuit = track([[7.35, 0], [8.05, 1], [9.1, 1], [9.7, 0]]);        // chapitre sombre
  const chauffe = track([[7.7, 0], [8.35, 1], [9.0, 1], [9.4, 0]]);
  const allume = track([[2.68, 0], [2.78, 1], [3.1, 1], [3.6, 0.25], [7.4, 0.25], [8.1, 1], [9.1, 1], [9.7, 0.25]]);
  const tours = track([[5.4, 0], [6.3, 1], [7.0, 1], [7.6, 0]]);

  /* ---------------------------------------------------------- Étiquettes
     at : point visé, dans le repère du groupe ; dir : sens du trait, dans le plan de l'image ;
     len : longueur du trait en px ; q : période d'affichage ; tel : visible sur téléphone. */
  const up = [0, -1], down = [0, 1];
  const LABELS = [
    { t: "Aimants", g: "aimants", at: [0, -47, AXE + 32], dir: up, len: 54, q: [2.05, 2.55], tel: 1 },
    { t: "Anneau d’acier", g: "concentrateur_acier", at: [0, 33, 0.6], dir: up, len: 30, q: [2.05, 2.55], tel: 1 },
    { t: "Moteur sans balais", g: "moteur", at: [0, 18, AXE + 18], dir: up, len: 74, q: [6.05, 7.08], tel: 1 },
    { t: "Turbine", g: "turbine", at: [0, 28, AXE - 16], dir: down, len: 58, q: [6.05, 7.08], tel: 1 },
    { t: "Filtre", g: "filtre", at: [0, 39, AXE + 31], dir: up, len: 34, q: [6.05, 7.08], tel: 1 },
    { t: "Capot", g: "capot", at: [0, 40, AXE - 35], dir: down, len: 40, q: [6.05, 7.08] },
    { t: "Conduit", g: "conduit", at: [0, -10, AXE + 27], dir: up, len: 40, q: [8.1, 9.08], tel: 1 },
    { t: "Résistance", g: "resistance", at: [0, -18, AXE - 24], dir: down, len: 46, q: [8.1, 9.08], tel: 1 },
    { t: "Halo", g: "halo", at: [0, -45, AXE + 29], dir: up, len: 40, q: [8.1, 9.08], tel: 1 },
    { t: "Air froid", g: "froid", at: [0, 25.4, 229], dir: up, len: 30, q: [10.2, 10.85], tel: 1 },
    { t: "Écran", g: "ecran", at: [8, 22, 128], dir: [-1, 0], len: 44, q: [10.2, 10.85], tel: 1 },
    { t: "Marche et réglages", g: "marche", at: [5, 25, 101], dir: [-1, 0], len: 44, q: [10.2, 10.85], tel: 1 },
    { t: "Corps rainuré", g: "coque", at: [-21, 5, 222], dir: up, len: 70, q: [10.2, 10.85] },
    { t: "Poignée", g: "coque", at: [-14.5, 12, 88], dir: [1, 0], len: 44, q: [10.2, 10.85], tel: 1 },
    { t: "Embout", g: "concentrateur", at: [0, 35, 12], dir: up, len: 36, q: [12.2, 12.74], tel: 1 },
    { t: "Bague aimantée", g: "bague", at: [0, -48, AXE + 33], dir: up, len: 82, q: [12.2, 12.74], tel: 1 },
    { t: "Halo", g: "halo", at: [0, -45, AXE + 29], dir: up, len: 36, q: [12.2, 12.74] },
    { t: "Grille", g: "grille", at: [0, -38, AXE + 26], dir: up, len: 82, q: [12.2, 12.74] },
    { t: "Résistance", g: "resistance", at: [0, -18, AXE + 24], dir: up, len: 36, q: [12.2, 12.74], tel: 1 },
    { t: "Conduit", g: "conduit", at: [0, -6, AXE + 27], dir: up, len: 72, q: [12.2, 12.74], tel: 1 },
    { t: "Coque", g: "coque", at: [0, -14, 229], dir: up, len: 36, q: [12.2, 12.74], tel: 1 },
    { t: "Moteur", g: "moteur", at: [0, 18, AXE + 18], dir: up, len: 84, q: [12.2, 12.74], tel: 1 },
    { t: "Turbine", g: "turbine", at: [0, 28, AXE - 16], dir: down, len: 40, q: [12.2, 12.74] },
    { t: "Filtre", g: "filtre", at: [0, 39, AXE + 31], dir: up, len: 36, q: [12.2, 12.74], tel: 1 },
    { t: "Capot", g: "capot", at: [0, 40, AXE - 35], dir: down, len: 40, q: [12.2, 12.74] },
    { t: "Carte électronique", g: "carte", at: [0, 14, 16], dir: down, len: 34, q: [12.2, 12.74] },
  ];

  /* ---------------------------------------------------------- Une image */
  let W = 1, H = 1, spin = 0, time = 0, lift = 0, sharp = 1, seen = "";
  const sway = { x: 0, y: 0, tx: 0, ty: 0 };
  const tmp = new T.Vector3();
  const isTall = () => W / H < 0.95;

  function pose(q) {
    for (const key in MOVES) for (const ax in MOVES[key]) G[key].position[ax] = MOVES[key][ax](q);
    nozzles(q);
    helice.rotation.y = spin;

    const S = shotTracks[isTall() ? "tall" : "wide"];
    const [ty, tz] = S.cible(q), [vw, vh] = S.vue(q), [l, haut, r, bas] = S.cadre(q), roll = S.roll(q) * D;
    let t = H < 560 && !isTall() ? Math.max(haut, 0.2) : haut, b = bas;   // téléphone couché : place pour les étiquettes
    if (isTall()) { const k = lift * (1 - smooth(1, 2.15, q)); t += k; b += k * 0.45; }   // ouverture : sous le texte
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
    M.fil.emissiveIntensity = heat * 2.2;
    M.halo.emissiveIntensity = lerp(0.12, 0.95, lit);
    M.led.emissiveIntensity = lerp(0.4, 1.6, lit);
    root.updateMatrixWorld(true);
    glow.visible = heat > 0.01;
    if (glow.visible) {
      glow.position.copy(G.resistance.localToWorld(tmp.set(0, -18, AXE)));
      glow.material.opacity = heat * n * (reduceMotion ? 0.9 : 0.85 + Math.sin(time * 5) * 0.05);
    }
  }

  function labels(q) {
    const tall = isTall(), small = tall || H < 560, roll = shotTracks[tall ? "tall" : "wide"].roll(q) * D;
    return LABELS.map((e) => {
      const o = !small || e.tel ? smooth(e.q[0], e.q[0] + 0.12, q) * (1 - smooth(e.q[1] - 0.06, e.q[1], q)) : 0;
      if (o < 0.01) return { o: 0 };
      G[e.g].localToWorld(tmp.fromArray(e.at)).project(camera);
      const [dx, dy] = e.dir, c = Math.cos(roll), s = Math.sin(roll), len = roll > 0.8 ? 26 : e.len * (tall ? 0.62 : small ? 0.45 : 1);
      const vx = dx * c + dy * s, vy = dy * c - dx * s;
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
      const v = tours(q); spin -= v * dt * 16;
      const k = 1 - Math.exp(-dt * 5);
      sway.x += (sway.tx - sway.x) * k; sway.y += (sway.ty - sway.y) * k;
      alive = v > 0.01 || chauffe(q) > 0.01 || Math.abs(sway.tx - sway.x) + Math.abs(sway.ty - sway.y) > 0.0005;
    }
    pose(q);
    if (blow(q, reduceMotion ? 1.3 : time) && !reduceMotion) alive = true;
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
