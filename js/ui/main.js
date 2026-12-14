// @ts-check
/**
 * LASS Studio — SPA Router, Theme Bus, Procedural Web Audio SFX & Ink Pulse VFX (js/ui/main.js)
 * Progressive Ship-Ready Rule: registers ONLY completed tabs & features.
 */
(function (root) {
  "use strict";

  const ENABLED_TABS = Object.freeze([
    Object.freeze({ id: "vectors", label: "Vectors", moduleKey: "tabVectors" }),
    Object.freeze({ id: "matrices", label: "Matrices", moduleKey: "tabMatrices" }),
    Object.freeze({ id: "gaussJordan", label: "Gauss-Jordan", moduleKey: "tabGaussJordan" }),
    Object.freeze({ id: "determinants", label: "Determinants", moduleKey: "tabDeterminants" }),
    Object.freeze({ id: "applications", label: "Interest Simulator", moduleKey: "tabApplications" })
  ]);

  const GUIDE_VIEW = Object.freeze({ id: "guide", label: "Guide", moduleKey: "tabGuide" });
  const ALL_VIEWS = Object.freeze([...ENABLED_TABS, GUIDE_VIEW]);

  const ENABLED_FEATURES = Object.freeze({
    "vectors.expression": true,
    "vectors.innerProduct": true,
    "vectors.unitCircle": true,
    "gaussJordan.homogeneous": true,
    "gaussJordan.inverse": true,
    "gaussJordan.shortcut2x2": true,
    "gaussJordan.solveByInverse": true,
    "gaussJordan.elementaryFactors": true,
    "gaussJordan.singularityBadge": true
  });

  const ERROR_TITLES = Object.freeze({
    INVALID_INPUT: "Invalid Input",
    DIVIDE_BY_ZERO: "Division by Zero",
    DIMENSION_MISMATCH: "Dimension Mismatch",
    SCALAR_VECTOR_ADD: "Scalar and Vector Addition",
    ZERO_VECTOR: "Zero Vector",
    NOT_SQUARE: "Non-Square Matrix",
    INVALID_EXPONENT: "Invalid Exponent",
    SINGULAR_MATRIX: "Singular Matrix",
    DUPLICATE_X_VALUES: "Duplicate X Coordinates",
    UNSUPPORTED_METHOD_SIZE: "Unsupported Matrix Size",
    SIZE_LIMIT_EXCEEDED: "Size Limit Exceeded"
  });

  const SVG_NS = "http://www.w3.org/2000/svg";
  const STORAGE_THEME_KEY = "lass_theme";
  const STORAGE_SFX_KEY = "lass_sfx";
  const SFX_MASTER_GAIN = 0.18;
  const SFX_TICK_MIN_MS = 45;
  const SFX_CLEAR_MIN_MS = 140;
  const HEIGHT_GLIDE_MS = 200;
  const HEIGHT_FALLBACK_MS = 240;
  const TOAST_TRANSITION_MS = 160;

  let activeView = "home";
  let initialized = false;
  let hasNavigated = false;
  let currentTheme = "light";
  let sfxEnabled = true;
  let toastActive = false;
  /** @type {HTMLElement | null} */
  let activeToastEl = null;
  /** @type {ReturnType<typeof setTimeout> | null} */
  let toastDismissTimer = null;
  /** @type {any} */
  let audioCtx = null;
  /** @type {any} */
  let masterGain = null;
  let lastTickAt = 0;
  let lastClearAt = 0;

  /** @type {Record<string, HTMLButtonElement>} */
  const topbarButtons = {};
  /** @type {WeakMap<HTMLElement, { timer: ReturnType<typeof setTimeout>, onEnd: (e: TransitionEvent) => void }>} */
  const heightGlideState = new WeakMap();
  /** @type {Array<Array<() => void>>} */
  const heightMeasureQueues = [];

  /** @returns {boolean} */
  function prefersReducedMotion() {
    return typeof window !== "undefined" && typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  /**
   * Run fn after the active animateHeight() finishes measuring natural post-mutation height,
   * or immediately if no animateHeight() measurement is in progress.
   * @param {() => void} fn
   */
  function deferAfterHeightMeasure(fn) {
    if (typeof fn !== "function") return;
    if (heightMeasureQueues.length > 0) {
      heightMeasureQueues[heightMeasureQueues.length - 1].push(fn);
    } else {
      fn();
    }
  }

  /**
   * Smoothly glide an element's height from oldH to newH around mutateFn() using offsetHeight only.
   * Safe no-op animation wrapper in Node VM sandboxes and under prefers-reduced-motion: reduce.
   * @param {HTMLElement | null | undefined} el
   * @param {() => void} mutateFn
   */
  function animateHeight(el, mutateFn) {
    if (typeof mutateFn !== "function") return;
    if (!el || typeof el !== "object" || !el.style || typeof el.offsetHeight !== "number" || typeof document === "undefined") {
      mutateFn();
      return;
    }

    const prev = heightGlideState.get(el);
    const oldH = el.offsetHeight;
    if (prev) {
      clearTimeout(prev.timer);
      if (typeof el.removeEventListener === "function") el.removeEventListener("transitionend", prev.onEnd);
      heightGlideState.delete(el);
    }
    el.style.transition = "";
    el.style.height = "";
    el.style.overflow = "";

    /** @type {Array<() => void>} */
    const deferred = [];
    heightMeasureQueues.push(deferred);
    try {
      mutateFn();
    } finally {
      heightMeasureQueues.pop();
    }

    const newH = el.offsetHeight;
    const canGlide = oldH > 0 && newH > 0 && oldH !== newH && !prefersReducedMotion();

    if (canGlide) {
      el.style.height = `${oldH}px`;
      el.style.overflow = "hidden";
      void el.offsetHeight;
      el.style.transition = `height ${HEIGHT_GLIDE_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;
      el.style.height = `${newH}px`;

      let settled = false;
      const cleanup = () => {
        if (settled) return;
        settled = true;
        const active = heightGlideState.get(el);
        if (active && active.onEnd === onEnd) heightGlideState.delete(el);
        clearTimeout(timer);
        if (typeof el.removeEventListener === "function") el.removeEventListener("transitionend", onEnd);
        el.style.height = "";
        el.style.overflow = "";
        el.style.transition = "";
      };
      /** @param {TransitionEvent} e */
      const onEnd = (e) => {
        if (e.target === el && e.propertyName === "height") cleanup();
      };
      if (typeof el.addEventListener === "function") el.addEventListener("transitionend", onEnd);
      const timer = setTimeout(cleanup, HEIGHT_FALLBACK_MS);
      heightGlideState.set(el, { timer, onEnd });
    }

    for (let i = 0; i < deferred.length; i++) deferred[i]();
  }

  /** Safe localStorage getter (offline file:// & Node vm safe). @param {string} key @returns {string | null} */
  function readPref(key) {
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        return window.localStorage.getItem(key);
      }
    } catch (_err) {
      // Storage blocked or unavailable in private file:// context.
    }
    return null;
  }

  /** Safe localStorage setter (offline file:// & Node vm safe). @param {string} key @param {string} val */
  function writePref(key, val) {
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.setItem(key, val);
      }
    } catch (_err) {
      // Storage blocked or unavailable in private file:// context.
    }
  }

  // Hydrate persisted preferences safely on module load
  if (readPref(STORAGE_THEME_KEY) === "dark") currentTheme = "dark";
  if (readPref(STORAGE_SFX_KEY) === "0") sfxEnabled = false;

  /** Lazily initialize and unlock offline Web Audio synthesizer on user gesture. @returns {any} */
  function ensureAudio() {
    if (!sfxEnabled || typeof window === "undefined") return null;
    const AudioCtor = /** @type {any} */ (window).AudioContext || /** @type {any} */ (window).webkitAudioContext;
    if (typeof AudioCtor !== "function") return null;
    try {
      if (!audioCtx) {
        audioCtx = new AudioCtor();
        masterGain = audioCtx.createGain();
        masterGain.gain.value = SFX_MASTER_GAIN;
        masterGain.connect(audioCtx.destination);
      }
      if (audioCtx.state === "suspended" && typeof audioCtx.resume === "function") {
        const res = audioCtx.resume();
        if (res && typeof res.catch === "function") res.catch(() => {});
      }
      return audioCtx;
    } catch (_err) {
      return null;
    }
  }

  /**
   * Schedule one smooth click-free procedural voice tone.
   * @param {{ type?: OscillatorType, f0: number, f1?: number, dur: number, delay?: number, peak?: number }} cfg
   */
  function playTone(cfg) {
    const ctx = ensureAudio();
    if (!ctx || !masterGain) return;
    try {
      const t0 = ctx.currentTime + (cfg.delay || 0);
      const t1 = t0 + Math.max(0.015, cfg.dur);
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = cfg.type || "sine";
      osc.frequency.setValueAtTime(Math.max(40, cfg.f0), t0);
      if (cfg.f1 && cfg.f1 !== cfg.f0) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, cfg.f1), t1);
      }
      const peak = Math.max(0.001, Math.min(1, cfg.peak || 0.45));
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.exponentialRampToValueAtTime(peak, t0 + Math.min(0.012, cfg.dur * 0.25));
      env.gain.exponentialRampToValueAtTime(0.0001, t1);
      osc.connect(env);
      env.connect(masterGain);
      osc.start(t0);
      osc.stop(t1 + 0.012);
    } catch (_err) {
      // Ignore transient Web Audio scheduling errors in restricted contexts.
    }
  }

  function syncSfxButton() {
    if (typeof document === "undefined") return;
    const btn = document.getElementById("lass-sfx-btn");
    if (!btn) return;
    btn.classList.toggle("is-muted", !sfxEnabled);
    btn.setAttribute("aria-pressed", sfxEnabled ? "true" : "false");
    btn.setAttribute("aria-label", sfxEnabled ? "Mute sound effects" : "Unmute sound effects");
  }

  const sfxApi = Object.freeze({
    click() {
      playTone({ type: "triangle", f0: 820, f1: 420, dur: 0.032, peak: 0.42 });
    },
    tab() {
      playTone({ type: "sine", f0: 360, f1: 520, dur: 0.068, peak: 0.36 });
    },
    preset() {
      playTone({ type: "sine", f0: 523.25, f1: 540, dur: 0.065, delay: 0, peak: 0.34 });
      playTone({ type: "sine", f0: 659.25, f1: 680, dur: 0.09, delay: 0.048, peak: 0.38 });
    },
    /** @param {boolean} isOpen */
    popover(isOpen) {
      if (isOpen) playTone({ type: "sine", f0: 420, f1: 620, dur: 0.055, peak: 0.34 });
      else playTone({ type: "sine", f0: 500, f1: 340, dur: 0.05, peak: 0.28 });
    },
    tick() {
      const now = Date.now();
      if (now - lastTickAt < SFX_TICK_MIN_MS) return;
      lastTickAt = now;
      playTone({ type: "triangle", f0: 1080, f1: 680, dur: 0.022, peak: 0.32 });
    },
    swap() {
      playTone({ type: "sine", f0: 440, f1: 587.33, dur: 0.115, delay: 0, peak: 0.30 });
      playTone({ type: "sine", f0: 587.33, f1: 440, dur: 0.115, delay: 0.035, peak: 0.24 });
    },
    clear() {
      const now = Date.now();
      if (now - lastClearAt < SFX_CLEAR_MIN_MS) return;
      lastClearAt = now;
      playTone({ type: "sine", f0: 493.88, f1: 392, dur: 0.06, delay: 0, peak: 0.30 });
      playTone({ type: "sine", f0: 369.99, f1: 277.18, dur: 0.085, delay: 0.045, peak: 0.28 });
    },
    send() {
      playTone({ type: "sine", f0: 440, f1: 659.25, dur: 0.075, delay: 0, peak: 0.34 });
      playTone({ type: "triangle", f0: 659.25, f1: 880, dur: 0.11, delay: 0.055, peak: 0.32 });
    },
    solve() {
      playTone({ type: "sine", f0: 440, dur: 0.11, delay: 0, peak: 0.30 });
      playTone({ type: "sine", f0: 554.37, dur: 0.115, delay: 0.028, peak: 0.28 });
      playTone({ type: "sine", f0: 659.25, dur: 0.135, delay: 0.056, peak: 0.30 });
    },
    complete() {
      playTone({ type: "sine", f0: 523.25, dur: 0.15, delay: 0, peak: 0.32 });
      playTone({ type: "sine", f0: 659.25, dur: 0.16, delay: 0.055, peak: 0.30 });
      playTone({ type: "sine", f0: 783.99, dur: 0.18, delay: 0.11, peak: 0.30 });
      playTone({ type: "triangle", f0: 1046.5, dur: 0.24, delay: 0.165, peak: 0.24 });
    },
    error() {
      playTone({ type: "triangle", f0: 215, f1: 175, dur: 0.085, delay: 0, peak: 0.36 });
      playTone({ type: "triangle", f0: 185, f1: 148, dur: 0.105, delay: 0.075, peak: 0.32 });
    },
    isEnabled: () => sfxEnabled,
    /** @param {boolean} flag */
    setEnabled(flag) {
      sfxEnabled = Boolean(flag);
      writePref(STORAGE_SFX_KEY, sfxEnabled ? "1" : "0");
      syncSfxButton();
    },
    toggle() {
      sfxApi.setEnabled(!sfxEnabled);
      if (sfxEnabled) sfxApi.click();
      return sfxEnabled;
    }
  });

  function syncThemeDOM() {
    if (typeof document === "undefined") return;
    if (document.documentElement && document.documentElement.dataset) {
      document.documentElement.dataset.theme = currentTheme;
    }
    const btn = document.getElementById("lass-theme-btn");
    if (btn) {
      const isDark = currentTheme === "dark";
      btn.setAttribute("aria-pressed", isDark ? "true" : "false");
      btn.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
    }
  }

  /** @returns {"light" | "dark"} */
  function getTheme() {
    return currentTheme === "dark" ? "dark" : "light";
  }

  /** @param {string} theme */
  function setTheme(theme) {
    currentTheme = theme === "dark" ? "dark" : "light";
    writePref(STORAGE_THEME_KEY, currentTheme);
    syncThemeDOM();
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      try {
        if (typeof CustomEvent === "function") {
          window.dispatchEvent(new CustomEvent("lass-theme-change", { detail: { theme: currentTheme } }));
        }
      } catch (_err) {
        // Ignore in minimal headless/vm sandboxes.
      }
    }
    return currentTheme;
  }

  /** @returns {"light" | "dark"} */
  function toggleTheme() {
    return setTheme(currentTheme === "dark" ? "light" : "dark");
  }

  /** @param {string} id @returns {boolean} */
  function hasTab(id) {
    return ENABLED_TABS.some((t) => t.id === id);
  }

  /** @param {string} key @returns {boolean} */
  function hasFeature(key) {
    return Object.prototype.hasOwnProperty.call(ENABLED_FEATURES, key) && Boolean(ENABLED_FEATURES[key]);
  }

  /** @returns {boolean} */
  function hasToast() {
    if (typeof document === "undefined") return false;
    return toastActive;
  }

  /** @param {boolean} [immediate] */
  function clearToast(immediate) {
    toastActive = false;
    if (toastDismissTimer !== null) {
      clearTimeout(toastDismissTimer);
      toastDismissTimer = null;
    }
    if (typeof document === "undefined") {
      activeToastEl = null;
      return;
    }
    const slot = document.getElementById("lass-toast-container");
    if (!slot) {
      activeToastEl = null;
      return;
    }
    const card = activeToastEl;
    activeToastEl = null;
    if (!card || immediate || prefersReducedMotion()) {
      slot.replaceChildren();
      return;
    }
    card.classList.remove("is-visible");
    card.setAttribute("aria-hidden", "true");
    let removed = false;
    const finishRemove = () => {
      if (removed) return;
      removed = true;
      if (toastDismissTimer !== null) {
        clearTimeout(toastDismissTimer);
        toastDismissTimer = null;
      }
      if (typeof card.removeEventListener === "function") card.removeEventListener("transitionend", onEnd);
      if (card.parentNode === slot) slot.removeChild(card);
    };
    /** @param {TransitionEvent} e */
    const onEnd = (e) => {
      if (e.target === card && e.propertyName === "opacity") finishRemove();
    };
    if (typeof card.addEventListener === "function") card.addEventListener("transitionend", onEnd);
    toastDismissTimer = setTimeout(finishRemove, TOAST_TRANSITION_MS + 40);
  }

  /** @param {string} message @param {string} [code] */
  function showToast(message, code) {
    if (typeof document === "undefined") return;
    const slot = document.getElementById("lass-toast-container");
    if (!slot) return;
    if (toastDismissTimer !== null) {
      clearTimeout(toastDismissTimer);
      toastDismissTimer = null;
    }
    sfxApi.error();
    slot.replaceChildren();
    const card = document.createElement("div");
    card.className = "lass-toast-card";
    card.setAttribute("role", "alert");
    card.setAttribute("aria-live", "polite");
    card.setAttribute("aria-hidden", "false");
    if (code) card.dataset.code = code;

    const head = document.createElement("div");
    head.className = "lass-toast-head";
    const codeEl = document.createElement("div");
    codeEl.className = "lass-toast-code";
    codeEl.textContent = (code && ERROR_TITLES[code]) ? ERROR_TITLES[code] : (code || "Input Alert");
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "lass-toast-close";
    closeBtn.setAttribute("aria-label", "Dismiss alert");
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("width", "14");
    svg.setAttribute("height", "14");
    svg.setAttribute("viewBox", "0 0 14 14");
    svg.setAttribute("fill", "none");
    svg.setAttribute("aria-hidden", "true");
    const p = document.createElementNS(SVG_NS, "path");
    p.setAttribute("d", "M3.5 3.5L10.5 10.5M10.5 3.5L3.5 10.5");
    p.setAttribute("stroke", "currentColor");
    p.setAttribute("stroke-width", "1.75");
    p.setAttribute("stroke-linecap", "round");
    svg.appendChild(p);
    closeBtn.appendChild(svg);
    closeBtn.addEventListener("click", () => clearToast());
    head.append(codeEl, closeBtn);
    card.appendChild(head);

    const msgEl = document.createElement("div");
    msgEl.className = "lass-toast-msg";
    msgEl.textContent = message;
    card.appendChild(msgEl);
    slot.appendChild(card);
    activeToastEl = card;
    toastActive = true;
    if (!prefersReducedMotion()) void card.offsetWidth;
    card.classList.add("is-visible");
  }

  /** Shared inline SVG pipeline badge for Blueberry Pipeline Ribbon (.lass-send-head). */
  function createSendIcon() {
    const badge = document.createElement("span");
    badge.className = "lass-send-icon-badge";
    badge.setAttribute("aria-hidden", "true");
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", "lass-send-icon");
    svg.setAttribute("width", "14");
    svg.setAttribute("height", "14");
    svg.setAttribute("viewBox", "0 0 16 16");
    svg.setAttribute("fill", "none");
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", "M2.75 8H13.25M9.5 4.25L13.25 8L9.5 11.75");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "1.75");
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("stroke-linejoin", "round");
    svg.appendChild(path);
    badge.appendChild(svg);
    return badge;
  }

  /** @param {string} viewId @param {{ silentSfx?: boolean }} [opts] */
  function navigateTo(viewId, opts) {
    if (typeof document === "undefined") return;
    const target = viewId === "home" || viewId === GUIDE_VIEW.id || hasTab(viewId) ? viewId : "home";
    if (hasNavigated && activeView === target) return;
    const LASS = root.LASS || {};
    const shouldPlayNavSfx = hasNavigated && !(opts && opts.silentSfx);

    if (activeView !== "home" && activeView !== target) {
      const prevTab = ALL_VIEWS.find((t) => t.id === activeView);
      const prevMod = prevTab ? LASS[prevTab.moduleKey] : null;
      if (prevMod && typeof prevMod.onTabDeactivate === "function") prevMod.onTabDeactivate();
      if (LASS.matrixMotion && typeof LASS.matrixMotion.cancel === "function") LASS.matrixMotion.cancel();
      if (LASS.timelineStage && typeof LASS.timelineStage.stop === "function") LASS.timelineStage.stop();
    }

    const isHome = target === "home";
    const isGuide = target === GUIDE_VIEW.id;
    const topbar = document.querySelector(".lass-topbar");
    const topNav = document.getElementById("lass-topbar-nav");
    const guideTopNav = document.getElementById("lass-guide-topbar-nav");
    const mainEl = document.getElementById("lass-main");
    const homeView = document.getElementById("lass-view-home");
    const homeBtn = document.getElementById("lass-home-btn");

    // Flip layout classes, topbar state, and all [hidden] attributes synchronously before GPU enter animation
    if (topbar) {
      topbar.classList.toggle("is-home", isHome);
      topbar.classList.toggle("is-nav-hidden", isHome);
    }
    if (topNav) topNav.hidden = isHome || isGuide;
    if (guideTopNav) guideTopNav.hidden = !isGuide;
    if (mainEl) {
      mainEl.classList.toggle("is-home-active", isHome);
      mainEl.classList.toggle("is-workspace-active", !isHome);
      if (typeof mainEl.scrollTop === "number") mainEl.scrollTop = 0;
    }

    /** @type {HTMLElement | null} */
    let targetEl = null;
    if (homeView) {
      homeView.hidden = !isHome;
      homeView.classList.remove("lass-enter");
      if (isHome) targetEl = homeView;
    }

    for (const view of ALL_VIEWS) {
      const section = document.getElementById(`lass-view-${view.id}`);
      const isTarget = view.id === target;
      if (section) {
        section.hidden = !isTarget;
        section.classList.remove("lass-enter");
        if (isTarget) targetEl = section;
      }
      const btn = topbarButtons[view.id];
      if (btn) {
        btn.classList.toggle("is-active", isTarget);
        if (isTarget) btn.setAttribute("aria-current", "page");
        else btn.removeAttribute("aria-current");
      }
    }

    if (homeBtn) {
      homeBtn.hidden = isHome;
      homeBtn.classList.toggle("is-active", isHome);
      if (isHome) homeBtn.setAttribute("aria-current", "page");
      else homeBtn.removeAttribute("aria-current");
    }

    if (targetEl) {
      void targetEl.offsetWidth;
      targetEl.classList.add("lass-enter");
    }

    activeView = target;
    hasNavigated = true;
    clearToast();
    if (shouldPlayNavSfx) sfxApi.tab();

    if (!isHome) {
      const nextTab = ALL_VIEWS.find((t) => t.id === target);
      const nextMod = nextTab ? LASS[nextTab.moduleKey] : null;
      if (nextMod && typeof nextMod.onTabActivate === "function") nextMod.onTabActivate();
    }
  }

  function spawnInkPulse(x, y) {
    if (typeof document === "undefined" || typeof window === "undefined") return;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (window.matchMedia && !window.matchMedia("(pointer: fine)").matches) return;
    const pulse = document.createElement("span");
    pulse.className = "lass-ink-pulse";
    pulse.style.left = `${x}px`;
    pulse.style.top = `${y}px`;
    const cleanup = () => { if (pulse.parentNode) pulse.parentNode.removeChild(pulse); };
    pulse.addEventListener("animationend", cleanup);
    document.body.appendChild(pulse);
    setTimeout(cleanup, 350);
  }

  /** Build bespoke inline duotone SVG emblem for a Home workspace card (theme-adaptive, zero emojis). @param {string} tabId */
  function createHomeEmblem(tabId) {
    const wrap = document.createElement("span"), svg = document.createElementNS(SVG_NS, "svg");
    wrap.className = "lass-home-emblem"; wrap.setAttribute("aria-hidden", "true");
    svg.setAttribute("width", "38"); svg.setAttribute("height", "38"); svg.setAttribute("viewBox", "0 0 38 38"); svg.setAttribute("fill", "none");
    /** @param {string} tag @param {Record<string, string>} attrs */
    const add = (tag, attrs) => { const n = document.createElementNS(SVG_NS, tag); for (const k of Object.keys(attrs)) n.setAttribute(k, attrs[k]); svg.appendChild(n); };
    if (tabId === "vectors") {
      add("path", { d: "M9 28L18 11L30 14L21 31Z", fill: "var(--lass-accent-wash)" });
      add("path", { d: "M9 30V7M7 28H31", stroke: "var(--lass-border-strong)", "stroke-width": "1.5", "stroke-linecap": "round" });
      add("path", { class: "lass-emblem-vec-angle", d: "M12.2 21.8L15.4 23.1L14.1 26.2", stroke: "var(--lass-accent)", "stroke-width": "1.4", "stroke-linecap": "round", "stroke-linejoin": "round" });
      add("path", { class: "lass-emblem-vec-u", d: "M9 28L18 11M18 11L13.6 13.1M18 11L18.9 15.8", stroke: "var(--lass-accent-deep)", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round" });
      add("path", { class: "lass-emblem-vec-v", d: "M9 28L28 21M28 21L23.5 19.6M28 21L25.4 24.8", stroke: "var(--lass-matcha)", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round" });
      add("circle", { cx: "9", cy: "28", r: "2.4", fill: "var(--lass-card)", stroke: "var(--lass-ink)", "stroke-width": "1.6" });
    } else if (tabId === "gaussJordan") {
      add("path", { d: "M10.5 11H27.5V27H22V21.5H16V16H10.5V11Z", fill: "var(--lass-accent-wash)" });
      add("path", { d: "M10.5 16H16V21.5H22V27H27.5", stroke: "var(--lass-accent)", "stroke-width": "1.75", "stroke-linecap": "round", "stroke-linejoin": "round" });
      add("circle", { class: "lass-emblem-pivot-1", cx: "13.25", cy: "13.5", r: "2", fill: "var(--lass-accent-deep)" });
      add("circle", { class: "lass-emblem-pivot-2", cx: "19", cy: "18.75", r: "2", fill: "var(--lass-matcha)" });
      add("circle", { class: "lass-emblem-pivot-3", cx: "24.75", cy: "24.25", r: "2", fill: "var(--lass-accent-deep)" });
      add("path", { d: "M10.5 7.5H7.5V30.5H10.5M27.5 7.5H30.5V30.5H27.5", stroke: "var(--lass-ink)", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round" });
    } else if (tabId === "determinants") {
      add("rect", { x: "11", y: "9.5", width: "16", height: "19", rx: "2.5", fill: "var(--lass-accent-wash)" });
      add("path", { d: "M9 7.5V30.5M29 7.5V30.5", stroke: "var(--lass-ink)", "stroke-width": "2.1", "stroke-linecap": "round" });
      add("path", { class: "lass-emblem-det-down", d: "M13.25 12.5L24.75 25.5M24.75 25.5H20.6M24.75 25.5V21.3", stroke: "var(--lass-accent-deep)", "stroke-width": "1.9", "stroke-linecap": "round", "stroke-linejoin": "round" });
      add("path", { class: "lass-emblem-det-up", d: "M13.25 25.5L24.75 12.5M24.75 12.5H20.6M24.75 12.5V16.7", stroke: "var(--lass-matcha)", "stroke-width": "1.9", "stroke-linecap": "round", "stroke-linejoin": "round" });
      add("circle", { cx: "19", cy: "19", r: "1.6", fill: "var(--lass-card)", stroke: "var(--lass-accent)", "stroke-width": "1.4" });
    } else if (tabId === "applications") {
      add("path", { d: "M9 28.5C15 27 21.5 22.5 29 10.5V28.5H9Z", fill: "var(--lass-accent-wash)" });
      add("path", { d: "M9 8V28.5H30.5", stroke: "var(--lass-ink)", "stroke-width": "1.9", "stroke-linecap": "round", "stroke-linejoin": "round" });
      add("path", { d: "M9 28.5L28.5 18.5", stroke: "var(--lass-matcha)", "stroke-width": "1.6", "stroke-linecap": "round", "stroke-dasharray": "3 2.5" });
      add("path", { d: "M9 28.5C15 27 21.5 22.5 29 10.5", stroke: "var(--lass-accent-deep)", "stroke-width": "2.1", "stroke-linecap": "round" });
      add("circle", { class: "lass-emblem-app-dot-1", cx: "15.5", cy: "25.4", r: "2", fill: "var(--lass-accent-deep)", stroke: "var(--lass-card)", "stroke-width": "1.1" });
      add("circle", { class: "lass-emblem-app-dot-2", cx: "22.5", cy: "20.1", r: "2.3", fill: "var(--lass-card)", stroke: "var(--lass-wisteria)", "stroke-width": "1.7" });
      add("circle", { class: "lass-emblem-app-dot-3", cx: "29", cy: "10.5", r: "2.3", fill: "var(--lass-accent-deep)", stroke: "var(--lass-card)", "stroke-width": "1.2" });
    } else if (tabId === "guide") {
      add("path", { class: "lass-emblem-guide-page-l", d: "M6.8 11.2C11.2 10.1 15.6 10.9 19 13.4V28.4C15.6 26.2 11.2 25.6 6.8 26.5V11.2Z", fill: "var(--lass-accent-wash)", stroke: "var(--lass-ink)", "stroke-width": "1.8", "stroke-linejoin": "round" });
      add("path", { class: "lass-emblem-guide-page-r", d: "M31.2 11.2C26.8 10.1 22.4 10.9 19 13.4V28.4C22.4 26.2 26.8 25.6 31.2 26.5V11.2Z", fill: "var(--lass-card)", stroke: "var(--lass-ink)", "stroke-width": "1.8", "stroke-linejoin": "round" });
      add("path", { d: "M10 15.8H15.6M10 19.3H15.2M10 22.8H14.2", stroke: "var(--lass-accent-deep)", "stroke-width": "1.55", "stroke-linecap": "round" });
      add("path", { class: "lass-emblem-guide-ribbon", d: "M23.2 11.5V17.4L25.2 15.8L27.2 17.4V10.9", fill: "var(--lass-matcha-wash)", stroke: "var(--lass-matcha)", "stroke-width": "1.45", "stroke-linecap": "round", "stroke-linejoin": "round" });
      add("circle", { cx: "25.2", cy: "21.8", r: "3.9", fill: "var(--lass-bg)", stroke: "var(--lass-accent)", "stroke-width": "1.45" });
      add("path", { class: "lass-emblem-guide-compass", d: "M25.2 18.9L26.5 21.8L25.2 24.7L23.9 21.8Z", fill: "var(--lass-accent-deep)" });
      add("circle", { cx: "25.2", cy: "21.8", r: "0.95", fill: "var(--lass-card)" });
    } else {
      add("rect", { class: "lass-emblem-cell-a", x: "11.5", y: "10", width: "6.5", height: "6.5", rx: "2", fill: "var(--lass-accent-wash)", stroke: "var(--lass-accent)", "stroke-width": "1.4" });
      add("rect", { x: "20", y: "10", width: "6.5", height: "6.5", rx: "2", fill: "var(--lass-bg)", stroke: "var(--lass-border-strong)", "stroke-width": "1.4" });
      add("rect", { x: "11.5", y: "21.5", width: "6.5", height: "6.5", rx: "2", fill: "var(--lass-bg)", stroke: "var(--lass-border-strong)", "stroke-width": "1.4" });
      add("rect", { class: "lass-emblem-cell-b", x: "20", y: "21.5", width: "6.5", height: "6.5", rx: "2", fill: "var(--lass-matcha-wash)", stroke: "var(--lass-matcha)", "stroke-width": "1.4" });
      add("path", { class: "lass-emblem-bracket-l", d: "M10.5 7.5H7.5V30.5H10.5", stroke: "var(--lass-ink)", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round" });
      add("path", { class: "lass-emblem-bracket-r", d: "M27.5 7.5H30.5V30.5H27.5", stroke: "var(--lass-ink)", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round" });
    }
    wrap.appendChild(svg); return wrap;
  }

  function init() {
    if (initialized || typeof document === "undefined") return;
    initialized = true;
    const LASS = root.LASS || {};
    syncThemeDOM();
    syncSfxButton();

    const topNav = document.getElementById("lass-topbar-nav");
    const homeCards = document.getElementById("lass-home-cards");

    for (const tab of ENABLED_TABS) {
      if (topNav) {
        const navBtn = document.createElement("button");
        navBtn.type = "button";
        navBtn.className = "lass-topbar-tab";
        navBtn.dataset.sfx = "custom";
        navBtn.textContent = tab.label;
        navBtn.addEventListener("click", () => navigateTo(tab.id));
        topbarButtons[tab.id] = navBtn;
        topNav.appendChild(navBtn);
      }
    }

    for (const view of ALL_VIEWS) {
      if (homeCards) {
        const cardBtn = document.createElement("button");
        cardBtn.type = "button";
        cardBtn.className = "lass-home-card";
        cardBtn.dataset.tab = view.id;
        cardBtn.dataset.sfx = "custom";
        const lbl = document.createElement("span");
        lbl.className = "lass-home-card-label";
        lbl.textContent = view.label;
        cardBtn.append(createHomeEmblem(view.id), lbl);
        cardBtn.addEventListener("click", () => navigateTo(view.id));
        homeCards.appendChild(cardBtn);
      }
      const section = document.getElementById(`lass-view-${view.id}`);
      if (section) section.setAttribute("aria-label", view.id === GUIDE_VIEW.id ? view.label : `${view.label} Workspace`);
      const mod = LASS[view.moduleKey];
      if (section && mod && typeof mod.init === "function") {
        mod.init(section);
      }
    }

    const homeBtn = document.getElementById("lass-home-btn");
    const brandBtn = document.getElementById("lass-brand-btn");
    const sfxBtn = document.getElementById("lass-sfx-btn");
    const themeBtn = document.getElementById("lass-theme-btn");
    if (homeBtn) {
      homeBtn.dataset.sfx = "custom";
      homeBtn.addEventListener("click", () => navigateTo("home"));
    }
    if (brandBtn) {
      brandBtn.dataset.sfx = "custom";
      brandBtn.addEventListener("click", () => navigateTo("home"));
    }
    if (sfxBtn) {
      sfxBtn.dataset.sfx = "custom";
      sfxBtn.addEventListener("click", () => sfxApi.toggle());
    }
    if (themeBtn) {
      themeBtn.addEventListener("click", () => toggleTheme());
    }

    // Delegated crisp stationery click SFX unless control fires a specialized custom voice
    document.addEventListener("click", (e) => {
      const target = /** @type {Element | null} */ (e.target instanceof Element ? e.target : null);
      if (!target || typeof target.closest !== "function") return;
      const ctrl = target.closest(".lass-btn, .lass-pill, .lass-topbar-tab, .lass-stepper-btn, .lass-icon-btn, .lass-home-card, .lass-transport-btn");
      if (!ctrl || /** @type {HTMLButtonElement} */ (ctrl).disabled) return;
      if (ctrl.getAttribute("data-sfx") === "custom") return;
      sfxApi.click();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (hasToast()) {
        clearToast();
        return;
      }
      if (activeView !== "home") {
        const tab = ALL_VIEWS.find((t) => t.id === activeView);
        const mod = tab ? LASS[tab.moduleKey] : null;
        if (mod && typeof mod.onEscape === "function") mod.onEscape();
      }
    });

    document.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "touch" || e.button !== 0) return;
      spawnInkPulse(e.clientX, e.clientY);
    });

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden || activeView === "home") return;
      const tab = ALL_VIEWS.find((t) => t.id === activeView);
      const mod = tab ? LASS[tab.moduleKey] : null;
      if (mod && typeof mod.onTabDeactivate === "function") mod.onTabDeactivate();
      if (LASS.matrixMotion && typeof LASS.matrixMotion.cancel === "function") LASS.matrixMotion.cancel();
      if (LASS.timelineStage && typeof LASS.timelineStage.stop === "function") LASS.timelineStage.stop();
    });

    navigateTo("home");
  }

  /**
   * Pipe an exact matrix result into an active registered workspace receiver.
   * Supports direct workspace tab IDs ("matrices", "gaussJordan", "determinants") as well as
   * "invert", which routes any square matrix straight into Gauss-Jordan's Matrix Inverse ([A | I]) mode.
   * @param {string} targetId
   * @param {Array<Array<any>>} matrix
   * @param {Record<string, any>} [options]
   * @returns {boolean}
   */
  function sendMatrixTo(targetId, matrix, options) {
    if (!Array.isArray(matrix) || matrix.length === 0 || !Array.isArray(matrix[0])) return false;
    const LASS = root.LASS || {};

    if (targetId === "invert") {
      if (!hasTab("gaussJordan") || !hasFeature("gaussJordan.inverse")) return false;
      if (matrix.length !== matrix[0].length) return false;
      const gjMod = LASS.tabGaussJordan;
      if (!gjMod || typeof gjMod.receiveMatrix !== "function") return false;
      sfxApi.send();
      navigateTo("gaussJordan", { silentSfx: true });
      gjMod.receiveMatrix(matrix, { mode: "inverse", method: "gaussJordan" });
      return true;
    }

    if (targetId === "determinant" || targetId === "determinants") {
      if (!hasTab("determinants")) return false;
      if (matrix.length !== matrix[0].length) return false;
      const detMod = LASS.tabDeterminants;
      if (!detMod || typeof detMod.receiveMatrix !== "function") return false;
      sfxApi.send();
      navigateTo("determinants", { silentSfx: true });
      detMod.receiveMatrix(matrix, options);
      return true;
    }

    if (!hasTab(targetId)) return false;
    const tab = ENABLED_TABS.find((t) => t.id === targetId);
    const mod = tab ? LASS[tab.moduleKey] : null;
    if (!mod || typeof mod.receiveMatrix !== "function") return false;
    sfxApi.send();
    navigateTo(targetId, { silentSfx: true });
    mod.receiveMatrix(matrix, options);
    return true;
  }

  const api = Object.freeze({
    ENABLED_TABS,
    ENABLED_FEATURES,
    hasTab,
    hasFeature,
    navigateTo,
    sendMatrixTo,
    getActiveView: () => activeView,
    getTheme,
    setTheme,
    toggleTheme,
    createSendIcon,
    animateHeight,
    deferAfterHeightMeasure,
    hasToast,
    showToast,
    clearToast,
    init
  });

  root.LASS = root.LASS || {};
  root.LASS.main = api;
  root.LASS.sfx = sfxApi;

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
