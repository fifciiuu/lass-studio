// @ts-check
/**
 * LASS Studio — Vectors Workspace UI (js/ui/tabVectors.js)
 * L1.1: Operations (u+v, u-v, c*u, equality), Linear Combination + Parallel Check, 2D Visuals.
 */
(function (root) {
  "use strict";
  const PALETTE = ["#2F6FD6", "#569E74", "#B06D28", "#685E58", "#4E9AF1"];
  const SVG_NS = "http://www.w3.org/2000/svg";

  /** @param {string} tag @param {string} [cls] @param {string} [text] */
  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }
  const appendSub = (p, b, s) => p.append(document.createTextNode(b), el("sub", "", String(s)));
  const appendSup = (p, b, s) => p.append(document.createTextNode(b), el("sup", "", String(s)));
  const fmtVec = (v) => "[" + v.map((c) => c.toString()).join(", ") + "]";
  const resizeArr = (arr, dim) => Array.from({ length: dim }, (_, i) => (i < arr.length ? arr[i] : "0"));

  /** @param {boolean} isPlus @param {string} label */
  function svgStepperBtn(isPlus, label) {
    const btn = /** @type {HTMLButtonElement} */ (el("button", "lass-stepper-btn"));
    btn.type = "button"; btn.setAttribute("aria-label", label);
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("width", "14"); svg.setAttribute("height", "14"); svg.setAttribute("viewBox", "0 0 14 14");
    svg.setAttribute("fill", "none"); svg.setAttribute("aria-hidden", "true");
    const p = document.createElementNS(SVG_NS, "path");
    p.setAttribute("d", isPlus ? "M3 7H11M7 3V11" : "M3 7H11");
    p.setAttribute("stroke", "currentColor"); p.setAttribute("stroke-width", "1.8"); p.setAttribute("stroke-linecap", "round");
    svg.appendChild(p); btn.appendChild(svg);
    return btn;
  }

  /** @param {string} labelText @param {string} minusLabel @param {string} plusLabel */
  function makeStepper(labelText, minusLabel, plusLabel) {
    const group = el("div", "lass-stepper-group"), box = el("div", "lass-stepper");
    const dec = svgStepperBtn(false, minusLabel), val = el("span", "lass-stepper-val", "2"), inc = svgStepperBtn(true, plusLabel);
    box.append(dec, val, inc); group.append(el("span", "lass-stepper-label", labelText), box);
    return { group, dec, val, inc };
  }

  /** @param {HTMLElement} container */
  function init(container) {
    const { parser, vectors, presets, canvas2d, main } = root.LASS;
    const hasFeature = (k) => Boolean(main && main.hasFeature(k));
    const state = {
      mode: "ops",
      ops: { dim: 2, u: ["2", "1"], v: ["-1", "2"], c: "2", presetIdx: 0, caption: "Planar Span", stale: false, solved: null },
      combo: { dim: 2, k: 2, generators: [["2", "1"], ["-1", "2"]], target: ["3", "4"], pairA: 0, pairB: 1, presetIdx: 0, caption: "Planar Span", stale: false, solved: null },
      visuals: { parallelogram: true, headToTail: false }
    };

    const head = el("div", "lass-workspace-head"), pillBar = el("div", "lass-pill-bar");
    pillBar.setAttribute("role", "tablist");
    const modes = [{ id: "ops", label: "Operations" }, { id: "combo", label: "Linear Combination" }];
    if (hasFeature("vectors.expression")) modes.push({ id: "expr", label: "Expression" });
    /** @type {Record<string, HTMLButtonElement>} */
    const pillBtns = {};
    for (const m of modes) {
      const b = /** @type {HTMLButtonElement} */ (el("button", "lass-pill", m.label));
      b.type = "button"; b.setAttribute("role", "tab");
      b.addEventListener("click", () => switchMode(m.id));
      pillBtns[m.id] = b; pillBar.appendChild(b);
    }
    head.appendChild(pillBar);

    const grid = el("div", "lass-vectors-grid"), leftCol = el("div", "lass-vectors-col"), rightCol = el("div", "lass-vectors-col");
    const inputCard = el("section", "lass-card"), inputHeader = el("div", "lass-card-header"), headerTools = el("div", "lass-header-tools");
    const dimStp = makeStepper("Dimension", "Decrease dimension", "Increase dimension");
    const genStp = makeStepper("Vectors", "Decrease generator count", "Increase generator count");
    headerTools.append(dimStp.group, genStp.group);
    inputHeader.append(el("h2", "lass-card-heading", "Vector Inputs"), headerTools);

    const wbBody = el("div", "lass-workbench-body"), ctrlCol = el("div", "lass-controls-col");
    const solveBtn = /** @type {HTMLButtonElement} */ (el("button", "lass-btn lass-btn-primary", "Solve")); solveBtn.type = "button";
    const presetBtn = /** @type {HTMLButtonElement} */ (el("button", "lass-btn lass-btn-secondary", "Preset 1")); presetBtn.type = "button";
    const clearBtn = /** @type {HTMLButtonElement} */ (el("button", "lass-btn lass-btn-ghost", "Clear")); clearBtn.type = "button";
    const captionEl = el("div", "lass-preset-caption", "Planar Span"), editorsArea = el("div", "lass-editors-area");
    ctrlCol.append(solveBtn, presetBtn, clearBtn, captionEl);
    wbBody.append(ctrlCol, editorsArea); inputCard.append(inputHeader, wbBody);

    const dockCard = el("section", "lass-card lass-answer-dock"), dockHeader = el("div", "lass-card-header");
    dockHeader.appendChild(el("h2", "lass-card-heading", "Result"));
    const staleBanner = el("div", "lass-stale-banner", "Input changed — click Solve"); staleBanner.hidden = true;
    const dockBody = el("div", "lass-result-grid");
    dockCard.append(dockHeader, staleBanner, dockBody);
    leftCol.append(inputCard, dockCard);

    const canvasCard = el("section", "lass-card lass-canvas-card"), canvasHeader = el("div", "lass-card-header"), visualsBar = el("div", "lass-visuals-bar");
    for (const [key, lblText] of [["parallelogram", "Parallelogram"], ["headToTail", "Head-to-Tail"]]) {
      const lbl = el("label", "lass-check-label"), cb = /** @type {HTMLInputElement} */ (el("input"));
      cb.type = "checkbox"; cb.checked = state.visuals[key];
      cb.addEventListener("change", () => { state.visuals[key] = cb.checked; renderCanvas(false); });
      lbl.append(cb, document.createTextNode(lblText)); visualsBar.appendChild(lbl);
    }
    canvasHeader.append(el("h2", "lass-card-heading", "Visuals"), visualsBar);

    const canvasFrame = el("div", "lass-canvas-frame"), canvasEl = /** @type {HTMLCanvasElement} */ (el("canvas", "lass-canvas"));
    const noticeEl = el("div", "lass-canvas-notice");
    noticeEl.appendChild(document.createTextNode("2D preview available for "));
    appendSup(noticeEl, "\u211D", "2");
    noticeEl.appendChild(document.createTextNode(" vectors"));
    noticeEl.hidden = true;
    canvasFrame.append(canvasEl, noticeEl);
    const legendEl = el("div", "lass-legend");
    canvasCard.append(canvasHeader, canvasFrame, legendEl);
    rightCol.appendChild(canvasCard); grid.append(leftCol, rightCol); container.append(head, grid);

    const viewport = canvas2d.createViewport(canvasFrame, canvasEl);
    /** @type {HTMLInputElement[][]} */
    let cellGrid = [];
    const activeState = () => (state.mode === "ops" ? state.ops : state.combo);
    const markStale = () => { activeState().stale = true; dockCard.classList.add("is-stale"); staleBanner.hidden = false; };

    function createCell(val, colIdx, rowIdx, aria, onChange) {
      const inp = /** @type {HTMLInputElement} */ (el("input", "lass-cell-input"));
      inp.type = "text"; inp.inputMode = "text"; inp.autocomplete = "off"; inp.spellcheck = false;
      inp.value = val; inp.setAttribute("aria-label", aria);
      inp.addEventListener("focus", () => inp.select());
      inp.addEventListener("blur", () => { inp.value = inp.value.trim(); onChange(inp.value); });
      inp.addEventListener("input", () => { onChange(inp.value); inp.classList.remove("lass-cell-error"); markStale(); });
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); solveCurrent(true); }
        else if (e.key === "ArrowUp" && rowIdx > 0) { e.preventDefault(); cellGrid[colIdx][rowIdx - 1].focus(); }
        else if (e.key === "ArrowDown" && rowIdx + 1 < cellGrid[colIdx].length) { e.preventDefault(); cellGrid[colIdx][rowIdx + 1].focus(); }
        else if (e.key === "ArrowLeft" && inp.selectionStart === 0 && inp.selectionEnd === 0 && colIdx > 0) {
          e.preventDefault(); cellGrid[colIdx - 1][Math.min(rowIdx, cellGrid[colIdx - 1].length - 1)].focus();
        } else if (e.key === "ArrowRight" && inp.selectionStart === inp.value.length && inp.selectionEnd === inp.value.length && colIdx + 1 < cellGrid.length) {
          e.preventDefault(); cellGrid[colIdx + 1][Math.min(rowIdx, cellGrid[colIdx + 1].length - 1)].focus();
        }
      });
      return inp;
    }

    function buildVectorBlock(vecArr, colIdx, base, sub, isTarget) {
      const block = el("div", "lass-vec-block"), name = el("div", "lass-vec-name");
      if (sub !== undefined) appendSub(name, base, sub); else name.textContent = base;
      const bracket = el("div", isTarget ? "lass-vec-bracket lass-vec-bracket-target" : "lass-vec-bracket");
      const colInputs = vecArr.map((v, r) => {
        const inp = createCell(v, colIdx, r, `${base}${sub !== undefined ? sub : ""} component ${r + 1}`, (nv) => { vecArr[r] = nv; });
        bracket.appendChild(inp); return inp;
      });
      cellGrid.push(colInputs); block.append(name, bracket);
      return block;
    }

    function renderEditors(animateResize) {
      cellGrid = []; editorsArea.replaceChildren();
      const st = activeState();
      dimStp.val.textContent = String(st.dim); dimStp.dec.disabled = st.dim <= 1; dimStp.inc.disabled = st.dim >= 6;
      genStp.group.hidden = state.mode !== "combo";
      presetBtn.textContent = `Preset ${st.presetIdx + 1}`; captionEl.textContent = st.caption;
      const row = el("div", animateResize ? "lass-vec-row lass-resize-fade" : "lass-vec-row");
      if (state.mode === "ops") {
        row.append(buildVectorBlock(state.ops.u, 0, "u"), buildVectorBlock(state.ops.v, 1, "v"));
        const sw = el("div", "lass-vec-block");
        sw.appendChild(el("div", "lass-vec-name", "Scalar c"));
        const cInp = createCell(state.ops.c, 2, 0, "Scalar c", (nv) => { state.ops.c = nv; });
        cellGrid.push([cInp]); sw.appendChild(cInp); row.appendChild(sw);
      } else {
        genStp.val.textContent = String(state.combo.k);
        genStp.dec.disabled = state.combo.k <= 1; genStp.inc.disabled = state.combo.k >= 5;
        for (let j = 0; j < state.combo.k; j++) row.appendChild(buildVectorBlock(state.combo.generators[j], j, "v", j + 1, false));
        row.appendChild(buildVectorBlock(state.combo.target, state.combo.k, "b", undefined, true));
      }
      editorsArea.appendChild(row);
      visualsBar.hidden = st.dim !== 2; noticeEl.hidden = st.dim === 2;
    }

    function parseVec(rawVec, colIdx) {
      return rawVec.map((val, r) => {
        try { return parser.parse(val); }
        catch (err) { if (cellGrid[colIdx] && cellGrid[colIdx][r]) cellGrid[colIdx][r].classList.add("lass-cell-error"); throw err; }
      });
    }

    function solveCurrent(animate) {
      for (const col of cellGrid) for (const inp of col) inp.classList.remove("lass-cell-error");
      if (main) main.clearToast();
      try {
        if (state.mode === "ops") {
          const u = parseVec(state.ops.u, 0), v = parseVec(state.ops.v, 1);
          let c;
          try { c = parser.parse(state.ops.c); }
          catch (err) { if (cellGrid[2] && cellGrid[2][0]) cellGrid[2][0].classList.add("lass-cell-error"); throw err; }
          state.ops.solved = { dim: state.ops.dim, u, v, c, sum: vectors.add(u, v), diff: vectors.subtract(u, v), scaled: vectors.scalarMultiply(c, u), equal: vectors.equals(u, v) };
          state.ops.stale = false;
        } else {
          const gens = state.combo.generators.slice(0, state.combo.k).map((g, j) => parseVec(g, j));
          const target = parseVec(state.combo.target, state.combo.k), lc = vectors.checkLinearCombination(gens, target);
          if (state.combo.pairA > gens.length) state.combo.pairA = 0;
          if (state.combo.pairB > gens.length) state.combo.pairB = Math.min(1, gens.length);
          const allVecs = [...gens, target];
          state.combo.solved = { dim: state.combo.dim, gens, target, lc, par: vectors.isParallel(allVecs[state.combo.pairA], allVecs[state.combo.pairB]) };
          state.combo.stale = false;
        }
        renderDock(); renderCanvas(animate);
      } catch (err) {
        if (main) main.showToast(err.message || "Invalid vector input.", err.code || "INVALID_INPUT");
      }
    }

    function renderDock() {
      const st = activeState();
      dockCard.classList.toggle("is-stale", st.stale); staleBanner.hidden = !st.stale; dockBody.replaceChildren();
      if (!st.solved) return;
      if (state.mode === "ops") {
        const s = state.ops.solved;
        for (const [lbl, val] of [["u + v", fmtVec(s.sum)], ["u \u2212 v", fmtVec(s.diff)], [`c u (c = ${s.c.toString()})`, fmtVec(s.scaled)]]) {
          const item = el("div", "lass-result-item"); item.append(el("span", "lass-result-label", lbl), el("span", "lass-result-value", val)); dockBody.appendChild(item);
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
        s.lc.coefficients.forEach((coef, idx) => {
          if (idx > 0) wVal.appendChild(document.createTextNode(", "));
          appendSub(wVal, "c", idx + 1); wVal.appendChild(document.createTextNode(` = ${coef.toString()}`));
        });
      } else wVal.textContent = "No weights satisfy V c = b";
      wItem.appendChild(wVal); dockBody.appendChild(wItem);
      const matWrap = el("div", "lass-mini-matrix-wrap"), table = el("table", "lass-mini-matrix");
      matWrap.appendChild(el("span", "lass-result-label", "Reduced Row Echelon Form"));
      for (const rRow of s.lc.rrefMatrix) {
        const tr = el("tr"); rRow.forEach((cell, cIdx) => tr.appendChild(el("td", cIdx === s.gens.length ? "lass-aug-col" : "", cell.toString()))); table.appendChild(tr);
      }
      matWrap.appendChild(table); dockBody.appendChild(matWrap);
      const parBox = el("div", "lass-result-item"), parCtrl = el("div", "lass-parallel-bar");
      parCtrl.appendChild(el("span", "lass-result-label", "Parallel Check"));
      const makeSel = (curVal, onChange) => {
        const sel = /** @type {HTMLSelectElement} */ (el("select", "lass-select"));
        for (let j = 0; j < s.gens.length; j++) { const opt = /** @type {HTMLOptionElement} */ (el("option", "", `v${j + 1}`)); opt.value = String(j); sel.appendChild(opt); }
        const bOpt = /** @type {HTMLOptionElement} */ (el("option", "", "b")); bOpt.value = String(s.gens.length); sel.appendChild(bOpt);
        sel.value = String(curVal); sel.addEventListener("change", () => onChange(Number(sel.value))); return sel;
      };
      parCtrl.append(makeSel(state.combo.pairA, (v) => { state.combo.pairA = v; solveCurrent(false); }), el("span", "lass-result-label", "and"), makeSel(state.combo.pairB, (v) => { state.combo.pairB = v; solveCurrent(false); }));
      parBox.append(parCtrl, el("span", s.par.isParallel ? "lass-badge lass-badge-matcha" : "lass-badge lass-badge-neutral", s.par.label));
      dockBody.appendChild(parBox);
    }

    function renderCanvas(animate) {
      const st = activeState();
      visualsBar.hidden = st.dim !== 2; noticeEl.hidden = st.dim === 2; legendEl.replaceChildren();
      if (!st.solved || st.dim !== 2) { viewport.setScene({ dim: st.dim, aspectLock: true, vectors: [] }, { animate: false }); return; }
      const vecs = [], headToTail = [];
      let parallelogram = null;
      if (state.mode === "ops") {
        const s = state.ops.solved, ux = s.u[0].toNumber(), uy = s.u[1].toNumber(), vx = s.v[0].toNumber(), vy = s.v[1].toNumber();
        vecs.push({ id: "u", x: ux, y: uy, color: "#2F6FD6", label: "u" }, { id: "v", x: vx, y: vy, color: "#569E74", label: "v" },
          { id: "sum", x: s.sum[0].toNumber(), y: s.sum[1].toNumber(), color: "#4E9AF1", label: "u + v" },
          { id: "cu", x: s.scaled[0].toNumber(), y: s.scaled[1].toNumber(), color: "#B06D28", label: "c u" });
        if (state.visuals.parallelogram) parallelogram = { u: [ux, uy], v: [vx, vy] };
        if (state.visuals.headToTail) headToTail.push({ from: [ux, uy], to: [ux + vx, uy + vy], color: "#569E74" });
      } else {
        const s = state.combo.solved;
        s.gens.forEach((g, idx) => vecs.push({ id: `g${idx}`, x: g[0].toNumber(), y: g[1].toNumber(), color: PALETTE[idx % PALETTE.length], label: `v${idx + 1}` }));
        vecs.push({ id: "b", x: s.target[0].toNumber(), y: s.target[1].toNumber(), color: "#322B28", label: "b" });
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
      for (const v of vecs) {
        const li = el("span", "lass-legend-item"), sw = el("span", "lass-legend-swatch");
        sw.style.backgroundColor = v.color; li.append(sw, document.createTextNode(v.label)); legendEl.appendChild(li);
      }
      viewport.setScene({ dim: 2, aspectLock: true, vectors: vecs, parallelogram, headToTail }, { animate });
    }

    function switchMode(nextMode) {
      if (state.mode === nextMode) return;
      state.mode = nextMode;
      for (const m of modes) pillBtns[m.id].classList.toggle("is-active", m.id === nextMode);
      renderEditors(true);
      if (activeState().solved) { renderDock(); renderCanvas(false); } else solveCurrent(false);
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
    solveBtn.addEventListener("click", () => solveCurrent(true));
    presetBtn.addEventListener("click", () => {
      const st = activeState(), p = presets.getPreset("vectors", st.presetIdx), dimChanged = st.dim !== p.dim;
      st.dim = p.dim; st.caption = p.title; st.presetIdx = (st.presetIdx + 1) % presets.getPresetCount("vectors");
      if (state.mode === "ops") { state.ops.u = p.u; state.ops.v = p.v; state.ops.c = p.c; }
      else {
        state.combo.k = p.generators.length; state.combo.generators = p.generators; state.combo.target = p.target;
        state.combo.pairA = 0; state.combo.pairB = Math.min(1, p.generators.length);
      }
      renderEditors(dimChanged); solveCurrent(true);
    });
    clearBtn.addEventListener("click", () => {
      const st = activeState();
      if (state.mode === "ops") { state.ops.u = resizeArr([], st.dim); state.ops.v = resizeArr([], st.dim); state.ops.c = "1"; }
      else { state.combo.generators = Array.from({ length: state.combo.k }, () => resizeArr([], st.dim)); state.combo.target = resizeArr([], st.dim); }
      renderEditors(false); solveCurrent(true);
    });

    pillBtns[state.mode].classList.add("is-active");
    renderEditors(false); solveCurrent(false);
    return Object.freeze({ onTabActivate: () => viewport.onTabActivate(), onTabDeactivate: () => viewport.cancelMorph(true) });
  }

  let controller = null;
  root.LASS = root.LASS || {};
  root.LASS.tabVectors = Object.freeze({
    init: (c) => { controller = init(c); return controller; },
    onTabActivate: () => { if (controller) controller.onTabActivate(); },
    onTabDeactivate: () => { if (controller) controller.onTabDeactivate(); }
  });
})(typeof globalThis !== "undefined" ? globalThis : window);
