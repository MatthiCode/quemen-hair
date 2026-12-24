/* ============================================================
   QUEMEN'HAIR — animations (GSAP + ScrollTrigger + SplitText + Lenis)
   Script commun à toutes les pages.
   ============================================================ */
(() => {
  "use strict";

  const root = document.documentElement;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];

  const loader = $(".loader");
  const curtain = $(".curtain");
  const header = $("[data-header]");
  const hero = $(".hero");
  const heroFrame = $(".hero__frame");

  const firstVisit = root.classList.contains("first-visit");
  const useLoader = !!(firstVisit && loader && hero);
  const useCurtain = !firstVisit && !!curtain;
  try { sessionStorage.setItem("qh", "1"); } catch (e) { /* stockage indisponible */ }

  const yearEl = $("#year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  /* ----------------------------------------------------------
     Mouvement réduit : on garde la navigation, sans animation
     ---------------------------------------------------------- */
  if (reduceMotion) {
    loader && loader.remove();
    curtain && curtain.remove();
    initMenuBasic();
    initSliderBasic();
    return;
  }

  gsap.registerPlugin(ScrollTrigger, SplitText);

  /* ----------------------------------------------------------
     Lenis — scroll fluide, synchronisé avec GSAP
     ---------------------------------------------------------- */
  const lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.95, smoothWheel: true });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  lenis.stop(); // débloqué à la fin de l'intro

  const scrollTo = (target, opts = {}) => {
    const el = typeof target === "string" ? $(target) : target;
    if (!el) return;
    const top = !el.id || el.id === "top";
    lenis.scrollTo(top ? 0 : el, {
      offset: top ? 0 : -(header.offsetHeight + 24),
      duration: 1.6,
      easing: (t) => 1 - Math.pow(1 - t, 4),
      ...opts,
    });
  };

  window.QH = { lenis, scrollTo }; // utilisé par la visite 3D (visite.js)

  /* ----------------------------------------------------------
     Navigation entre les pages (rideau rose)
     ---------------------------------------------------------- */
  const normalize = (p) => p.replace(/index\.html$/, "").replace(/\/$/, "");
  let leaving = false;

  function leave(href) {
    if (leaving) return;
    leaving = true;
    lenis.stop();
    if (!curtain) { location.href = href; return; }
    gsap.set(curtain, { display: "grid" });
    gsap.fromTo(curtain, { yPercent: 100 }, {
      yPercent: 0, duration: 0.85, ease: "power4.inOut",
      onComplete: () => { location.href = href; },
    });
  }

  let menuOpen = false;

  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[href]");
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    if (a.target && a.target !== "_self") return;
    let u;
    try { u = new URL(a.href, location.href); } catch (err) { return; }
    if (u.protocol !== location.protocol || u.host !== location.host) return; // mailto:, tel:, externe…

    const samePage = normalize(u.pathname) === normalize(location.pathname);
    e.preventDefault();

    if (samePage) {
      const go = () => (u.hash ? scrollTo(u.hash) : scrollTo("#top"));
      menuOpen ? closeMenu().then(go) : go();
    } else {
      if (menuOpen) { menuOpen = false; }
      leave(u.href);
    }
  });

  window.addEventListener("pageshow", (e) => {
    if (e.persisted) { // retour arrière depuis le cache du navigateur
      leaving = false;
      curtain && gsap.set(curtain, { display: "none" });
      lenis.start();
    }
  });

  /* En-tête : se cache en descendant, réapparaît en remontant */
  let headerHidden = false;
  lenis.on("scroll", ({ scroll, direction }) => {
    if (menuOpen) return;
    if (direction === 1 && scroll > 220 && !headerHidden) {
      headerHidden = true;
      gsap.to(header, { yPercent: -110, duration: 0.6, ease: "power3.out", overwrite: "auto" });
    } else if ((direction === -1 || scroll <= 220) && headerHidden) {
      headerHidden = false;
      gsap.to(header, { yPercent: 0, duration: 0.6, ease: "power3.out", overwrite: "auto" });
    }
  });

  /* ----------------------------------------------------------
     Menu mobile
     ---------------------------------------------------------- */
  const burger = $(".burger");
  const menu = $(".menu");
  const menuLinks = $$(".menu__nav a span, .menu .btn");

  function openMenu() {
    menuOpen = true;
    burger.setAttribute("aria-expanded", "true");
    burger.setAttribute("aria-label", "Fermer le menu");
    menu.setAttribute("aria-hidden", "false");
    lenis.stop();
    gsap.set(menu, { visibility: "visible" });
    gsap.timeline()
      .to(menu, { clipPath: "inset(0 0 0% 0)", duration: 0.9, ease: "power4.inOut" })
      .fromTo(menuLinks, { yPercent: 110, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.9, ease: "power4.out", stagger: 0.07 }, "-=0.45");
  }

  function closeMenu() {
    menuOpen = false;
    burger.setAttribute("aria-expanded", "false");
    burger.setAttribute("aria-label", "Ouvrir le menu");
    menu.setAttribute("aria-hidden", "true");
    lenis.start();
    return new Promise((resolve) => {
      gsap.to(menu, {
        clipPath: "inset(0 0 100% 0)", duration: 0.7, ease: "power4.inOut",
        onComplete: () => { gsap.set(menu, { visibility: "hidden" }); resolve(); },
      });
    });
  }

  burger.addEventListener("click", () => (menuOpen ? closeMenu() : openMenu()));
  window.addEventListener("keydown", (e) => { if (e.key === "Escape" && menuOpen) closeMenu(); });
  window.matchMedia("(min-width: 901px)").addEventListener("change", (e) => { if (e.matches && menuOpen) closeMenu(); });

  /* ----------------------------------------------------------
     Hero slider (page d'accueil)
     ---------------------------------------------------------- */
  const slides = $$(".slide");
  const bars = $$(".bar");
  const SLIDE_TIME = 5.5;
  let current = 0;
  let progressTween = null;
  let sliderStarted = false;

  if (hero) {
    slides.forEach((s, i) => gsap.set(s, { opacity: i === 0 ? 1 : 0, zIndex: i === 0 ? 2 : 1 }));

    const runProgress = (i) => {
      bars.forEach((b, k) => {
        if (k !== i) gsap.to($("i", b), { scaleX: 0, duration: 0.3, overwrite: true, transformOrigin: "right" });
      });
      if (progressTween) progressTween.kill();
      const fill = $("i", bars[i]);
      gsap.set(fill, { scaleX: 0, transformOrigin: "left" });
      progressTween = gsap.to(fill, {
        scaleX: 1, duration: SLIDE_TIME, ease: "none",
        onComplete: () => goTo((current + 1) % slides.length),
      });
    };

    function goTo(next) {
      if (next === current && sliderStarted) return;
      const from = slides[current];
      const to = slides[next];
      const toImg = to.firstElementChild;
      const fromImg = from.firstElementChild;

      bars.forEach((b, k) => {
        b.classList.toggle("is-active", k === next);
        b.setAttribute("aria-selected", k === next ? "true" : "false");
      });

      if (sliderStarted) {
        gsap.set(to, { zIndex: 3, opacity: 0 });
        gsap.set(from, { zIndex: 2 });
        gsap.fromTo(toImg, { scale: 1.18 }, { scale: 1, duration: 2.2, ease: "power3.out", overwrite: true });
        gsap.to(to, { opacity: 1, duration: 1.2, ease: "power2.inOut", overwrite: "auto" });
        gsap.to(fromImg, { scale: 1.06, duration: 1.6, ease: "power2.out", overwrite: true });
        gsap.to(from, { opacity: 0, duration: 0.01, delay: 1.25, overwrite: "auto", onComplete: () => gsap.set(from, { zIndex: 1 }) });
      }
      current = next;
      runProgress(next);
    }

    bars.forEach((b, i) => b.addEventListener("click", () => goTo(i)));
    hero.__start = () => { sliderStarted = true; runProgress(0); };
  }

  /* ----------------------------------------------------------
     Intro : préchargeur (1re visite) ou rideau (pages suivantes)
     ---------------------------------------------------------- */
  const heroImg0 = hero ? slides[0].firstElementChild : null;

  function startSite() {
    hero && hero.__start && hero.__start();
    lenis.start();
    ScrollTrigger.refresh();
    if (location.hash && $(location.hash)) scrollTo(location.hash, { immediate: true });
    curtain && gsap.set(curtain, { display: "none" });
  }

  gsap.set(header, { yPercent: -110 });
  if (hero) {
    gsap.set(heroFrame, { clipPath: "inset(0% 0% 100% 0%)" });
    gsap.set(heroImg0, { scale: 1.25 });
    gsap.set($(".hero__progress"), { opacity: 0, y: 20 });
  }

  const introDelay = useLoader ? 3 : useCurtain ? 0.75 : 0.25;

  function playIntro() {
    const tl = gsap.timeline({ onComplete: () => loader && loader.remove() });

    if (useLoader) {
      tl.to(".loader__logo span", { yPercent: -105, duration: 0.7, ease: "power3.in" })
        .to(".loader__bar", { opacity: 0, duration: 0.3 }, "<")
        .to(loader, { yPercent: -100, duration: 1.1, ease: "power4.inOut" }, "-=0.1");
      tl.addLabel("reveal", "-=0.85");
    } else if (useCurtain) {
      tl.to(curtain, { yPercent: -100, duration: 1, ease: "power4.inOut" });
      tl.addLabel("reveal", "-=0.55");
    } else {
      tl.addLabel("reveal", 0);
    }

    tl.to(header, { yPercent: 0, duration: 1, ease: "power3.out" }, "reveal")
      .from(".logo, .nav__link", { y: -16, opacity: 0, duration: 0.9, ease: "power3.out", stagger: 0.08 }, "reveal");

    if (hero) {
      tl.to(heroFrame, { clipPath: "inset(0% 0% 0% 0%)", duration: 1.4, ease: "power4.inOut" }, "reveal")
        .to(heroImg0, { scale: 1, duration: 2.2, ease: "power3.out" }, "reveal")
        .to(".hero__progress", { opacity: 1, y: 0, duration: 0.9, ease: "power3.out" }, "reveal+=0.9");
    }
    tl.add(startSite, "reveal+=0.9");
  }

  if (useLoader) {
    gsap.set(".loader__logo span", { yPercent: 105 });
    gsap.timeline()
      .to(".loader__logo span", { yPercent: 0, duration: 1.1, ease: "power4.out" }, 0.1)
      .to(".loader__bar i", { scaleX: 1, duration: 1.4, ease: "power2.inOut" }, 0.1);

    const minTime = new Promise((r) => setTimeout(r, 1500));
    const imgReady = new Promise((r) => {
      if (heroImg0.complete) r(); else heroImg0.addEventListener("load", r, { once: true });
      setTimeout(r, 4000);
    });
    const fontsReady = (document.fonts && document.fonts.ready) || Promise.resolve();
    Promise.all([minTime, imgReady, fontsReady]).then(playIntro);
  } else {
    const fontsReady = (document.fonts && document.fonts.ready) || Promise.resolve();
    Promise.race([fontsReady, new Promise((r) => setTimeout(r, 1200))]).then(playIntro);
  }

  /* ----------------------------------------------------------
     Parallaxe du hero
     ---------------------------------------------------------- */
  if (hero) {
    gsap.to(".hero__slides", {
      y: () => heroFrame.offsetHeight * 0.07,
      ease: "none",
      scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true, invalidateOnRefresh: true },
    });
  }

  /* ----------------------------------------------------------
     Titres & textes : révélation ligne par ligne
     ---------------------------------------------------------- */
  $$("[data-split]").forEach((el) => {
    const inHero = !!el.closest(".page-hero");
    SplitText.create(el, {
      type: "lines",
      mask: "lines",
      autoSplit: true,
      onSplit(self) {
        return gsap.from(self.lines, {
          yPercent: 115,
          duration: 1.2,
          ease: "power4.out",
          stagger: 0.09,
          delay: inHero ? introDelay + 0.2 : 0,
          scrollTrigger: { trigger: el, start: "top 88%", toggleActions: "play none none none" },
        });
      },
    });
  });

  /* ----------------------------------------------------------
     Images : rideau + parallaxe
     ---------------------------------------------------------- */
  $$("[data-reveal]").forEach((box) => {
    const img = $("img", box);
    gsap.fromTo(box, { clipPath: "inset(0% 100% 0% 0%)" }, {
      clipPath: "inset(0% 0% 0% 0%)", duration: 1.5, ease: "power4.inOut",
      scrollTrigger: { trigger: box, start: "top 85%" },
    });
    gsap.fromTo(img, { scale: 1.35 }, {
      scale: 1, duration: 2, ease: "power3.out",
      scrollTrigger: { trigger: box, start: "top 85%" },
    });
    gsap.fromTo(img, { yPercent: -5 }, {
      yPercent: 5, ease: "none",
      scrollTrigger: { trigger: box, start: "top bottom", end: "bottom top", scrub: true },
    });
  });

  /* Blocs qui montent en douceur */
  const fades = $$("[data-fade]");
  if (fades.length) {
    gsap.set(fades, { opacity: 0, y: 50 });
    ScrollTrigger.batch(fades, {
      start: "top 92%",
      once: true,
      onEnter: (batch) => gsap.to(batch, { opacity: 1, y: 0, duration: 1.1, ease: "power4.out", stagger: 0.12 }),
    });
  }

  /* ----------------------------------------------------------
     Cartes des prestations
     ---------------------------------------------------------- */
  $$(".card").forEach((card, i) => {
    const media = $(".card__media", card);
    const img = $("img", card);
    const label = $(".card__label span", card);

    gsap.set(label, { yPercent: 110 });
    gsap.set($(".card__label", card), { overflow: "hidden", paddingBottom: ".12em" });
    // état de départ posé tout de suite : l'image ne doit pas être visible avant son animation
    gsap.set(media, { clipPath: "inset(100% 0% 0% 0%)", y: 60 });
    gsap.set(img, { scale: 1.4 });

    ScrollTrigger.create({
      trigger: card,
      start: "top 88%",
      once: true,
      onEnter: () => {
        const tl = gsap.timeline({ delay: i * 0.12 });
        tl.fromTo(media, { clipPath: "inset(100% 0% 0% 0%)", y: 60 }, { clipPath: "inset(0% 0% 0% 0%)", y: 0, duration: 1.4, ease: "power4.out" })
          .fromTo(img, { scale: 1.4 }, { scale: 1, duration: 1.8, ease: "power3.out" }, 0)
          .to(label, { yPercent: 0, duration: 1, ease: "power4.out" }, 0.5);
      },
    });

    gsap.fromTo(card, { y: i === 1 ? 30 : 0 }, {
      y: i === 1 ? -30 : 0, ease: "none",
      scrollTrigger: { trigger: ".cards", start: "top bottom", end: "bottom top", scrub: true },
    });

    if (finePointer) {
      card.addEventListener("mouseenter", () => gsap.to(img, { scale: 1.09, duration: 1.2, ease: "power3.out", overwrite: "auto" }));
      card.addEventListener("mouseleave", () => gsap.to(img, { scale: 1, duration: 1.2, ease: "power3.out", overwrite: "auto" }));
    }
  });

  /* ----------------------------------------------------------
     Boutons : apparition + effet magnétique
     ---------------------------------------------------------- */
  $$(".cta .btn").forEach((btn) => {
    gsap.from(btn, {
      y: 50, opacity: 0, duration: 1.1, ease: "power4.out",
      scrollTrigger: { trigger: btn, start: "top 95%" },
    });
  });

  if (finePointer) {
    $$("[data-magnetic]").forEach((el) => {
      const text = $(".btn__text", el);
      const ease = "elastic.out(1, 0.5)";
      const xTo = gsap.quickTo(el, "x", { duration: 0.8, ease });
      const yTo = gsap.quickTo(el, "y", { duration: 0.8, ease });
      const txTo = gsap.quickTo(text, "x", { duration: 0.8, ease });
      const tyTo = gsap.quickTo(text, "y", { duration: 0.8, ease });
      el.addEventListener("mousemove", (e) => {
        const r = el.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2);
        const dy = e.clientY - (r.top + r.height / 2);
        xTo(dx * 0.25); yTo(dy * 0.35);
        txTo(dx * 0.12); tyTo(dy * 0.15);
      });
      el.addEventListener("mouseleave", () => { xTo(0); yTo(0); txTo(0); tyTo(0); });
    });
  }

  /* ----------------------------------------------------------
     Formulaire « Nous rejoindre » → e-mail pré-rempli
     ---------------------------------------------------------- */
  const form = $("#join-form");
  if (form) {
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const d = new FormData(form);
      const subject = encodeURIComponent(`Candidature — ${d.get("nom")}`);
      const body = encodeURIComponent(`${d.get("message")}\n\n${d.get("nom")}\n${d.get("email")}`);
      location.href = `mailto:${form.dataset.to}?subject=${subject}&body=${body}`;
    });
  }

  /* ----------------------------------------------------------
     Pied de page
     ---------------------------------------------------------- */
  gsap.from(".footer__col", {
    y: 60, opacity: 0, duration: 1.2, ease: "power4.out", stagger: 0.12,
    scrollTrigger: { trigger: ".footer__inner", start: "top 90%" },
  });

  /* ----------------------------------------------------------
     Curseur personnalisé
     ---------------------------------------------------------- */
  if (finePointer) {
    const cursor = $(".cursor");
    const label = $(".cursor__label");
    const xTo = gsap.quickTo(cursor, "x", { duration: 0.35, ease: "power3.out" });
    const yTo = gsap.quickTo(cursor, "y", { duration: 0.35, ease: "power3.out" });
    gsap.set(cursor, { x: -100, y: -100 });

    window.addEventListener("mousemove", (e) => { xTo(e.clientX); yTo(e.clientY); }, { passive: true });
    document.addEventListener("mouseleave", () => gsap.to(cursor, { scale: 0, duration: 0.3 }));
    document.addEventListener("mouseenter", () => gsap.to(cursor, { scale: 1, duration: 0.3 }));

    const grow = (size, text, blend) => {
      label.textContent = text || "";
      cursor.style.mixBlendMode = blend;
      gsap.to(cursor, { width: size, height: size, marginTop: -size / 2, marginLeft: -size / 2, duration: 0.5, ease: "power3.out" });
      gsap.to(label, { opacity: text ? 1 : 0, duration: 0.3 });
    };

    $$("[data-cursor]").forEach((el) => {
      el.addEventListener("mouseenter", () => grow(96, el.dataset.cursor, "normal"));
      el.addEventListener("mouseleave", () => grow(14, "", "multiply"));
    });
    $$("a, button").forEach((el) => {
      if (el.hasAttribute("data-cursor")) return;
      el.addEventListener("mouseenter", () => gsap.to(cursor, { scale: 2.4, duration: 0.4, ease: "power3.out" }));
      el.addEventListener("mouseleave", () => gsap.to(cursor, { scale: 1, duration: 0.4, ease: "power3.out" }));
    });
  }

  window.addEventListener("load", () => ScrollTrigger.refresh());

  /* ----------------------------------------------------------
     Versions simplifiées (mouvement réduit)
     ---------------------------------------------------------- */
  function initMenuBasic() {
    const b = $(".burger");
    const m = $(".menu");
    if (!b || !m) return;
    m.style.clipPath = "none";
    b.addEventListener("click", () => {
      const open = b.getAttribute("aria-expanded") === "true";
      b.setAttribute("aria-expanded", String(!open));
      m.style.visibility = open ? "hidden" : "visible";
      m.setAttribute("aria-hidden", String(open));
    });
  }

  function initSliderBasic() {
    const sl = $$(".slide");
    const br = $$(".bar");
    br.forEach((b, i) => b.addEventListener("click", () => {
      sl.forEach((s, k) => { s.style.opacity = k === i ? 1 : 0; });
      br.forEach((x, k) => {
        x.classList.toggle("is-active", k === i);
        x.setAttribute("aria-selected", String(k === i));
        $("i", x).style.transform = k === i ? "scaleX(1)" : "scaleX(0)";
      });
    }));
    if (br[0]) $("i", br[0]).style.transform = "scaleX(1)";
  }
})();
