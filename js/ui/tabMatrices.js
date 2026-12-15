// @ts-check
/**
 * LASS Studio — Lesson 1.3 Matrices Workspace (js/ui/tabMatrices.js)
 * Linear combinations (cA +/- dB), AB vs BA product comparison, powers A^k (1..12),
 * identity I_n, transpose A^T, non-exclusive classification tags, and receiveMatrix(M).
 */
(function (root) {
  "use strict";

  const MODES = Object.freeze([
    { id: "combination", label: "Linear Combination" }, { id: "multiply", label: "Product Comparison" },
    { id: "power", label: "Matrix Powers" }, { id: "classify", label: "Transpose & Classes" }, { id: "identity", label: "Identity Matrix" }
  ]);
  const SEND_TARGETS = Object.freeze([
    { id: "matrices", tabId: "matrices", feature: null, label: "Matrices", squareOnly: false },
    { id: "gaussJordan", tabId: "gaussJordan", feature: null, label: "Gauss-Jordan", squareOnly: false },
    { id: "invert", tabId: "gaussJordan", feature: "gaussJordan.inverse", label: "Invert", squareOnly: true },
    { id: "determinant", tabId: "determinants", feature: null, label: "Determinant", squareOnly: true }
  ]);

  /** @type {Record<string, any>} */
  const st = {
    mounted: false, mode: "multiply", combOp: "+", presetIdx: 0, edited: false, hasSolved: false, pipeChoice: "AB",
    panelEl: null, inputCard: null, editorsEl: null, inputA: null, inputB: null, rail: null, expStepper: null, idStepper: null, cInput: null, dInput: null,
    plusOpBtn: null, minusOpBtn: null, combParamsEl: null, powerParamsEl: null, idParamsEl: null, idNoteEl: null, editHintEl: null,
    dockCard: null, dockBadgeSlot: null, staleBanner: null, resultGrid: null, sendBar: null, modeButtons: {}, pipeCandidates: []
  };

  /** Glide element height cleanly via LASS.main.animateHeight. @param {HTMLElement | null} node @param {() => void} fn */
  function glide(node, fn) {
    const main = root.LASS && root.LASS.main;
    if (main && typeof main.animateHeight === "function") main.animateHeight(node, fn);
    else fn();
  }

  /** Trigger a short GPU enter animation cleanly. @param {HTMLElement | null} node @param {string} cls */
  function triggerEnter(node, cls) {
    if (!node) return;
    node.classList.remove(cls);
    void node.offsetWidth;
    node.classList.add(cls);
  }

  /** @param {string} tag @param {string} [cls] @param {string} [text] @returns {HTMLElement} */
  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  /** @param {string} cls @param {string} text @param {() => void} onClick @returns {HTMLButtonElement} */
  function btnEl(cls, text, onClick) {
    const b = /** @type {HTMLButtonElement} */ (el("button", cls, text));
    b.type = "button"; b.addEventListener("click", onClick); return b;
  }
  /** @param {string} base @param {string} script @param {"sup" | "sub"} tag @param {string} [cls] */
  function mathToken(base, script, tag, cls) {
    const wrap = el("span", "lass-math-token", base); wrap.appendChild(el(tag, cls || "", script)); return wrap;
  }
  /** @param {any} f @returns {string} */
  function fmtFrac(f) { return String(f && typeof f.toString === "function" ? f.toString() : f).replace(/-/g, "\u2212"); }
  /** @param {string} initial @param {string} ariaLabel @returns {HTMLInputElement} */
  function makeScalarInput(initial, ariaLabel) {
    const inp = /** @type {HTMLInputElement} */ (el("input", "lass-cell-input"));
    inp.type = "text"; inp.inputMode = "text"; inp.autocomplete = "off"; inp.spellcheck = false;
    inp.value = initial; inp.setAttribute("aria-label", ariaLabel);
    inp.addEventListener("focus", () => inp.select());
    inp.addEventListener("blur", () => { inp.value = inp.value.trim(); });
    inp.addEventListener("input", () => { inp.classList.remove("lass-cell-error"); onUserEdit(); });
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); inp.value = inp.value.trim(); if (solve(true) && root.LASS && root.LASS.sfx) root.LASS.sfx.solve(); } });
    return inp;
  }

  /** Read-only display matrix using matrixMotion grid coordinates & stabilized col widths. @param {any[][]} M */
  function renderDisplayMatrix(M) {
    const motion = root.LASS && root.LASS.matrixMotion;
    const scroll = el("div", "lass-matrix-scroll"), bracket = el("div", "lass-matrix-bracket lass-matrix-bracket-display"), grid = el("div", "lass-matrix-grid");
    const strMat = M.map((row) => row.map((v) => fmtFrac(v)));
    for (let r = 0; r < strMat.length; r++) {
      for (let c = 0; c < strMat[0].length; c++) {
        const cell = el("div", "lass-cell");
        if (motion) motion.placeCell(cell, r, c); else { cell.style.gridRow = String(r + 1); cell.style.gridColumn = String(c + 1); }
        cell.appendChild(el("span", "lass-cell-text", strMat[r][c]));
        grid.appendChild(cell);
      }
    }
    if (motion) motion.applyColWidths(grid, strMat);
    bracket.appendChild(grid); scroll.appendChild(bracket);
    return scroll;
  }

  /** Non-exclusive class tag pills with rich pastel semantic stationery tints. @param {any[][]} M */
  function renderClassTags(M) {
    const tags = root.LASS.matrices.classifyMatrix(M), row = el("div", "lass-class-tags");
    if (tags.length === 0) { row.appendChild(el("span", "lass-class-tag lass-class-tag-muted", "General Rectangular Matrix")); return row; }
    for (let i = 0; i < tags.length; i++) {
      const t = tags[i], cls = t === "Identity" ? "lass-class-tag lass-class-tag-matcha" : t === "Symmetric" ? "lass-class-tag lass-class-tag-wisteria"
        : (t === "Upper Triangular" || t === "Lower Triangular") ? "lass-class-tag lass-class-tag-honey" : t === "Zero" ? "lass-class-tag lass-class-tag-muted" : "lass-class-tag";
      row.appendChild(el("span", cls, t));
    }
    return row;
  }
  function clearAllErrors() {
    if (st.inputA) st.inputA.clearErrors();
    if (st.inputB) st.inputB.clearErrors();
    if (st.cInput) st.cInput.classList.remove("lass-cell-error");
    if (st.dInput) st.dInput.classList.remove("lass-cell-error");
  }
  function markStale() {
    if (st.hasSolved && st.dockCard && st.staleBanner) {
      st.dockCard.classList.add("is-stale");
      st.staleBanner.classList.add("is-visible");
      st.staleBanner.setAttribute("aria-hidden", "false");
    }
  }
  /** @param {boolean} pulse */
  function clearStale(pulse) {
    if (!st.dockCard || !st.staleBanner) return;
    st.dockCard.classList.remove("is-stale");
    st.staleBanner.classList.remove("is-visible");
    st.staleBanner.setAttribute("aria-hidden", "true");
    if (pulse) { st.dockCard.classList.remove("lass-solve-pulse"); void st.dockCard.offsetWidth; st.dockCard.classList.add("lass-solve-pulse"); }
  }
  function onUserEdit() {
    st.edited = true; if (st.rail) st.rail.captionEl.textContent = "Custom";
    if (root.LASS && root.LASS.main) root.LASS.main.clearToast();
    if (root.LASS && root.LASS.timelineStage && typeof root.LASS.timelineStage.stop === "function") root.LASS.timelineStage.stop();
    markStale();
  }
  function syncModeVisibility() {
    for (let i = 0; i < MODES.length; i++) {
      const m = MODES[i], btn = st.modeButtons[m.id], active = m.id === st.mode;
      if (btn) { btn.classList.toggle("is-active", active); btn.setAttribute("aria-selected", active ? "true" : "false"); btn.tabIndex = active ? 0 : -1; }
    }
    if (st.panelEl) st.panelEl.setAttribute("aria-labelledby", `lass-mat-tab-${st.mode}`);
    const isId = st.mode === "identity", hasB = st.mode === "combination" || st.mode === "multiply";
    if (st.inputA) st.inputA.editorEl.hidden = isId; if (st.inputB) st.inputB.editorEl.hidden = !hasB;
    if (st.combParamsEl) st.combParamsEl.hidden = st.mode !== "combination"; if (st.powerParamsEl) st.powerParamsEl.hidden = st.mode !== "power";
    if (st.idParamsEl) st.idParamsEl.hidden = !isId; if (st.idNoteEl) st.idNoteEl.hidden = !isId; if (st.editHintEl) st.editHintEl.hidden = isId;
    if (st.plusOpBtn) st.plusOpBtn.classList.toggle("is-active", st.combOp === "+"); if (st.minusOpBtn) st.minusOpBtn.classList.toggle("is-active", st.combOp === "-");
  }
  /** @param {string} nextMode @param {boolean} [fromUser] */
  function setMode(nextMode, fromUser) {
    if (!MODES.some((m) => m.id === nextMode)) return;
    const changed = st.mode !== nextMode;
    st.mode = nextMode;
    if (fromUser && changed) glide(st.inputCard, () => syncModeVisibility());
    else syncModeVisibility();
    if (!fromUser) return;
    if (changed && root.LASS && root.LASS.sfx) root.LASS.sfx.tab();
    clearAllErrors(); if (root.LASS && root.LASS.main) root.LASS.main.clearToast();
    const dA = st.inputA ? st.inputA.getDimensions() : { rows: 2, cols: 2 }, dB = st.inputB ? st.inputB.getDimensions() : { rows: 2, cols: 2 };
    const ready = nextMode === "identity" || nextMode === "classify" || nextMode === "multiply" ||
      (nextMode === "power" && dA.rows === dA.cols) || (nextMode === "combination" && dA.rows === dB.rows && dA.cols === dB.cols);
    if (ready) solve(false); else markStale();
  }

  function renderSendBar() {
    if (!st.sendBar) return;
    st.sendBar.replaceChildren();
    const main = root.LASS && root.LASS.main;
    const activeTargets = main
      ? SEND_TARGETS.filter((t) => main.hasTab(t.tabId) && (!t.feature || main.hasFeature(t.feature)))
      : [];
    if (!main || st.pipeCandidates.length === 0 || activeTargets.length === 0) { st.sendBar.hidden = true; return; }
    const selected = st.pipeCandidates.find((/** @type {any} */ p) => p.label === st.pipeChoice) || st.pipeCandidates[0];
    st.pipeChoice = selected.label;
    const isSq = selected.matrix.length === selected.matrix[0].length;
    st.sendBar.hidden = false;
    const sendHead = el("div", "lass-send-head");
    if (typeof main.createSendIcon === "function") sendHead.appendChild(main.createSendIcon());
    sendHead.appendChild(el("span", "lass-send-label", "Send Result To"));
    st.sendBar.appendChild(sendHead);
    if (st.pipeCandidates.length > 1) {
      const srcWrap = el("div", "lass-pill-bar lass-pill-bar-compact");
      for (let i = 0; i < st.pipeCandidates.length; i++) {
        const cand = st.pipeCandidates[i];
        srcWrap.appendChild(btnEl(cand.label === st.pipeChoice ? "lass-pill is-active" : "lass-pill", cand.label, () => { st.pipeChoice = cand.label; renderSendBar(); }));
      }
      st.sendBar.appendChild(srcWrap);
    }
    const btnRow = el("div", "lass-send-targets");
    for (let i = 0; i < activeTargets.length; i++) {
      const target = activeTargets[i];
      const btn = btnEl("lass-btn lass-btn-secondary lass-send-btn", target.label, () => {
        const clone = root.LASS.fraction.cloneMatrix(selected.matrix);
        if (typeof main.sendMatrixTo === "function") main.sendMatrixTo(target.id, clone); else if (target.id === "matrices") receiveMatrix(clone);
      });
      btn.dataset.sfx = "custom";
      btn.disabled = Boolean(target.squareOnly && !isSq); btnRow.appendChild(btn);
    }
    st.sendBar.appendChild(btnRow);
  }
  /** @param {HTMLElement | string} label @param {HTMLElement} body */
  function makeBlock(label, body) {
    const block = el("div", "lass-matrix-result-block"), head = el("div", "lass-result-label");
    if (typeof label === "string") head.textContent = label; else head.appendChild(label);
    block.append(head, body); return block;
  }

  /** @param {boolean} [pulse] */
  function solve(pulse) {
    if (!st.mounted || !st.resultGrid || !st.dockBadgeSlot) return;
    const { parser, matrices, main } = root.LASS;
    clearAllErrors(); main.clearToast();
    const wasEmpty = st.resultGrid.childElementCount === 0;
    try {
      /** @type {() => void} */
      let commitDock = () => {};
      if (st.mode === "identity") {
        const n = st.idStepper.getValue(), idM = matrices.identity(n);
        commitDock = () => {
          st.dockBadgeSlot.replaceChildren(el("span", "lass-badge lass-badge-matcha", `${n} \u00d7 ${n} Identity`));
          st.resultGrid.replaceChildren(makeBlock(mathToken("I", String(n), "sub"), renderDisplayMatrix(idM)), makeBlock("Matrix Classes", renderClassTags(idM)));
          st.pipeCandidates = [{ label: `I_${n}`, matrix: idM }];
        };
      } else {
        /** @type {any} */ let firstErr = null, valC = null, valD = null;
        /** @type {HTMLInputElement | null} */ let firstInp = null;
        let firstMsg = "";
        const readScalar = (/** @type {HTMLInputElement} */ inp, /** @type {string} */ lbl) => {
          inp.value = inp.value.trim();
          try { return parser.parse(inp.value); }
          catch (e) { inp.classList.add("lass-cell-error"); if (!firstErr) { firstErr = e; firstInp = inp; firstMsg = `${lbl}: ${/** @type {any} */ (e).message}`; } return null; }
        };
        if (st.mode === "combination" && st.cInput && st.dInput) { valC = readScalar(st.cInput, "Scalar c"); valD = readScalar(st.dInput, "Scalar d"); }
        const resA = st.inputA.validateAndParse(parser);
        if (!resA.ok && !firstErr) { firstErr = resA.error; firstInp = resA.input; firstMsg = `Matrix A, row ${resA.row}, column ${resA.col}: ${resA.error.message}`; }
        const resB = (st.mode === "combination" || st.mode === "multiply") ? st.inputB.validateAndParse(parser) : null;
        if (resB && !resB.ok && !firstErr) { firstErr = resB.error; firstInp = resB.input; firstMsg = `Matrix B, row ${resB.row}, column ${resB.col}: ${resB.error.message}`; }
        if (firstErr) { if (firstInp) firstInp.focus(); main.showToast(firstMsg, firstErr.code || "INVALID_INPUT"); return; }

        const matA = resA.matrix, matB = resB ? resB.matrix : null;
        if (st.mode === "combination") {
          const sumM = matrices.linearCombination(valC, matA, valD, matB, "+"), diffM = matrices.linearCombination(valC, matA, valD, matB, "-");
          const primary = st.combOp === "-" ? diffM : sumM, secondary = st.combOp === "-" ? sumM : diffM;
          const pSym = st.combOp === "-" ? "\u2212" : "+", sSym = st.combOp === "-" ? "+" : "\u2212";
          commitDock = () => {
            st.dockBadgeSlot.replaceChildren(el("span", "lass-badge lass-badge-neutral", `${primary.length} \u00d7 ${primary[0].length}`));
            st.resultGrid.replaceChildren(
              makeBlock(`Selected (${fmtFrac(valC)}A ${pSym} ${fmtFrac(valD)}B)`, renderDisplayMatrix(primary)),
              makeBlock(`Companion (${fmtFrac(valC)}A ${sSym} ${fmtFrac(valD)}B)`, renderDisplayMatrix(secondary)),
              makeBlock("Matrix Classes", renderClassTags(primary))
            );
            st.pipeCandidates = [{ label: `cA ${pSym} dB`, matrix: primary }];
          };
        } else if (st.mode === "multiply") {
          const cmp = matrices.compareProducts(matA, matB);
          let statusCls = "lass-badge lass-badge-neutral", statusText = "Neither Product Defined";
          if (cmp.areEqual) { statusCls = "lass-badge lass-badge-matcha"; statusText = "Commutative (AB = BA)"; }
          else if (cmp.bothCompatible && cmp.sameProductDimensions) statusText = "Non-Commutative (AB \u2260 BA)";
          else if (cmp.bothCompatible) statusText = "Non-Commutative \u2014 Distinct Dimensions";
          else if (cmp.abCompatible || cmp.baCompatible) statusText = "One-Sided Product Defined";
          commitDock = () => {
            st.dockBadgeSlot.replaceChildren(el("span", statusCls, statusText));
            const sideGrid = el("div", "lass-ab-ba-grid");
            const prodCard = (/** @type {string} */ label, /** @type {boolean} */ ok, /** @type {any[][] | null} */ prod, /** @type {number} */ lC, /** @type {number} */ rR) => {
              const card = el("div", "lass-product-card"), head = el("div", "lass-product-card-head");
              head.append(el("span", "lass-product-title", label), el("span", ok && prod ? "lass-badge lass-badge-matcha" : "lass-badge lass-badge-neutral", ok && prod ? `Defined (${prod.length} \u00d7 ${prod[0].length})` : "Undefined"));
              card.appendChild(head);
              if (ok && prod) card.append(renderDisplayMatrix(prod), renderClassTags(prod));
              else card.appendChild(el("div", "lass-product-note", `Inner dimensions do not match (${lC} \u2260 ${rR}).`));
              return card;
            };
            sideGrid.append(prodCard("Product AB", cmp.abCompatible, cmp.AB, cmp.dimA.cols, cmp.dimB.rows), prodCard("Product BA", cmp.baCompatible, cmp.BA, cmp.dimB.cols, cmp.dimA.rows));
            st.resultGrid.replaceChildren(sideGrid);
            st.pipeCandidates = [];
            if (cmp.AB) st.pipeCandidates.push({ label: "AB", matrix: cmp.AB });
            if (cmp.BA) st.pipeCandidates.push({ label: "BA", matrix: cmp.BA });
          };
        } else if (st.mode === "power") {
          const k = st.expStepper.getValue(), powM = matrices.power(matA, k);
          commitDock = () => {
            st.dockBadgeSlot.replaceChildren(el("span", "lass-badge lass-badge-neutral", `${powM.length} \u00d7 ${powM[0].length}`));
            st.resultGrid.replaceChildren(makeBlock(mathToken("A", String(k), "sup"), renderDisplayMatrix(powM)), makeBlock("Matrix Classes", renderClassTags(powM)));
            st.pipeCandidates = [{ label: `A^${k}`, matrix: powM }];
          };
        } else if (st.mode === "classify") {
          const transM = matrices.transpose(matA), trLabel = el("span", "", "Transpose ");
          trLabel.appendChild(mathToken("A", "T", "sup", "lass-sup-transpose"));
          commitDock = () => {
            st.dockBadgeSlot.replaceChildren(el("span", "lass-badge lass-badge-neutral", `A: ${matA.length} \u00d7 ${matA[0].length}`));
            st.resultGrid.replaceChildren(makeBlock("Matrix A Classes", renderClassTags(matA)), makeBlock(trLabel, renderDisplayMatrix(transM)), makeBlock("Transpose Classes", renderClassTags(transM)));
            st.pipeCandidates = [{ label: "Transpose", matrix: transM }];
          };
        }
      }
      glide(st.dockCard, () => {
        commitDock();
        st.hasSolved = true;
        clearStale(Boolean(pulse));
        renderSendBar();
      });
      if (pulse && wasEmpty) triggerEnter(st.resultGrid, "lass-result-enter");
      return true;
    } catch (err) {
      const e = /** @type {any} */ (err);
      main.showToast(e && e.message ? e.message : "Unable to evaluate matrix operation.", e && e.code ? e.code : "INVALID_INPUT");
      return false;
    }
  }

  /** @param {number} idx @param {boolean} animate */
  function loadPresetAt(idx, animate) {
    if (root.LASS && root.LASS.matrixMotion && st.combParamsEl) root.LASS.matrixMotion.cancel(st.combParamsEl);
    const count = root.LASS.presets.getPresetCount("matrices"), p = root.LASS.presets.getPreset("matrices", idx);
    st.presetIdx = idx; st.edited = false; st.combOp = "+";
    const apply = () => {
      if (st.cInput) st.cInput.value = String(p.c || "1");
      if (st.dInput) st.dInput.value = String(p.d || "1");
      if (st.expStepper) st.expStepper.setValue(Number(p.k || 2), true);
      if (st.idStepper && Array.isArray(p.A)) st.idStepper.setValue(p.A.length, true);
      setMode(p.mode || "multiply", false);
      st.inputA.setMatrix(p.A, { animate }); st.inputB.setMatrix(p.B, { animate });
      st.rail.setPresetMeta((idx % count) + 1, p.title);
    };
    if (animate) glide(st.inputCard, apply);
    else apply();
    solve(animate);
  }
  function handleClear() {
    const motion = root.LASS && root.LASS.matrixMotion ? root.LASS.matrixMotion : null;
    if (root.LASS && root.LASS.sfx) root.LASS.sfx.clear();
    clearAllErrors(); root.LASS.main.clearToast(); st.edited = true; st.combOp = "+";
    if (st.rail) st.rail.captionEl.textContent = "Cleared";
    if (st.cInput) st.cInput.value = "1";
    if (st.dInput) st.dInput.value = "1";
    syncModeVisibility();
    if (st.mode === "identity") st.idStepper.setValue(2, true);
    else {
      if (st.mode === "combination" && motion && typeof motion.waveClear === "function" && st.combParamsEl && st.cInput && st.dInput) {
        motion.waveClear(st.combParamsEl, [], {
          targets: [{ el: st.cInput, r: 0, c: 0, nextVal: "1" }, { el: st.dInput, r: 0, c: 1, nextVal: "1" }],
          silentSfx: true
        });
      }
      glide(st.inputCard, () => {
        const dA = st.inputA.getDimensions();
        if (st.mode === "power" && dA.rows !== dA.cols) st.inputA.resize(dA.rows, dA.rows, { animate: true });
        st.inputA.clear({ animate: true, silentSfx: true });
        if (st.mode === "combination") {
          const curA = st.inputA.getDimensions(), curB = st.inputB.getDimensions();
          if (curA.rows !== curB.rows || curA.cols !== curB.cols) st.inputB.resize(curA.rows, curA.cols, { animate: true });
        }
        st.inputB.clear({ animate: true, silentSfx: true });
      });
    }
    solve(true);
  }
  /** Load an external exact matrix cleanly into Matrix A. @param {Array<Array<any>>} M */
  function receiveMatrix(M) {
    if (!st.mounted || !st.inputA) return;
    const valid = root.LASS.matrices.validateMatrix(M, { maxRows: 6, maxCols: 6 });
    st.edited = true;
    if (st.rail && st.rail.captionEl) st.rail.captionEl.textContent = "Received Matrix";
    glide(st.inputCard, () => {
      if (st.mode === "identity") setMode("classify", false);
      clearAllErrors(); root.LASS.main.clearToast(); st.inputA.setMatrix(valid, { animate: true });
    });
    const r = valid.length, c = valid[0].length, dB = st.inputB.getDimensions();
    if (st.mode === "classify" || st.mode === "multiply" || (st.mode === "power" && r === c) || (st.mode === "combination" && dB.rows === r && dB.cols === c)) solve(true);
    else markStale();
  }

  /** @param {HTMLElement} section */
  function init(section) {
    if (st.mounted || !section) return;
    st.mounted = true;
    const { matrixInput } = root.LASS;
    const headBar = el("div", "lass-workspace-head"), pillBar = el("div", "lass-pill-bar");
    pillBar.setAttribute("role", "tablist"); pillBar.setAttribute("aria-label", "Matrix Operations");
    for (let i = 0; i < MODES.length; i++) {
      const m = MODES[i], btn = btnEl("lass-pill", m.label, () => setMode(m.id, true));
      btn.id = `lass-mat-tab-${m.id}`; btn.dataset.sfx = "custom"; btn.setAttribute("role", "tab"); btn.setAttribute("aria-controls", "lass-matrices-panel");
      st.modeButtons[m.id] = btn; pillBar.appendChild(btn);
    }
    pillBar.addEventListener("keydown", (e) => {
      const idx = MODES.findIndex((m) => m.id === st.mode);
      const next = e.key === "ArrowRight" ? (idx + 1) % MODES.length : e.key === "ArrowLeft" ? (idx - 1 + MODES.length) % MODES.length
        : e.key === "Home" ? 0 : e.key === "End" ? MODES.length - 1 : -1;
      if (next >= 0) { e.preventDefault(); setMode(MODES[next].id, true); st.modeButtons[MODES[next].id].focus(); }
    });
    headBar.appendChild(pillBar);

    const grid = el("div", "lass-matrices-grid"), inputCard = el("section", "lass-card"), inHeader = el("div", "lass-card-header"), tools = el("div", "lass-header-tools");
    st.inputCard = inputCard;
    grid.id = "lass-matrices-panel"; grid.setAttribute("role", "tabpanel"); st.panelEl = grid;
    st.powerParamsEl = el("div", "lass-matrix-params"); st.idParamsEl = el("div", "lass-matrix-params");
    st.expStepper = matrixInput.createStepper({ label: "Exponent k", ariaName: "exponent k", min: 1, max: 12, initial: 2, onChange: onUserEdit });
    st.idStepper = matrixInput.createStepper({ label: "Order n", ariaName: "identity order n", min: 1, max: 6, initial: 3, onChange: onUserEdit });
    st.powerParamsEl.appendChild(st.expStepper.root); st.idParamsEl.appendChild(st.idStepper.root);
    tools.append(st.powerParamsEl, st.idParamsEl); inHeader.append(el("h2", "lass-card-heading", "Matrix Inputs"), tools);

    const wbBody = el("div", "lass-workbench-body"), editors = el("div", "lass-editors-area");
    st.editorsEl = editors;
    st.rail = matrixInput.createControlRail({
      onSolve: () => { if (solve(true) && root.LASS && root.LASS.sfx) root.LASS.sfx.solve(); },
      onClear: () => handleClear(),
      onPreset: () => { if (root.LASS && root.LASS.sfx) root.LASS.sfx.preset(); loadPresetAt(st.edited ? st.presetIdx : (st.presetIdx + 1) % root.LASS.presets.getPresetCount("matrices"), true); }
    });
    st.rail.solveBtn.dataset.sfx = "custom";
    st.rail.presetBtn.dataset.sfx = "custom";
    st.rail.clearBtn.dataset.sfx = "custom";
    st.combParamsEl = el("div", "lass-matrix-params");
    st.cInput = makeScalarInput("1", "Scalar c"); st.dInput = makeScalarInput("1", "Scalar d");
    const opBar = el("div", "lass-pill-bar lass-pill-bar-compact"), cWrap = el("label", "lass-scalar-row"), dWrap = el("label", "lass-scalar-row");
    st.plusOpBtn = btnEl("lass-pill is-active", "cA + dB", () => { if (st.combOp !== "+") { st.combOp = "+"; syncModeVisibility(); onUserEdit(); } });
    st.minusOpBtn = btnEl("lass-pill", "cA \u2212 dB", () => { if (st.combOp !== "-") { st.combOp = "-"; syncModeVisibility(); onUserEdit(); } });
    opBar.append(st.plusOpBtn, st.minusOpBtn);
    cWrap.append(el("span", "lass-stepper-label", "Scalar c"), st.cInput); dWrap.append(el("span", "lass-stepper-label", "Scalar d"), st.dInput);
    st.combParamsEl.append(cWrap, opBar, dWrap);

    st.inputA = matrixInput.createMatrixInput({ name: "Matrix A", rows: 2, cols: 2, onEdit: onUserEdit, onSolve: () => { if (solve(true) && root.LASS && root.LASS.sfx) root.LASS.sfx.solve(); } });
    st.inputB = matrixInput.createMatrixInput({ name: "Matrix B", rows: 2, cols: 2, onEdit: onUserEdit, onSolve: () => { if (solve(true) && root.LASS && root.LASS.sfx) root.LASS.sfx.solve(); } });
    st.editHintEl = el("div", "lass-input-hint", "Integers, decimals, or fractions \u00b7 Arrow keys \u00b7 Enter to Solve");
    st.idNoteEl = el("div", "lass-input-hint", "Constructs the exact n \u00d7 n identity matrix with 1 on the main diagonal and 0 elsewhere.");
    editors.append(st.combParamsEl, st.inputA.root, st.inputB.root, st.editHintEl, st.idNoteEl);
    wbBody.append(st.rail.root, editors); inputCard.append(inHeader, wbBody);

    st.dockCard = el("section", "lass-card lass-answer-dock");
    const dockHeader = el("div", "lass-card-header");
    st.dockBadgeSlot = el("div", "lass-badge-row"); dockHeader.append(el("h2", "lass-card-heading", "Result"), st.dockBadgeSlot);
    st.staleBanner = el("div", "lass-stale-banner");
    st.staleBanner.setAttribute("aria-live", "polite");
    st.staleBanner.setAttribute("aria-hidden", "true");
    const staleInner = el("div", "lass-stale-banner-inner");
    staleInner.appendChild(el("div", "lass-stale-banner-pill", "Input changed \u2014 click Solve"));
    st.staleBanner.appendChild(staleInner);
    st.resultGrid = el("div", "lass-result-grid"); st.sendBar = el("div", "lass-send-bar"); st.sendBar.hidden = true;
    st.dockCard.append(dockHeader, st.staleBanner, st.resultGrid, st.sendBar);
    const leftCol = el("div", "lass-matrices-col"), rightCol = el("div", "lass-matrices-col");
    leftCol.appendChild(inputCard); rightCol.appendChild(st.dockCard);
    grid.append(leftCol, rightCol); section.replaceChildren(headBar, grid);
    loadPresetAt(0, false);
  }
  function onTabDeactivate() { if (root.LASS && root.LASS.matrixMotion) root.LASS.matrixMotion.cancel(); }
  const api = Object.freeze({ init, onTabActivate: () => {}, onTabDeactivate, receiveMatrix, solve });
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else { root.LASS = root.LASS || {}; root.LASS.tabMatrices = api; }
})(typeof globalThis !== "undefined" ? globalThis : window);
