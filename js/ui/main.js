// @ts-check
/**
 * LASS Studio — SPA Router, Feature Registry & Ink Pulse VFX (js/ui/main.js)
 * Progressive Ship-Ready Rule: registers ONLY completed tabs & features.
 */
(function (root) {
  "use strict";

  const ENABLED_TABS = Object.freeze([
    Object.freeze({ id: "vectors", label: "Vectors", moduleKey: "tabVectors" }),
    Object.freeze({ id: "matrices", label: "Matrices", moduleKey: "tabMatrices" }),
    Object.freeze({ id: "gaussJordan", label: "Gauss-Jordan", moduleKey: "tabGaussJordan" }),
    Object.freeze({ id: "determinants", label: "Determinants", moduleKey: "tabDeterminants" })
  ]);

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

  let activeView = "home";
  let initialized = false;
  let hasNavigated = false;
  /** @type {Record<string, HTMLButtonElement>} */
  const topbarButtons = {};

  /** @param {string} id @returns {boolean} */
  function hasTab(id) {
    return ENABLED_TABS.some((t) => t.id === id);
  }

  /** @param {string} key @returns {boolean} */
  function hasFeature(key) {
    return Object.prototype.hasOwnProperty.call(ENABLED_FEATURES, key) && Boolean(ENABLED_FEATURES[key]);
  }

  function clearToast() {
    if (typeof document === "undefined") return;
    const slot = document.getElementById("lass-toast-container");
    if (slot) slot.replaceChildren();
  }

  /** @param {string} message @param {string} [code] */
  function showToast(message, code) {
    if (typeof document === "undefined") return;
    const slot = document.getElementById("lass-toast-container");
    if (!slot) return;
    slot.replaceChildren();
    const card = document.createElement("div");
    card.className = "lass-toast-card";
    card.setAttribute("role", "alert");
    card.setAttribute("aria-live", "polite");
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
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", "14");
    svg.setAttribute("height", "14");
    svg.setAttribute("viewBox", "0 0 14 14");
    svg.setAttribute("fill", "none");
    svg.setAttribute("aria-hidden", "true");
    const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p.setAttribute("d", "M3.5 3.5L10.5 10.5M10.5 3.5L3.5 10.5");
    p.setAttribute("stroke", "currentColor");
    p.setAttribute("stroke-width", "1.75");
    p.setAttribute("stroke-linecap", "round");
    svg.appendChild(p);
    closeBtn.appendChild(svg);
    closeBtn.addEventListener("click", clearToast);
    head.append(codeEl, closeBtn);
    card.appendChild(head);

    const msgEl = document.createElement("div");
    msgEl.className = "lass-toast-msg";
    msgEl.textContent = message;
    card.appendChild(msgEl);
    slot.appendChild(card);
  }

  /** @param {string} viewId */
  function navigateTo(viewId) {
    if (typeof document === "undefined") return;
    const target = viewId === "home" || hasTab(viewId) ? viewId : "home";
    if (hasNavigated && activeView === target) return;
    const LASS = root.LASS || {};

    if (activeView !== "home" && activeView !== target) {
      const prevTab = ENABLED_TABS.find((t) => t.id === activeView);
      const prevMod = prevTab ? LASS[prevTab.moduleKey] : null;
      if (prevMod && typeof prevMod.onTabDeactivate === "function") prevMod.onTabDeactivate();
      if (LASS.matrixMotion && typeof LASS.matrixMotion.cancel === "function") LASS.matrixMotion.cancel();
      if (LASS.timelineStage && typeof LASS.timelineStage.stop === "function") LASS.timelineStage.stop();
    }

    const homeView = document.getElementById("lass-view-home");
    if (homeView) {
      homeView.hidden = target !== "home";
      if (target === "home") {
        homeView.classList.remove("lass-enter");
        void homeView.offsetWidth;
        homeView.classList.add("lass-enter");
      }
    }

    for (const tab of ENABLED_TABS) {
      const section = document.getElementById(`lass-view-${tab.id}`);
      const isTarget = tab.id === target;
      if (section) {
        section.hidden = !isTarget;
        if (isTarget) {
          section.classList.remove("lass-enter");
          void section.offsetWidth;
          section.classList.add("lass-enter");
        }
      }
      const btn = topbarButtons[tab.id];
      if (btn) {
        btn.classList.toggle("is-active", isTarget);
        if (isTarget) btn.setAttribute("aria-current", "page");
        else btn.removeAttribute("aria-current");
      }
    }

    const homeBtn = document.getElementById("lass-home-btn");
    if (homeBtn) {
      homeBtn.classList.toggle("is-active", target === "home");
      if (target === "home") homeBtn.setAttribute("aria-current", "page");
      else homeBtn.removeAttribute("aria-current");
    }

    activeView = target;
    hasNavigated = true;
    clearToast();

    if (target !== "home") {
      const nextTab = ENABLED_TABS.find((t) => t.id === target);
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

  const SVG_NS = "http://www.w3.org/2000/svg";

  /** Build bespoke inline duotone SVG emblem for a Home workspace card (zero emojis). @param {string} tabId */
  function createHomeEmblem(tabId) {
    const wrap = document.createElement("span"), svg = document.createElementNS(SVG_NS, "svg");
    wrap.className = "lass-home-emblem"; wrap.setAttribute("aria-hidden", "true");
    svg.setAttribute("width", "38"); svg.setAttribute("height", "38"); svg.setAttribute("viewBox", "0 0 38 38"); svg.setAttribute("fill", "none");
    /** @param {string} tag @param {Record<string, string>} attrs */
    const add = (tag, attrs) => { const n = document.createElementNS(SVG_NS, tag); for (const k of Object.keys(attrs)) n.setAttribute(k, attrs[k]); svg.appendChild(n); };
    if (tabId === "vectors") {
      add("path", { d: "M9 28L18 11L30 14L21 31Z", fill: "#E7F2FE" });
      add("path", { d: "M9 30V7M7 28H31", stroke: "#CFC5B2", "stroke-width": "1.5", "stroke-linecap": "round" });
      add("path", { d: "M9 28L18 11M18 11L13.6 13.1M18 11L18.9 15.8", stroke: "#2F6FD6", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round" });
      add("path", { d: "M9 28L28 21M28 21L23.5 19.6M28 21L25.4 24.8", stroke: "#569E74", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round" });
      add("circle", { cx: "9", cy: "28", r: "2.4", fill: "#FFFFFF", stroke: "#322B28", "stroke-width": "1.6" });
    } else if (tabId === "gaussJordan") {
      // Stepped echelon stairs motif (duotone espresso linework + sky-blueberry/matcha pivot highlights)
      add("path", { d: "M10.5 11H27.5V27H22V21.5H16V16H10.5V11Z", fill: "#E7F2FE" });
      add("path", { d: "M10.5 16H16V21.5H22V27H27.5", stroke: "#4E9AF1", "stroke-width": "1.75", "stroke-linecap": "round", "stroke-linejoin": "round" });
      add("circle", { cx: "13.25", cy: "13.5", r: "2", fill: "#2F6FD6" });
      add("circle", { cx: "19", cy: "18.75", r: "2", fill: "#569E74" });
      add("circle", { cx: "24.75", cy: "24.25", r: "2", fill: "#2F6FD6" });
      add("path", { d: "M10.5 7.5H7.5V30.5H10.5M27.5 7.5H30.5V30.5H27.5", stroke: "#322B28", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round" });
    } else if (tabId === "determinants") {
      // Straight | | determinant bars with downward (+) and upward (-) diagonal cross-arrows
      add("rect", { x: "11", y: "9.5", width: "16", height: "19", rx: "2.5", fill: "#E7F2FE" });
      add("path", { d: "M9 7.5V30.5M29 7.5V30.5", stroke: "#322B28", "stroke-width": "2.1", "stroke-linecap": "round" });
      add("path", { d: "M13.25 12.5L24.75 25.5M24.75 25.5H20.6M24.75 25.5V21.3", stroke: "#2F6FD6", "stroke-width": "1.9", "stroke-linecap": "round", "stroke-linejoin": "round" });
      add("path", { d: "M13.25 25.5L24.75 12.5M24.75 12.5H20.6M24.75 12.5V16.7", stroke: "#569E74", "stroke-width": "1.9", "stroke-linecap": "round", "stroke-linejoin": "round" });
      add("circle", { cx: "19", cy: "19", r: "1.6", fill: "#FFFFFF", stroke: "#4E9AF1", "stroke-width": "1.4" });
    } else {
      add("rect", { x: "11.5", y: "10", width: "6.5", height: "6.5", rx: "2", fill: "#E7F2FE", stroke: "#4E9AF1", "stroke-width": "1.4" });
      add("rect", { x: "20", y: "10", width: "6.5", height: "6.5", rx: "2", fill: "#FCF9F2", stroke: "#CFC5B2", "stroke-width": "1.4" });
      add("rect", { x: "11.5", y: "21.5", width: "6.5", height: "6.5", rx: "2", fill: "#FCF9F2", stroke: "#CFC5B2", "stroke-width": "1.4" });
      add("rect", { x: "20", y: "21.5", width: "6.5", height: "6.5", rx: "2", fill: "#EBF5EF", stroke: "#569E74", "stroke-width": "1.4" });
      add("path", { d: "M10.5 7.5H7.5V30.5H10.5M27.5 7.5H30.5V30.5H27.5", stroke: "#322B28", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round" });
    }
    wrap.appendChild(svg); return wrap;
  }

  function init() {
    if (initialized || typeof document === "undefined") return;
    initialized = true;
    const LASS = root.LASS || {};
    const topNav = document.getElementById("lass-topbar-nav");
    const homeCards = document.getElementById("lass-home-cards");

    for (const tab of ENABLED_TABS) {
      if (topNav) {
        const navBtn = document.createElement("button");
        navBtn.type = "button";
        navBtn.className = "lass-topbar-tab";
        navBtn.textContent = tab.label;
        navBtn.addEventListener("click", () => navigateTo(tab.id));
        topbarButtons[tab.id] = navBtn;
        topNav.appendChild(navBtn);
      }
      if (homeCards) {
        const cardBtn = document.createElement("button");
        cardBtn.type = "button";
        cardBtn.className = "lass-home-card";
        const lbl = document.createElement("span");
        lbl.className = "lass-home-card-label";
        lbl.textContent = tab.label;
        cardBtn.append(createHomeEmblem(tab.id), lbl);
        cardBtn.addEventListener("click", () => navigateTo(tab.id));
        homeCards.appendChild(cardBtn);
      }
      const section = document.getElementById(`lass-view-${tab.id}`);
      const mod = LASS[tab.moduleKey];
      if (section && mod && typeof mod.init === "function") {
        mod.init(section);
      }
    }

    const homeBtn = document.getElementById("lass-home-btn");
    const brandBtn = document.getElementById("lass-brand-btn");
    if (homeBtn) homeBtn.addEventListener("click", () => navigateTo("home"));
    if (brandBtn) brandBtn.addEventListener("click", () => navigateTo("home"));

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") clearToast();
    });

    document.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "touch" || e.button !== 0) return;
      spawnInkPulse(e.clientX, e.clientY);
    });

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden || activeView === "home") return;
      const tab = ENABLED_TABS.find((t) => t.id === activeView);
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
      navigateTo("gaussJordan");
      gjMod.receiveMatrix(matrix, { mode: "inverse", method: "gaussJordan" });
      return true;
    }

    if (targetId === "determinant" || targetId === "determinants") {
      if (!hasTab("determinants")) return false;
      if (matrix.length !== matrix[0].length) return false;
      const detMod = LASS.tabDeterminants;
      if (!detMod || typeof detMod.receiveMatrix !== "function") return false;
      navigateTo("determinants");
      detMod.receiveMatrix(matrix, options);
      return true;
    }

    if (!hasTab(targetId)) return false;
    const tab = ENABLED_TABS.find((t) => t.id === targetId);
    const mod = tab ? LASS[tab.moduleKey] : null;
    if (!mod || typeof mod.receiveMatrix !== "function") return false;
    navigateTo(targetId);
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
    showToast,
    clearToast,
    init
  });

  root.LASS = root.LASS || {};
  root.LASS.main = api;

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
