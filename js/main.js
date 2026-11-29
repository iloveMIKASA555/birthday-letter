(() => {
  "use strict";

  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const lerp = (from, to, amount) => from + (to - from) * amount;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");

  const body = document.body;
  const world = $("#world");
  const intro = $("#intro");
  const openButton = $("#openLetter");
  const skipButton = $("#skipIntro");
  const envelope = $("#envelope");
  const paper = $("#paper");
  const paperWrap = $("#paperWrap");
  const letterSection = $("#letterSection");
  const letterBody = $("#letterBody");
  const ending = $("#ending");
  const scrollCue = $("#scrollCue");
  const routeFill = $("#routeFill");
  const routeShip = $("#routeShip");
  const routePercent = $("#routePercent");
  const replayButton = $("#replay");
  const particlesHost = $("#worldParticles");

  let introOpened = false;
  let effectsStarted = false;
  let scrollQueued = false;
  let parallaxQueued = false;
  let parallaxX = 0;
  let parallaxY = 0;
  let targetX = 0;
  let targetY = 0;
  let cachedEndingStart = 0;
  let cachedEndingLength = 1;
  let cachedLetterLength = 1;

  if ("scrollRestoration" in history) {
    history.scrollRestoration = "manual";
  }

  window.scrollTo(0, 0);

  /* =======================================================
     Lightweight scroll timeline
     ======================================================= */

  const smoothstep = (edge0, edge1, x) => {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  };

  function measure() {
    cachedEndingStart = ending.offsetTop;
    cachedEndingLength = Math.max(1, ending.offsetHeight - window.innerHeight);
    cachedLetterLength = Math.max(1, letterSection.offsetHeight - window.innerHeight);
  }

  function updateScrollTimeline() {
    scrollQueued = false;

    const scrollY = window.scrollY;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const globalProgress = clamp(scrollY / maxScroll, 0, 1);
    const endingProgress = clamp((scrollY - cachedEndingStart) / cachedEndingLength, 0, 1);
    const letterProgress = clamp(scrollY / cachedLetterLength, 0, 1);

    const sunEase = smoothstep(0, 1, endingProgress);
    const shipEase = smoothstep(0, 0.92, endingProgress);
    const sunsetAmount = smoothstep(0.01, 0.82, endingProgress);

    const worldScale = 1.005 + letterProgress * 0.02 - smoothstep(0.02, 0.78, endingProgress) * 0.045;

    world.style.setProperty("--world-scale", worldScale.toFixed(4));
    world.style.setProperty("--sunset", sunsetAmount.toFixed(4));
    world.style.setProperty("--sun-x", `${(-11 * sunEase).toFixed(3)}vw`);
    world.style.setProperty("--sun-y", `${(29 * sunEase).toFixed(3)}vh`);
    const shipTravel = window.innerWidth <= 600 ? 28 : 16;
    world.style.setProperty("--ship-x", `${(shipTravel * shipEase).toFixed(3)}vw`);
    world.style.setProperty("--ship-y", `${(-3.4 * shipEase).toFixed(3)}vh`);
    world.style.setProperty("--ship-scale", (1 - 0.5 * shipEase).toFixed(4));

    if (routeFill) routeFill.style.height = `${(globalProgress * 100).toFixed(2)}%`;
    if (routeShip) routeShip.style.top = `${(globalProgress * 100).toFixed(2)}%`;
    if (routePercent) routePercent.textContent = String(Math.round(globalProgress * 100)).padStart(2, "0");

    ending.classList.toggle("is-revealed", endingProgress > 0.06);
    ending.classList.toggle("is-silhouette", endingProgress > 0.19);
    ending.classList.toggle("is-line-two", endingProgress > 0.54);
  }

  function queueScrollUpdate() {
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(updateScrollTimeline);
  }

  /* =======================================================
     Intro sequence
     ======================================================= */

  const timeline = reduceMotion.matches
    ? { reveal: 120, unlock: 220, finish: 380 }
    : { reveal: 1050, unlock: 1520, finish: 2220 };

  openButton.disabled = true;

  window.setTimeout(() => {
    openButton.disabled = false;
  }, reduceMotion.matches ? 0 : 2850);

  function openLetter() {
    if (introOpened) return;
    introOpened = true;
    openButton.disabled = true;
    skipButton.disabled = true;

    body.classList.add("intro-exit");
    intro.classList.add("is-opening");
    intro.setAttribute("aria-busy", "true");

    window.setTimeout(() => {
      body.classList.add("is-letter");
      revealPaper();
    }, timeline.reveal);

    window.setTimeout(() => {
      body.classList.remove("is-locked", "intro-mode");
      intro.classList.add("is-leaving");
      window.scrollTo(0, 0);
      measure();
      queueScrollUpdate();
    }, timeline.unlock);

    window.setTimeout(() => {
      intro.hidden = true;
      body.classList.remove("intro-exit");
      intro.removeAttribute("aria-busy");
      startLetterEffects();
      const letterTitle = $("#letterTitle");
      if (letterTitle) {
        letterTitle.focus({ preventScroll: true });
      }
    }, timeline.finish);
  }

  function revealPaper() {
    if (!paper || reduceMotion.matches) return;

    paper.animate(
      [
        { opacity: 0, transform: "translateY(34px) scale(.965)", filter: "blur(7px)" },
        { opacity: 1, transform: "translateY(0) scale(1)", filter: "blur(0)" }
      ],
      {
        duration: 1500,
        easing: "cubic-bezier(.2,.72,.25,1)",
        fill: "both"
      }
    );
  }

  openButton.addEventListener("click", openLetter);
  skipButton.addEventListener("click", openLetter);

  /* =======================================================
     Paragraph reveal
     ======================================================= */

  function startLetterEffects() {
    if (effectsStarted) return;
    effectsStarted = true;

    measure();
    updateScrollTimeline();

    const paragraphs = $$(".letter-body p");
    const signature = $(".letter-signature");
    const chibi = $(".zoro-chibi");

    if (reduceMotion.matches || !("IntersectionObserver" in window)) {
      paragraphs.forEach((paragraph) => paragraph.classList.add("is-visible"));
      if (signature) signature.classList.add("is-visible");
      if (chibi) chibi.classList.add("is-visible");
      if (scrollCue) scrollCue.classList.add("is-visible");
      return;
    }

    let initialIndex = 0;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;

          const element = entry.target;
          if (element.classList.contains("letter-body") || element.tagName === "P") {
            const delay = initialIndex < 4 ? initialIndex * 150 : 0;
            element.style.transitionDelay = `${delay}ms`;
            initialIndex += 1;
            // Keep the stagger from affecting the transition once it has played.
            window.setTimeout(() => {
              element.style.transitionDelay = "0ms";
            }, delay + 1250);
          }

          element.classList.add("is-visible");
          observer.unobserve(element);
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -7% 0px" }
    );

    paragraphs.forEach((paragraph) => observer.observe(paragraph));

    if (signature) {
      const signatureObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add("is-visible");
            signatureObserver.unobserve(entry.target);
          });
        },
        { threshold: 0.25, rootMargin: "0px 0px -5% 0px" }
      );
      signatureObserver.observe(signature);
    }

    if (chibi) {
      const chibiObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add("is-visible");
            chibiObserver.unobserve(entry.target);
          });
        },
        { threshold: 0.2 }
      );
      chibiObserver.observe(chibi);
    }

    if (scrollCue) {
      const cueObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            entry.target.classList.toggle("is-visible", entry.isIntersecting);
          });
        },
        { threshold: 0.4 }
      );
      cueObserver.observe(scrollCue);
    }

    setupParallax();
  }

  /* =======================================================
     Cursor parallax — background and illustrations drift apart
     ======================================================= */

  const parallaxLayers = [
    { selector: ".cloudscape", factor: -3 },
    { selector: ".zoro-photo", factor: 10 },
    { selector: ".zoro-chibi", factor: -8 },
    { selector: ".ship-postcard", factor: 7 },
    { selector: ".ornament-flag", factor: -4 },
    { selector: ".ornament-compass", factor: 5 },
    { selector: ".ornament-map", factor: -3 }
  ];

  let parallaxElements = [];

  function setupParallax() {
    if (reduceMotion.matches || !finePointer.matches) return;

    parallaxElements = parallaxLayers
      .map((config) => ({ ...config, element: $(config.selector) }))
      .filter((config) => config.element);

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("pointerleave", resetParallax);
    window.addEventListener("blur", resetParallax);
  }

  function onPointerMove(event) {
    targetX = (event.clientX / window.innerWidth - 0.5) * 2;
    targetY = (event.clientY / window.innerHeight - 0.5) * 2;

    if (!parallaxQueued) {
      parallaxQueued = true;
      requestAnimationFrame(stepParallax);
    }
  }

  function resetParallax() {
    targetX = 0;
    targetY = 0;
    if (!parallaxQueued) {
      parallaxQueued = true;
      requestAnimationFrame(stepParallax);
    }
  }

  function stepParallax() {
    parallaxQueued = false;

    parallaxX = lerp(parallaxX, targetX, 0.065);
    parallaxY = lerp(parallaxY, targetY, 0.065);

    parallaxElements.forEach(({ element, factor }) => {
      const x = (parallaxX * factor).toFixed(2);
      const y = (parallaxY * factor * 0.58).toFixed(2);
      element.style.translate = `${x}px ${y}px`;
    });

    if (Math.abs(parallaxX - targetX) > 0.001 || Math.abs(parallaxY - targetY) > 0.001) {
      parallaxQueued = true;
      requestAnimationFrame(stepParallax);
    }
  }

  /* =======================================================
     Ambient floating particles
     ======================================================= */

  function createMotes() {
    if (!particlesHost) return;
    const count = window.innerWidth < 700 ? 9 : 17;

    for (let index = 0; index < count; index += 1) {
      const mote = document.createElement("span");
      mote.className = "mote";
      mote.style.left = `${5 + Math.random() * 90}%`;
      mote.style.top = `${42 + Math.random() * 47}%`;
      mote.style.setProperty("--size", `${1 + Math.random() * 2.3}px`);
      mote.style.setProperty("--dur", `${10 + Math.random() * 13}s`);
      mote.style.setProperty("--delay", `${Math.random() * -20}s`);
      mote.style.setProperty("--drift", `${-4 + Math.random() * 9}vw`);
      mote.style.setProperty("--alpha", `${0.25 + Math.random() * 0.5}`);
      particlesHost.appendChild(mote);
    }
  }

  /* =======================================================
     Replay
     ======================================================= */

  replayButton.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: reduceMotion.matches ? "auto" : "smooth" });
  });

  /* =======================================================
     Resize & scroll wiring
     ======================================================= */

  window.addEventListener("scroll", queueScrollUpdate, { passive: true });

  window.addEventListener("resize", () => {
    measure();
    queueScrollUpdate();
  });

  if ("ResizeObserver" in window) {
    const resizeObserver = new ResizeObserver(() => {
      measure();
      queueScrollUpdate();
    });
    resizeObserver.observe(letterSection);
    resizeObserver.observe(ending);
  }

  window.addEventListener("load", () => {
    measure();
    queueScrollUpdate();
  });

  createMotes();
  measure();
  queueScrollUpdate();

  // If the visitor has an older browser without IntersectionObserver, keep
  // the letter fully readable once it is opened.
  if (!("IntersectionObserver" in window)) {
    $$(".letter-body p").forEach((paragraph) => paragraph.classList.add("is-visible"));
  }

  // Expose a tiny surface for future timeline tuning in the console.
  window.grandLineLetter = {
    open: openLetter,
    timeline,
    measure,
    updateScrollTimeline
  };
})();
