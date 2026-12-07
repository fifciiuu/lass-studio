// @ts-check
/**
 * LASS Studio — Lesson 2.1 Gauss-Jordan & Echelon Audit Workspace (js/ui/tabGaussJordan.js)
 * Strict L2.1 scope: Linear System solver (A, b -> parametric Answer Dock + CONTRADICTION highlights)
 * and Echelon Audit (single matrix A -> REF/RREF stage + live independent R1-R4 badges).
 * All L2.2 features remain gated OFF via ENABLED_FEATURES. Zero raw innerHTML, zero native title=.
 */
(function (root) {
  "use strict";

  const RULE_META = Object.freeze([
    Object.freeze({ key: "R1", label: "Zero rows at bottom" }),
    Object.freeze({ key: "R2", label: "Leading entries equal 1" }),
    Object.freeze({ key: "R3", label: "Leading entries step right" }),
    Object.freeze({ key: "R4", label: "Leading columns zero elsewhere" })
  ]);

  /** @param {string} tag @param {string} [cls] @param {string} [text] @returns {HTMLElement} */
  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  /** @returns {any} */
  function L() {
    return root.LASS || {};
  }

  let initialized = false;
  /** @type {"system" | "audit"} */
  let mode = "system";
  /** @type {"rref" | "ref"} */
  let auditTarget = "rref";
  /** @type {{ system: number, audit: number }} */
  const presetIndex = { system: 0, audit: 4 };
  /** @type {any[][]} */
  let lastExportMatrix = [];

  /** @type {any} */
  let matrixA = null;
  /** @type {any} */
  let controlRail = null;
  /** @type {any} */
  let stageCtrl = null;
  /** @type {HTMLInputElement[]} */
  let bInputs = [];
  /** @type {HTMLElement | null} */
  let bWrapEl = null;
  /** @type {HTMLElement | null} */
  let bBracketEl = null;
  /** @type {HTMLElement | null} */
  let auditPanelEl = null;
  /** @type {HTMLElement | null} */
  let auditControlsEl = null;
  /** @type {HTMLElement | null} */
  let auditBadgeHostEl = null;
  /** @type {HTMLElement | null} */
  let auditClassEl = null;
  /** @type {HTMLElement | null} */
  let dockCardEl = null;
  /** @type {HTMLElement | null} */
  let dockStaleEl = null;
  /** @type {HTMLElement | null} */
  let dockBodyEl = null;
  /** @type {HTMLElement | null} */
  let sendBarEl = null;
  /** @type {Record<string, HTMLButtonElement>} */
  const modePills = {};
  /** @type {Record<string, HTMLButtonElement>} */
  const formPills = {};

  function stopMotion() {
    if (stageCtrl) stageCtrl.stop();
    const motion = L().matrixMotion;
    if (motion && typeof motion.cancel === "function") motion.cancel();
  }

  /** @param {boolean} dimmed */
  function applyDockDim(dimmed) {
    if (!dockCardEl) return;
    dockCardEl.classList.toggle("is-stage-dimmed", Boolean(dimmed));
  }

  function clearAllCellErrors() {
    if (matrixA) matrixA.clearErrors();
    for (let i = 0; i < bInputs.length; i++) bInputs[i].classList.remove("lass-cell-error");
  }

  /** @param {boolean} stale */
  function setStale(stale) {
    if (stageCtrl) stageCtrl.setStale(stale);
    if (dockCardEl) dockCardEl.classList.toggle("is-stale", stale);
    if (dockStaleEl) dockStaleEl.hidden = !stale;
  }

  function pulseAnswerDock() {
    if (!dockCardEl) return;
    dockCardEl.classList.remove("lass-solve-pulse");
    void dockCardEl.offsetWidth;
    dockCardEl.classList.add("lass-solve-pulse");
  }

  /**
   * Build or resize the column vector b editor to match matrix A's row count (top-left preserving).
   * @param {number} count
   * @param {string[]} [seedValues]
   */
  function syncVectorB(count, seedValues) {
    if (!bBracketEl) return;
    const prevVals = bInputs.map((inp) => inp.value.trim() || "0");
    bBracketEl.replaceChildren();
    bInputs = [];
    for (let r = 0; r < count; r++) {
      const inp = /** @type {HTMLInputElement} */ (el("input", "lass-cell-input"));
      inp.type = "text";
      inp.inputMode = "text";
      inp.autocomplete = "off";
      inp.spellcheck = false;
      inp.dataset.row = String(r);
      inp.setAttribute("aria-label", `Constant vector b entry ${r + 1}`);
      inp.value = seedValues && seedValues[r] !== undefined
        ? String(seedValues[r])
        : (r < prevVals.length ? prevVals[r] : "0");
      bBracketEl.appendChild(inp);
      bInputs.push(inp);
    }
  }

  /** @returns {{ ok: boolean, values: any[] | null, error: any, input: HTMLInputElement | null, row: number }} */
  function validateVectorB() {
    const parser = L().parser;
    /** @type {any[]} */
    const out = [];
    let firstError = null;
    /** @type {HTMLInputElement | null} */
    let firstInput = null;
    let firstRow = 1;
    for (let r = 0; r < bInputs.length; r++) {
      const inp = bInputs[r];
      const raw = inp.value.trim();
      inp.value = raw;
      try {
        out.push(parser.parse(raw));
        inp.classList.remove("lass-cell-error");
      } catch (err) {
        inp.classList.add("lass-cell-error");
        if (!firstError) {
          firstError = err;
          firstInput = inp;
          firstRow = r + 1;
        }
      }
    }
    return firstError
      ? { ok: false, values: null, error: firstError, input: firstInput, row: firstRow }
      : { ok: true, values: out, error: null, input: null, row: 0 };
  }

  /**
   * Render live independent R1-R4 axiom verification badges for a parsed matrix M.
   * Soft matcha (#569E74) for passing rules, muted coral-berry (#D96B70) for failing rules.
   * @param {any[][] | null} parsedMatrix
   */
  function renderLiveAuditBadges(parsedMatrix) {
    if (!auditBadgeHostEl || !auditClassEl) return;
    const gj = L().gaussJordan;
    auditBadgeHostEl.replaceChildren();
    auditClassEl.replaceChildren();

    if (!parsedMatrix || !gj || typeof gj.auditREF_RREF !== "function") {
      auditClassEl.appendChild(el("span", "lass-badge lass-badge-neutral", "Awaiting valid entries"));
      return;
    }

    const audit = gj.auditREF_RREF(parsedMatrix);
    const classLabel = audit.isRREF
      ? "Reduced Row Echelon Form"
      : (audit.isREF ? "Row Echelon Form" : "Not in Echelon Form");
    const classCls = audit.isRREF
      ? "lass-badge lass-badge-matcha"
      : (audit.isREF ? "lass-badge lass-badge-neutral" : "lass-badge lass-badge-coral");
    auditClassEl.appendChild(el("span", classCls, classLabel));

    const renderer = L().stepRenderer;
    for (let i = 0; i < RULE_META.length; i++) {
      const rm = RULE_META[i];
      const passed = Boolean(audit.rules[rm.key]);
      const card = el("div", passed ? "lass-audit-item is-pass" : "lass-audit-item is-fail");

      const top = el("div", "lass-audit-item-top");
      const code = el("span", "lass-audit-rule-code");
      if (renderer) code.appendChild(renderer.renderMathText(rm.key));
      else code.textContent = rm.key;

      const status = el(
        "span",
        passed ? "lass-badge lass-badge-matcha" : "lass-badge lass-badge-coral",
        passed ? "Pass" : "Fail"
      );
      top.append(code, status);

      const desc = el("div", "lass-audit-rule-desc", rm.label);
      card.append(top, desc);

      if (!passed && audit.reasons && audit.reasons[rm.key]) {
        const reason = el("div", "lass-audit-rule-reason");
        if (renderer) reason.appendChild(renderer.renderMathText(audit.reasons[rm.key]));
        else reason.textContent = audit.reasons[rm.key];
        card.appendChild(reason);
      }
      auditBadgeHostEl.appendChild(card);
    }
  }

  /** Try parsing matrix A silently to refresh live R1-R4 audit badges while typing. */
  function refreshLiveAuditIfValid() {
    if (mode !== "audit" || !matrixA) return;
    const parser = L().parser;
    const raw = matrixA.getRawValues();
    try {
      const parsed = raw.map((/** @type {string[]} */ row) => row.map((cell) => parser.parse(cell)));
      renderLiveAuditBadges(parsed);
    } catch (_err) {
      renderLiveAuditBadges(null);
    }
  }

  /**
   * Render "Send Result To" targets strictly from active registered ENABLED_TABS via main.hasTab.
   * @param {any[][] | null} exportMatrix
   */
  function renderSendTargets(exportMatrix) {
    if (!sendBarEl) return;
    sendBarEl.replaceChildren();
    const main = L().main;
    if (!main || !exportMatrix || exportMatrix.length === 0) {
      sendBarEl.hidden = true;
      return;
    }

    /** @type {Array<{ id: string, label: string, enabled: boolean }>} */
    const targets = [];
    if (main.hasTab("matrices")) {
      targets.push({ id: "matrices", label: "Matrices", enabled: true });
    }
    if (main.hasFeature("gaussJordan.inverse") && main.hasTab("gaussJordan")) {
      const isSq = exportMatrix.length === exportMatrix[0].length;
      targets.push({ id: "gaussJordan", label: "Invert", enabled: isSq });
    }
    if (main.hasTab("determinants")) {
      const isSq = exportMatrix.length === exportMatrix[0].length;
      targets.push({ id: "determinants", label: "Determinant", enabled: isSq });
    }

    if (targets.length === 0) {
      sendBarEl.hidden = true;
      return;
    }

    lastExportMatrix = exportMatrix;
    sendBarEl.hidden = false;
    sendBarEl.appendChild(el("span", "lass-send-label", "Send Result To"));
    const group = el("div", "lass-send-targets");
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      const btn = /** @type {HTMLButtonElement} */ (el("button", "lass-btn lass-btn-secondary lass-send-btn", t.label));
      btn.type = "button";
      btn.disabled = !t.enabled;
      btn.addEventListener("click", () => {
        if (lastExportMatrix.length > 0) main.sendMatrixTo(t.id, lastExportMatrix);
      });
      group.appendChild(btn);
    }
    sendBarEl.appendChild(group);
  }

  /** @param {string} label @param {string | Node} valueNode */
  function makeResultRow(label, valueNode) {
    const row = el("div", "lass-result-item");
    row.appendChild(el("span", "lass-result-label", label));
    const val = el("div", "lass-result-value");
    if (typeof valueNode === "string") val.textContent = valueNode;
    else val.appendChild(valueNode);
    row.appendChild(val);
    return row;
  }

  /**
   * Extract a 1..6-column matrix safe for cross-tab piping to Matrices.
   * @param {readonly (readonly any[])[]} M
   * @param {number} maxCols
   * @returns {any[][]}
   */
  function extractPipeMatrix(M, maxCols) {
    if (!M || M.length === 0) return [];
    const cols = Math.min(M[0].length, maxCols);
    return M.map((row) => row.slice(0, cols));
  }

  function renderSystemResult(solution) {
    if (!dockBodyEl) return;
    const renderer = L().stepRenderer;
    dockBodyEl.replaceChildren();

    const statusRow = el("div", "lass-badge-row");
    if (solution.status === "unique") {
      statusRow.appendChild(el("span", "lass-badge lass-badge-matcha", "Unique Solution"));
    } else if (solution.status === "infinite") {
      statusRow.appendChild(el("span", "lass-badge lass-badge-matcha", "Infinitely Many Solutions"));
    } else {
      statusRow.appendChild(el("span", "lass-badge lass-badge-coral", "Inconsistent System"));
    }
    dockBodyEl.appendChild(statusRow);

    if (solution.consistent && solution.particular) {
      const paramBlock = el("div", "lass-matrix-result-block");
      paramBlock.appendChild(el("div", "lass-result-label", "Parametric Solution"));
      if (renderer) {
        paramBlock.appendChild(renderer.renderParametricSolution(solution));
      }
      dockBodyEl.appendChild(paramBlock);

      const pivotText = solution.pivotCols.length > 0
        ? solution.pivotCols.map((/** @type {number} */ c) => `Column ${c + 1}`).join(", ")
        : "None";
      dockBodyEl.appendChild(makeResultRow("Rank", String(solution.rank)));
      dockBodyEl.appendChild(makeResultRow("Free Variables", String(solution.nullity)));
      dockBodyEl.appendChild(makeResultRow("Pivot Columns", pivotText));

      const pipeMatrix = solution.matrix[0].length <= 6
        ? extractPipeMatrix(solution.matrix, 6)
        : extractPipeMatrix(solution.matrix, solution.numVars);
      renderSendTargets(pipeMatrix);
    } else {
      const rowsList = solution.culpritRows.map((/** @type {number} */ r) => `Row ${r + 1}`).join(", ");
      const alertBox = el("div", "lass-contradiction-box");
      alertBox.appendChild(el("div", "lass-contradiction-title", "No Solution"));
      const msg = el(
        "div",
        "lass-contradiction-copy",
        `Contradiction detected at ${rowsList}: all variable coefficients reduced to zero with a nonzero constant entry.`
      );
      alertBox.appendChild(msg);
      dockBodyEl.appendChild(alertBox);
      dockBodyEl.appendChild(makeResultRow("Contradiction Location", rowsList));
      renderSendTargets(extractPipeMatrix(solution.matrix, Math.min(solution.numVars, 6)));
    }
  }

  function renderAuditResult(detail, targetForm) {
    if (!dockBodyEl) return;
    const renderer = L().stepRenderer;
    const gj = L().gaussJordan;
    dockBodyEl.replaceChildren();

    const postAudit = gj.auditREF_RREF(detail.matrix);
    const badgeRow = el("div", "lass-badge-row");
    const targetName = targetForm === "rref" ? "Reduced Row Echelon Form" : "Row Echelon Form";
    const verified = targetForm === "rref" ? postAudit.isRREF : postAudit.isREF;
    badgeRow.appendChild(
      el("span", verified ? "lass-badge lass-badge-matcha" : "lass-badge lass-badge-coral", `${targetName} Verified`)
    );
    dockBodyEl.appendChild(badgeRow);

    const matBlock = el("div", "lass-matrix-result-block");
    matBlock.appendChild(el("div", "lass-result-label", targetName));
    const scroll = el("div", "lass-matrix-scroll");
    if (renderer) {
      scroll.appendChild(renderer.renderMatrix(detail.matrix, { bracket: "square" }).root);
    }
    matBlock.appendChild(scroll);
    dockBodyEl.appendChild(matBlock);

    const pivotText = detail.pivotCols.length > 0
      ? detail.pivotCols.map((/** @type {number} */ c) => `Column ${c + 1}`).join(", ")
      : "None";
    dockBodyEl.appendChild(makeResultRow("Rank", String(detail.rank)));
    dockBodyEl.appendChild(makeResultRow("Pivot Columns", pivotText));
    renderSendTargets(extractPipeMatrix(detail.matrix, 6));
  }

  function handleEdit() {
    stopMotion();
    if (matrixA) {
      const dims = matrixA.getDimensions();
      if (dims.rows !== bInputs.length) syncVectorB(dims.rows);
    }
    setStale(true);
    refreshLiveAuditIfValid();
  }

  function solve() {
    const { parser, gaussJordan, main } = L();
    if (!matrixA || !parser || !gaussJordan) return;
    stopMotion();

    const parsedA = matrixA.validateAndParse(parser);
    const parsedB = mode === "system" ? validateVectorB() : { ok: true, values: null, error: null, input: null, row: 0 };

    if (!parsedA.ok || !parsedB.ok) {
      const firstErr = !parsedA.ok ? parsedA.error : parsedB.error;
      const firstInp = !parsedA.ok ? parsedA.input : parsedB.input;
      const loc = !parsedA.ok
        ? `Matrix A entry (${parsedA.row}, ${parsedA.col})`
        : `Vector b entry ${parsedB.row}`;
      if (firstInp) {
        firstInp.focus();
        firstInp.select();
      }
      if (main && typeof main.showToast === "function") {
        main.showToast(`${loc}: ${firstErr && firstErr.message ? firstErr.message : "Enter an exact integer, fraction, or decimal."}`, firstErr && firstErr.code);
      }
      return;
    }

    if (main && typeof main.clearToast === "function") main.clearToast();
    setStale(false);

    try {
      if (mode === "system") {
        const solution = gaussJordan.solveLinearSystem(parsedA.matrix, parsedB.values);
        if (stageCtrl) stageCtrl.setSteps(solution.steps, { bracket: "square" });
        renderSystemResult(solution);
      } else {
        renderLiveAuditBadges(parsedA.matrix);
        const detail = auditTarget === "rref"
          ? gaussJordan.rrefDetailed(parsedA.matrix)
          : gaussJordan.refDetailed(parsedA.matrix);
        if (stageCtrl) stageCtrl.setSteps(detail.steps, { bracket: "square" });
        renderAuditResult(detail, auditTarget);
      }
      pulseAnswerDock();
    } catch (err) {
      if (main && typeof main.showToast === "function") {
        main.showToast(err && err.message ? err.message : "Unable to solve matrix input.", err && err.code);
      }
    }
  }

  /** @param {number} idx @param {{ animate?: boolean }} [cfg] */
  function loadPreset(idx, cfg) {
    const presets = L().presets;
    if (!presets || !matrixA) return;
    stopMotion();
    clearAllCellErrors();
    const main = L().main;
    if (main && typeof main.clearToast === "function") main.clearToast();

    const count = presets.getPresetCount("gaussJordan") || 5;
    const normalized = ((idx % count) + count) % count;
    presetIndex[mode] = normalized;
    const p = presets.getPreset("gaussJordan", normalized);
    const animate = !cfg || cfg.animate !== false;

    if (mode === "system") {
      matrixA.setMatrix(p.A, { animate });
      syncVectorB(p.A.length, p.b);
    } else {
      matrixA.setMatrix(p.matrix || p.A, { animate });
      syncVectorB((p.matrix || p.A).length, p.b);
    }

    if (controlRail) controlRail.setPresetMeta(normalized + 1, p.title);
    solve();
  }

  function handlePresetClick() {
    const presets = L().presets;
    const count = presets ? presets.getPresetCount("gaussJordan") : 5;
    loadPreset((presetIndex[mode] + 1) % count, { animate: true });
  }

  function handleClear() {
    stopMotion();
    clearAllCellErrors();
    const main = L().main;
    if (main && typeof main.clearToast === "function") main.clearToast();
    if (matrixA) {
      matrixA.clear({ animate: true });
      const dims = matrixA.getDimensions();
      syncVectorB(dims.rows, Array.from({ length: dims.rows }, () => "0"));
    }
    solve();
  }

  /** @param {"system" | "audit"} nextMode @param {{ skipSolve?: boolean }} [cfg] */
  function setMode(nextMode, cfg) {
    const target = nextMode === "audit" ? "audit" : "system";
    if (target === mode && (!cfg || !cfg.skipSolve)) return;
    stopMotion();
    mode = target;
    const isSystem = mode === "system";

    for (const k of Object.keys(modePills)) {
      const active = k === mode;
      modePills[k].classList.toggle("is-active", active);
      modePills[k].setAttribute("aria-selected", String(active));
    }

    if (bWrapEl) bWrapEl.hidden = !isSystem;
    if (auditControlsEl) auditControlsEl.hidden = isSystem;
    if (auditPanelEl) auditPanelEl.hidden = isSystem;

    if (!cfg || !cfg.skipSolve) {
      loadPreset(presetIndex[mode], { animate: false });
    }
  }

  /** @param {"rref" | "ref"} nextForm */
  function setAuditTarget(nextForm) {
    const target = nextForm === "ref" ? "ref" : "rref";
    if (target === auditTarget) return;
    stopMotion();
    auditTarget = target;
    for (const k of Object.keys(formPills)) {
      const active = k === auditTarget;
      formPills[k].classList.toggle("is-active", active);
      formPills[k].setAttribute("aria-selected", String(active));
    }
    solve();
  }

  /**
   * Receive a matrix piped from another workspace (loads M into A and zero-fills b cleanly).
   * @param {Array<Array<any>>} M
   */
  function receiveMatrix(M) {
    if (!Array.isArray(M) || M.length === 0 || !Array.isArray(M[0])) return;
    stopMotion();
    clearAllCellErrors();
    const main = L().main;
    if (main && typeof main.clearToast === "function") main.clearToast();

    if (mode !== "system") {
      setMode("system", { skipSolve: true });
    }
    if (matrixA) {
      matrixA.setMatrix(M, { animate: false });
      const dims = matrixA.getDimensions();
      syncVectorB(dims.rows, Array.from({ length: dims.rows }, () => "0"));
    }
    if (controlRail) controlRail.setPresetMeta(presetIndex.system + 1, "Received Matrix");
    solve();
  }

  function onTabDeactivate() {
    stopMotion();
  }

  /** @param {HTMLElement} sectionEl */
  function init(sectionEl) {
    if (initialized || !sectionEl) return;
    initialized = true;
    const { matrixInput, timelineStage } = L();
    if (!matrixInput || !timelineStage) return;

    sectionEl.replaceChildren();

    // Top mode switcher (strictly L2.1 modes ONLY; zero "Coming Soon" pills)
    const head = el("div", "lass-workspace-head");
    const pillBar = el("div", "lass-pill-bar");
    pillBar.setAttribute("role", "tablist");
    pillBar.setAttribute("aria-label", "Gauss-Jordan Modes");

    const modeDefs = [
      { id: "system", label: "Linear System" },
      { id: "audit", label: "Echelon Audit" }
    ];
    for (let i = 0; i < modeDefs.length; i++) {
      const def = modeDefs[i];
      const btn = /** @type {HTMLButtonElement} */ (el("button", "lass-pill", def.label));
      btn.type = "button";
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", String(def.id === mode));
      if (def.id === mode) btn.classList.add("is-active");
      btn.addEventListener("click", () => setMode(/** @type {"system" | "audit"} */ (def.id)));
      modePills[def.id] = btn;
      pillBar.appendChild(btn);
    }
    pillBar.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        const next = mode === "system" ? "audit" : "system";
        setMode(next);
        modePills[next].focus();
      }
    });
    head.appendChild(pillBar);

    // Target reduction form selector (visible only in Echelon Audit mode)
    auditControlsEl = el("div", "lass-pill-bar lass-pill-bar-compact");
    auditControlsEl.setAttribute("role", "tablist");
    auditControlsEl.setAttribute("aria-label", "Target Echelon Form");
    auditControlsEl.hidden = true;
    const formDefs = [
      { id: "rref", label: "Reduced Row Echelon Form" },
      { id: "ref", label: "Row Echelon Form" }
    ];
    for (let i = 0; i < formDefs.length; i++) {
      const f = formDefs[i];
      const btn = /** @type {HTMLButtonElement} */ (el("button", "lass-pill", f.label));
      btn.type = "button";
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", String(f.id === auditTarget));
      if (f.id === auditTarget) btn.classList.add("is-active");
      btn.addEventListener("click", () => setAuditTarget(/** @type {"rref" | "ref"} */ (f.id)));
      formPills[f.id] = btn;
      auditControlsEl.appendChild(btn);
    }
    head.appendChild(auditControlsEl);

    // Split two-column workbench (left: Inputs + Live Audit; right: Stage + Fixed Answer Dock)
    const grid = el("div", "lass-gj-grid");

    // Left column: Inputs card
    const leftCol = el("div", "lass-gj-col");
    const inputCard = el("section", "lass-card");
    const inputHead = el("div", "lass-card-header");
    inputHead.appendChild(el("h2", "lass-card-heading", "System & Matrix Inputs"));
    inputCard.appendChild(inputHead);

    controlRail = matrixInput.createControlRail({
      onSolve: solve,
      onPreset: handlePresetClick,
      onClear: handleClear,
      presetNumber: 1,
      presetTitle: ""
    });

    const editorsCol = el("div", "lass-editors-area");
    const sysRow = el("div", "lass-gj-system-inputs");

    matrixA = matrixInput.createMatrixInput({
      name: "Matrix A",
      rows: 3,
      cols: 3,
      onEdit: handleEdit,
      onSolve: solve
    });

    // Synced constant vector b beside Matrix A (Linear System mode only)
    bWrapEl = el("div", "lass-gj-b-wrap");
    const bHead = el("div", "lass-matrix-editor-head");
    bHead.appendChild(el("div", "lass-matrix-title", "Vector b"));
    bBracketEl = el("div", "lass-vec-bracket lass-vec-bracket-target");
    bWrapEl.append(bHead, bBracketEl);

    bBracketEl.addEventListener("focusin", (e) => {
      if (e.target instanceof HTMLInputElement) e.target.select();
    });
    bBracketEl.addEventListener("focusout", (e) => {
      if (e.target instanceof HTMLInputElement) e.target.value = e.target.value.trim();
    });
    bBracketEl.addEventListener("input", (e) => {
      if (e.target instanceof HTMLInputElement) {
        e.target.classList.remove("lass-cell-error");
        handleEdit();
      }
    });
    bBracketEl.addEventListener("keydown", (e) => {
      if (!(e.target instanceof HTMLInputElement)) return;
      const r = Number(e.target.dataset.row);
      if (e.key === "Enter") {
        e.preventDefault();
        e.target.value = e.target.value.trim();
        solve();
      } else if (e.key === "ArrowUp" && r > 0) {
        e.preventDefault();
        bInputs[r - 1].focus();
        bInputs[r - 1].select();
      } else if (e.key === "ArrowDown" && r + 1 < bInputs.length) {
        e.preventDefault();
        bInputs[r + 1].focus();
        bInputs[r + 1].select();
      }
    });

    sysRow.append(matrixA.root, bWrapEl);
    editorsCol.appendChild(sysRow);

    const bodyRow = el("div", "lass-workbench-body");
    bodyRow.append(controlRail.root, editorsCol);
    inputCard.appendChild(bodyRow);
    leftCol.appendChild(inputCard);

    // Live independent R1-R4 Axiom Audit card (visible in Echelon Audit mode)
    auditPanelEl = el("section", "lass-card lass-audit-card");
    auditPanelEl.hidden = true;
    const auditHead = el("div", "lass-card-header");
    auditHead.appendChild(el("h2", "lass-card-heading", "Echelon Form Audit"));
    auditClassEl = el("div", "lass-badge-row");
    auditHead.appendChild(auditClassEl);
    auditBadgeHostEl = el("div", "lass-audit-grid");
    auditPanelEl.append(auditHead, auditBadgeHostEl);
    leftCol.appendChild(auditPanelEl);

    // Right column: Shared Timeline Stage + Fixed Answer Dock beneath it
    const rightCol = el("div", "lass-gj-col");
    stageCtrl = timelineStage.createStage({
      heading: "Elimination Stage",
      bracket: "square",
      onDockDimChange: applyDockDim
    });

    dockCardEl = el("section", "lass-card lass-answer-dock");
    const dockHead = el("div", "lass-card-header");
    dockHead.appendChild(el("h2", "lass-card-heading", "Result"));
    dockStaleEl = el("div", "lass-stale-banner", "Input changed \u2014 click Solve");
    dockStaleEl.hidden = true;
    dockBodyEl = el("div", "lass-result-grid");
    sendBarEl = el("div", "lass-send-bar");
    sendBarEl.hidden = true;
    dockCardEl.append(dockHead, dockStaleEl, dockBodyEl, sendBarEl);

    rightCol.append(stageCtrl.root, dockCardEl);
    grid.append(leftCol, rightCol);
    sectionEl.append(head, grid);

    // Load initial L2.1 preset ("Unique 3x3 System")
    loadPreset(0, { animate: false });
  }

  const api = Object.freeze({
    init,
    solve,
    receiveMatrix,
    setMode,
    onTabDeactivate,
    getMode: () => mode
  });

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else { root.LASS = root.LASS || {}; root.LASS.tabGaussJordan = api; }
})(typeof globalThis !== "undefined" ? globalThis : window);
