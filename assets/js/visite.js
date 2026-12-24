/* ============================================================
   QUEMEN'HAIR — visite 3D : équipe, fiches et choix du coiffeur
   ============================================================ */

/* ------------------------------------------------------------
   L'ÉQUIPE : à personnaliser ici.
   nom        : prénom affiché ("" = on affiche la spécialité à la place)
   specialite : intitulé
   etiquette  : mot affiché au-dessus du personnage quand le prénom est vide
   texte      : courte présentation
   prestations: liste affichée sur la fiche
   silhouette : "chignon", "court" ou "long" (personnage en 3D)
   ------------------------------------------------------------ */
const QH_EQUIPE = [
  {
    id: "couleur",
    nom: "",
    specialite: "Spécialiste couleur",
    etiquette: "Couleur",
    texte: "Pour changer de teinte ou raviver la vôtre, avec un vrai temps de conseil avant de commencer.",
    prestations: ["Couleur", "Balayage", "Reflets"],
    silhouette: "chignon",
  },
  {
    id: "homme",
    nom: "",
    specialite: "Spécialiste homme",
    etiquette: "Homme",
    texte: "Du dégradé net au dessus texturé, une coupe facile à recoiffer chez vous.",
    prestations: ["Coupe homme", "Dégradé", "Coiffage"],
    silhouette: "court",
  },
  {
    id: "femme",
    nom: "",
    specialite: "Spécialiste femme",
    etiquette: "Femme",
    texte: "Une coupe pensée pour votre visage et votre matière, du carré aux longueurs ondulées.",
    prestations: ["Coupe femme", "Brushing", "Ondulations"],
    silhouette: "long",
  },
];

(() => {
  "use strict";

  const $ = (s, c = document) => c.querySelector(s);
  const visit = $(".visit");
  if (!visit) return;

  const stage = $(".visit__stage", visit);
  const canvas = $(".visit__canvas", visit);
  const status = $(".visit__status", visit);
  const tags = $(".visit__tags", visit);
  const card = $(".visit__card", visit);
  const views = [...visit.querySelectorAll("[data-view]")];
  const full = $(".visit__full", visit);
  const team = $(".visit__team", visit);
  const choice = $("#choix");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const MAIL = "contact@quemenhair.fr";
  const label = (e) => e.nom || e.specialite;

  let salon = null, loading = null, current = -1, chosen = -1, opener = null;

  /* ---------------------------------------------------------- Fiche */
  const tagEls = QH_EQUIPE.map((e, i) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "visit__tag"; b.textContent = e.nom || e.etiquette;
    b.setAttribute("aria-label", label(e)); b.hidden = true;
    b.addEventListener("click", () => select(i));
    tags.append(b);
    return b;
  });
  const teamEls = QH_EQUIPE.map((e, i) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "visit__member"; b.textContent = label(e);
    b.setAttribute("aria-pressed", "false");
    b.addEventListener("click", () => {
      select(i);
      stage.classList.contains("is-full") || stage.scrollIntoView({ block: "nearest", behavior: reduceMotion ? "auto" : "smooth" });
    });
    team.append(b);
    return b;
  });

  function select(i) {
    const n = QH_EQUIPE.length;
    if (current < 0) opener = document.activeElement;
    current = (i + n) % n;
    const e = QH_EQUIPE[current];
    $(".visit__name", card).textContent = label(e);
    const sub = $(".visit__role", card);
    sub.textContent = e.specialite; sub.hidden = !e.nom;
    $(".visit__text", card).textContent = e.texte;
    $(".visit__skills", card).replaceChildren(...e.prestations.map((p) => Object.assign(document.createElement("li"), { textContent: p })));
    const btn = $(".visit__choose", card);
    $(".btn__text", btn).textContent = current === chosen ? "Prendre rendez vous" : "Choisir";
    card.hidden = false;
    stage.classList.add("has-card");
    views.forEach((v) => v.removeAttribute("aria-current"));
    salon && salon.goStylist(current);
    $(".visit__name", card).focus({ preventScroll: true });
  }
  function closeCard(back) {
    if (current < 0) return;
    current = -1;
    card.hidden = true;
    stage.classList.remove("has-card");
    salon && salon.clearFocus();
    if (back) {
      goView("coiffeurs");
      opener && opener.isConnected && !opener.hidden ? opener.focus({ preventScroll: true }) : stage.focus({ preventScroll: true });
    }
  }
  function goView(name) {
    closeCard(false);
    views.forEach((v) => (v.dataset.view === name ? v.setAttribute("aria-current", "true") : v.removeAttribute("aria-current")));
    salon && salon.goView(name);
  }

  $(".visit__close", card).addEventListener("click", () => closeCard(true));
  $(".visit__prev", card).addEventListener("click", () => select(current - 1));
  $(".visit__next", card).addEventListener("click", () => select(current + 1));
  views.forEach((v) => v.addEventListener("click", () => goView(v.dataset.view)));

  /* ---------------------------------------------------------- Choix → rendez-vous */
  $(".visit__choose", card).addEventListener("click", () => {
    chosen = current;
    const e = QH_EQUIPE[chosen];
    teamEls.forEach((b, i) => b.setAttribute("aria-pressed", String(i === chosen)));
    tagEls.forEach((b, i) => b.classList.toggle("is-chosen", i === chosen));
    $(".choice__name", choice).textContent = label(e);
    const body = `Bonjour,\n\nJe souhaite prendre rendez-vous avec : ${label(e)}${e.nom ? ` (${e.specialite.toLowerCase()})` : ""}.\n\nPrestation : \nJour et heure souhaités : \nTéléphone : \n\nMerci !`;
    $(".choice__mail", choice).href = `mailto:${MAIL}?subject=${encodeURIComponent(`Rendez-vous : ${label(e)}`)}&body=${encodeURIComponent(body)}`;
    choice.hidden = false;
    setFull(false);
    window.ScrollTrigger && window.ScrollTrigger.refresh();
    const target = $("#rendez-vous");
    window.QH ? window.QH.scrollTo(target) : target.scrollIntoView();
    choice.focus({ preventScroll: true });
  });

  /* ---------------------------------------------------------- Plein écran */
  function setFull(on) {
    if (stage.classList.contains("is-full") === on) return;
    stage.classList.toggle("is-full", on);
    document.documentElement.classList.toggle("visit-open", on);
    full.setAttribute("aria-pressed", String(on));
    $("span", full).textContent = on ? "Quitter" : "Plein écran";
    if (window.QH) on ? window.QH.lenis.stop() : window.QH.lenis.start();
  }
  full.addEventListener("click", () => { load(); setFull(!stage.classList.contains("is-full")); });
  window.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (current >= 0 && stage.contains(document.activeElement)) closeCard(true);
    else setFull(false);
  });

  /* ---------------------------------------------------------- Chargement à la demande */
  const script = (src) => new Promise((ok, ko) => {
    const s = document.createElement("script");
    s.src = src; s.onload = ok; s.onerror = ko; document.head.append(s);
  });

  function load() {
    if (loading) return loading;
    status.textContent = "Ouverture du salon…";
    loading = Promise.all([
      script("vendor/three.custom.min.js").then(() => script("assets/js/salon3d.js?v=1")),
      document.fonts ? document.fonts.load('500 40px "Maven Pro"', "QUEMEN’HAIR À").catch(() => {}) : null,
    ]).then(() => new Promise((r) => setTimeout(r, 30))).then(() => {
      salon = window.createSalon3D(canvas, {
        equipe: QH_EQUIPE, reduceMotion,
        onSelect: select,
        onWalk: () => { closeCard(false); views.forEach((v) => v.removeAttribute("aria-current")); },
        onLabels: (list) => list.forEach((p, i) => {
          const el = tagEls[i], show = p.visible && current < 0;
          if (el.hidden === show) el.hidden = !show;
          if (show) el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`;
        }),
      });
      bind();
      stage.classList.add("is-ready");
      status.textContent = "";
      if (current >= 0) salon.goStylist(current);
    }).catch((err) => {
      console.error(err);
      // sans WebGL : la photo reste affichée et l'équipe reste accessible
      stage.classList.add("is-static");
      status.textContent = "La visite 3D n’est pas disponible sur cet appareil. Vous pouvez quand même choisir votre coiffeur ci-dessous.";
    });
    return loading;
  }

  function bind() {
    const fit = () => salon.resize(stage.clientWidth, stage.clientHeight);
    new ResizeObserver(fit).observe(stage); fit();

    let onScreen = true;
    const sync = () => (onScreen && !document.hidden ? salon.start() : salon.stop());
    new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; sync(); }).observe(stage);
    document.addEventListener("visibilitychange", sync);
    sync();

    /* Glisser = regarder autour, toucher le sol = avancer */
    let drag = null;
    const at = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    canvas.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || drag) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 };
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener("pointermove", (e) => {
      if (drag && e.pointerId === drag.id) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        drag.moved += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY;
        if (drag.moved > 6) {
          const k = 2.1 / Math.max(500, canvas.clientWidth);
          canvas.classList.add("is-dragging"); salon.turn(dx * k, dy * k);
        }
      } else if (e.pointerType === "mouse") {
        canvas.classList.toggle("is-hot", salon.hoverAt(...at(e)));
      }
    });
    const end = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const click = e.type === "pointerup" && drag.moved <= 6;
      drag = null; canvas.classList.remove("is-dragging");
      if (click) salon.tap(...at(e));
    };
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
    canvas.addEventListener("pointerleave", () => salon.hoverAt(null));

    /* Clavier : flèches */
    stage.addEventListener("keydown", (e) => {
      if (e.target !== stage) return;
      const act = { ArrowLeft: () => salon.turn(0.2, 0), ArrowRight: () => salon.turn(-0.2, 0), ArrowUp: () => salon.step(0.8), ArrowDown: () => salon.step(-0.8) }[e.key];
      if (act) { e.preventDefault(); act(); }
    });
  }

  // la 3D ne se charge que lorsqu'on s'approche de la section
  const near = new IntersectionObserver(([e]) => { if (e.isIntersecting) { near.disconnect(); load(); } }, { rootMargin: "600px 0px" });
  near.observe(stage);
})();
