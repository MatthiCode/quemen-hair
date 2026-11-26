/* ============================================================
   QUEMEN'HAIR — animations (GSAP + ScrollTrigger + SplitText + Lenis)
   ============================================================ */
(() => {
  "use strict";

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];

  const yearEl = $("#year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  gsap.registerPlugin(ScrollTrigger, SplitText);

  const loader = $(".loader");
  const header = $("[data-header]");

  /* ----------------------------------------------------------
     Lenis — scroll fluide, synchronisé avec GSAP
     ---------------------------------------------------------- */
  let lenis = null;
  if (!reduceMotion) {
    lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.95, smoothWheel: true });
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    lenis.stop(); // débloqué à la fin du préchargeur
  }

  const scrollTo = (target, opts = {}) => {
    const el = typeof target === "string" ? $(target) : target;
    if (!el) return;
    const offset = el.id === "salon" || el.id === "contact" ? 0 : -(header.offsetHeight + 24);
    if (lenis) lenis.scrollTo(el.id === "salon" ? 0 : el, { offset, duration: 1.6, easing: (t) => 1 - Math.pow(1 - t, 4), ...opts });
    else el.scrollIntoView({ behavior: "auto" });
  };

  /* ----------------------------------------------------------
     Navigation : ancres + en-tête qui se cache au scroll
     ---------------------------------------------------------- */
  let menuOpen = false;

  $$("[data-scroll-to]").forEach((a) =>
    a.addEventListener("click", (e) => {
      e.preventDefault();
      const target = a.dataset.scrollTo;
      if (menuOpen) {
        closeMenu().then(() => scrollTo(target));
      } else {
        scrollTo(target);
      }
    })
  );

  if (lenis) {
    let hidden = false;
    lenis.on("scroll", ({ scroll, direction }) => {
      if (menuOpen) return;
      if (direction === 1 && scroll > 220 && !hidden) {
        hidden = true;
        gsap.to(header, { yPercent: -110, duration: 0.6, ease: "power3.out", overwrite: "auto" });
      } else if ((direction === -1 || scroll <= 220) && hidden) {
        hidden = false;
        gsap.to(header, { yPercent: 0, duration: 0.6, ease: "power3.out", overwrite: "auto" });
      }
    });
  }

  /* Menu mobile */
  const burger = $(".burger");
  const menu = $(".menu");
  const menuLinks = $$(".menu__nav a span, .menu .btn");

  function openMenu() {
    menuOpen = true;
    burger.setAttribute("aria-expanded", "true");
    burger.setAttribute("aria-label", "Fermer le menu");
    menu.setAttribute("aria-hidden", "false");
    lenis && lenis.stop();
    document.documentElement.style.overflow = "hidden";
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
    document.documentElement.style.overflow = "";
    lenis && lenis.start();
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
     Hero slider
     ---------------------------------------------------------- */
  const slides = $$(".slide");
  const bars = $$(".bar");
  const SLIDE_TIME = 5.5;
  let current = 0;
  let progressTween = null;
  let sliderStarted = false;

  slides.forEach((s, i) => gsap.set(s, { opacity: i === 0 ? 1 : 0, zIndex: i === 0 ? 2 : 1 }));
  gsap.set(slides[0].firstElementChild, { scale: 1 });

  function runProgress(i) {
    bars.forEach((b, k) => {
      const fill = $("i", b);
      if (k !== i) gsap.to(fill, { scaleX: 0, duration: 0.3, overwrite: true, transformOrigin: "right" });
    });
    if (progressTween) progressTween.kill();
    const fill = $("i", bars[i]);
    gsap.set(fill, { scaleX: 0, transformOrigin: "left" });
    if (reduceMotion) { gsap.set(fill, { scaleX: 1 }); return; }
    progressTween = gsap.to(fill, {
      scaleX: 1, duration: SLIDE_TIME, ease: "none",
      onComplete: () => goTo((current + 1) % slides.length),
    });
  }

  function goTo(next) {
    if (next === current && sliderStarted) { return; }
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

  /* ----------------------------------------------------------
     Intro (préchargeur → révélation du hero)
     ---------------------------------------------------------- */
  const heroFrame = $(".hero__frame");
  const heroImg0 = slides[0].firstElementChild;

  function startSite() {
    sliderStarted = true;
    runProgress(0);
    lenis && lenis.start();
    ScrollTrigger.refresh();
  }

  if (reduceMotion) {
    loader.remove();
    startSite();
  } else {
    gsap.set(heroFrame, { clipPath: "inset(0% 0% 100% 0%)" });
    gsap.set(heroImg0, { scale: 1.25 });
    gsap.set(header, { yPercent: -110 });
    gsap.set($(".hero__progress"), { opacity: 0, y: 20 });
    gsap.set(".loader__logo span", { yPercent: 105 });

    const minTime = new Promise((r) => setTimeout(r, 1500));
    const ready = new Promise((r) => {
      const done = () => r();
      if (heroImg0.complete) done(); else heroImg0.addEventListener("load", done, { once: true });
      setTimeout(done, 4000);
    });
    const fontsReady = (document.fonts && document.fonts.ready) || Promise.resolve();

    gsap.timeline()
      .to(".loader__logo span", { yPercent: 0, duration: 1.1, ease: "power4.out" }, 0.1)
      .to(".loader__bar i", { scaleX: 1, duration: 1.4, ease: "power2.inOut" }, 0.1);

    Promise.all([minTime, ready, fontsReady]).then(() => {
      const tl = gsap.timeline({ onComplete: () => { loader.remove(); } });
      tl.to(".loader__logo span", { yPercent: -105, duration: 0.7, ease: "power3.in" })
        .to(".loader__bar", { opacity: 0, duration: 0.3 }, "<")
        .to(loader, { yPercent: -100, duration: 1.1, ease: "power4.inOut" }, "-=0.1")
        .to(heroFrame, { clipPath: "inset(0% 0% 0% 0%)", duration: 1.4, ease: "power4.inOut" }, "-=0.85")
        .to(heroImg0, { scale: 1, duration: 2.2, ease: "power3.out" }, "<")
        .to(header, { yPercent: 0, duration: 1, ease: "power3.out" }, "-=1.1")
        .from(".logo, .nav__link", { y: -16, opacity: 0, duration: 0.9, ease: "power3.out", stagger: 0.08 }, "<")
        .to(".hero__progress", { opacity: 1, y: 0, duration: 0.9, ease: "power3.out" }, "-=0.9")
        .add(startSite, "-=0.9");
    });
  }

  if (reduceMotion) return; // pas d'animations de scroll en mode « mouvement réduit »

  /* ----------------------------------------------------------
     Parallaxe du hero
     ---------------------------------------------------------- */
  gsap.to(".hero__slides", {
    y: () => heroFrame.offsetHeight * 0.07,
    ease: "none",
    scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true, invalidateOnRefresh: true },
  });

  /* ----------------------------------------------------------
     Titres & textes : révélation ligne par ligne
     ---------------------------------------------------------- */
  $$("[data-split]").forEach((el) => {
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
          scrollTrigger: { trigger: el, start: "top 88%", toggleActions: "play none none none" },
        });
      },
    });
  });

  /* ----------------------------------------------------------
     Image « Qui sommes nous » : rideau + parallaxe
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

  /* ----------------------------------------------------------
     Cartes des prestations
     ---------------------------------------------------------- */
  const cards = $$(".card");
  cards.forEach((card, i) => {
    const media = $(".card__media", card);
    const img = $("img", card);
    const label = $(".card__label span", card);

    gsap.set(label, { yPercent: 110 });
    gsap.set($(".card__label", card), { overflow: "hidden", paddingBottom: ".12em" });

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

    // Légère parallaxe décalée selon la colonne
    gsap.fromTo(card, { y: i === 1 ? 30 : 0 }, {
      y: i === 1 ? -30 : 0, ease: "none",
      scrollTrigger: { trigger: ".cards", start: "top bottom", end: "bottom top", scrub: true },
    });

    // Hover
    if (finePointer) {
      card.addEventListener("mouseenter", () => gsap.to(img, { scale: 1.09, duration: 1.2, ease: "power3.out", overwrite: "auto" }));
      card.addEventListener("mouseleave", () => gsap.to(img, { scale: 1, duration: 1.2, ease: "power3.out", overwrite: "auto" }));
    }
  });

  /* ----------------------------------------------------------
     Bouton « Rendez vous » : apparition + effet magnétique
     ---------------------------------------------------------- */
  const btn = $(".cta .btn");
  gsap.from(btn, {
    y: 50, opacity: 0, duration: 1.1, ease: "power4.out",
    scrollTrigger: { trigger: btn, start: "top 95%" },
  });

  if (finePointer) {
    $$("[data-magnetic]").forEach((el) => {
      const text = $(".btn__text", el);
      const xTo = gsap.quickTo(el, "x", { duration: 0.8, ease: "elastic.out(1, 0.5)" });
      const yTo = gsap.quickTo(el, "y", { duration: 0.8, ease: "elastic.out(1, 0.5)" });
      const txTo = gsap.quickTo(text, "x", { duration: 0.8, ease: "elastic.out(1, 0.5)" });
      const tyTo = gsap.quickTo(text, "y", { duration: 0.8, ease: "elastic.out(1, 0.5)" });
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
     Pied de page
     ---------------------------------------------------------- */
  gsap.from(".footer__col", {
    y: 60, opacity: 0, duration: 1.2, ease: "power4.out", stagger: 0.12,
    scrollTrigger: { trigger: ".footer__inner", start: "top 85%" },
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

  /* Recalcul quand tout est chargé */
  window.addEventListener("load", () => ScrollTrigger.refresh());
})();
