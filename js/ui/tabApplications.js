// @ts-check
/**
 * LASS Studio — Applications Tab: Interest Growth Simulator (js/ui/tabApplications.js)
 * Single lean workspace (zero sub-lab pills), exact 2x2 transition matrix C = [[1, 0], [r, 1 + r]],
 * Growth Graph viewport, and singleton .lass-point-popover with logical openYear re-anchoring.
 */
(function (root) {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";
  const SWITCH_BACKSTOP_MS = 220;
  const CLAMP_PAD_PX = 8;
  const POPOVER_ABOVE_GAP = 12;
  const POPOVER_BELOW_GAP = 14;
  const DEFAULT_CLEAR_N = "10";

  const getLass = () => root.LASS || {};
  /** Glide element height cleanly via LASS.main.animateHeight (offsetHeight-only). @param {HTMLElement | null} node @param {() => void} fn */
  function glide(node, fn) {
    const main = getLass().main;
    if (main && typeof main.animateHeight === "function") main.animateHeight(node, fn);
    else fn();
  }
  const prefersReducedMotion = () =>
    typeof window !== "undefined" && typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /** Create a DOM element with optional className and textContent (zero raw innerHTML). @param {string} tag @param {string} [cls] @param {string} [text] */
  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  /** Build a pure inline SVG close icon (zero text). @returns {SVGSVGElement} */
  function createCloseIcon() {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("width", "14"); svg.setAttribute("height", "14");
    svg.setAttribute("viewBox", "0 0 14 14"); svg.setAttribute("fill", "none"); svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", "M3.5 3.5L10.5 10.5M10.5 3.5L3.5 10.5");
    path.setAttribute("stroke", "currentColor"); path.setAttribute("stroke-width", "1.75"); path.setAttribute("stroke-linecap", "round");
    svg.appendChild(path);
    return svg;
  }

  /** Build a pure inline SVG chevron icon for the clickable Custom Years summary badge. @returns {SVGSVGElement} */
  function createChevronIcon() {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", "lass-custom-years-chevron");
    svg.setAttribute("width", "12"); svg.setAttribute("height", "12");
    svg.setAttribute("viewBox", "0 0 12 12"); svg.setAttribute("fill", "none"); svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", "M3 4.5L6 7.5L9 4.5");
    path.setAttribute("stroke", "currentColor"); path.setAttribute("stroke-width", "1.65");
    path.setAttribute("stroke-linecap", "round"); path.setAttribute("stroke-linejoin", "round");
    svg.appendChild(path);
    return svg;
  }

  /** Build a standard text input strictly conforming to SPEC (NEVER type="number"). @param {string} id @param {string} ariaLabel @param {string} cls */
  function createTextInput(id, ariaLabel, cls) {
    const inp = /** @type {HTMLInputElement} */ (el("input", cls));
    inp.type = "text"; inp.id = id;
    inp.setAttribute("inputmode", "text"); inp.setAttribute("autocomplete", "off");
    inp.setAttribute("spellcheck", "false"); inp.setAttribute("aria-label", ariaLabel);
    return inp;
  }

  /** Format 2-decimal string with thousands grouping on integer part. @param {string} decStr @returns {string} */
  function formatDecimalWithCommas(decStr) {
    const s = String(decStr || "0.00");
    if (s === "Infinity" || s === "-Infinity") return s;
    const neg = s.startsWith("-"), parts = (neg ? s.slice(1) : s).split(".");
    const intGrouped = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    const joined = parts.length > 1 ? `${intGrouped}.${parts[1]}` : intGrouped;
    return neg ? `\u2212${joined}` : joined;
  }

  /** Render formatted 2-decimal balance + guarded <= 14-char non-integer exact rational chip with adaptive big-number scaling. @param {HTMLElement} container @param {any} displayObj */
  function renderGuardedAmount(container, displayObj) {
    container.replaceChildren();
    const formatted = formatDecimalWithCommas(displayObj.decimal);
    const decEl = el("span", "lass-apps-dec-val", formatted);
    if (formatted.length >= 20) decEl.classList.add("is-num-ultra");
    else if (formatted.length >= 14) decEl.classList.add("is-num-compact");
    container.appendChild(decEl);
    if (displayObj.showExact && displayObj.exact !== null && String(displayObj.exact).includes("/")) {
      container.appendChild(el("span", "lass-apps-exact-chip", `Exact: ${String(displayObj.exact).replace(/-/g, "\u2212")}`));
    }
  }

  let initialized = false, compareSimple = true, presetIndex = 0, isStale = false, isEdited = false, clearWavePending = false, popoverToken = 0, overridesListOpen = false, keyboardYear = 0;
  /** @type {any} */ let viewport = null, currentSim = null;
  let committedParams = { P_0: "5000", rPct: "6", D: "1200", Delta: "0", N: "10" };
  /** @type {Record<string, string>} */ let overrides = {};
  /** @type {number | null} */ let openYear = null;
  /** @type {ReturnType<typeof setTimeout> | null} */ let switchTimer = null;
  /** @type {((e: TransitionEvent) => void) | null} */ let switchEndHandler = null;
  /** @type {Record<string, HTMLInputElement>} */ const fieldInputs = {};
  /** @type {Record<string, any>} */ const dom = {};

  function clearPendingSwitch() {
    if (switchTimer !== null) { clearTimeout(switchTimer); switchTimer = null; }
    if (dom.popover && switchEndHandler) { dom.popover.removeEventListener("transitionend", switchEndHandler); switchEndHandler = null; }
  }

  /** Close singleton popover cleanly (strictly via .is-open, NEVER [hidden]). @param {boolean} [immediate=false] */
  function closePopover(immediate = false) {
    const wasOpen = openYear !== null && dom.popover && dom.popover.classList.contains("is-open");
    popoverToken++; clearPendingSwitch(); openYear = null;
    if (viewport && typeof viewport.setActiveYear === "function") viewport.setActiveYear(null);
    if (!dom.popover) return;
    if (dom.popDepositInput) dom.popDepositInput.classList.remove("lass-cell-error");
    if (immediate) dom.popover.style.transition = "none";
    dom.popover.classList.remove("is-open", "is-switching");
    dom.popover.setAttribute("aria-hidden", "true");
    if (immediate) { void dom.popover.offsetWidth; dom.popover.style.transition = ""; }
    else {
      if (wasOpen && getLass().sfx) getLass().sfx.popover(false);
      if (wasOpen && dom.canvas) dom.canvas.focus({ preventScroll: true });
    }
  }

  /** Populate singleton popover DOM for logical year BEFORE measuring offsetWidth/offsetHeight. @param {number} year */
  function populatePopoverContent(year) {
    if (!currentSim || !dom.popover || !currentSim.years[year]) return;
    const yr = currentSim.years[year];
    const hasOverride = year > 0 && Object.prototype.hasOwnProperty.call(overrides, String(year));
    dom.popYearTitle.textContent = `Year ${year}`;
    dom.popCustomBadge.classList.toggle("lass-is-hidden", !hasOverride);
    renderGuardedAmount(dom.popBalanceVal, yr.display.compoundBalance);
    dom.popSplitVal.textContent = `Principal ${formatDecimalWithCommas(yr.display.principal.decimal)} \u00b7 Interest ${formatDecimalWithCommas(yr.display.compoundInterest.decimal)}`;
    dom.popSimpleRow.classList.toggle("lass-is-hidden", !compareSimple);
    if (compareSimple) renderGuardedAmount(dom.popSimpleVal, yr.display.simpleBalance);

    // Year 0 displays Starting Principal read-only (overrides[0] banned)
    const isYearZero = year === 0;
    dom.popYear0Note.classList.toggle("lass-is-hidden", !isYearZero);
    if (isYearZero) renderGuardedAmount(dom.popYear0Val, yr.display.principal);
    dom.popEditBlock.classList.toggle("lass-is-hidden", isYearZero);
    if (!isYearZero) {
      dom.popBaseInfo.textContent = `Scheduled base: ${formatDecimalWithCommas(yr.display.baseDeposit.decimal)}`;
      dom.popDepositInput.value = yr.deposit.toString();
      dom.popDepositInput.classList.remove("lass-cell-error");
      dom.popResetBtn.classList.toggle("lass-is-hidden", !hasOverride);
    }
  }

  /** Measure offsetWidth/offsetHeight (NEVER getBoundingClientRect), place above/below or side-anchor so the active point stays visible, and clamp to [8, frame-pop-8]. @param {number} year */
  function positionPopoverForYear(year) {
    if (!dom.popover || !dom.canvasFrame || !viewport || !currentSim || !currentSim.years[year]) return;
    const frameW = dom.canvasFrame.clientWidth, frameH = dom.canvasFrame.clientHeight;
    if (frameW <= 0 || frameH <= 0) return;
    const anchor = viewport.worldToScreen(year, currentSim.years[year].compoundBalance.toNumber());
    const popW = dom.popover.offsetWidth, popH = dom.popover.offsetHeight;
    const maxLeft = Math.max(CLAMP_PAD_PX, frameW - popW - CLAMP_PAD_PX);
    const maxTop = Math.max(CLAMP_PAD_PX, frameH - popH - CLAMP_PAD_PX);
    let top = anchor.y - popH - POPOVER_ABOVE_GAP;
    let placement = "above";
    if (top < CLAMP_PAD_PX) {
      top = anchor.y + POPOVER_BELOW_GAP;
      placement = "below";
    }
    let left = Math.max(CLAMP_PAD_PX, Math.min(maxLeft, anchor.x - popW / 2));
    top = Math.max(CLAMP_PAD_PX, Math.min(maxTop, top));

    const clearR = 16;
    const overlapsPoint = anchor.x >= left - clearR && anchor.x <= left + popW + clearR &&
      anchor.y >= top - clearR && anchor.y <= top + popH + clearR;
    if (overlapsPoint) {
      const sideGap = 16;
      const rightCandidate = anchor.x + sideGap;
      const leftCandidate = anchor.x - popW - sideGap;
      if (anchor.x <= frameW * 0.5 && rightCandidate <= maxLeft) {
        left = Math.max(CLAMP_PAD_PX, rightCandidate);
        placement = "right";
      } else if (leftCandidate >= CLAMP_PAD_PX) {
        left = Math.min(maxLeft, leftCandidate);
        placement = "left";
      } else {
        left = anchor.x <= frameW * 0.5 ? maxLeft : CLAMP_PAD_PX;
        placement = anchor.x <= frameW * 0.5 ? "right" : "left";
      }
      top = Math.max(CLAMP_PAD_PX, Math.min(maxTop, anchor.y - popH / 2));
    }

    dom.popover.style.left = `${Math.round(left)}px`;
    dom.popover.style.top = `${Math.round(top)}px`;
    dom.popover.dataset.placement = placement;
  }

  function focusDepositIfEditable(year) {
    if (year >= 1 && dom.popDepositInput) { dom.popDepositInput.focus({ preventScroll: true }); dom.popDepositInput.select(); }
  }

  /** Close Custom Years summary popover strictly via .is-open (zero [hidden], zero getBoundingClientRect). @param {boolean} [silent=false] */
  function closeOverridesPopover(silent = false) {
    const wasOpen = overridesListOpen;
    overridesListOpen = false;
    if (dom.overridesPopover) {
      dom.overridesPopover.classList.remove("is-open");
      dom.overridesPopover.setAttribute("aria-hidden", "true");
    }
    if (dom.customYearsBtn) dom.customYearsBtn.setAttribute("aria-expanded", "false");
    if (wasOpen && !silent) {
      if (getLass().sfx) getLass().sfx.popover(false);
      if (dom.customYearsBtn) dom.customYearsBtn.focus({ preventScroll: true });
    }
  }

  /** Populate sorted overridden year rows inside singleton .lass-overrides-popover. */
  function renderOverridesPopoverRows() {
    if (!dom.overridesList || !currentSim) return;
    dom.overridesList.replaceChildren();
    const sortedYears = Object.keys(overrides)
      .map((k) => Number(k))
      .filter((yr) => Number.isInteger(yr) && yr >= 1 && currentSim.years[yr])
      .sort((a, b) => a - b);
    if (sortedYears.length === 0) {
      closeOverridesPopover(true);
      return;
    }
    for (const yrNum of sortedYears) {
      const yr = currentSim.years[yrNum];
      const row = el("div", "lass-override-row");
      const jumpBtn = /** @type {HTMLButtonElement} */ (el("button", "lass-override-jump lass-clickable"));
      jumpBtn.type = "button";
      jumpBtn.dataset.sfx = "custom";
      const mainLine = el("span", "lass-override-main", `Year ${yrNum}`);
      const amtLine = el("span", "lass-override-amt", formatDecimalWithCommas(yr.display.deposit.decimal));
      const baseLine = el("span", "lass-override-base", `Base ${formatDecimalWithCommas(yr.display.baseDeposit.decimal)}`);
      const textWrap = el("span", "lass-override-meta");
      textWrap.append(mainLine, baseLine);
      jumpBtn.append(textWrap, amtLine);
      jumpBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        closeOverridesPopover(true);
        openPopoverForYear(yrNum);
      });

      const removeBtn = /** @type {HTMLButtonElement} */ (el("button", "lass-override-remove lass-clickable"));
      removeBtn.type = "button";
      removeBtn.dataset.sfx = "custom";
      removeBtn.setAttribute("aria-label", `Reset Year ${yrNum} deposit`);
      removeBtn.appendChild(createCloseIcon());
      removeBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        delete overrides[String(yrNum)];
        if (getLass().sfx) getLass().sfx.click();
        rerunCommittedWithOverrides();
      });

      row.append(jumpBtn, removeBtn);
      dom.overridesList.appendChild(row);
    }
  }

  function openOverridesPopover() {
    if (!dom.overridesPopover || !currentSim || currentSim.summary.overrideCount === 0) return;
    closePopover(true);
    renderOverridesPopoverRows();
    overridesListOpen = true;
    dom.overridesPopover.classList.add("is-open");
    dom.overridesPopover.setAttribute("aria-hidden", "false");
    if (dom.customYearsBtn) dom.customYearsBtn.setAttribute("aria-expanded", "true");
    if (getLass().sfx) getLass().sfx.popover(true);
  }

  function toggleOverridesPopover() {
    if (overridesListOpen) closeOverridesPopover(false);
    else openOverridesPopover();
  }

  /** Build singleton .lass-overrides-popover mounted on graphCard (zero [hidden], zero getBoundingClientRect). */
  function buildOverridesPopover() {
    const pop = /** @type {HTMLDivElement} */ (el("div", "lass-overrides-popover"));
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-label", "Custom Year Deposits");
    pop.setAttribute("aria-hidden", "true");
    pop.addEventListener("click", (e) => e.stopPropagation());
    pop.addEventListener("pointerdown", (e) => e.stopPropagation());

    const head = el("div", "lass-popover-head");
    head.appendChild(el("span", "lass-popover-title", "Custom Year Deposits"));
    const closeBtn = /** @type {HTMLButtonElement} */ (el("button", "lass-popover-close lass-clickable"));
    closeBtn.type = "button";
    closeBtn.dataset.sfx = "custom";
    closeBtn.setAttribute("aria-label", "Close custom years list");
    closeBtn.appendChild(createCloseIcon());
    closeBtn.addEventListener("click", (e) => { e.stopPropagation(); closeOverridesPopover(false); });
    head.appendChild(closeBtn);

    dom.overridesList = el("div", "lass-overrides-list");
    pop.append(head, dom.overridesList);
    return pop;
  }

  /** Open or rapidly switch singleton popover guarded by monotonic popoverToken (90ms fade-out -> reposition -> 160ms fade-in). @param {number} year */
  function openPopoverForYear(year) {
    if (!dom.popover || !currentSim || year < 0 || year > currentSim.params.N) return;
    closeOverridesPopover(true);
    if (openYear === year && dom.popover.classList.contains("is-open") && !dom.popover.classList.contains("is-switching")) {
      focusDepositIfEditable(year); return;
    }
    const wasOpen = openYear !== null && dom.popover.classList.contains("is-open");
    const token = ++popoverToken;
    clearPendingSwitch();
    openYear = year;
    keyboardYear = year;
    if (getLass().sfx) getLass().sfx.popover(true);
    if (viewport && typeof viewport.setActiveYear === "function") viewport.setActiveYear(year);

    const revealYear = () => {
      if (token !== popoverToken || !dom.popover) return;
      clearPendingSwitch();
      populatePopoverContent(year);
      positionPopoverForYear(year);
      void dom.popover.offsetWidth;
      dom.popover.classList.remove("is-switching");
      dom.popover.classList.add("is-open");
      dom.popover.setAttribute("aria-hidden", "false");
      focusDepositIfEditable(year);
    };

    if (!wasOpen || prefersReducedMotion()) { revealYear(); return; }
    dom.popover.classList.add("is-switching");
    const onDone = () => { if (token === popoverToken) revealYear(); };
    switchEndHandler = (/** @type {TransitionEvent} */ e) => {
      if (e.target === dom.popover && e.propertyName === "opacity") onDone();
    };
    dom.popover.addEventListener("transitionend", switchEndHandler);
    switchTimer = setTimeout(onDone, SWITCH_BACKSTOP_MS);
  }

  function reanchorOpenPopover() {
    if (openYear === null || !dom.popover || !dom.popover.classList.contains("is-open")) return;
    if (!currentSim || openYear > currentSim.params.N) { closePopover(true); return; }
    populatePopoverContent(openYear);
    positionPopoverForYear(openYear);
  }

  function updateGraphMeta() {
    if (!dom.graphMeta || !currentSim) return;
    if (dom.yearsBadge) dom.yearsBadge.textContent = `Years 0\u2013${currentSim.params.N}`;
    const ovCount = currentSim.summary.overrideCount;
    const hasOverrides = ovCount > 0;
    if (dom.customYearsBtn) {
      if (hasOverrides && dom.customYearsLabel) {
        dom.customYearsLabel.textContent = ovCount === 1 ? "1 custom year" : `${ovCount} custom years`;
      }
      dom.customYearsBtn.classList.toggle("is-visible", hasOverrides);
      dom.customYearsBtn.setAttribute("aria-hidden", String(!hasOverrides));
      dom.customYearsBtn.setAttribute("aria-expanded", String(hasOverrides && overridesListOpen));
      dom.customYearsBtn.tabIndex = hasOverrides ? 0 : -1;
    }
    if (hasOverrides) {
      if (overridesListOpen) renderOverridesPopoverRows();
    } else if (overridesListOpen) {
      closeOverridesPopover(true);
    }
    if (dom.simpleLegend) dom.simpleLegend.hidden = !compareSimple;
    const hasOverrideKeys = Object.keys(overrides).length > 0;
    if (dom.resetCustomSlot) {
      dom.resetCustomSlot.classList.toggle("is-visible", hasOverrideKeys);
      dom.resetCustomSlot.setAttribute("aria-hidden", String(!hasOverrideKeys));
    }
    if (dom.resetCustomBtn) {
      dom.resetCustomBtn.classList.toggle("is-visible", hasOverrideKeys);
      dom.resetCustomBtn.setAttribute("aria-hidden", String(!hasOverrideKeys));
      dom.resetCustomBtn.tabIndex = hasOverrideKeys ? 0 : -1;
    }
  }

  function pushGraphScene(animate) {
    if (!viewport || !currentSim) return;
    viewport.setScene({
      mode: "growthGraph",
      aspectLock: false,
      N: currentSim.params.N,
      showSimple: compareSimple,
      simpleCurveProgress: compareSimple ? 1 : 0,
      compoundPoints: currentSim.years.map((/** @type {any} */ yr) => ({ year: yr.year, y: yr.compoundBalance.toNumber(), isOverridden: yr.isOverridden })),
      simplePoints: currentSim.years.map((/** @type {any} */ yr) => ({ year: yr.year, y: yr.simpleBalance.toNumber() }))
    }, { animate });
  }

  /** Render Answer Dock with exact 2x2 matrix C, det(C) = 1 + r, guarded totals, and Send Result To. @param {boolean} pulse */
  function renderAnswerDock(pulse) {
    if (!dom.dockBody || !dom.sendBar || !currentSim) return;
    const { stepRenderer: renderer, main, fraction: fracMod } = getLass();
    const wasEmpty = dom.dockBody.childElementCount === 0;

    glide(dom.dockCard, () => {
      dom.dockBody.replaceChildren();

      // 1. Exact 2x2 Compound Transition Matrix C & det(C) = 1 + r
      const matBlock = el("div", "lass-matrix-result-block");
      const matHead = el("div", "lass-apps-model-head");
      const recEl = el("span", "lass-apps-recurrence");
      if (renderer) recEl.appendChild(renderer.renderMathText("v_t = C v_{t-1} + u_t"));
      else recEl.textContent = "v_t = C v_{t-1} + u_t";
      matHead.append(el("span", "lass-result-label", "Compound Transition Matrix"), recEl);

      const matRow = el("div", "lass-apps-matrix-row");
      const scroll = el("div", "lass-matrix-scroll");
      if (renderer) scroll.appendChild(renderer.renderMatrix(currentSim.C, { bracket: "square" }).root);
      const detBox = el("div", "lass-apps-det-stack");
      const detLine = el("div", "lass-apps-det-pill");
      if (renderer) detLine.append(renderer.renderMathText("det(C) = 1 + r = "), document.createTextNode(renderer.formatScalar(currentSim.detC)));
      else detLine.textContent = `det(C) = 1 + r = ${currentSim.detC.toString()}`;
      detBox.appendChild(detLine);
      if (compareSimple) {
        const detSLine = el("div", "lass-apps-det-sub");
        if (renderer) detSLine.appendChild(renderer.renderMathText("Simple Shear: det(S) = 1"));
        else detSLine.textContent = "Simple Shear: det(S) = 1";
        detBox.appendChild(detSLine);
      }
      matRow.append(el("span", "lass-inverse-eq-lhs", "C ="), scroll, detBox);
      matBlock.append(matHead, matRow);
      dom.dockBody.appendChild(matBlock);

      // 2. Compound & optional Simple summary rows
      const sum = currentSim.summary, nStr = String(sum.horizonYears);
      dom.dockBody.appendChild(el("div", "lass-result-group-label", `Year ${sum.horizonYears} Compound Summary`));

      /** @param {string} title @param {string} base @param {string | null} sup @param {any} disp @param {boolean} [hero] */
      const addMetric = (title, base, sup, disp, hero) => {
        const row = el("div", hero ? "lass-result-item lass-det-hero-row" : "lass-result-item");
        const lbl = el("span", "lass-result-label");
        lbl.appendChild(document.createTextNode(`${title} (`));
        if (renderer) lbl.appendChild(renderer.createSymbol(base, nStr, sup));
        else lbl.appendChild(document.createTextNode(`${base}_${nStr}`));
        lbl.appendChild(document.createTextNode(")"));
        const val = el("div", hero ? "lass-result-value lass-det-hero-val lass-apps-val-stack" : "lass-result-value lass-apps-val-stack");
        renderGuardedAmount(val, disp);
        row.append(lbl, val);
        dom.dockBody.appendChild(row);
      };

      addMetric("Final Compound Balance", "B", null, sum.display.finalCompoundBalance, true);
      addMetric("Total Principal Contributed", "P", null, sum.display.totalPrincipal, false);
      addMetric("Total Compound Interest", "I", null, sum.display.totalCompoundInterest, false);

      if (compareSimple) {
        dom.dockBody.appendChild(el("div", "lass-result-group-label", "Simple Interest Comparison"));
        addMetric("Final Simple Balance", "B", "(S)", sum.display.finalSimpleBalance, false);
        addMetric("Total Simple Interest", "I", "(S)", sum.display.totalSimpleInterest, false);
        const advRow = el("div", "lass-result-item");
        const advRight = el("div", "lass-result-right");
        const advVal = el("div", "lass-result-value lass-apps-val-stack");
        renderGuardedAmount(advVal, sum.display.compoundingAdvantage);
        advRight.appendChild(advVal);
        if (sum.compoundingAdvantage.cmp(0) > 0) advRight.appendChild(el("span", "lass-badge lass-badge-matcha", "Compound Leads"));
        advRow.append(el("span", "lass-result-label", "Compounding Advantage"), advRight);
        dom.dockBody.appendChild(advRow);
      }

      // 3. Send Result To bar piping exact 2x2 matrix C
      dom.sendBar.replaceChildren();
      if (main && fracMod) {
        const targets = [
          { id: "matrices", label: "Matrices", on: main.hasTab("matrices") },
          { id: "gaussJordan", label: "Gauss-Jordan", on: main.hasTab("gaussJordan") },
          { id: "invert", label: "Invert", on: main.hasTab("gaussJordan") && main.hasFeature("gaussJordan.inverse") },
          { id: "determinant", label: "Determinant", on: main.hasTab("determinants") }
        ].filter((t) => t.on);
        if (targets.length > 0) {
          const sendHead = el("div", "lass-send-head");
          if (typeof main.createSendIcon === "function") sendHead.appendChild(main.createSendIcon());
          sendHead.appendChild(el("span", "lass-send-label", "Send Transition Matrix C To"));
          const wrap = el("div", "lass-send-targets");
          for (const t of targets) {
            const btn = /** @type {HTMLButtonElement} */ (el("button", "lass-btn lass-btn-secondary lass-send-btn", t.label));
            btn.type = "button";
            btn.dataset.sfx = "custom";
            btn.addEventListener("click", () => { if (currentSim) main.sendMatrixTo(t.id, fracMod.cloneMatrix(currentSim.C)); });
            wrap.appendChild(btn);
          }
          dom.sendBar.append(sendHead, wrap);
          dom.sendBar.hidden = false;
        } else {
          dom.sendBar.hidden = true;
        }
      }
    });

    if (pulse && dom.dockCard && !prefersReducedMotion()) {
      dom.dockCard.classList.remove("lass-solve-pulse");
      void dom.dockCard.offsetWidth;
      dom.dockCard.classList.add("lass-solve-pulse");
      if (wasEmpty) {
        dom.dockBody.classList.remove("lass-result-enter");
        void dom.dockBody.offsetWidth;
        dom.dockBody.classList.add("lass-result-enter");
      }
    }
  }

  function setStale(next) {
    isStale = Boolean(next);
    if (dom.staleBanner) {
      dom.staleBanner.classList.toggle("is-visible", isStale);
      dom.staleBanner.setAttribute("aria-hidden", String(!isStale));
    }
    if (dom.dockCard) dom.dockCard.classList.toggle("is-stale", isStale);
  }

  /** Sweep-validate all 5 global inputs, prune overrides > N, simulate, and refresh UI. @param {{ animate?: boolean, pulse?: boolean }} [opts] */
  function runSimulationFromInputs(opts) {
    const { applications: apps, parser, main, matrixMotion } = getLass();
    if (!apps || !parser) return false;
    clearWavePending = false;
    if (matrixMotion && dom.fieldsGrid) matrixMotion.cancel(dom.fieldsGrid);
    for (const k of Object.keys(fieldInputs)) fieldInputs[k].classList.remove("lass-cell-error");
    const L = apps.LIMITS;
    const specs = [
      { key: "P_0", label: "Initial Principal", min: L.MIN_PRINCIPAL, max: L.MAX_PRINCIPAL },
      { key: "rPct", label: "Annual Rate", min: L.MIN_RATE_PCT, max: L.MAX_RATE_PCT },
      { key: "D", label: "Annual Deposit", min: L.MIN_DEPOSIT, max: L.MAX_DEPOSIT },
      { key: "Delta", label: "Annual Step-Up", min: L.MIN_DEPOSIT, max: L.MAX_DEPOSIT },
      { key: "N", label: "Horizon Years", min: L.MIN_N, max: L.MAX_N, intOnly: true }
    ];
    /** @type {Array<{ key: string, message: string, code: string }>} */ const errors = [];
    /** @type {Record<string, string>} */ const vals = {};
    let parsedN = 10;

    for (const sp of specs) {
      const inp = fieldInputs[sp.key], raw = inp ? inp.value.trim() : "";
      if (inp) inp.value = raw;
      vals[sp.key] = raw;
      try {
        const f = parser.parse(raw);
        if (sp.intOnly && !f.isInteger()) throw { code: "INVALID_INPUT", message: `${sp.label} must be a whole integer between ${sp.min} and ${sp.max}.` };
        if (f.cmp(sp.min) < 0 || f.cmp(sp.max) > 0) throw { code: "INVALID_INPUT", message: `${sp.label} must be between ${sp.min} and ${sp.max}.` };
        if (sp.key === "N") parsedN = Number(f.num);
      } catch (err) {
        if (inp) inp.classList.add("lass-cell-error");
        errors.push({ key: sp.key, code: err && err.code ? err.code : "INVALID_INPUT", message: err && err.message ? err.message : `${sp.label} must be a valid rational number.` });
      }
    }

    if (errors.length > 0) {
      const first = errors[0];
      if (fieldInputs[first.key]) { fieldInputs[first.key].focus(); fieldInputs[first.key].select(); }
      if (main) main.showToast(first.message, first.code);
      return false;
    }

    /** @type {Record<string, string>} */ const pruned = {};
    for (const k of Object.keys(overrides)) { const yr = Number(k); if (Number.isInteger(yr) && yr >= 1 && yr <= parsedN) pruned[k] = overrides[k]; }
    overrides = pruned;

    try {
      const sim = apps.simulateInterestGrowth({ P_0: vals.P_0, rPct: vals.rPct, D: vals.D, Delta: vals.Delta, N: vals.N, overrides });
      committedParams = { P_0: vals.P_0, rPct: vals.rPct, D: vals.D, Delta: vals.Delta, N: vals.N };
      currentSim = sim;
      setStale(false);
      if (main) main.clearToast();
      updateGraphMeta();
      renderAnswerDock(!opts || opts.pulse !== false);
      pushGraphScene(!opts || opts.animate !== false);
      if (openYear !== null && openYear > sim.params.N) closePopover(true);
      return true;
    } catch (err) {
      if (main) main.showToast(err && err.message ? err.message : "Invalid simulation parameters.", err && err.code ? err.code : "INVALID_INPUT");
      return false;
    }
  }

  function rerunCommittedWithOverrides() {
    const { applications: apps, main } = getLass();
    if (!apps) return false;
    try {
      currentSim = apps.simulateInterestGrowth({ ...committedParams, overrides });
      if (main) main.clearToast();
      updateGraphMeta();
      renderAnswerDock(true);
      pushGraphScene(true);
      reanchorOpenPopover();
      return true;
    } catch (err) {
      if (main) main.showToast(err && err.message ? err.message : "Could not update year deposit.", err && err.code ? err.code : "INVALID_INPUT");
      return false;
    }
  }

  function commitPopoverDeposit() {
    if (openYear === null || openYear < 1 || !dom.popDepositInput || !currentSim) return;
    const { applications: apps, parser, main } = getLass();
    if (!apps || !parser) return;
    const raw = dom.popDepositInput.value.trim(), L = apps.LIMITS;
    dom.popDepositInput.value = raw;
    try {
      const val = parser.parse(raw);
      if (val.cmp(L.MIN_DEPOSIT) < 0 || val.cmp(L.MAX_DEPOSIT) > 0) {
        throw { code: "INVALID_INPUT", message: `Year ${openYear} deposit must be between ${L.MIN_DEPOSIT} and ${L.MAX_DEPOSIT}.` };
      }
      dom.popDepositInput.classList.remove("lass-cell-error");
      const key = String(openYear);
      if (val.equals(currentSim.years[openYear].baseDeposit)) delete overrides[key];
      else overrides[key] = val.toString();
      isEdited = true;
      if (dom.presetCaption) dom.presetCaption.textContent = "Custom";
      rerunCommittedWithOverrides();
    } catch (err) {
      dom.popDepositInput.classList.add("lass-cell-error");
      dom.popDepositInput.focus({ preventScroll: true });
      dom.popDepositInput.select();
      if (main) main.showToast(err && err.message ? err.message : `Enter a valid non-negative deposit for Year ${openYear}.`, err && err.code ? err.code : "INVALID_INPUT");
    }
  }

  function applyPreset(idx, animate) {
    const { presets, matrixMotion } = getLass();
    if (!presets) return;
    clearWavePending = false;
    if (matrixMotion && dom.fieldsGrid) matrixMotion.cancel(dom.fieldsGrid);
    const count = Math.max(1, presets.getPresetCount("applications"));
    presetIndex = ((idx % count) + count) % count;
    isEdited = false;
    keyboardYear = 0;
    const preset = presets.getPreset("applications", presetIndex);
    closePopover(true);
    closeOverridesPopover(true);
    for (const k of ["P_0", "rPct", "D", "Delta", "N"]) fieldInputs[k].value = String(preset[k]);
    /** @type {Record<string, string>} */ const nextOv = {};
    if (preset.overrides && typeof preset.overrides === "object") {
      for (const k of Object.keys(preset.overrides)) nextOv[k] = String(preset.overrides[k]);
    }
    overrides = nextOv;
    compareSimple = Boolean(preset.compareSimple);
    if (dom.compareCheck) dom.compareCheck.checked = compareSimple;
    if (dom.presetBtn) dom.presetBtn.textContent = `Preset ${presetIndex + 1}`;
    if (dom.presetCaption) dom.presetCaption.textContent = preset.title;
    runSimulationFromInputs({ animate, pulse: animate });
  }

  /** Clear resets P_0=0, rPct=0, D=0, Delta=0, wipes overrides={}, keeps N=10 (never N=0), and closes popovers via diagonal waveClear. */
  function handleClear() {
    const motion = getLass().matrixMotion;
    if (getLass().sfx) getLass().sfx.clear();
    closePopover(true);
    closeOverridesPopover(true);
    overrides = {};
    isEdited = true;
    keyboardYear = 0;
    if (dom.presetCaption) dom.presetCaption.textContent = "Cleared";
    const targets = [
      { el: fieldInputs.P_0, r: 0, c: 0, nextVal: "0" },
      { el: fieldInputs.rPct, r: 0, c: 1, nextVal: "0" },
      { el: fieldInputs.D, r: 1, c: 0, nextVal: "0" },
      { el: fieldInputs.Delta, r: 1, c: 1, nextVal: "0" },
      { el: fieldInputs.N, r: 2, c: 0, nextVal: DEFAULT_CLEAR_N }
    ];
    if (motion && typeof motion.waveClear === "function" && dom.fieldsGrid) {
      clearWavePending = true;
      motion.waveClear(dom.fieldsGrid, [["0", "0"], ["0", "0"], [DEFAULT_CLEAR_N]], {
        targets,
        silentSfx: true,
        onSettled: () => {
          clearWavePending = false;
          runSimulationFromInputs({ animate: true, pulse: true });
        }
      });
    } else {
      clearWavePending = false;
      fieldInputs.P_0.value = "0"; fieldInputs.rPct.value = "0"; fieldInputs.D.value = "0";
      fieldInputs.Delta.value = "0"; fieldInputs.N.value = DEFAULT_CLEAR_N;
      runSimulationFromInputs({ animate: true, pulse: true });
    }
  }

  /** Build ONE singleton .lass-point-popover inside .lass-canvas-frame with strict cursor isolation. */
  function buildSingletonPopover() {
    const pop = /** @type {HTMLDivElement} */ (el("div", "lass-point-popover"));
    pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", "Year Deposit Inspector"); pop.setAttribute("aria-hidden", "true");

    const head = el("div", "lass-popover-head");
    const titleGroup = el("div", "lass-popover-title-group");
    dom.popYearTitle = el("span", "lass-popover-title");
    dom.popCustomBadge = el("span", "lass-badge lass-badge-wisteria lass-is-hidden", "Custom");
    titleGroup.append(dom.popYearTitle, dom.popCustomBadge);

    const closeBtn = /** @type {HTMLButtonElement} */ (el("button", "lass-popover-close lass-clickable"));
    closeBtn.type = "button"; closeBtn.setAttribute("aria-label", "Close year inspector");
    closeBtn.appendChild(createCloseIcon());
    closeBtn.addEventListener("click", () => closePopover(false));
    head.append(titleGroup, closeBtn);

    const stats = el("div", "lass-popover-stats");
    const balRow = el("div", "lass-popover-stat-row");
    dom.popBalanceVal = el("div", "lass-popover-stat-val");
    balRow.append(el("span", "lass-popover-stat-label", "Compound Balance"), dom.popBalanceVal);
    dom.popSplitVal = el("div", "lass-popover-subline");
    dom.popSimpleRow = el("div", "lass-popover-stat-row lass-popover-simple-row lass-is-hidden");
    dom.popSimpleVal = el("div", "lass-popover-stat-val");
    dom.popSimpleRow.append(el("span", "lass-popover-stat-label", "Simple Balance"), dom.popSimpleVal);
    stats.append(balRow, dom.popSplitVal, dom.popSimpleRow);

    dom.popYear0Note = el("div", "lass-popover-year0 lass-is-hidden");
    dom.popYear0Val = el("div", "lass-popover-stat-val");
    dom.popYear0Note.append(el("span", "lass-popover-stat-label", "Starting Principal"), dom.popYear0Val);

    dom.popEditBlock = el("div", "lass-popover-edit");
    const fieldHead = el("div", "lass-popover-field-head");
    dom.popBaseInfo = el("span", "lass-popover-base-note");
    fieldHead.append(el("span", "lass-popover-field-label", "Year Deposit"), dom.popBaseInfo);

    dom.popDepositInput = createTextInput("lass-app-pop-deposit", "Year deposit amount", "lass-cell-input lass-popover-input");
    dom.popDepositInput.addEventListener("input", () => dom.popDepositInput.classList.remove("lass-cell-error"));
    dom.popDepositInput.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); commitPopoverDeposit(); } });

    const actions = el("div", "lass-popover-actions");
    const applyBtn = /** @type {HTMLButtonElement} */ (el("button", "lass-btn lass-btn-secondary lass-popover-apply lass-clickable", "Apply"));
    applyBtn.type = "button"; applyBtn.addEventListener("click", commitPopoverDeposit);
    dom.popResetBtn = /** @type {HTMLButtonElement} */ (el("button", "lass-btn lass-btn-ghost lass-popover-reset lass-clickable lass-is-hidden", "Reset Year"));
    dom.popResetBtn.type = "button";
    dom.popResetBtn.addEventListener("click", () => { if (openYear !== null && openYear >= 1) { delete overrides[String(openYear)]; rerunCommittedWithOverrides(); } });
    actions.append(applyBtn, dom.popResetBtn);

    dom.popEditBlock.append(fieldHead, dom.popDepositInput, actions);
    pop.append(head, stats, dom.popYear0Note, dom.popEditBlock);
    return pop;
  }

  /** Build workspace DOM once and attach all listeners. @param {HTMLElement} sectionEl */
  function init(sectionEl) {
    if (initialized || !sectionEl) return;
    initialized = true;
    const { stepRenderer: renderer, canvas2d } = getLass();
    sectionEl.replaceChildren();
    sectionEl.setAttribute("aria-label", "Interest Simulator Workspace");

    const grid = el("div", "lass-apps-grid");
    const leftCol = el("div", "lass-apps-col");
    const inputCard = el("section", "lass-card");
    dom.inputCard = inputCard;
    const inputHead = el("div", "lass-card-header");
    inputHead.appendChild(el("h2", "lass-card-heading", "Interest Simulator"));

    const wbBody = el("div", "lass-workbench-body");
    const ctrlCol = el("div", "lass-controls-col");

    const solveBtn = /** @type {HTMLButtonElement} */ (el("button", "lass-btn lass-btn-primary", "Solve"));
    solveBtn.type = "button"; solveBtn.dataset.sfx = "custom";
    solveBtn.addEventListener("click", () => { if (runSimulationFromInputs({ animate: true, pulse: true }) && getLass().sfx) getLass().sfx.solve(); });

    const presetGroup = el("div", "lass-preset-group");
    dom.presetBtn = /** @type {HTMLButtonElement} */ (el("button", "lass-btn lass-btn-secondary", "Preset 1"));
    dom.presetBtn.type = "button"; dom.presetBtn.dataset.sfx = "custom";
    dom.presetBtn.addEventListener("click", () => { if (getLass().sfx) getLass().sfx.preset(); applyPreset(isEdited ? presetIndex : presetIndex + 1, true); });
    dom.presetCaption = el("div", "lass-preset-caption");
    presetGroup.append(dom.presetBtn, dom.presetCaption);

    const clearBtn = /** @type {HTMLButtonElement} */ (el("button", "lass-btn lass-btn-ghost", "Clear"));
    clearBtn.type = "button"; clearBtn.dataset.sfx = "custom";
    clearBtn.addEventListener("click", () => handleClear());

    dom.resetCustomSlot = el("div", "lass-apps-reset-slot");
    dom.resetCustomSlot.setAttribute("aria-hidden", "true");
    const resetInner = el("div", "lass-apps-reset-inner");
    dom.resetCustomBtn = /** @type {HTMLButtonElement} */ (el("button", "lass-btn lass-btn-secondary lass-apps-reset-btn", "Reset Custom Years"));
    dom.resetCustomBtn.type = "button";
    dom.resetCustomBtn.setAttribute("aria-hidden", "true");
    dom.resetCustomBtn.tabIndex = -1;
    dom.resetCustomBtn.addEventListener("click", () => {
      if (!dom.resetCustomBtn.classList.contains("is-visible")) return;
      closePopover(true); closeOverridesPopover(true); overrides = {}; isEdited = true;
      if (dom.presetCaption) dom.presetCaption.textContent = "Custom";
      rerunCommittedWithOverrides();
    });
    resetInner.appendChild(dom.resetCustomBtn);
    dom.resetCustomSlot.appendChild(resetInner);
    ctrlCol.append(solveBtn, presetGroup, clearBtn, dom.resetCustomSlot);

    const fieldsArea = el("div", "lass-apps-inputs-area");
    const fieldsGrid = el("div", "lass-apps-fields");
    dom.fieldsGrid = fieldsGrid;
    const fieldSpecs = [
      { key: "P_0", id: "lass-app-p0", title: "Initial Principal", sym: "P", sub: "0", unit: "0 to 100M" },
      { key: "rPct", id: "lass-app-rpct", title: "Annual Rate", sym: "r", sub: null, unit: "0 to 50 (%)" },
      { key: "D", id: "lass-app-d", title: "Annual Deposit", sym: "D", sub: null, unit: "0 to 10M" },
      { key: "Delta", id: "lass-app-delta", title: "Annual Step-Up", sym: "\u0394", sub: null, unit: "0 to 10M" },
      { key: "N", id: "lass-app-n", title: "Horizon Years", sym: "N", sub: null, unit: "1 to 50" }
    ];

    for (const fs of fieldSpecs) {
      const field = el("div", "lass-apps-field");
      const labelRow = el("div", "lass-apps-field-head");
      const lbl = el("span", "lass-apps-field-label");
      lbl.appendChild(document.createTextNode(`${fs.title} (`));
      if (renderer) lbl.appendChild(renderer.createSymbol(fs.sym, fs.sub, null));
      else lbl.appendChild(document.createTextNode(fs.sub ? `${fs.sym}_${fs.sub}` : fs.sym));
      lbl.appendChild(document.createTextNode(")"));
      labelRow.append(lbl, el("span", "lass-apps-field-range", fs.unit));

      const inp = createTextInput(fs.id, fs.title, "lass-cell-input lass-apps-input");
      inp.addEventListener("focus", () => inp.select());
      inp.addEventListener("blur", () => { inp.value = inp.value.trim(); });
      inp.addEventListener("input", () => { inp.classList.remove("lass-cell-error"); isEdited = true; if (dom.presetCaption) dom.presetCaption.textContent = "Custom"; closePopover(true); closeOverridesPopover(true); setStale(true); });
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); if (runSimulationFromInputs({ animate: true, pulse: true }) && getLass().sfx) getLass().sfx.solve(); } });
      fieldInputs[fs.key] = inp;
      field.append(labelRow, inp);
      fieldsGrid.appendChild(field);
    }

    const optionsRow = el("div", "lass-apps-options-row");
    const compareLabel = el("label", "lass-check-label");
    dom.compareCheck = /** @type {HTMLInputElement} */ (el("input"));
    dom.compareCheck.type = "checkbox"; dom.compareCheck.id = "lass-app-compare-simple"; dom.compareCheck.checked = compareSimple;
    dom.compareCheck.addEventListener("change", () => {
      compareSimple = Boolean(dom.compareCheck.checked);
      updateGraphMeta(); renderAnswerDock(false); pushGraphScene(true); reanchorOpenPopover();
    });
    compareLabel.append(dom.compareCheck, el("span", "", "Compare Simple Interest"));
    optionsRow.append(compareLabel, el("span", "lass-input-hint", "Click any year on the curve to adjust its deposit."));

    fieldsArea.append(fieldsGrid, optionsRow);
    wbBody.append(ctrlCol, fieldsArea);
    inputCard.append(inputHead, wbBody);

    dom.dockCard = el("section", "lass-card lass-answer-dock");
    const dockHead = el("div", "lass-card-header");
    dockHead.appendChild(el("h2", "lass-card-heading", "Model & Summary"));
    dom.staleBanner = el("div", "lass-stale-banner");
    dom.staleBanner.setAttribute("aria-live", "polite");
    dom.staleBanner.setAttribute("aria-hidden", "true");
    const staleInner = el("div", "lass-stale-banner-inner");
    staleInner.appendChild(el("div", "lass-stale-banner-pill", "Input changed \u2014 click Solve"));
    dom.staleBanner.appendChild(staleInner);
    dom.dockBody = el("div", "lass-result-grid");
    dom.sendBar = el("div", "lass-send-bar");
    dom.sendBar.hidden = true;
    dom.dockCard.append(dockHead, dom.staleBanner, dom.dockBody, dom.sendBar);
    leftCol.append(inputCard, dom.dockCard);

    const rightCol = el("div", "lass-apps-col");
    const graphCard = el("section", "lass-card lass-canvas-card lass-apps-graph-card");
    const graphHead = el("div", "lass-card-header");
    dom.graphMeta = el("div", "lass-badge-row");
    dom.yearsBadge = el("span", "lass-badge lass-badge-neutral", "Years 0\u201310");
    dom.customYearsBtn = /** @type {HTMLButtonElement} */ (el("button", "lass-badge lass-badge-wisteria lass-custom-years-btn lass-clickable"));
    dom.customYearsBtn.type = "button";
    dom.customYearsBtn.dataset.sfx = "custom";
    dom.customYearsBtn.setAttribute("aria-haspopup", "dialog");
    dom.customYearsBtn.setAttribute("aria-expanded", "false");
    dom.customYearsBtn.setAttribute("aria-hidden", "true");
    dom.customYearsBtn.tabIndex = -1;
    dom.customYearsLabel = el("span", "", "1 custom year");
    dom.customYearsBtn.append(dom.customYearsLabel, createChevronIcon());
    dom.customYearsBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!dom.customYearsBtn.classList.contains("is-visible")) return;
      toggleOverridesPopover();
    });
    dom.graphMeta.append(dom.customYearsBtn, dom.yearsBadge);
    graphHead.append(el("h2", "lass-card-heading", "Growth Graph"), dom.graphMeta);

    dom.canvasFrame = el("div", "lass-canvas-frame lass-apps-canvas-frame");
    const canvas = /** @type {HTMLCanvasElement} */ (el("canvas", "lass-canvas"));
    canvas.tabIndex = 0;
    canvas.setAttribute("role", "application");
    canvas.setAttribute("aria-label", "Compound and Simple Interest Growth Graph. Use Left and Right Arrow keys to select a year and Enter to inspect or edit its deposit.");
    dom.canvas = canvas;
    canvas.addEventListener("focus", () => {
      if (!currentSim || !viewport || typeof viewport.setHoveredYear !== "function") return;
      keyboardYear = Math.max(0, Math.min(currentSim.params.N, openYear !== null ? openYear : keyboardYear));
      viewport.setHoveredYear(keyboardYear);
    });
    canvas.addEventListener("blur", () => {
      if (viewport && typeof viewport.setHoveredYear === "function") viewport.setHoveredYear(null);
    });
    canvas.addEventListener("keydown", (e) => {
      if (!currentSim) return;
      const maxN = currentSim.params.N;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft" || e.key === "Home" || e.key === "End") {
        e.preventDefault();
        if (e.key === "Home") keyboardYear = 0;
        else if (e.key === "End") keyboardYear = maxN;
        else keyboardYear = Math.max(0, Math.min(maxN, keyboardYear + (e.key === "ArrowRight" ? 1 : -1)));
        if (viewport && typeof viewport.setHoveredYear === "function") viewport.setHoveredYear(keyboardYear);
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openPopoverForYear(Math.max(0, Math.min(maxN, keyboardYear)));
      }
    });
    dom.popover = buildSingletonPopover();
    dom.canvasFrame.append(canvas, dom.popover);
    dom.overridesPopover = buildOverridesPopover();

    const legend = el("div", "lass-legend");
    const makeLegend = (/** @type {string} */ label, /** @type {string} */ sw) => {
      const it = el("span", "lass-legend-item");
      it.append(el("span", `lass-legend-swatch ${sw}`), el("span", "", label));
      return it;
    };
    dom.simpleLegend = makeLegend("Simple Interest", "lass-swatch-simple");
    legend.append(makeLegend("Compound Balance", "lass-swatch-compound"), dom.simpleLegend, makeLegend("Custom Deposit", "lass-swatch-custom"));
    graphCard.append(graphHead, dom.overridesPopover, dom.canvasFrame, legend);
    rightCol.appendChild(graphCard);

    grid.append(leftCol, rightCol);
    sectionEl.appendChild(grid);

    if (typeof document !== "undefined") {
      document.addEventListener("click", (e) => {
        const target = /** @type {any} */ (e && e.target);
        if (target && typeof target.closest === "function" && target.closest(".lass-point-popover")) return;
        if (overridesListOpen) closeOverridesPopover(false);
      });
    }

    if (canvas2d) {
      viewport = canvas2d.createViewport(dom.canvasFrame, canvas, {
        onPointClick: (/** @type {{ year: number }} */ hit) => openPopoverForYear(hit.year),
        onEmptyClick: () => { closePopover(false); closeOverridesPopover(false); },
        onResize: () => reanchorOpenPopover()
      });
    }
    applyPreset(0, false);
  }

  function onTabActivate() {
    if (viewport && typeof viewport.onTabActivate === "function") viewport.onTabActivate();
    pushGraphScene(false);
    reanchorOpenPopover();
  }

  function onTabDeactivate() {
    const wasClearing = clearWavePending;
    clearWavePending = false;
    const motion = getLass().matrixMotion;
    if (motion && dom.fieldsGrid) motion.cancel(dom.fieldsGrid);
    closePopover(true);
    closeOverridesPopover(true);
    if (viewport && typeof viewport.cancelMorph === "function") viewport.cancelMorph(true);
    if (wasClearing) runSimulationFromInputs({ animate: false, pulse: false });
  }

  function onEscape() {
    if (overridesListOpen) { closeOverridesPopover(false); return; }
    if (openYear !== null) closePopover(false);
  }

  const api = Object.freeze({ init, onTabActivate, onTabDeactivate, onEscape, closePopover });
  root.LASS = root.LASS || {};
  root.LASS.tabApplications = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
