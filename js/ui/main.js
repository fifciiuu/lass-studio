// @ts-check
/**
 * LASS Studio — SPA Router, Feature Registry & Ink Pulse VFX (js/ui/main.js)
 * Progressive Ship-Ready Rule: registers ONLY completed tabs & features.
 */
(function (root) {
  "use strict";

  const ENABLED_TABS = Object.freeze([
    Object.freeze({ id: "vectors", label: "Vectors", moduleKey: "tabVectors" })
  ]);

  const ENABLED_FEATURES = Object.freeze({
    "vectors.expression": false,
    "vectors.innerProduct": false,
    "vectors.unitCircle": false
  });

  let activeView = "home";
  let initialized = false;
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
    if (code) {
      const codeEl = document.createElement("div");
      codeEl.className = "lass-toast-code";
      codeEl.textContent = code;
      card.appendChild(codeEl);
    }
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
    const LASS = root.LASS || {};

    if (activeView !== "home" && activeView !== target) {
      const prevTab = ENABLED_TABS.find((t) => t.id === activeView);
      const prevMod = prevTab ? LASS[prevTab.moduleKey] : null;
      if (prevMod && typeof prevMod.onTabDeactivate === "function") prevMod.onTabDeactivate();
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

    activeView = target;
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
        cardBtn.textContent = tab.label;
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

    document.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "touch" || e.button !== 0) return;
      spawnInkPulse(e.clientX, e.clientY);
    });

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden || activeView === "home") return;
      const tab = ENABLED_TABS.find((t) => t.id === activeView);
      const mod = tab ? LASS[tab.moduleKey] : null;
      if (mod && typeof mod.onTabDeactivate === "function") mod.onTabDeactivate();
    });

    navigateTo("home");
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();
  }

  const api = Object.freeze({
    ENABLED_TABS,
    ENABLED_FEATURES,
    hasTab,
    hasFeature,
    navigateTo,
    getActiveView: () => activeView,
    showToast,
    clearToast,
    init
  });

  root.LASS = root.LASS || {};
  root.LASS.main = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
