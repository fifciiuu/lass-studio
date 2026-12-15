// @ts-check
/**
 * LASS Studio — Lesson 2.1 & 2.2 Gauss-Jordan, Homogeneous Systems & Matrix Inversion Workspace (js/ui/tabGaussJordan.js)
 * Modes: Linear System, Echelon Audit, Homogeneous, Matrix Inverse ([A | I] & 2x2 Shortcut + optional b),
 * and Elementary Factorization (A = E_1^-1 ... E_k^-1), plus committed Nonsingular/Singular status badge.
 * Zero raw innerHTML, zero native title=, zero emojis, zero <input type="number">.
 */
(function (root) {
  "use strict";

  const MODE_CATALOG = Object.freeze([
    Object.freeze({ id: "system", label: "Linear System", feature: null }),
    Object.freeze({ id: "audit", label: "Echelon Audit", feature: null }),
    Object.freeze({ id: "homogeneous", label: "Homogeneous", feature: "gaussJordan.homogeneous" }),
    Object.freeze({ id: "inverse", label: "Matrix Inverse", feature: "gaussJordan.inverse" }),
    Object.freeze({ id: "factor", label: "Elementary Factorization", feature: "gaussJordan.elementaryFactors" })
  ]);

  /** @type {Record<string, any>} */
  const st = {
    initialized: false, mode: "system", activeModes: [], auditTarget: "rref", inverseMethod: "gaussJordan",
    useInverseB: false, edited: false, presetIndex: { system: 0, audit: 4, homogeneous: 4, inverse: 0, factor: 0 },
    lastExportMatrix: [], matrixA: null, controlRail: null, stageCtrl: null, bInputs: [], pendingBValues: null,
    inputCardEl: null, bWrapEl: null, bBracketEl: null, editorsColEl: null, auditPanelEl: null, auditControlsEl: null, inverseControlsEl: null,
    inverseBWrapEl: null, inverseBCheckEl: null, singularityBadgeSlotEl: null, auditBadgeHostEl: null,
    auditClassEl: null, dockCardEl: null, dockStaleEl: null, dockBodyEl: null, sendBarEl: null,
    modePills: {}, formPills: {}, invMethodPills: {}
  };

  /** @param {string} tag @param {string} [cls] @param {string} [text] @returns {HTMLElement} */
  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  /** @param {"matcha" | "coral" | "neutral"} tone @param {string} text @returns {HTMLSpanElement} */
  function badge(tone, text) { return /** @type {HTMLSpanElement} */ (el("span", `lass-badge lass-badge-${tone}`, text)); }
  /** @param {...Node} nodes @returns {HTMLElement} */
  function makeBadgeRow(...nodes) { const row = el("div", "lass-badge-row"); row.append(...nodes); return row; }
  /** @returns {any} */
  function L() { return root.LASS || {}; }
  /** @param {string | null} key @returns {boolean} */
  function isFeatureEnabled(key) {
    if (!key) return true;
    const main = L().main;
    return Boolean(main && typeof main.hasFeature === "function" && main.hasFeature(key));
  }
  /** @param {string} m @returns {"gaussJordan" | "inversion"} */
  function getPresetGroup(m) { return (m === "system" || m === "audit") ? "gaussJordan" : "inversion"; }
  /** @returns {boolean} */
  function needsVectorB() {
    return st.mode === "system" || (st.mode === "inverse" && st.useInverseB && isFeatureEnabled("gaussJordan.solveByInverse"));
  }
  /** @param {string} singular @param {string} plural @param {readonly number[]} indices @returns {string} */
  function formatIndexList(singular, plural, indices) {
    const nums = indices.map((idx) => String(idx + 1));
    if (nums.length === 1) return `${singular} ${nums[0]}`;
    if (nums.length === 2) return `${plural} ${nums[0]} and ${nums[1]}`;
    return `${plural} ${nums.slice(0, -1).join(", ")}, and ${nums[nums.length - 1]}`;
  }
  /** @param {readonly number[]} cols @returns {string} */
  function formatPivotCols(cols) { return cols.length > 0 ? cols.map((c) => `Column ${c + 1}`).join(", ") : "None"; }
  /** @param {readonly (readonly any[])[]} M @param {number} maxCols @returns {any[][]} */
  function extractPipeMatrix(M, maxCols) {
    if (!M || M.length === 0) return [];
    const cols = Math.min(M[0].length, maxCols);
    return M.map((row) => row.slice(0, cols));
  }
  /** @param {Record<string, HTMLButtonElement>} pillMap @param {string} activeId */
  function syncPillGroup(pillMap, activeId) {
    for (const k of Object.keys(pillMap)) {
      const active = k === activeId;
      pillMap[k].classList.toggle("is-active", active);
      pillMap[k].setAttribute("aria-selected", String(active));
      pillMap[k].tabIndex = active ? 0 : -1;
    }
  }

  /** @param {string} msg @param {string} [code] */
  function showToast(msg, code) { const m = L().main; if (m && typeof m.showToast === "function") m.showToast(msg, code); }
  function clearToast() { const m = L().main; if (m && typeof m.clearToast === "function") m.clearToast(); }
  /** @param {TimelineStep[]} steps */
  function setStageSteps(steps) { if (st.stageCtrl) st.stageCtrl.setSteps(steps, { bracket: "square" }); }

  /** Trigger short GPU enter animation cleanly. @param {HTMLElement | null} node @param {string} cls */
  function triggerEnter(node, cls) {
    if (!node) return;
    node.classList.remove(cls);
    void node.offsetWidth;
    node.classList.add(cls);
  }

  /** Glide element height cleanly via LASS.main.animateHeight. @param {HTMLElement | null} node @param {() => void} fn */
  function glide(node, fn) {
    const main = L().main;
    if (main && typeof main.animateHeight === "function") main.animateHeight(node, fn);
    else fn();
  }

  /** Build a WAI-ARIA tablist pill bar with Arrow/Home/End keyboard navigation. @param {readonly { id: string, label: string }[]} defs @param {string} ariaLabel @param {() => string} getActive @param {(id: string) => void} onSelect @param {Record<string, HTMLButtonElement>} storeMap @param {boolean} [compact] */
  function buildPillBar(defs, ariaLabel, getActive, onSelect, storeMap, compact) {
    const bar = /** @type {HTMLDivElement} */ (el("div", compact ? "lass-pill-bar lass-pill-bar-compact" : "lass-pill-bar"));
    bar.setAttribute("role", "tablist"); bar.setAttribute("aria-label", ariaLabel);
    const activeId = getActive();
    for (let i = 0; i < defs.length; i++) {
      const def = defs[i], active = def.id === activeId;
      const btn = /** @type {HTMLButtonElement} */ (el("button", active ? "lass-pill is-active" : "lass-pill", def.label));
      btn.type = "button"; btn.dataset.sfx = "custom"; btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", String(active)); btn.tabIndex = active ? 0 : -1;
      btn.addEventListener("click", () => onSelect(def.id));
      storeMap[def.id] = btn; bar.appendChild(btn);
    }
    bar.addEventListener("keydown", (e) => {
      if (defs.length < 2) return;
      const idx = defs.findIndex((d) => d.id === getActive());
      const next = e.key === "ArrowRight" ? (idx + 1) % defs.length
        : e.key === "ArrowLeft" ? (idx - 1 + defs.length) % defs.length
          : e.key === "Home" ? 0 : e.key === "End" ? defs.length - 1 : -1;
      if (next >= 0) { e.preventDefault(); onSelect(defs[next].id); storeMap[defs[next].id].focus(); }
    });
    return bar;
  }

  function stopMotion() {
    if (st.stageCtrl) st.stageCtrl.stop();
    const motion = L().matrixMotion;
    if (motion && typeof motion.cancel === "function") motion.cancel();
  }
  /** @param {boolean} dimmed */
  function applyDockDim(dimmed) { if (st.dockCardEl) st.dockCardEl.classList.toggle("is-stage-dimmed", Boolean(dimmed)); }
  function clearAllCellErrors() {
    if (st.matrixA) st.matrixA.clearErrors();
    for (let i = 0; i < st.bInputs.length; i++) st.bInputs[i].classList.remove("lass-cell-error");
  }
  /** @param {boolean} stale */
  function setStale(stale) {
    const isStale = Boolean(stale);
    if (st.stageCtrl) st.stageCtrl.setStale(isStale);
    if (st.dockCardEl) st.dockCardEl.classList.toggle("is-stale", isStale);
    if (st.dockStaleEl) {
      st.dockStaleEl.classList.toggle("is-visible", isStale);
      st.dockStaleEl.setAttribute("aria-hidden", String(!isStale));
    }
  }
  /** @param {boolean} [wasEmpty] */
  function pulseAnswerDock(wasEmpty) {
    if (!st.dockCardEl) return;
    st.dockCardEl.classList.remove("lass-solve-pulse");
    void st.dockCardEl.offsetWidth;
    st.dockCardEl.classList.add("lass-solve-pulse");
    if (wasEmpty) triggerEnter(st.dockBodyEl, "lass-result-enter");
  }
  function hideSingularityBadge() {
    if (!st.singularityBadgeSlotEl) return;
    st.singularityBadgeSlotEl.replaceChildren();
    st.singularityBadgeSlotEl.hidden = true;
  }

  /** Recompute Nonsingular/Singular badge strictly on committed valid states (Solve, Preset, Clear, Send Result To, valid blur). @param {any[][] | null} parsedMatrix */
  function updateSingularityBadge(parsedMatrix) {
    if (!st.singularityBadgeSlotEl || !isFeatureEnabled("gaussJordan.singularityBadge")) return;
    if (!parsedMatrix || parsedMatrix.length === 0 || !Array.isArray(parsedMatrix[0]) || parsedMatrix.length !== parsedMatrix[0].length) {
      hideSingularityBadge(); return;
    }
    const { inversion, gaussJordan } = L();
    if (!gaussJordan) return;
    const isSingular = Boolean(
      (inversion && typeof inversion.inspectZeroRowOrCol === "function" && inversion.inspectZeroRowOrCol(parsedMatrix).hasZeroRowOrCol) ||
      gaussJordan.rrefDetailed(parsedMatrix).rank < parsedMatrix.length
    );
    st.singularityBadgeSlotEl.replaceChildren(badge(isSingular ? "coral" : "matcha", isSingular ? "Singular" : "Nonsingular"));
    st.singularityBadgeSlotEl.hidden = false;
  }

  /** Silently parse Matrix A on committed blur/clear to update singularity badge without firing toasts. */
  function commitSingularityBadgeIfValid() {
    if (!st.matrixA || !isFeatureEnabled("gaussJordan.singularityBadge")) return;
    const dims = st.matrixA.getDimensions();
    if (dims.rows !== dims.cols) { hideSingularityBadge(); return; }
    const parser = L().parser;
    if (!parser) return;
    try {
      const parsed = st.matrixA.getRawValues().map((/** @type {string[]} */ row) => row.map((cell) => parser.parse(cell)));
      updateSingularityBadge(parsed);
    } catch (_err) {
      // Invalid blur leaves the badge unchanged without toasting.
    }
  }

  /** In-place patch Vector b inputs so surviving entries stay mounted without blinking. @param {number} count @param {string[]} [seedValues] */
  function syncVectorB(count, seedValues) {
    if (!st.bBracketEl) return;
    st.pendingBValues = null;
    while (st.bInputs.length > count) {
      const removed = st.bInputs.pop();
      if (removed) removed.remove();
    }
    for (let r = 0; r < count; r++) {
      if (r < st.bInputs.length) {
        const inp = st.bInputs[r];
        inp.dataset.row = String(r);
        if (seedValues && seedValues[r] !== undefined) inp.value = String(seedValues[r]);
      } else {
        const inp = /** @type {HTMLInputElement} */ (el("input", "lass-cell-input"));
        inp.type = "text"; inp.inputMode = "text"; inp.autocomplete = "off"; inp.spellcheck = false;
        inp.dataset.row = String(r);
        inp.setAttribute("aria-label", `Constant vector b entry ${r + 1}`);
        inp.value = seedValues && seedValues[r] !== undefined ? String(seedValues[r]) : "0";
        st.bBracketEl.appendChild(inp);
        st.bInputs.push(inp);
      }
    }
  }

  /** @returns {{ ok: boolean, values: any[] | null, error: any, input: HTMLInputElement | null, row: number }} */
  function validateVectorB() {
    const parser = L().parser;
    /** @type {any[]} */ const out = [];
    let firstError = null, firstInput = null, firstRow = 1;
    for (let r = 0; r < st.bInputs.length; r++) {
      const inp = st.bInputs[r];
      const usePending = Boolean(st.pendingBValues && st.pendingBValues[r] !== undefined);
      const raw = usePending ? String(st.pendingBValues[r]).trim() : inp.value.trim();
      if (!usePending) inp.value = raw;
      try { out.push(parser.parse(raw)); inp.classList.remove("lass-cell-error"); }
      catch (err) {
        inp.classList.add("lass-cell-error");
        if (!firstError) { firstError = err; firstInput = inp; firstRow = r + 1; }
      }
    }
    return firstError
      ? { ok: false, values: null, error: firstError, input: firstInput, row: firstRow }
      : { ok: true, values: out, error: null, input: null, row: 0 };
  }

  /** @param {any[][] | null} parsedMatrix */
  function renderLiveAuditBadges(parsedMatrix) {
    if (!st.auditBadgeHostEl || !st.auditClassEl) return;
    const { gaussJordan: gj, stepRenderer: renderer } = L();
    glide(st.auditPanelEl, () => {
      st.auditBadgeHostEl.replaceChildren();
      st.auditClassEl.replaceChildren();
      if (!parsedMatrix || !gj || typeof gj.auditREF_RREF !== "function") {
        st.auditClassEl.appendChild(badge("neutral", "Awaiting valid entries"));
        return;
      }
      const audit = gj.auditREF_RREF(parsedMatrix);
      const label = audit.isRREF ? "Reduced Row Echelon Form" : (audit.isREF ? "Row Echelon Form" : "Not in Echelon Form");
      st.auditClassEl.appendChild(badge(audit.isRREF ? "matcha" : (audit.isREF ? "neutral" : "coral"), label));
      if (renderer && typeof renderer.renderAuditCards === "function") {
        st.auditBadgeHostEl.appendChild(renderer.renderAuditCards(audit));
      }
    });
  }

  function refreshLiveAuditIfValid() {
    if (st.mode !== "audit" || !st.matrixA) return;
    const parser = L().parser;
    try {
      renderLiveAuditBadges(st.matrixA.getRawValues().map((/** @type {string[]} */ row) => row.map((c) => parser.parse(c))));
    } catch (_err) {
      renderLiveAuditBadges(null);
    }
  }

  /**
   * Render "Send Result To" targets strictly from active main.hasTab / main.hasFeature registrations.
   * Square-only targets (Invert, Determinant) are disabled on non-square matrices.
   * @param {any[][] | null} exportMatrix
   */
  function renderSendTargets(exportMatrix) {
    if (!st.sendBarEl) return;
    st.sendBarEl.replaceChildren();
    const main = L().main;
    if (!main || !exportMatrix || exportMatrix.length === 0 || !Array.isArray(exportMatrix[0])) {
      st.sendBarEl.hidden = true;
      return;
    }
    const isSq = exportMatrix.length === exportMatrix[0].length;
    /** @type {Array<{ id: string, label: string, enabled: boolean }>} */
    const targets = [];
    if (main.hasTab("matrices")) targets.push({ id: "matrices", label: "Matrices", enabled: true });
    if (main.hasTab("gaussJordan")) targets.push({ id: "gaussJordan", label: "Gauss-Jordan", enabled: true });
    if (main.hasTab("gaussJordan") && main.hasFeature("gaussJordan.inverse")) {
      targets.push({ id: "invert", label: "Invert", enabled: isSq });
    }
    if (main.hasTab("determinants")) targets.push({ id: "determinant", label: "Determinant", enabled: isSq });
    if (targets.length === 0) { st.sendBarEl.hidden = true; return; }

    st.lastExportMatrix = exportMatrix;
    st.sendBarEl.hidden = false;
    const sendHead = el("div", "lass-send-head");
    if (typeof main.createSendIcon === "function") sendHead.appendChild(main.createSendIcon());
    sendHead.appendChild(el("span", "lass-send-label", "Send Result To"));
    st.sendBarEl.appendChild(sendHead);
    const group = el("div", "lass-send-targets");
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      const btn = /** @type {HTMLButtonElement} */ (el("button", "lass-btn lass-btn-secondary lass-send-btn", t.label));
      btn.type = "button";
      btn.dataset.sfx = "custom";
      btn.disabled = !t.enabled;
      btn.addEventListener("click", () => {
        if (st.lastExportMatrix.length === 0) return;
        const frac = L().fraction;
        const payload = frac && typeof frac.cloneMatrix === "function" ? frac.cloneMatrix(st.lastExportMatrix) : st.lastExportMatrix;
        main.sendMatrixTo(t.id, payload);
      });
      group.appendChild(btn);
    }
    st.sendBarEl.appendChild(group);
  }

  /** @param {string | Node} label @param {string | Node} valueNode */
  function makeResultRow(label, valueNode) {
    const row = el("div", "lass-result-item"), lbl = el("span", "lass-result-label"), val = el("div", "lass-result-value");
    if (typeof label === "string") lbl.textContent = label; else lbl.appendChild(label);
    if (typeof valueNode === "string") val.textContent = valueNode; else val.appendChild(valueNode);
    row.append(lbl, val);
    return row;
  }

  /** @param {string | Node} label @param {any[][]} mat */
  function makeMatrixBlock(label, mat) {
    const renderer = L().stepRenderer, block = el("div", "lass-matrix-result-block"), head = el("div", "lass-result-label");
    if (typeof label === "string") head.textContent = label; else head.appendChild(label);
    const scroll = el("div", "lass-matrix-scroll");
    if (renderer) scroll.appendChild(renderer.renderMatrix(mat, { bracket: "square" }).root);
    block.append(head, scroll);
    return block;
  }

  /** @param {string} title @param {string} copy @param {string} badgeText @param {any[][] | null} [pipeMat] @param {...Node} extraRows */
  function renderDockNotice(title, copy, badgeText, pipeMat, ...extraRows) {
    if (!st.dockBodyEl) return;
    const renderer = L().stepRenderer, box = el("div", "lass-contradiction-box"), msg = el("div", "lass-contradiction-copy");
    if (renderer) msg.appendChild(renderer.renderMathText(copy)); else msg.textContent = copy;
    box.append(el("div", "lass-contradiction-title", title), msg);
    st.dockBodyEl.replaceChildren(makeBadgeRow(badge("coral", badgeText)), box, ...extraRows);
    renderSendTargets(pipeMat || null);
  }

  function renderSystemResult(solution) {
    if (!st.dockBodyEl) return;
    const renderer = L().stepRenderer;
    const statusBadge = solution.status === "unique" ? badge("matcha", "Unique Solution")
      : (solution.status === "infinite" ? badge("matcha", "Infinitely Many Solutions") : badge("coral", "Inconsistent System"));

    if (solution.consistent && solution.particular) {
      const paramBlock = el("div", "lass-matrix-result-block");
      paramBlock.appendChild(el("div", "lass-result-label", solution.nullity > 0 ? "Parametric Solution" : "Solution Vector"));
      if (renderer) paramBlock.appendChild(renderer.renderParametricSolution(solution));
      st.dockBodyEl.replaceChildren(
        makeBadgeRow(statusBadge), paramBlock,
        makeResultRow("Rank", String(solution.rank)),
        makeResultRow("Free Variables", String(solution.nullity)),
        makeResultRow("Pivot Columns", formatPivotCols(solution.pivotCols))
      );
      renderSendTargets(extractPipeMatrix(solution.matrix, solution.matrix[0].length <= 6 ? 6 : solution.numVars));
    } else {
      const rowsList = solution.culpritRows.map((/** @type {number} */ r) => `Row ${r + 1}`).join(", ");
      renderDockNotice(
        "No Solution",
        `Contradiction detected at ${rowsList}: all variable coefficients reduced to zero with a nonzero constant entry.`,
        "Inconsistent System",
        extractPipeMatrix(solution.matrix, Math.min(solution.numVars, 6)),
        makeResultRow("Contradiction Location", rowsList)
      );
    }
  }

  function renderAuditResult(detail, targetForm) {
    if (!st.dockBodyEl) return;
    const postAudit = L().gaussJordan.auditREF_RREF(detail.matrix);
    const targetName = targetForm === "rref" ? "Reduced Row Echelon Form" : "Row Echelon Form";
    const verified = targetForm === "rref" ? postAudit.isRREF : postAudit.isREF;
    st.dockBodyEl.replaceChildren(
      makeBadgeRow(badge(verified ? "matcha" : "coral", `${targetName} Verified`)),
      makeMatrixBlock(targetName, detail.matrix),
      makeResultRow("Rank", String(detail.rank)),
      makeResultRow("Pivot Columns", formatPivotCols(detail.pivotCols))
    );
    renderSendTargets(extractPipeMatrix(detail.matrix, 6));
  }

  function renderHomogeneousResult(hom) {
    if (!st.dockBodyEl) return;
    const renderer = L().stepRenderer, solBlock = el("div", "lass-matrix-result-block");
    solBlock.appendChild(el("div", "lass-result-label", hom.isTrivial ? "Trivial Solution" : "Null Space Solution"));
    if (renderer) solBlock.appendChild(renderer.renderParametricSolution(hom, { omitParticular: hom.omitParticularInDisplay }));
    st.dockBodyEl.replaceChildren(
      makeBadgeRow(
        badge("matcha", "Always Consistent"),
        badge(hom.isTrivial ? "neutral" : "matcha", hom.isTrivial ? "Trivial Solution Only" : "Nontrivial Solution Space")
      ),
      solBlock,
      makeResultRow("Rank", String(hom.rank)),
      makeResultRow("Nullity", String(hom.nullity)),
      makeResultRow("Pivot Columns", formatPivotCols(hom.pivotCols))
    );
    renderSendTargets(extractPipeMatrix(hom.rrefA, 6));
  }

  function renderInverseResult(res) {
    if (!st.dockBodyEl) return;
    const renderer = L().stepRenderer;
    if (!res.invertible) {
      const rowsList = res.culpritRows.map((/** @type {number} */ r) => `Row ${r + 1}`).join(", ");
      const copy = res.method === "shortcut2x2"
        ? "Determinant ad - bc equals 0 -> matrix is singular and has no inverse."
        : `Left block reduced to zero at ${rowsList} with rank ${res.rank} of ${res.n} -> inverse A^-1 does not exist.`;
      renderDockNotice(
        "Singular Matrix", copy, "Singular", extractPipeMatrix(res.matrix, 6),
        makeResultRow("Rank", `${res.rank} of ${res.n}`), makeResultRow("Contradiction Location", rowsList)
      );
      return;
    }

    st.dockBodyEl.replaceChildren(makeBadgeRow(
      badge("matcha", "Nonsingular"),
      badge("neutral", res.method === "shortcut2x2" ? "2 \u00d7 2 Shortcut" : "Gauss-Jordan [A | I]")
    ));
    if (res.method === "shortcut2x2" && res.determinant && res.adjugate && renderer) {
      const detLbl = el("span");
      detLbl.appendChild(renderer.renderMathText("Determinant ad - bc"));
      st.dockBodyEl.append(makeResultRow(detLbl, renderer.formatScalar(res.determinant)), renderer.renderInverse2x2Formula(res));
    }

    const invHeading = el("span");
    if (renderer) invHeading.appendChild(renderer.renderMathText("Inverse Matrix A^-1")); else invHeading.textContent = "Inverse Matrix";
    st.dockBodyEl.appendChild(makeMatrixBlock(invHeading, res.inverse));

    if (res.x && renderer) {
      const xBlock = el("div", "lass-matrix-result-block"), xHead = el("div", "lass-result-label"), expr = el("div", "lass-parametric-expr");
      xHead.appendChild(renderer.renderMathText("System Solution x = A^-1 b"));
      expr.append(el("span", "lass-parametric-lhs", "x ="), renderer.renderColumnVector(res.x));
      xBlock.append(xHead, expr);
      st.dockBodyEl.appendChild(xBlock);
    }
    st.dockBodyEl.append(makeResultRow("Order", `${res.n} \u00d7 ${res.n}`), makeResultRow("Rank", String(res.rank)));
    renderSendTargets(extractPipeMatrix(res.inverse, 6));
  }

  function renderFactorResult(fac) {
    if (!st.dockBodyEl) return;
    const renderer = L().stepRenderer;
    if (!fac.invertible) {
      const rowsList = fac.culpritRows.map((/** @type {number} */ r) => `Row ${r + 1}`).join(", ");
      renderDockNotice(
        "Cannot Factor Singular Matrix",
        fac.message || "Matrix is singular -> cannot be expressed as a product of elementary matrices.",
        "Singular", extractPipeMatrix(fac.matrix, 6),
        makeResultRow("Rank", `${fac.rank} of ${fac.n}`), makeResultRow("Contradiction Location", rowsList)
      );
      return;
    }
    if (fac.isIdentity) {
      const notice = el("div", "lass-info-notice");
      if (renderer) notice.appendChild(renderer.renderMathText(fac.message)); else notice.textContent = fac.message;
      st.dockBodyEl.replaceChildren(
        makeBadgeRow(badge("matcha", "Identity Matrix"), badge("neutral", "0 Operations")),
        notice, makeResultRow("Order", `${fac.n} \u00d7 ${fac.n}`), makeResultRow("Elementary Factors", "0")
      );
      renderSendTargets(extractPipeMatrix(fac.matrix, 6));
      return;
    }
    const opWord = fac.operationCount === 1 ? "Elementary Matrix" : "Elementary Matrices";
    st.dockBodyEl.replaceChildren(makeBadgeRow(badge("matcha", "Factorized"), badge("neutral", `${fac.operationCount} ${opWord}`)));
    if (renderer && typeof renderer.renderElementaryFactorization === "function") {
      st.dockBodyEl.appendChild(renderer.renderElementaryFactorization(fac));
    }
    st.dockBodyEl.appendChild(makeResultRow("Order", `${fac.n} \u00d7 ${fac.n}`));
    renderSendTargets(extractPipeMatrix(fac.inverse, 6));
  }

  /** @param {any[][]} parsedA @param {string} note */
  function showStaticInputStep(parsedA, note) {
    const gj = L().gaussJordan;
    if (!st.stageCtrl || !gj || typeof gj.createStep !== "function") return;
    st.stageCtrl.setSteps([gj.createStep({
      opLabel: "Initial Matrix", plainOp: "Initial matrix", opType: "INIT", opMeta: { kind: "INIT", i: 0 },
      matrix: parsedA, splitCol: null, note
    })], { bracket: "square" });
  }

  /** Run squareness, optional 2x2 shortcut check, and obvious all-zero row/column early-toast pre-check. @param {any[][]} parsedA @param {{ modeName: string, require2x2?: boolean, zeroTail: string }} cfg @returns {boolean} */
  function runInversionPrechecks(parsedA, cfg) {
    const { gaussJordan, inversion } = L();
    const rows = parsedA.length, cols = parsedA[0].length;
    if (rows !== cols) {
      const msg = `${cfg.modeName} requires a square matrix; received ${rows} \u00d7 ${cols}.`;
      showToast(msg, "NOT_SQUARE");
      showStaticInputStep(parsedA, msg);
      renderDockNotice("Square Matrix Required", msg, "Non-Square Matrix", extractPipeMatrix(parsedA, 6));
      return false;
    }
    if (cfg.require2x2 && rows !== 2) {
      const msg = `The 2 \u00d7 2 closed-form shortcut requires a 2 \u00d7 2 matrix; received ${rows} \u00d7 ${cols}.`;
      showToast(msg, "UNSUPPORTED_METHOD_SIZE");
      showStaticInputStep(parsedA, msg);
      renderDockNotice("Unsupported Matrix Size", msg, "Requires 2 \u00d7 2", extractPipeMatrix(parsedA, 6));
      return false;
    }
    const zeroCheck = inversion.inspectZeroRowOrCol(parsedA);
    if (zeroCheck.hasZeroRowOrCol) {
      /** @type {string[]} */ const parts = [];
      if (zeroCheck.zeroRows.length > 0) parts.push(`all-zero ${formatIndexList("Row", "Rows", zeroCheck.zeroRows)}`);
      if (zeroCheck.zeroCols.length > 0) parts.push(`all-zero ${formatIndexList("Column", "Columns", zeroCheck.zeroCols)}`);
      const msg = `Matrix A has ${parts.join(" and ")} and is singular; ${cfg.zeroTail}`;
      showToast(msg, "SINGULAR_MATRIX");
      if (gaussJordan && typeof gaussJordan.createStep === "function") {
        setStageSteps([gaussJordan.createStep({
          opLabel: "Singular", plainOp: parts.join(" and ").replace(/^a/, "A"), opType: "CONTRADICTION",
          opMeta: { kind: "CONTRADICTION", i: zeroCheck.zeroRows[0] || 0 }, matrix: parsedA, splitCol: null,
          culpritRows: Array.from(zeroCheck.zeroRows), culpritCols: Array.from(zeroCheck.zeroCols), note: msg
        })]);
      }
      renderDockNotice("Singular Matrix", msg, "Singular", extractPipeMatrix(parsedA, 6));
      return false;
    }
    return true;
  }

  function syncInverseSubControls() {
    syncPillGroup(st.invMethodPills, st.inverseMethod);
    if (st.inverseBCheckEl) st.inverseBCheckEl.checked = st.useInverseB;
    if (st.bWrapEl) st.bWrapEl.hidden = !needsVectorB();
  }

  function handleEdit() {
    if (st.stageCtrl) st.stageCtrl.stop();
    st.edited = true;
    if (st.controlRail) st.controlRail.captionEl.textContent = "Custom";
    if (st.matrixA) {
      const dims = st.matrixA.getDimensions();
      if (dims.rows !== st.bInputs.length) syncVectorB(dims.rows);
      if (dims.rows !== dims.cols) hideSingularityBadge();
    }
    setStale(true); refreshLiveAuditIfValid();
  }

  function solve() {
    const { parser, gaussJordan, inversion } = L();
    if (!st.matrixA || !parser || !gaussJordan) return;
    if (st.stageCtrl) st.stageCtrl.stop();

    const parsedA = st.matrixA.validateAndParse(parser);
    const parsedB = needsVectorB() ? validateVectorB() : { ok: true, values: null, error: null, input: null, row: 0 };
    if (!parsedA.ok || !parsedB.ok) {
      const firstErr = !parsedA.ok ? parsedA.error : parsedB.error;
      const firstInp = !parsedA.ok ? parsedA.input : parsedB.input;
      const loc = !parsedA.ok ? `Matrix A entry (${parsedA.row}, ${parsedA.col})` : `Vector b entry ${parsedB.row}`;
      if (firstInp) { firstInp.focus(); firstInp.select(); }
      showToast(`${loc}: ${firstErr && firstErr.message ? firstErr.message : "Enter an exact integer, fraction, or decimal."}`, firstErr && firstErr.code);
      return;
    }

    clearToast(); updateSingularityBadge(parsedA.matrix);
    const dockWasEmpty = !st.dockBodyEl || st.dockBodyEl.childElementCount === 0;

    try {
      if (st.mode === "system") {
        const solution = gaussJordan.solveLinearSystem(parsedA.matrix, parsedB.values);
        setStageSteps(solution.steps);
        glide(st.dockCardEl, () => { setStale(false); renderSystemResult(solution); });
      } else if (st.mode === "audit") {
        renderLiveAuditBadges(parsedA.matrix);
        const detail = st.auditTarget === "rref" ? gaussJordan.rrefDetailed(parsedA.matrix) : gaussJordan.refDetailed(parsedA.matrix);
        setStageSteps(detail.steps);
        glide(st.dockCardEl, () => { setStale(false); renderAuditResult(detail, st.auditTarget); });
      } else if (st.mode === "homogeneous" && inversion) {
        const hom = inversion.solveHomogeneous(parsedA.matrix);
        setStageSteps(hom.steps);
        glide(st.dockCardEl, () => { setStale(false); renderHomogeneousResult(hom); });
      } else if (st.mode === "inverse" && inversion) {
        let preOk = true;
        glide(st.dockCardEl, () => {
          setStale(false);
          preOk = runInversionPrechecks(parsedA.matrix, {
            modeName: "Matrix inversion", require2x2: st.inverseMethod === "shortcut2x2", zeroTail: "its inverse does not exist."
          });
        });
        if (!preOk) return;
        const res = st.useInverseB && parsedB.values
          ? inversion.solveByInverse(parsedA.matrix, parsedB.values, { method: st.inverseMethod })
          : inversion.invertMatrix(parsedA.matrix, { method: st.inverseMethod });
        setStageSteps(res.steps);
        glide(st.dockCardEl, () => renderInverseResult(res));
      } else if (st.mode === "factor" && inversion) {
        let preOk = true;
        glide(st.dockCardEl, () => {
          setStale(false);
          preOk = runInversionPrechecks(parsedA.matrix, {
            modeName: "Elementary factorization", zeroTail: "it cannot be factored into elementary matrices."
          });
        });
        if (!preOk) return;
        const fac = inversion.factorElementary(parsedA.matrix);
        setStageSteps(fac.steps);
        glide(st.dockCardEl, () => renderFactorResult(fac));
      }
      pulseAnswerDock(dockWasEmpty);
      return true;
    } catch (err) {
      const e = /** @type {any} */ (err);
      showToast(e && e.message ? e.message : "Unable to solve matrix input.", e && e.code);
      return false;
    }
  }

  /** @param {number} idx @param {{ animate?: boolean }} [cfg] */
  function loadPreset(idx, cfg) {
    const presets = L().presets;
    if (!presets || !st.matrixA) return;
    stopMotion(); clearAllCellErrors(); clearToast();

    const group = getPresetGroup(st.mode), count = presets.getPresetCount(group) || 5;
    const normalized = ((idx % count) + count) % count;
    st.presetIndex[st.mode] = normalized;
    st.edited = false;
    const p = presets.getPreset(group, normalized), animate = !cfg || cfg.animate !== false;

    const apply = () => {
      if (st.mode === "inverse") {
        st.inverseMethod = (p.method === "shortcut2x2" && isFeatureEnabled("gaussJordan.shortcut2x2")) ? "shortcut2x2" : "gaussJordan";
        st.useInverseB = p.mode === "solveByInverse" && isFeatureEnabled("gaussJordan.solveByInverse");
        syncInverseSubControls();
      }
      const srcMatrix = st.mode === "audit" ? (p.matrix || p.A) : p.A;
      st.matrixA.setMatrix(srcMatrix, { animate });
      syncVectorB(srcMatrix.length, p.b);
      if (st.controlRail) st.controlRail.setPresetMeta(normalized + 1, p.title);
    };
    if (animate) glide(st.inputCardEl, apply);
    else apply();
    solve();
  }

  function handlePresetClick() {
    if (L().sfx) L().sfx.preset();
    const presets = L().presets, count = presets ? presets.getPresetCount(getPresetGroup(st.mode)) : 5;
    const cur = st.presetIndex[st.mode] || 0;
    loadPreset(st.edited ? cur : (cur + 1) % count, { animate: true });
  }

  function handleClear() {
    const motion = L().matrixMotion;
    if (L().sfx) L().sfx.clear();
    if (st.stageCtrl) st.stageCtrl.stop();
    st.edited = true;
    clearAllCellErrors(); clearToast();
    if (st.matrixA) {
      st.matrixA.clear({ animate: true, silentSfx: true });
      const dims = st.matrixA.getDimensions();
      const zeroB = Array.from({ length: dims.rows }, () => "0");
      if (st.bInputs.length !== dims.rows) {
        syncVectorB(dims.rows, zeroB);
      }
      if (needsVectorB() && motion && typeof motion.waveClear === "function" && st.bBracketEl && st.bInputs.length > 0) {
        st.pendingBValues = zeroB;
        motion.waveClear(st.bBracketEl, [], {
          targets: st.bInputs.map((/** @type {HTMLInputElement} */ inp, /** @type {number} */ r) => ({ el: inp, r, c: dims.cols, nextVal: "0" })),
          silentSfx: true,
          onSettled: () => { st.pendingBValues = null; }
        });
      } else {
        for (let r = 0; r < st.bInputs.length; r++) st.bInputs[r].value = "0";
      }
    }
    if (st.controlRail) st.controlRail.captionEl.textContent = "Cleared";
    commitSingularityBadgeIfValid();

    if (st.mode === "inverse" || st.mode === "factor") {
      const dims = st.matrixA ? st.matrixA.getDimensions() : { rows: 2, cols: 2 };
      const zeroMat = Array.from({ length: dims.rows }, () => Array.from({ length: dims.cols }, () => L().fraction.Fraction.ZERO));
      const clearedMsg = "Matrix cleared to zeros. Enter a nonsingular square matrix and click Solve.";
      showStaticInputStep(zeroMat, clearedMsg);
      glide(st.dockCardEl, () => {
        if (st.dockBodyEl) st.dockBodyEl.replaceChildren(el("div", "lass-info-notice", clearedMsg));
        renderSendTargets(zeroMat);
        setStale(false);
      });
      return;
    }
    solve();
  }

  /** @param {string} nextMode @param {{ skipSolve?: boolean }} [cfg] */
  function setMode(nextMode, cfg) {
    if (!st.activeModes.some((/** @type {any} */ m) => m.id === nextMode)) return;
    if (nextMode === st.mode && (!cfg || !cfg.skipSolve)) return;
    stopMotion(); st.mode = nextMode; syncPillGroup(st.modePills, st.mode);
    const applyModeDom = () => {
      if (st.bWrapEl) st.bWrapEl.hidden = !needsVectorB();
      if (st.auditControlsEl) st.auditControlsEl.hidden = st.mode !== "audit";
      if (st.auditPanelEl) st.auditPanelEl.hidden = st.mode !== "audit";
      if (st.inverseControlsEl) st.inverseControlsEl.hidden = st.mode !== "inverse";
      if (st.inverseBWrapEl) st.inverseBWrapEl.hidden = st.mode !== "inverse" || !isFeatureEnabled("gaussJordan.solveByInverse");
    };
    if (!cfg || !cfg.skipSolve) {
      if (L().sfx) L().sfx.tab();
      glide(st.inputCardEl, () => {
        applyModeDom();
        loadPreset(st.presetIndex[st.mode], { animate: false });
      });
    } else {
      applyModeDom();
    }
  }

  /** @param {string} nextForm */
  function setAuditTarget(nextForm) {
    const target = nextForm === "ref" ? "ref" : "rref";
    if (target === st.auditTarget) return;
    stopMotion(); st.auditTarget = target; syncPillGroup(st.formPills, st.auditTarget);
    if (L().sfx) L().sfx.tab();
    solve();
  }

  /** @param {string} nextMethod */
  function setInverseMethod(nextMethod) {
    const target = nextMethod === "shortcut2x2" && isFeatureEnabled("gaussJordan.shortcut2x2") ? "shortcut2x2" : "gaussJordan";
    if (target === st.inverseMethod) return;
    stopMotion(); st.inverseMethod = target;
    glide(st.inputCardEl, () => syncInverseSubControls());
    if (L().sfx) L().sfx.tab();
    solve();
  }

  /** Receive a matrix piped from another workspace (Gauss-Jordan -> Linear System; Invert -> Matrix Inverse [A | I]). @param {Array<Array<any>>} M @param {{ mode?: string, method?: "gaussJordan" | "shortcut2x2" }} [options] */
  function receiveMatrix(M, options) {
    if (!Array.isArray(M) || M.length === 0 || !Array.isArray(M[0])) return;
    stopMotion(); clearAllCellErrors(); clearToast();

    const targetMode = options && options.mode === "inverse" && isFeatureEnabled("gaussJordan.inverse") ? "inverse" : "system";
    glide(st.inputCardEl, () => {
      if (targetMode === "inverse") {
        st.inverseMethod = options && options.method === "shortcut2x2" && isFeatureEnabled("gaussJordan.shortcut2x2") ? "shortcut2x2" : "gaussJordan";
        st.useInverseB = false; syncInverseSubControls();
      }
      if (st.mode !== targetMode) setMode(targetMode, { skipSolve: true });
      if (st.matrixA) {
        st.matrixA.setMatrix(M, { animate: false });
        const dims = st.matrixA.getDimensions();
        syncVectorB(dims.rows, Array.from({ length: dims.rows }, () => "0"));
      }
      if (st.controlRail) st.controlRail.setPresetMeta((st.presetIndex[st.mode] || 0) + 1, "Received Matrix");
    });
    st.edited = true;
    solve();
  }

  /** @param {HTMLElement} sectionEl */
  function init(sectionEl) {
    if (st.initialized || !sectionEl) return;
    st.initialized = true;
    const { matrixInput, timelineStage, stepRenderer } = L();
    if (!matrixInput || !timelineStage) return;

    sectionEl.replaceChildren();
    st.activeModes = MODE_CATALOG.filter((m) => isFeatureEnabled(m.feature));

    const head = el("div", "lass-workspace-head");
    head.appendChild(buildPillBar(st.activeModes, "Gauss-Jordan Modes", () => st.mode, setMode, st.modePills, false));

    st.auditControlsEl = buildPillBar(
      [{ id: "rref", label: "Reduced Row Echelon Form" }, { id: "ref", label: "Row Echelon Form" }],
      "Target Echelon Form", () => st.auditTarget, setAuditTarget, st.formPills, true
    );
    st.auditControlsEl.hidden = true;
    head.appendChild(st.auditControlsEl);

    if (isFeatureEnabled("gaussJordan.inverse")) {
      const invDefs = [{ id: "gaussJordan", label: "[A | I]" }];
      if (isFeatureEnabled("gaussJordan.shortcut2x2")) invDefs.push({ id: "shortcut2x2", label: "2 \u00d7 2 Shortcut" });
      st.inverseControlsEl = buildPillBar(
        invDefs, "Matrix Inversion Method", () => st.inverseMethod, setInverseMethod, st.invMethodPills, true
      );
      st.inverseControlsEl.hidden = true;
      head.appendChild(st.inverseControlsEl);
    }

    const grid = el("div", "lass-gj-grid"), leftCol = el("div", "lass-gj-col");
    const inputCard = el("section", "lass-card"), inputHead = el("div", "lass-card-header");
    st.inputCardEl = inputCard;
    inputHead.appendChild(el("h2", "lass-card-heading", "System & Matrix Inputs"));
    const headerTools = el("div", "lass-gj-header-tools");

    st.singularityBadgeSlotEl = el("div", "lass-badge-row");
    st.singularityBadgeSlotEl.hidden = true;
    headerTools.appendChild(st.singularityBadgeSlotEl);

    if (isFeatureEnabled("gaussJordan.solveByInverse")) {
      st.inverseBWrapEl = el("label", "lass-check-label");
      st.inverseBWrapEl.hidden = true;
      st.inverseBCheckEl = /** @type {HTMLInputElement} */ (el("input"));
      st.inverseBCheckEl.type = "checkbox";
      st.inverseBCheckEl.checked = false;
      st.inverseBCheckEl.addEventListener("change", () => {
        stopMotion();
        st.useInverseB = Boolean(st.inverseBCheckEl && st.inverseBCheckEl.checked);
        if (st.matrixA) syncVectorB(st.matrixA.getDimensions().rows);
        syncInverseSubControls();
        solve();
      });
      const lblSpan = el("span");
      if (stepRenderer) lblSpan.appendChild(stepRenderer.renderMathText("Solve Ax = b")); else lblSpan.textContent = "Solve Ax = b";
      st.inverseBWrapEl.append(st.inverseBCheckEl, lblSpan);
      headerTools.appendChild(st.inverseBWrapEl);
    }
    inputHead.appendChild(headerTools);
    inputCard.appendChild(inputHead);

    st.controlRail = matrixInput.createControlRail({
      onSolve: () => { if (solve() && L().sfx) L().sfx.solve(); },
      onPreset: handlePresetClick,
      onClear: handleClear,
      presetNumber: 1,
      presetTitle: ""
    });
    st.controlRail.solveBtn.dataset.sfx = "custom";
    st.controlRail.presetBtn.dataset.sfx = "custom";
    st.controlRail.clearBtn.dataset.sfx = "custom";
    const editorsCol = el("div", "lass-editors-area"), sysRow = el("div", "lass-gj-system-inputs");
    st.editorsColEl = editorsCol;
    st.matrixA = matrixInput.createMatrixInput({ name: "Matrix A", rows: 3, cols: 3, onEdit: handleEdit, onSolve: () => { if (solve() && L().sfx) L().sfx.solve(); } });
    st.matrixA.gridEl.addEventListener("focusout", (e) => {
      if (e.target instanceof HTMLInputElement && !e.target.readOnly) commitSingularityBadgeIfValid();
    });

    st.bWrapEl = el("div", "lass-gj-b-wrap");
    const bHead = el("div", "lass-matrix-editor-head");
    bHead.appendChild(el("div", "lass-matrix-title", "Vector b"));
    st.bBracketEl = el("div", "lass-vec-bracket lass-vec-bracket-target");
    st.bWrapEl.append(bHead, st.bBracketEl);

    st.bBracketEl.addEventListener("focusin", (e) => { if (e.target instanceof HTMLInputElement) { st.pendingBValues = null; e.target.select(); } });
    st.bBracketEl.addEventListener("focusout", (e) => { if (e.target instanceof HTMLInputElement) e.target.value = e.target.value.trim(); });
    st.bBracketEl.addEventListener("input", (e) => {
      if (e.target instanceof HTMLInputElement) { st.pendingBValues = null; e.target.classList.remove("lass-cell-error"); handleEdit(); }
    });
    st.bBracketEl.addEventListener("keydown", (e) => {
      if (!(e.target instanceof HTMLInputElement)) return;
      const r = Number(e.target.dataset.row);
      if (e.key === "Enter") { e.preventDefault(); e.target.value = e.target.value.trim(); if (solve() && L().sfx) L().sfx.solve(); }
      else if (e.key === "ArrowUp" && r > 0) { e.preventDefault(); st.bInputs[r - 1].focus(); st.bInputs[r - 1].select(); }
      else if (e.key === "ArrowDown" && r + 1 < st.bInputs.length) { e.preventDefault(); st.bInputs[r + 1].focus(); st.bInputs[r + 1].select(); }
    });

    sysRow.append(st.matrixA.root, st.bWrapEl);
    const dimsNode = st.matrixA.editorEl && typeof st.matrixA.editorEl.querySelector === "function"
      ? st.matrixA.editorEl.querySelector(".lass-matrix-dims")
      : null;
    if (dimsNode) {
      const dimsBar = el("div", "lass-gj-dims-bar");
      dimsBar.appendChild(dimsNode);
      editorsCol.appendChild(dimsBar);
    }
    editorsCol.append(sysRow, el("div", "lass-input-hint", "Integers, decimals, or fractions \u00b7 Arrow keys \u00b7 Enter to Solve"));
    const bodyRow = el("div", "lass-workbench-body");
    bodyRow.append(st.controlRail.root, editorsCol);
    inputCard.appendChild(bodyRow);

    st.auditPanelEl = el("section", "lass-card lass-audit-card");
    st.auditPanelEl.hidden = true;
    const auditHead = el("div", "lass-card-header");
    st.auditClassEl = el("div", "lass-badge-row");
    auditHead.append(el("h2", "lass-card-heading", "Echelon Form Audit"), st.auditClassEl);
    st.auditBadgeHostEl = el("div", "lass-audit-grid");
    st.auditPanelEl.append(auditHead, st.auditBadgeHostEl);
    leftCol.append(inputCard, st.auditPanelEl);

    const rightCol = el("div", "lass-gj-col");
    st.stageCtrl = timelineStage.createStage({ heading: "Elimination Stage", bracket: "square", onDockDimChange: applyDockDim });
    st.dockCardEl = el("section", "lass-card lass-answer-dock");
    const dockHead = el("div", "lass-card-header");
    dockHead.appendChild(el("h2", "lass-card-heading", "Result"));
    st.dockStaleEl = el("div", "lass-stale-banner");
    st.dockStaleEl.setAttribute("aria-live", "polite");
    st.dockStaleEl.setAttribute("aria-hidden", "true");
    const dockStaleInner = el("div", "lass-stale-banner-inner");
    dockStaleInner.appendChild(el("div", "lass-stale-banner-pill", "Input changed \u2014 click Solve"));
    st.dockStaleEl.appendChild(dockStaleInner);
    st.dockBodyEl = el("div", "lass-result-grid");
    st.sendBarEl = el("div", "lass-send-bar");
    st.sendBarEl.hidden = true;
    st.dockCardEl.append(dockHead, st.dockStaleEl, st.dockBodyEl, st.sendBarEl);
    rightCol.append(st.stageCtrl.root, st.dockCardEl);
    grid.append(leftCol, rightCol);
    sectionEl.append(head, grid);
    loadPreset(0, { animate: false });
  }

  const api = Object.freeze({
    init, solve, receiveMatrix, setMode, setInverseMethod, onTabDeactivate: stopMotion, getMode: () => st.mode
  });

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else { root.LASS = root.LASS || {}; root.LASS.tabGaussJordan = api; }
})(typeof globalThis !== "undefined" ? globalThis : window);
