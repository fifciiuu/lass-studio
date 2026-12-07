// @ts-check
/**
 * LASS Studio — Vectors Workspace UI (js/ui/tabVectors.js)
 * L1.1: Operations (u+v, u-v, c*u, equality), Linear Combination + Parallel Check, 2D Visuals.
 */
(function (root) {
  "use strict";
  const PALETTE = ["#2F6FD6", "#569E74", "#B06D28", "#5F554F", "#4E9AF1"];
  const LABEL_INKS = ["#1F56B0", "#255E3D", "#7D4914", "#322B28", "#1F56B0"];
  const SUB_DIGITS = "\u2081\u2082\u2083\u2084\u2085";
  const SVG_NS = "http://www.w3.org/2000/svg";

  /** @param {string} tag @param {string} [cls] @param {string} [text] */
  function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }
  const appendSub = (p, b, s) => p.append(document.createTextNode(b), el("sub", "", String(s)));
  const appendSup = (p, b, s) => p.append(document.createTextNode(b), el("sup", "", String(s)));
  const fmtNum = (x) => x.toString().replace(/-/g, "\u2212");
  const buildVecVal = (v) => { const s = el("span", "lass-result-value"); s.append(document.createTextNode("[" + v.map(fmtNum).join(", ") + "]"), el("sup", "lass-sup-transpose", "T")); return s; };
  const setHidden = (node, hide) => { node.hidden = hide; node.classList.toggle("lass-is-hidden", hide); };
  const resizeArr = (arr, dim) => Array.from({ length: dim }, (_, i) => (i < arr.length ? arr[i] : "0"));
  const clampPairKey = (key, k) => (key === "b" ? "b" : (Number.isInteger(Number(key.slice(1))) && Number(key.slice(1)) >= 0 && Number(key.slice(1)) < k ? key : "g0"));
  const pickPairVec = (key, gens, target) => (key === "b" ? target : (gens[Number(key.slice(1))] || gens[0]));

  /** @param {boolean} isPlus @param {string} label */
  function svgStepperBtn(isPlus, label) {
    const btn = /** @type {HTMLButtonElement} */ (el("button", "lass-stepper-btn")); btn.type = "button"; btn.setAttribute("aria-label", label);
    const svg = document.createElementNS(SVG_NS, "svg"), p = document.createElementNS(SVG_NS, "path");
    for (const [k, v] of [["width", "14"], ["height", "14"], ["viewBox", "0 0 14 14"], ["fill", "none"], ["aria-hidden", "true"]]) svg.setAttribute(k, v);
    for (const [k, v] of [["d", isPlus ? "M3 7H11M7 3V11" : "M3 7H11"], ["stroke", "currentColor"], ["stroke-width", "1.8"], ["stroke-linecap", "round"]]) p.setAttribute(k, v);
    svg.appendChild(p); btn.appendChild(svg); return btn;
  }

  /** @param {string} labelText @param {string} minusLabel @param {string} plusLabel */
  function makeStepper(labelText, minusLabel, plusLabel) {
    const group = el("div", "lass-stepper-group"), box = el("div", "lass-stepper");
    const dec = svgStepperBtn(false, minusLabel), val = el("span", "lass-stepper-val", "2"), inc = svgStepperBtn(true, plusLabel);
    box.append(dec, val, inc); group.append(el("span", "lass-stepper-label", labelText), box); return { group, dec, val, inc };
  }

  /** @param {HTMLElement} container */
  function init(container) {
    const { parser, vectors, presets, canvas2d, main } = root.LASS;
    const p0Ops = presets.getPreset("vectors", 0), p0Combo = presets.getPreset("vectors", 0);
    const state = {
      mode: "ops",
      ops: { dim: p0Ops.dim, u: p0Ops.u, v: p0Ops.v, c: p0Ops.c, presetIdx: 0, caption: p0Ops.title, edited: false, stale: false, solved: null },
      combo: { dim: p0Combo.dim, k: p0Combo.generators.length, generators: p0Combo.generators, target: p0Combo.target, pairA: "g0", pairB: p0Combo.generators.length > 1 ? "g1" : "b", presetIdx: 0, caption: p0Combo.title, edited: false, stale: false, solved: null },
      visuals: { parallelogram: true, headToTail: false }
    };

    const head = el("div", "lass-workspace-head"), pillBar = el("div", "lass-pill-bar");
    pillBar.setAttribute("role", "tablist"); pillBar.setAttribute("aria-label", "Vector workspace modes");
    const modes = [{ id: "ops", label: "Operations" }, { id: "combo", label: "Linear Combination" }];
    if (main && main.hasFeature("vectors.expression")) modes.push({ id: "expr", label: "Expression" });
    /** @type {Record<string, HTMLButtonElement>} */
    const pillBtns = {};
    modes.forEach((m, idx) => {
      const b = /** @type {HTMLButtonElement} */ (el("button", "lass-pill", m.label));
      b.type = "button"; b.id = `lass-vec-tab-${m.id}`; b.setAttribute("role", "tab"); b.setAttribute("aria-controls", "lass-vectors-panel");
      b.addEventListener("click", () => switchMode(m.id));
      b.addEventListener("keydown", (e) => {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        e.preventDefault();
        const next = modes[(idx + (e.key === "ArrowRight" ? 1 : modes.length - 1)) % modes.length];
        switchMode(next.id); pillBtns[next.id].focus();
      });
      pillBtns[m.id] = b; pillBar.appendChild(b);
    });
    head.appendChild(pillBar);

    const grid = el("div", "lass-vectors-grid"), leftCol = el("div", "lass-vectors-col"), rightCol = el("div", "lass-vectors-col");
    grid.id = "lass-vectors-panel"; grid.setAttribute("role", "tabpanel");
    const inputCard = el("section", "lass-card"), inputHeader = el("div", "lass-card-header"), headerTools = el("div", "lass-header-tools");
    const dimStp = makeStepper("Dimension", "Decrease dimension", "Increase dimension");
    const genStp = makeStepper("Generators", "Decrease generator count", "Increase generator count");
    headerTools.append(dimStp.group, genStp.group);
    inputHeader.append(el("h2", "lass-card-heading", "Vector Inputs"), headerTools);

    const wbBody = el("div", "lass-workbench-body"), ctrlCol = el("div", "lass-controls-col"), presetGroup = el("div", "lass-preset-group");
    const solveBtn = /** @type {HTMLButtonElement} */ (el("button", "lass-btn lass-btn-primary", "Solve")); solveBtn.type = "button";
    const presetBtn = /** @type {HTMLButtonElement} */ (el("button", "lass-btn lass-btn-secondary", "Preset 1")); presetBtn.type = "button";
    const captionEl = el("div", "lass-preset-caption", p0Ops.title);
    const clearBtn = /** @type {HTMLButtonElement} */ (el("button", "lass-btn lass-btn-ghost", "Clear")); clearBtn.type = "button";
    const editorsArea = el("div", "lass-editors-area");
    presetGroup.append(presetBtn, captionEl); ctrlCol.append(solveBtn, presetGroup, clearBtn);
    wbBody.append(ctrlCol, editorsArea); inputCard.append(inputHeader, wbBody);

    const dockCard = el("section", "lass-card lass-answer-dock"), dockHeader = el("div", "lass-card-header");
    dockHeader.appendChild(el("h2", "lass-card-heading", "Result"));
    const staleBanner = el("div", "lass-stale-banner", "Input changed \u2014 click Solve"); setHidden(staleBanner, true);
    const dockBody = el("div", "lass-result-grid");
    dockCard.append(dockHeader, staleBanner, dockBody); leftCol.append(inputCard, dockCard);

    const canvasCard = el("section", "lass-card lass-canvas-card"), canvasHeader = el("div", "lass-card-header"), visualsBar = el("div", "lass-visuals-bar");
    for (const [key, lblText] of [["parallelogram", "Parallelogram"], ["headToTail", "Head-to-Tail"]]) {
      const lbl = el("label", "lass-check-label"), cb = /** @type {HTMLInputElement} */ (el("input"));
      cb.type = "checkbox"; cb.checked = state.visuals[key];
      cb.addEventListener("change", () => { state.visuals[key] = cb.checked; renderCanvas(false); });
      lbl.append(cb, document.createTextNode(lblText)); visualsBar.appendChild(lbl);
    }
    canvasHeader.append(el("h2", "lass-card-heading", "Visuals"), visualsBar);

    const canvasFrame = el("div", "lass-canvas-frame"), canvasEl = /** @type {HTMLCanvasElement} */ (el("canvas", "lass-canvas"));
    canvasEl.setAttribute("role", "img"); canvasEl.setAttribute("aria-label", "2D vector coordinate plot");
    const noticeEl = el("div", "lass-canvas-notice"), noticeCopy = el("span", "lass-canvas-notice-copy");
    noticeCopy.appendChild(document.createTextNode("2D preview available for ")); appendSup(noticeCopy, "\u211D", "2"); noticeCopy.appendChild(document.createTextNode(" vectors"));
    noticeEl.appendChild(noticeCopy); setHidden(noticeEl, true); canvasFrame.append(canvasEl, noticeEl);
    const legendEl = el("div", "lass-legend");
    canvasCard.append(canvasHeader, canvasFrame, legendEl); rightCol.appendChild(canvasCard); grid.append(leftCol, rightCol); container.append(head, grid);

    const viewport = canvas2d.createViewport(canvasFrame, canvasEl);
    /** @type {HTMLInputElement[][]} */
    let cellGrid = [];
    const activeState = () => (state.mode === "ops" ? state.ops : state.combo);
    const markStale = () => { const st = activeState(); st.stale = true; st.edited = true; st.caption = "Custom"; captionEl.textContent = "Custom"; dockCard.classList.add("is-stale"); setHidden(staleBanner, false); };

    function createCell(val, colIdx, rowIdx, aria, onChange) {
      const inp = /** @type {HTMLInputElement} */ (el("input", "lass-cell-input"));
      inp.type = "text"; inp.inputMode = "text"; inp.autocomplete = "off"; inp.spellcheck = false; inp.value = val; inp.setAttribute("aria-label", aria);
      inp.addEventListener("focus", () => inp.select());
      inp.addEventListener("blur", () => { inp.value = inp.value.trim(); onChange(inp.value); });
      inp.addEventListener("input", () => { onChange(inp.value); inp.classList.remove("lass-cell-error"); markStale(); });
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); solveCurrent(true, true); }
        else if (e.key === "ArrowUp" && rowIdx > 0) { e.preventDefault(); cellGrid[colIdx][rowIdx - 1].focus(); }
        else if (e.key === "ArrowDown" && rowIdx + 1 < cellGrid[colIdx].length) { e.preventDefault(); cellGrid[colIdx][rowIdx + 1].focus(); }
        else if (e.key === "ArrowLeft" && inp.selectionStart === 0 && inp.selectionEnd === 0 && colIdx > 0) { e.preventDefault(); cellGrid[colIdx - 1][Math.min(rowIdx, cellGrid[colIdx - 1].length - 1)].focus(); }
        else if (e.key === "ArrowRight" && inp.selectionStart === inp.value.length && inp.selectionEnd === inp.value.length && colIdx + 1 < cellGrid.length) { e.preventDefault(); cellGrid[colIdx + 1][Math.min(rowIdx, cellGrid[colIdx + 1].length - 1)].focus(); }
      });
      return inp;
    }

    function buildVectorBlock(vecArr, colIdx, base, sub, isTarget) {
      const block = el("div", "lass-vec-block"), name = el("div", "lass-vec-name");
      if (sub !== undefined) appendSub(name, base, sub); else name.textContent = base;
      const bracket = el("div", isTarget ? "lass-vec-bracket lass-vec-bracket-target" : "lass-vec-bracket");
      const colInputs = vecArr.map((v, r) => {
        const inp = createCell(v, colIdx, r, `Vector ${sub !== undefined ? base + sub : base} component ${r + 1}`, (nv) => { vecArr[r] = nv; });
        bracket.appendChild(inp); return inp;
      });
      cellGrid.push(colInputs); block.append(name, bracket); return block;
    }

    function renderEditors(animateResize) {
      cellGrid = []; editorsArea.replaceChildren();
      const st = activeState();
      dimStp.val.textContent = String(st.dim); dimStp.dec.disabled = st.dim <= 1; dimStp.inc.disabled = st.dim >= 6;
      setHidden(genStp.group, state.mode !== "combo");
      presetBtn.textContent = `Preset ${st.presetIdx + 1}`; captionEl.textContent = st.caption;
      const row = el("div", animateResize ? "lass-vec-row lass-resize-fade" : "lass-vec-row");
      if (state.mode === "ops") {
        row.append(buildVectorBlock(state.ops.u, 0, "u"), buildVectorBlock(state.ops.v, 1, "v"));
        const sw = el("div", "lass-vec-block"), sb = el("div", "lass-scalar-box");
        sw.appendChild(el("div", "lass-vec-name", "Scalar c"));
        const cInp = createCell(state.ops.c, 2, 0, "Scalar c", (nv) => { state.ops.c = nv; });
        cellGrid.push([cInp]); sb.appendChild(cInp); sw.appendChild(sb); row.appendChild(sw);
      } else {
        genStp.val.textContent = String(state.combo.k); genStp.dec.disabled = state.combo.k <= 1; genStp.inc.disabled = state.combo.k >= 5;
        for (let j = 0; j < state.combo.k; j++) row.appendChild(buildVectorBlock(state.combo.generators[j], j, "v", j + 1, false));
        const sep = el("span", "lass-vec-sep", "="); sep.setAttribute("aria-hidden", "true");
        row.append(sep, buildVectorBlock(state.combo.target, state.combo.k, "b", undefined, true));
      }
      editorsArea.append(row, el("div", "lass-input-hint", "Integers, decimals, or fractions \u00B7 Enter to Solve"));
      setHidden(visualsBar, st.dim !== 2); setHidden(noticeEl, st.dim === 2); canvasFrame.classList.toggle("is-non-2d", st.dim !== 2);
    }

    function solveCurrent(animate, pulseDock) {
      for (const col of cellGrid) for (const inp of col) inp.classList.remove("lass-cell-error");
      if (main) main.clearToast();
      /** @type {{ inp: HTMLInputElement | null, msg: string, code: string } | null} */
      let firstErr = null;
      const parseField = (raw, colIdx, r, fieldName) => {
        try { return parser.parse(raw); }
        catch (err) {
          const inp = cellGrid[colIdx] && cellGrid[colIdx][r] ? cellGrid[colIdx][r] : null;
          if (inp) inp.classList.add("lass-cell-error");
          if (!firstErr) firstErr = { inp, msg: `${fieldName}: ${err.message || "Enter a valid integer, decimal, or fraction."}`, code: err.code || "INVALID_INPUT" };
          return null;
        }
      };
      const parseCol = (arr, colIdx, name) => arr.map((v, r) => parseField(v, colIdx, r, `${name} component ${r + 1}`));
      try {
        if (state.mode === "ops") {
          const u = parseCol(state.ops.u, 0, "Vector u"), v = parseCol(state.ops.v, 1, "Vector v"), c = parseField(state.ops.c, 2, 0, "Scalar c");
          if (firstErr) throw firstErr;
          state.ops.solved = { dim: state.ops.dim, u, v, c, sum: vectors.add(u, v), diff: vectors.subtract(u, v), scaled: vectors.scalarMultiply(c, u), equal: vectors.equals(u, v) };
          state.ops.stale = false;
        } else {
          const gens = state.combo.generators.slice(0, state.combo.k).map((g, j) => parseCol(g, j, `Generator v${SUB_DIGITS[j]}`));
          const target = parseCol(state.combo.target, state.combo.k, "Target b");
          if (firstErr) throw firstErr;
          const lc = vectors.checkLinearCombination(gens, target);
          state.combo.pairA = clampPairKey(state.combo.pairA, gens.length); state.combo.pairB = clampPairKey(state.combo.pairB, gens.length);
          const par = vectors.isParallel(pickPairVec(state.combo.pairA, gens, target), pickPairVec(state.combo.pairB, gens, target));
          state.combo.solved = { dim: state.combo.dim, gens, target, lc, par }; state.combo.stale = false;
        }
        renderDock(); renderCanvas(animate);
        if (pulseDock) { dockCard.classList.remove("lass-solve-pulse"); void dockCard.offsetWidth; dockCard.classList.add("lass-solve-pulse"); }
      } catch (err) {
        if (err && err.inp) err.inp.focus();
        if (main) main.showToast((err && err.msg) || (err && err.message) || "Invalid vector input.", (err && err.code) || "INVALID_INPUT");
      }
    }

    function renderDock() {
      const st = activeState();
      dockCard.classList.toggle("is-stale", st.stale); setHidden(staleBanner, !st.stale); dockBody.replaceChildren();
      if (!st.solved) return;
      if (state.mode === "ops") {
        const s = state.ops.solved;
        for (const [lbl, vec] of [["u + v", s.sum], ["u \u2212 v", s.diff], [`c u (c = ${fmtNum(s.c)})`, s.scaled]]) {
          const item = el("div", "lass-result-item"); item.append(el("span", "lass-result-label", lbl), buildVecVal(vec)); dockBody.appendChild(item);
        }
        const eq = el("div", "lass-result-item");
        eq.append(el("span", "lass-result-label", "Equality (u = v)"), el("span", s.equal ? "lass-badge lass-badge-matcha" : "lass-badge lass-badge-neutral", s.equal ? "Equal" : "Not Equal"));
        dockBody.appendChild(eq); return;
      }
      const s = state.combo.solved, statusItem = el("div", "lass-result-item"), badges = el("div", "lass-badge-row");
      badges.appendChild(el("span", s.lc.isLinearCombination ? "lass-badge lass-badge-matcha" : "lass-badge lass-badge-coral", s.lc.isLinearCombination ? "Linear Combination" : "Not a Linear Combination"));
      if (s.lc.isLinearCombination) badges.appendChild(el("span", "lass-badge lass-badge-neutral", s.lc.isUnique ? "Unique Weights" : "Non-Unique Weights"));
      statusItem.append(el("span", "lass-result-label", "Span Status"), badges); dockBody.appendChild(statusItem);

      const wItem = el("div", "lass-result-item"), wVal = el("span", "lass-result-value");
      wItem.appendChild(el("span", "lass-result-label", "Weights"));
      if (s.lc.isLinearCombination && s.lc.coefficients) {
        s.lc.coefficients.forEach((coef, idx) => { if (idx > 0) wVal.appendChild(document.createTextNode(", ")); appendSub(wVal, "c", idx + 1); wVal.appendChild(document.createTextNode(` = ${fmtNum(coef)}`)); });
      } else {
        wVal.appendChild(document.createTextNode("No weights satisfy "));
        for (let j = 0; j < s.gens.length; j++) { if (j > 0) wVal.appendChild(document.createTextNode(" + ")); appendSub(wVal, "c", j + 1); appendSub(wVal, "v", j + 1); }
        wVal.appendChild(document.createTextNode(" = b"));
      }
      wItem.appendChild(wVal); dockBody.appendChild(wItem);

      const matWrap = el("div", "lass-result-item lass-mini-matrix-wrap"), matBox = el("div", "lass-mini-matrix-box"), table = el("table", "lass-mini-matrix");
      matWrap.appendChild(el("span", "lass-result-label", "Reduced Row Echelon Form"));
      for (const rRow of s.lc.rrefMatrix) {
        const tr = el("tr"); rRow.forEach((cell, cIdx) => tr.appendChild(el("td", cIdx === s.gens.length ? "lass-aug-col" : "", fmtNum(cell)))); table.appendChild(tr);
      }
      matBox.appendChild(table); matWrap.appendChild(matBox); dockBody.appendChild(matWrap);

      const parBox = el("div", "lass-result-item"), parCtrl = el("div", "lass-parallel-bar");
      parCtrl.appendChild(el("span", "lass-result-label", "Parallel Check"));
      const updatePar = () => { s.par = vectors.isParallel(pickPairVec(state.combo.pairA, s.gens, s.target), pickPairVec(state.combo.pairB, s.gens, s.target)); renderDock(); };
      const makeSel = (curKey, ariaLbl, onChange) => {
        const sel = /** @type {HTMLSelectElement} */ (el("select", "lass-select")); sel.setAttribute("aria-label", ariaLbl);
        for (let j = 0; j < s.gens.length; j++) { const opt = /** @type {HTMLOptionElement} */ (el("option", "", `v${SUB_DIGITS[j]}`)); opt.value = `g${j}`; sel.appendChild(opt); }
        const bOpt = /** @type {HTMLOptionElement} */ (el("option", "", "b")); bOpt.value = "b"; sel.appendChild(bOpt);
        sel.value = clampPairKey(curKey, s.gens.length); sel.addEventListener("change", () => onChange(sel.value)); return sel;
      };
      parCtrl.append(makeSel(state.combo.pairA, "First vector for parallel check", (v) => { state.combo.pairA = v; updatePar(); }), el("span", "lass-result-label", "and"), makeSel(state.combo.pairB, "Second vector for parallel check", (v) => { state.combo.pairB = v; updatePar(); }));
      parBox.append(parCtrl, el("span", s.par.isParallel ? "lass-badge lass-badge-matcha" : "lass-badge lass-badge-neutral", s.par.label));
      dockBody.appendChild(parBox);
    }

    function renderCanvas(animate) {
      const st = activeState();
      setHidden(visualsBar, st.dim !== 2); setHidden(noticeEl, st.dim === 2); canvasFrame.classList.toggle("is-non-2d", st.dim !== 2); legendEl.replaceChildren();
      if (!st.solved || st.dim !== 2 || st.solved.dim !== 2) {
        canvasEl.setAttribute("aria-label", "2D preview available only for two-dimensional vectors");
        viewport.setScene({ dim: st.dim, aspectLock: true, vectors: [] }, { animate: false }); return;
      }
      const vecs = [], headToTail = [];
      let parallelogram = null;
      if (state.mode === "ops") {
        const s = state.ops.solved, ux = s.u[0].toNumber(), uy = s.u[1].toNumber(), vx = s.v[0].toNumber(), vy = s.v[1].toNumber();
        vecs.push({ id: "u", x: ux, y: uy, color: "#2F6FD6", labelColor: "#1F56B0", label: "u" }, { id: "v", x: vx, y: vy, color: "#569E74", labelColor: "#255E3D", label: "v" },
          { id: "sum", x: s.sum[0].toNumber(), y: s.sum[1].toNumber(), color: "#4E9AF1", labelColor: "#1F56B0", label: "u + v" }, { id: "cu", x: s.scaled[0].toNumber(), y: s.scaled[1].toNumber(), color: "#B06D28", labelColor: "#7D4914", label: "c u" });
        if (state.visuals.parallelogram) parallelogram = { u: [ux, uy], v: [vx, vy] };
        if (state.visuals.headToTail) headToTail.push({ from: [ux, uy], to: [ux + vx, uy + vy], color: "#569E74" });
      } else {
        const s = state.combo.solved;
        s.gens.forEach((g, idx) => vecs.push({ id: `g${idx}`, x: g[0].toNumber(), y: g[1].toNumber(), color: PALETTE[idx % PALETTE.length], labelColor: LABEL_INKS[idx % LABEL_INKS.length], label: "v" + SUB_DIGITS[idx], subBase: "v", subIdx: idx + 1 }));
        vecs.push({ id: "b", x: s.target[0].toNumber(), y: s.target[1].toNumber(), color: "#322B28", labelColor: "#322B28", label: "b" });
        if (s.lc.isLinearCombination && s.lc.coefficients) {
          let curX = 0, curY = 0; const terms = [];
          s.lc.coefficients.forEach((coef, idx) => {
            const tx = coef.toNumber() * s.gens[idx][0].toNumber(), ty = coef.toNumber() * s.gens[idx][1].toNumber();
            terms.push([tx, ty]);
            if (state.visuals.headToTail) headToTail.push({ from: [curX, curY], to: [curX + tx, curY + ty], color: PALETTE[idx % PALETTE.length] });
            curX += tx; curY += ty;
          });
          if (state.visuals.parallelogram && terms.length >= 2) parallelogram = { u: terms[0], v: terms[1] };
        }
      }
      canvasEl.setAttribute("aria-label", `2D plot showing ${vecs.map((v) => v.label).join(", ")}`);
      for (const v of vecs) {
        const li = el("span", "lass-legend-item"), sw = el("span", "lass-legend-swatch"), txt = el("span"); sw.style.backgroundColor = v.color;
        if (v.subBase) appendSub(txt, v.subBase, v.subIdx); else txt.textContent = v.label;
        li.append(sw, txt); legendEl.appendChild(li);
      }
      viewport.setScene({ dim: 2, aspectLock: true, vectors: vecs, parallelogram, headToTail }, { animate });
    }

    function syncTabAria() {
      for (const m of modes) {
        const act = m.id === state.mode;
        pillBtns[m.id].classList.toggle("is-active", act); pillBtns[m.id].setAttribute("aria-selected", String(act)); pillBtns[m.id].tabIndex = act ? 0 : -1;
      }
      grid.setAttribute("aria-labelledby", `lass-vec-tab-${state.mode}`);
    }

    function switchMode(nextMode) {
      if (state.mode === nextMode) return;
      state.mode = nextMode; syncTabAria(); renderEditors(true);
      if (activeState().solved) { renderDock(); renderCanvas(false); } else solveCurrent(false, false);
    }

    function changeDim(delta) {
      const st = activeState(), next = Math.max(1, Math.min(6, st.dim + delta));
      if (next === st.dim) return;
      st.dim = next;
      if (state.mode === "ops") { state.ops.u = resizeArr(state.ops.u, next); state.ops.v = resizeArr(state.ops.v, next); }
      else { state.combo.generators = state.combo.generators.map((g) => resizeArr(g, next)); state.combo.target = resizeArr(state.combo.target, next); }
      markStale(); renderEditors(true); renderCanvas(false);
    }

    dimStp.dec.addEventListener("click", () => changeDim(-1));
    dimStp.inc.addEventListener("click", () => changeDim(1));
    genStp.dec.addEventListener("click", () => { if (state.combo.k > 1) { state.combo.k--; markStale(); renderEditors(true); } });
    genStp.inc.addEventListener("click", () => {
      if (state.combo.k < 5) {
        state.combo.k++;
        while (state.combo.generators.length < state.combo.k) state.combo.generators.push(resizeArr([], state.combo.dim));
        markStale(); renderEditors(true);
      }
    });
    solveBtn.addEventListener("click", () => solveCurrent(true, true));
    presetBtn.addEventListener("click", () => {
      const st = activeState(), nextIdx = st.edited ? st.presetIdx : (st.presetIdx + 1) % presets.getPresetCount("vectors");
      const p = presets.getPreset("vectors", nextIdx), dimChanged = st.dim !== p.dim;
      st.presetIdx = nextIdx; st.dim = p.dim; st.caption = p.title; st.edited = false;
      if (state.mode === "ops") { state.ops.u = p.u; state.ops.v = p.v; state.ops.c = p.c; }
      else { state.combo.k = p.generators.length; state.combo.generators = p.generators; state.combo.target = p.target; state.combo.pairA = "g0"; state.combo.pairB = p.generators.length > 1 ? "g1" : "b"; }
      renderEditors(dimChanged); solveCurrent(true, false);
    });
    clearBtn.addEventListener("click", () => {
      const st = activeState(); st.edited = true; st.caption = "Cleared";
      if (state.mode === "ops") { state.ops.u = resizeArr([], st.dim); state.ops.v = resizeArr([], st.dim); state.ops.c = "1"; }
      else { state.combo.generators = Array.from({ length: state.combo.k }, () => resizeArr([], st.dim)); state.combo.target = resizeArr([], st.dim); }
      renderEditors(false); solveCurrent(true, false);
    });

    syncTabAria(); renderEditors(false); solveCurrent(false, false);
    return Object.freeze({ onTabActivate: () => viewport.onTabActivate(), onTabDeactivate: () => viewport.cancelMorph(true) });
  }

  let controller = null;
  root.LASS = root.LASS || {};
  root.LASS.tabVectors = Object.freeze({ init: (c) => { controller = init(c); return controller; }, onTabActivate: () => { if (controller) controller.onTabActivate(); }, onTabDeactivate: () => { if (controller) controller.onTabDeactivate(); } });
})(typeof globalThis !== "undefined" ? globalThis : window);