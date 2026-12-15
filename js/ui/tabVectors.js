// @ts-check
/**
 * LASS Studio — Vectors Workspace UI (js/ui/tabVectors.js)
 * L1.1 & L1.2: Operations, Inner Products & Geometry, Linear Combination, Expression Evaluator, 2D Visuals.
 */
(function (root) {
  "use strict";
  const SUB_DIGITS = "\u2081\u2082\u2083\u2084\u2085", SVG_NS = "http://www.w3.org/2000/svg";

  /** Read live theme vector stroke and label colors from CSS tokens. */
  function readVectorColors() {
    const fallback = {
      accentDeep: "#2F6FD6", accentInk: "#1F56B0", accent: "#4E9AF1",
      matcha: "#569E74", matchaInk: "#255E3D",
      wisteria: "#7667C9", wisteriaInk: "#4A3A96",
      ochre: "#B06D28", amberInk: "#7D4914",
      inkSecondary: "#5F554F", vecB: "#322B28"
    };
    if (typeof document === "undefined" || typeof getComputedStyle !== "function" || !document.documentElement) return fallback;
    const cs = getComputedStyle(document.documentElement);
    const tok = (k, fb) => { const v = cs.getPropertyValue(k); return v && v.trim() ? v.trim() : fb; };
    const isDark = Boolean(document.documentElement.dataset && document.documentElement.dataset.theme === "dark");
    return {
      accentDeep: isDark ? tok("--lass-accent", "#6EB0FF") : tok("--lass-accent-deep", fallback.accentDeep),
      accentInk: tok("--lass-accent-ink", fallback.accentInk),
      accent: tok("--lass-accent", fallback.accent),
      matcha: tok("--lass-matcha", fallback.matcha),
      matchaInk: tok("--lass-matcha-ink", fallback.matchaInk),
      wisteria: tok("--lass-wisteria", fallback.wisteria),
      wisteriaInk: tok("--lass-wisteria-ink", fallback.wisteriaInk),
      ochre: tok("--lass-ochre", fallback.ochre),
      amberInk: tok("--lass-amber-ink", fallback.amberInk),
      inkSecondary: tok("--lass-ink-secondary", fallback.inkSecondary),
      vecB: tok("--lass-canvas-vec-b", tok("--lass-ink", fallback.vecB))
    };
  }

  /** Build faint decorative coordinate-axis SVG watermark for non-R^2 Cartesian Plane fallback. */
  function createAxisWatermark() {
    const svg = attr(document.createElementNS(SVG_NS, "svg"), [
      ["class", "lass-canvas-watermark"], ["width", "168"], ["height", "124"],
      ["viewBox", "0 0 168 124"], ["fill", "none"], ["aria-hidden", "true"]
    ]);
    const add = (tag, pairs) => svg.appendChild(attr(document.createElementNS(SVG_NS, tag), pairs));
    add("path", [["d", "M18 62H150M84 12V112"], ["stroke", "currentColor"], ["stroke-width", "1.5"], ["stroke-linecap", "round"]]);
    add("path", [["d", "M144 57L150 62L144 67M79 18L84 12L89 18"], ["stroke", "currentColor"], ["stroke-width", "1.5"], ["stroke-linecap", "round"], ["stroke-linejoin", "round"]]);
    add("path", [["d", "M42 58V66M63 58V66M105 58V66M126 58V66M80 34H88M80 48H88M80 76H88M80 90H88"], ["stroke", "currentColor"], ["stroke-width", "1.2"], ["stroke-linecap", "round"]]);
    add("path", [["d", "M84 62L122 30"], ["stroke", "currentColor"], ["stroke-width", "1.6"], ["stroke-dasharray", "3 3"], ["stroke-linecap", "round"]]);
    return svg;
  }
  /** @param {string} tag @param {string} [cls] @param {string} [text] */
  function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }
  const appendSub = (p, b, s) => p.append(document.createTextNode(b), el("sub", "", String(s)));
  const appendSup = (p, b, s) => p.append(document.createTextNode(b), el("sup", "", String(s)));
  const fmtNum = (x) => String(x).replace(/-/g, "\u2212");
  const fmtRad = (x) => String(x && typeof x === "object" && "text" in x ? x.text : x).replace(/sqrt\((\d+)\)/g, "\u221A$1").replace(/-/g, "\u2212");
  const fmtDec = (n) => (Math.abs(n) < 1e-12 ? 0 : n).toFixed(4).replace(/-/g, "\u2212");
  const badge = (txt, tone = "neutral") => el("span", `lass-badge lass-badge-${tone}`, txt);
  const buildVecVal = (v, fmt = fmtNum) => { const s = el("span", "lass-result-value"); s.append(document.createTextNode("[" + v.map(fmt).join(", ") + "]"), el("sup", "lass-sup-transpose", "T")); return s; };
  const addRow = (parent, lbl, ...vals) => { const item = el("div", "lass-result-item"); item.appendChild(typeof lbl === "string" ? el("span", "lass-result-label", lbl) : lbl); if (vals.length === 1) item.appendChild(vals[0]); else { const r = el("div", "lass-result-right"); r.append(...vals); item.appendChild(r); } parent.appendChild(item); return item; };
  const setHidden = (node, hide) => { node.hidden = hide; node.classList.toggle("lass-is-hidden", hide); };
  const resizeArr = (arr, dim) => Array.from({ length: dim }, (_, i) => (i < arr.length ? arr[i] : "0"));
  const clampPairKey = (key, k) => (key === "b" ? "b" : (Number.isInteger(Number(key.slice(1))) && Number(key.slice(1)) >= 0 && Number(key.slice(1)) < k ? key : "g0"));
  const pickPairVec = (key, gens, target) => (key === "b" ? target : (gens[Number(key.slice(1))] || gens[0]));
  const attr = (n, pairs) => { for (const [k, v] of pairs) n.setAttribute(k, v); return n; };

  function svgStepperBtn(isPlus, label) {
    const btn = /** @type {HTMLButtonElement} */ (attr(el("button", "lass-stepper-btn"), [["type", "button"], ["aria-label", label]]));
    const svg = attr(document.createElementNS(SVG_NS, "svg"), [["width", "14"], ["height", "14"], ["viewBox", "0 0 14 14"], ["fill", "none"], ["aria-hidden", "true"]]);
    svg.appendChild(attr(document.createElementNS(SVG_NS, "path"), [["d", isPlus ? "M3 7H11M7 3V11" : "M3 7H11"], ["stroke", "currentColor"], ["stroke-width", "1.8"], ["stroke-linecap", "round"]]));
    btn.appendChild(svg); return btn;
  }

  function makeStepper(labelText, minusLabel, plusLabel) {
    const group = el("div", "lass-stepper-group"), box = el("div", "lass-stepper"), dec = svgStepperBtn(false, minusLabel), val = el("span", "lass-stepper-val", "2"), inc = svgStepperBtn(true, plusLabel);
    box.append(dec, val, inc); group.append(el("span", "lass-stepper-label", labelText), box); return { group, dec, val, inc };
  }

  /** @param {HTMLElement} container */
  function init(container) {
    const { parser, vectors, presets, canvas2d, main } = root.LASS;
    const hasInner = !main || main.hasFeature("vectors.innerProduct"), hasExpr = !main || main.hasFeature("vectors.expression"), hasUnit = !main || main.hasFeature("vectors.unitCircle");
    const p0Ops = presets.getPreset("vectors", 0), p0Combo = presets.getPreset("vectors", 0), p0Expr = presets.getPreset("innerProduct", 0);
    const state = {
      mode: "ops",
      ops: { dim: p0Ops.dim, u: p0Ops.u, v: p0Ops.v, c: p0Ops.c, k: "1", presetIdx: 0, caption: p0Ops.title, edited: false, stale: false, solved: null },
      combo: { dim: p0Combo.dim, k: p0Combo.generators.length, generators: p0Combo.generators, target: p0Combo.target, pairA: "g0", pairB: p0Combo.generators.length > 1 ? "g1" : "b", presetIdx: 0, caption: p0Combo.title, edited: false, stale: false, solved: null },
      expr: { dim: p0Expr.dim, u: p0Expr.u, v: p0Expr.v, w: p0Expr.w, z: p0Expr.z, expression: p0Expr.expression, presetIdx: 0, caption: p0Expr.title, edited: false, stale: false, solved: null },
      visuals: { parallelogram: true, headToTail: false, unitCircle: false }
    };

    const head = el("div", "lass-workspace-head"), pillBar = attr(el("div", "lass-pill-bar"), [["role", "tablist"], ["aria-label", "Vector workspace modes"]]);
    const modes = [{ id: "ops", label: "Operations" }, { id: "combo", label: "Linear Combination" }];
    if (hasExpr) modes.push({ id: "expr", label: "Expression" });
    /** @type {Record<string, HTMLButtonElement>} */
    const pillBtns = {};
    modes.forEach((m, idx) => {
      const b = /** @type {HTMLButtonElement} */ (attr(el("button", "lass-pill", m.label), [["type", "button"], ["id", `lass-vec-tab-${m.id}`], ["role", "tab"], ["aria-controls", "lass-vectors-panel"], ["data-sfx", "custom"]]));
      b.addEventListener("click", () => switchMode(m.id));
      b.addEventListener("keydown", (e) => {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        e.preventDefault(); const next = modes[(idx + (e.key === "ArrowRight" ? 1 : modes.length - 1)) % modes.length]; switchMode(next.id); pillBtns[next.id].focus();
      });
      pillBtns[m.id] = b; pillBar.appendChild(b);
    });
    head.appendChild(pillBar);

    const grid = attr(el("div", "lass-vectors-grid"), [["id", "lass-vectors-panel"], ["role", "tabpanel"]]), leftCol = el("div", "lass-vectors-col"), rightCol = el("div", "lass-vectors-col");
    const inputCard = el("section", "lass-card"), inputHeader = el("div", "lass-card-header"), headerTools = el("div", "lass-header-tools");
    const dimStp = makeStepper("Dimension", "Decrease dimension", "Increase dimension"), genStp = makeStepper("Generators", "Decrease generator count", "Increase generator count");
    headerTools.append(dimStp.group, genStp.group); inputHeader.append(el("h2", "lass-card-heading", "Vector Inputs"), headerTools);

    const wbBody = el("div", "lass-workbench-body"), ctrlCol = el("div", "lass-controls-col"), presetGroup = el("div", "lass-preset-group");
    const solveBtn = /** @type {HTMLButtonElement} */ (attr(el("button", "lass-btn lass-btn-primary", "Solve"), [["type", "button"], ["data-sfx", "custom"]]));
    const presetBtn = /** @type {HTMLButtonElement} */ (attr(el("button", "lass-btn lass-btn-secondary", "Preset 1"), [["type", "button"], ["data-sfx", "custom"]]));
    const captionEl = el("div", "lass-preset-caption", p0Ops.title);
    const clearBtn = /** @type {HTMLButtonElement} */ (attr(el("button", "lass-btn lass-btn-ghost", "Clear"), [["type", "button"], ["data-sfx", "custom"]]));
    const editorsArea = el("div", "lass-editors-area");
    presetGroup.append(presetBtn, captionEl); ctrlCol.append(solveBtn, presetGroup, clearBtn); wbBody.append(ctrlCol, editorsArea); inputCard.append(inputHeader, wbBody);

    const dockCard = el("section", "lass-card lass-answer-dock"), dockHeader = el("div", "lass-card-header");
    dockHeader.appendChild(el("h2", "lass-card-heading", "Result"));
    const staleBanner = attr(el("div", "lass-stale-banner"), [["aria-live", "polite"], ["aria-hidden", "true"]]);
    const staleInner = el("div", "lass-stale-banner-inner");
    staleInner.appendChild(el("div", "lass-stale-banner-pill", "Input changed \u2014 click Solve"));
    staleBanner.appendChild(staleInner);
    const dockBody = el("div", "lass-result-grid"); dockCard.append(dockHeader, staleBanner, dockBody); leftCol.append(inputCard, dockCard);
    const canvasCard = el("section", "lass-card lass-canvas-card"), canvasHeader = el("div", "lass-card-header"), visualsBar = el("div", "lass-visuals-bar");
    const visualToggles = [["parallelogram", "Parallelogram"], ["headToTail", "Head-to-Tail"]];
    if (hasUnit) visualToggles.push(["unitCircle", "Unit Circle"]);
    for (const [key, lblText] of visualToggles) {
      const lbl = el("label", "lass-check-label"), cb = /** @type {HTMLInputElement} */ (el("input"));
      cb.type = "checkbox"; cb.checked = state.visuals[key]; cb.addEventListener("change", () => { state.visuals[key] = cb.checked; renderCanvas(true); });
      lbl.append(cb, document.createTextNode(lblText)); visualsBar.appendChild(lbl);
    }
    canvasHeader.append(el("h2", "lass-card-heading", "Cartesian Plane"), visualsBar);
    const canvasFrame = el("div", "lass-canvas-frame"), canvasEl = /** @type {HTMLCanvasElement} */ (attr(el("canvas", "lass-canvas"), [["role", "img"], ["aria-label", "2D Cartesian plane vector plot"]]));
    const noticeEl = attr(el("div", "lass-canvas-notice"), [["aria-hidden", "true"]]), noticeCopy = el("span", "lass-canvas-notice-copy");
    noticeCopy.appendChild(document.createTextNode("2D Cartesian Plane available for ")); appendSup(noticeCopy, "\u211D", "2"); noticeCopy.appendChild(document.createTextNode(" vectors"));
    noticeEl.append(createAxisWatermark(), noticeCopy); canvasFrame.append(canvasEl, noticeEl);
    const legendEl = el("div", "lass-legend"); canvasCard.append(canvasHeader, canvasFrame, legendEl); rightCol.appendChild(canvasCard);
    grid.append(leftCol, rightCol); container.append(head, grid);
    const viewport = canvas2d.createViewport(canvasFrame, canvasEl);
    /** @type {HTMLInputElement[][]} */ let cellGrid = [];
    /** @type {HTMLInputElement | null} */ let exprInputEl = null;
    /** @type {"ops" | "combo" | "expr" | null} */ let pendingClearMode = null;
    const activeState = () => (state.mode === "ops" ? state.ops : (state.mode === "combo" ? state.combo : state.expr));
    const glide = (/** @type {HTMLElement | null} */ node, /** @type {() => void} */ fn) => {
      if (main && typeof main.animateHeight === "function") main.animateHeight(node, fn);
      else fn();
    };
    const isCurrent2D = () => (state.mode !== "expr" ? activeState().dim === 2 : (state.expr.u.length === 2 && state.expr.v.length === 2 && state.expr.w.length === 2 && state.expr.z.length === 2 && (!state.expr.solved || state.expr.solved.res.kind === "scalar" || state.expr.solved.res.dim === 2)));
    const setStaleVisible = (/** @type {boolean} */ visible) => {
      staleBanner.classList.toggle("is-visible", visible);
      staleBanner.setAttribute("aria-hidden", String(!visible));
    };
    const setNoticeVisible = (/** @type {boolean} */ visible) => {
      noticeEl.classList.toggle("is-visible", visible);
      noticeEl.setAttribute("aria-hidden", String(!visible));
    };
    const markStale = () => {
      const st = activeState();
      st.stale = true; st.edited = true; st.caption = "Custom"; captionEl.textContent = "Custom";
      dockCard.classList.add("is-stale");
      setStaleVisible(true);
    };

    function createCell(val, colIdx, rowIdx, aria, onChange) {
      const inp = /** @type {HTMLInputElement} */ (attr(el("input", "lass-cell-input"), [["type", "text"], ["inputmode", "text"], ["autocomplete", "off"], ["spellcheck", "false"], ["aria-label", aria]]));
      inp.value = val; inp.addEventListener("focus", () => inp.select());
      inp.addEventListener("blur", () => { inp.value = inp.value.trim(); onChange(inp.value); });
      inp.addEventListener("input", () => { onChange(inp.value); inp.classList.remove("lass-cell-error"); markStale(); });
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); if (solveCurrent(true, true) && root.LASS && root.LASS.sfx) root.LASS.sfx.solve(); }
        else if (e.key === "ArrowUp" && rowIdx > 0) { e.preventDefault(); cellGrid[colIdx][rowIdx - 1].focus(); }
        else if (e.key === "ArrowDown" && rowIdx + 1 < cellGrid[colIdx].length) { e.preventDefault(); cellGrid[colIdx][rowIdx + 1].focus(); }
        else if (e.key === "ArrowLeft" && inp.selectionStart === 0 && inp.selectionEnd === 0 && colIdx > 0) { e.preventDefault(); cellGrid[colIdx - 1][Math.min(rowIdx, cellGrid[colIdx - 1].length - 1)].focus(); }
        else if (e.key === "ArrowRight" && inp.selectionStart === inp.value.length && inp.selectionEnd === inp.value.length && colIdx + 1 < cellGrid.length) { e.preventDefault(); cellGrid[colIdx + 1][Math.min(rowIdx, cellGrid[colIdx + 1].length - 1)].focus(); }
      });
      return inp;
    }

    function buildVectorBlock(vecArr, colIdx, base, sub, isTarget, onDimChange) {
      const block = el("div", "lass-vec-block"), headRow = el("div", "lass-vec-head"), name = el("div", "lass-vec-name");
      if (sub !== undefined) appendSub(name, base, sub); else name.textContent = base;
      headRow.appendChild(name);
      if (onDimChange) {
        const sel = /** @type {HTMLSelectElement} */ (attr(el("select", "lass-vec-dim-select"), [["aria-label", `Vector ${base} dimension`]]));
        for (let d = 1; d <= 6; d++) { const opt = /** @type {HTMLOptionElement} */ (el("option", "", String(d))); opt.value = String(d); sel.appendChild(opt); }
        sel.value = String(vecArr.length); sel.addEventListener("change", () => onDimChange(Number(sel.value))); headRow.appendChild(sel);
      }
      const bracket = el("div", isTarget ? "lass-vec-bracket lass-vec-bracket-target" : "lass-vec-bracket");
      const colInputs = vecArr.map((v, r) => { const inp = createCell(v, colIdx, r, `Vector ${sub !== undefined ? base + sub : base} component ${r + 1}`, (nv) => { vecArr[r] = nv; }); bracket.appendChild(inp); return inp; });
      cellGrid.push(colInputs); block.append(headRow, bracket); return block;
    }

    function makeScalarBlock(val, colIdx, labelText, ariaLabel, onChange) {
      const sw = el("div", "lass-vec-block"), sb = el("div", "lass-scalar-box"), inp = createCell(val, colIdx, 0, ariaLabel, onChange);
      sw.appendChild(el("div", "lass-vec-name", labelText)); cellGrid.push([inp]); sb.appendChild(inp); sw.appendChild(sb); return sw;
    }

    function renderEditors(animateResize) {
      const mutate = () => {
        cellGrid = []; exprInputEl = null; editorsArea.replaceChildren();
        const st = activeState();
        dimStp.val.textContent = (state.mode === "expr" && new Set([state.expr.u.length, state.expr.v.length, state.expr.w.length, state.expr.z.length]).size > 1) ? "Mixed" : String(st.dim); dimStp.dec.disabled = st.dim <= 1; dimStp.inc.disabled = st.dim >= 6;
        setHidden(genStp.group, state.mode !== "combo"); presetBtn.textContent = `Preset ${st.presetIdx + 1}`; captionEl.textContent = st.caption;
        const row = el("div", "lass-vec-row");
        if (state.mode === "ops") {
          row.append(buildVectorBlock(state.ops.u, 0, "u"), buildVectorBlock(state.ops.v, 1, "v"), makeScalarBlock(state.ops.c, 2, "Scalar c", "Scalar c", (nv) => { state.ops.c = nv; }));
          if (hasInner) row.appendChild(makeScalarBlock(state.ops.k, 3, "Length k", "Target length k", (nv) => { state.ops.k = nv; }));
        } else if (state.mode === "combo") {
          genStp.val.textContent = String(state.combo.k); genStp.dec.disabled = state.combo.k <= 1; genStp.inc.disabled = state.combo.k >= 5;
          for (let j = 0; j < state.combo.k; j++) row.appendChild(buildVectorBlock(state.combo.generators[j], j, "v", j + 1, false));
          row.append(attr(el("span", "lass-vec-sep", "="), [["aria-hidden", "true"]]), buildVectorBlock(state.combo.target, state.combo.k, "b", undefined, true));
        } else {
          ["u", "v", "w", "z"].forEach((key, idx) => row.appendChild(buildVectorBlock(state.expr[key], idx, key, undefined, false, (d) => { state.expr[key] = resizeArr(state.expr[key], d); markStale(); renderEditors(true); renderCanvas(false); })));
          const field = el("div", "lass-expr-field"), exprLbl = /** @type {HTMLLabelElement} */ (el("label", "lass-vec-name", "Expression")), exprInp = /** @type {HTMLInputElement} */ (attr(el("input", "lass-expr-input"), [["id", "lass-vec-expr-input"], ["type", "text"], ["inputmode", "text"], ["autocomplete", "off"], ["spellcheck", "false"], ["placeholder", "Enter expression using u, v, w, z, ., and ||u||"], ["aria-label", "Vector expression"]]));
          exprLbl.htmlFor = "lass-vec-expr-input"; exprInp.value = state.expr.expression;
          exprInp.addEventListener("input", () => { state.expr.expression = exprInp.value; exprInp.classList.remove("lass-cell-error"); markStale(); });
          exprInp.addEventListener("blur", () => { exprInp.value = exprInp.value.trim(); state.expr.expression = exprInp.value; });
          exprInp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); if (solveCurrent(true, true) && root.LASS && root.LASS.sfx) root.LASS.sfx.solve(); } });
          exprInputEl = exprInp; field.append(exprLbl, exprInp);
          editorsArea.append(row, field, el("div", "lass-input-hint", "Use +, \u2212, *, /, ^, (u.v)w, and ||u|| \u00B7 Powers 0 to 12 \u00B7 Enter to Solve"));
        }
        if (state.mode !== "expr") editorsArea.append(row, el("div", "lass-input-hint", "Integers, decimals, or fractions \u00B7 Enter to Solve"));
        const is2D = isCurrent2D();
        setHidden(visualsBar, !is2D); setNoticeVisible(!is2D);
      };
      if (animateResize) glide(inputCard, mutate);
      else mutate();
    }

    function solveCurrent(animate, pulseDock) {
      pendingClearMode = null;
      for (const col of cellGrid) for (const inp of col) inp.classList.remove("lass-cell-error");
      if (exprInputEl) exprInputEl.classList.remove("lass-cell-error");
      if (main) main.clearToast();
      /** @type {{ inp: HTMLInputElement | null, msg: string, code: string } | null} */
      let firstErr = null;
      const parseField = (raw, colIdx, r, fieldName) => {
        try { return parser.parse(raw); }
        catch (err) { const inp = cellGrid[colIdx] && cellGrid[colIdx][r] ? cellGrid[colIdx][r] : null; if (inp) inp.classList.add("lass-cell-error"); if (!firstErr) firstErr = { inp, msg: `${fieldName}: ${err.message || "Enter a valid integer, decimal, or fraction."}`, code: err.code || "INVALID_INPUT" }; return null; }
      };
      const parseCol = (arr, colIdx, name) => arr.map((v, r) => parseField(v, colIdx, r, `${name} component ${r + 1}`));
      try {
        if (state.mode === "ops") {
          const u = parseCol(state.ops.u, 0, "Vector u"), v = parseCol(state.ops.v, 1, "Vector v"), c = parseField(state.ops.c, 2, 0, "Scalar c"), k = hasInner ? parseField(state.ops.k, 3, 0, "Length k") : null;
          if (k && k.isNegative()) { const kInp = cellGrid[3] && cellGrid[3][0] ? cellGrid[3][0] : null; if (kInp) kInp.classList.add("lass-cell-error"); if (!firstErr) firstErr = { inp: kInp, msg: "Target length k must be non-negative.", code: "INVALID_INPUT" }; }
          if (firstErr) throw firstErr;
          const base = { dim: state.ops.dim, u, v, c, sum: vectors.add(u, v), diff: vectors.subtract(u, v), scaled: vectors.scalarMultiply(c, u), equal: vectors.equals(u, v) };
          if (hasInner) {
            const uZero = vectors.isZeroVector(u), vZero = vectors.isZeroVector(v);
            Object.assign(base, {
              k, uZero, vZero, dot: vectors.dotProduct(u, v), isOrth: vectors.isOrthogonal(u, v), normU: vectors.norm(u), normV: vectors.norm(v),
              unitU: uZero ? null : vectors.normalize(u), unitV: vZero ? null : vectors.normalize(v), scaledK: uZero ? null : vectors.scaleToLength(u, k),
              angle: (uZero || vZero) ? null : vectors.angleBetween(u, v), cs: vectors.verifyCauchySchwarz(u, v), tri: vectors.verifyTriangleInequality(u, v), pyth: vectors.verifyPythagorean(u, v)
            });
          }
          state.ops.solved = base; state.ops.stale = false;
        } else if (state.mode === "combo") {
          const gens = state.combo.generators.slice(0, state.combo.k).map((g, j) => parseCol(g, j, `Generator v${SUB_DIGITS[j]}`)), target = parseCol(state.combo.target, state.combo.k, "Target b");
          if (firstErr) throw firstErr;
          const lc = vectors.checkLinearCombination(gens, target);
          state.combo.pairA = clampPairKey(state.combo.pairA, gens.length); state.combo.pairB = clampPairKey(state.combo.pairB, gens.length);
          state.combo.solved = { dim: state.combo.dim, gens, target, lc, par: vectors.isParallel(pickPairVec(state.combo.pairA, gens, target), pickPairVec(state.combo.pairB, gens, target)) };
          state.combo.stale = false;
        } else {
          const u = parseCol(state.expr.u, 0, "Vector u"), v = parseCol(state.expr.v, 1, "Vector v"), w = parseCol(state.expr.w, 2, "Vector w"), z = parseCol(state.expr.z, 3, "Vector z");
          if (firstErr) throw firstErr;
          try { state.expr.solved = { expr: state.expr.expression.trim(), u, v, w, z, res: vectors.evaluateExpression(state.expr.expression, { u, v, w, z }) }; state.expr.stale = false; }
          catch (err) { if (exprInputEl) exprInputEl.classList.add("lass-cell-error"); throw { inp: exprInputEl, msg: err.message || "Invalid vector expression.", code: err.code || "INVALID_INPUT" }; }
        }
        const dockWasEmpty = dockBody.childElementCount === 0;
        renderDock(); renderCanvas(animate);
        if (pulseDock) {
          dockCard.classList.remove("lass-solve-pulse"); void dockCard.offsetWidth; dockCard.classList.add("lass-solve-pulse");
          if (dockWasEmpty) {
            dockBody.classList.remove("lass-result-enter"); void dockBody.offsetWidth; dockBody.classList.add("lass-result-enter");
          }
        }
        return true;
      } catch (err) {
        if (err && err.inp) err.inp.focus();
        if (main) main.showToast((err && err.msg) || (err && err.message) || "Invalid vector input.", (err && err.code) || "INVALID_INPUT");
        return false;
      }
    }

    function renderDock() {
      const st = activeState();
      glide(dockCard, () => {
        dockCard.classList.toggle("is-stale", st.stale); setStaleVisible(st.stale); dockBody.replaceChildren();
        if (!st.solved) { if (state.mode === "expr") addRow(dockBody, "Status", el("span", "lass-result-label", "Enter a vector expression and click Solve")); return; }
        if (state.mode === "ops") {
          const s = state.ops.solved;
          dockBody.appendChild(el("div", "lass-result-group-label", "Vector Arithmetic"));
          for (const [lbl, vec] of [["u + v", s.sum], ["u \u2212 v", s.diff], [`c u (c = ${fmtNum(s.c)})`, s.scaled]]) addRow(dockBody, lbl, buildVecVal(vec));
          addRow(dockBody, "Equality (u = v)", badge(s.equal ? "Equal" : "Not Equal", s.equal ? "matcha" : "neutral"));
          if (!hasInner) return;
          dockBody.appendChild(el("div", "lass-result-group-label", "Inner Product & Geometry"));
          addRow(dockBody, "Dot Product (u \u00B7 v)", el("span", "lass-result-value", fmtNum(s.dot)));
          const nTxt = (nm, r) => `||${nm}|| = ${fmtRad(r)}` + (r.isRational ? "" : ` (\u2248 ${fmtDec(r.approx)})`);
          addRow(dockBody, "Euclidean Norms", el("span", "lass-result-value", `${nTxt("u", s.normU)},  ${nTxt("v", s.normV)}`));
          addRow(dockBody, "Unit Vector of u", s.unitU ? buildVecVal(s.unitU.components, fmtRad) : badge("Undefined for Zero Vector"));
          addRow(dockBody, "Unit Vector of v", s.unitV ? buildVecVal(s.unitV.components, fmtRad) : badge("Undefined for Zero Vector"));
          addRow(dockBody, `Scale u to Length k (k = ${fmtNum(s.k)})`, s.scaledK ? buildVecVal(s.scaledK.components, fmtRad) : badge("Undefined for Zero Vector"));
          if (s.angle) {
            const radTxt = s.angle.degrees === 0 ? "0 radians" : (s.angle.degrees === 90 ? "\u03C0/2 radians" : (s.angle.degrees === 180 ? "\u03C0 radians" : `${fmtDec(s.angle.radians)} radians`));
            const degTxt = Number.isInteger(s.angle.degrees) ? String(s.angle.degrees) : fmtDec(s.angle.degrees), clsLbl = s.angle.classification === "right" ? "Right Angle" : (s.angle.classification === "acute" ? "Acute Angle" : "Obtuse Angle");
            addRow(dockBody, "Angle and Classification", el("span", "lass-result-value", `${degTxt}\u00B0 (${radTxt})`), badge(clsLbl, s.angle.isOrthogonal ? "matcha" : "neutral"), badge(s.isOrth ? "Orthogonal" : "Not Orthogonal", s.isOrth ? "matcha" : "neutral"));
          } else addRow(dockBody, "Angle and Classification", badge("Undefined for Zero Vector"), badge("Orthogonal", "matcha"));
          dockBody.appendChild(el("div", "lass-result-group-label", "Inequality & Orthogonal Verification"));
          addRow(dockBody, "Cauchy-Schwarz Inequality", el("span", "lass-result-value", `|u \u00B7 v| = ${fmtRad(s.cs.lhs)} ${s.cs.isEquality ? "=" : "\u2264"} ||u|| ||v|| = ${fmtRad(s.cs.rhs)}`), badge(s.cs.isEquality ? "Verified \u2014 Equality" : "Verified \u2014 Strict Inequality", "matcha"));
          addRow(dockBody, "Triangle Inequality", el("span", "lass-result-value", `||u + v|| = ${fmtRad(s.tri.sumNorm)} ${s.tri.isEquality ? "=" : "\u2264"} ${fmtRad(s.tri.uNorm)} + ${fmtRad(s.tri.vNorm)}`), badge(s.tri.isEquality ? "Verified \u2014 Equality" : "Verified \u2014 Strict Inequality", "matcha"));
          const pythVal = el("span", "lass-result-value");
          appendSup(pythVal, "||u + v||", "2"); pythVal.appendChild(document.createTextNode(` = ${fmtNum(s.pyth.lhsSq)} ${s.pyth.holds ? "=" : "\u2260"} `));
          appendSup(pythVal, "||u||", "2"); pythVal.appendChild(document.createTextNode(" + ")); appendSup(pythVal, "||v||", "2"); pythVal.appendChild(document.createTextNode(` = ${fmtNum(s.pyth.rhsSq)}`));
          addRow(dockBody, "Pythagorean Check", pythVal, badge(s.pyth.holds ? "Pythagorean Equality Holds" : "Not Orthogonal", s.pyth.holds ? "matcha" : "neutral"));
          return;
        }
        if (state.mode === "expr") {
          const { expr, res } = state.expr.solved, typeEl = el("span", "lass-result-value");
          const exprValEl = el("span", "lass-result-value");
          const sr = root.LASS && root.LASS.stepRenderer;
          if (sr && typeof sr.renderMathText === "function") exprValEl.appendChild(sr.renderMathText(fmtNum(expr)));
          else exprValEl.textContent = fmtNum(expr);
          addRow(dockBody, "Expression", exprValEl);
          if (res.kind === "scalar") typeEl.textContent = "Scalar"; else { typeEl.appendChild(document.createTextNode("Vector in ")); appendSup(typeEl, "\u211D", res.dim); }
          addRow(dockBody, "Result Type", typeEl, res.isRational ? badge("Exact Rational", "matcha") : (res.isExact ? badge("Exact Radical", "matcha") : badge("Numeric Approximation (4 Decimal Places)")));
          addRow(dockBody, "Value", res.kind === "scalar" ? el("span", "lass-result-value", res.isFallback ? fmtDec(res.approx) : fmtRad(res.text)) : buildVecVal(res.components, (c) => (c.isFallback ? fmtDec(c.approx) : fmtRad(c))));
          if (res.isExact && !res.isRational) addRow(dockBody, "Decimal Approximation", res.kind === "scalar" ? el("span", "lass-result-value", fmtDec(res.approx)) : buildVecVal(res.approx, fmtDec));
          return;
        }
        const s = state.combo.solved, badges = el("div", "lass-badge-row");
        badges.appendChild(badge(s.lc.isLinearCombination ? "Linear Combination" : "Not a Linear Combination", s.lc.isLinearCombination ? "matcha" : "coral"));
        if (s.lc.isLinearCombination) badges.appendChild(badge(s.lc.isUnique ? "Unique Weights" : "Non-Unique Weights"));
        addRow(dockBody, "Span Status", badges);
        const wVal = el("span", "lass-result-value");
        if (s.lc.isLinearCombination && s.lc.coefficients) s.lc.coefficients.forEach((coef, idx) => { if (idx > 0) wVal.appendChild(document.createTextNode(", ")); appendSub(wVal, "c", idx + 1); wVal.appendChild(document.createTextNode(` = ${fmtNum(coef)}`)); });
        else { wVal.appendChild(document.createTextNode("No weights satisfy ")); for (let j = 0; j < s.gens.length; j++) { if (j > 0) wVal.appendChild(document.createTextNode(" + ")); appendSub(wVal, "c", j + 1); appendSub(wVal, "v", j + 1); } wVal.appendChild(document.createTextNode(" = b")); }
        addRow(dockBody, "Weights", wVal);
        const matWrap = el("div", "lass-result-item lass-mini-matrix-wrap"), matBox = el("div", "lass-mini-matrix-box"), table = el("table", "lass-mini-matrix");
        matWrap.appendChild(el("span", "lass-result-label", "Reduced Row Echelon Form"));
        for (const rRow of s.lc.rrefMatrix) { const tr = el("tr"); rRow.forEach((cell, cIdx) => tr.appendChild(el("td", cIdx === s.gens.length ? "lass-aug-col" : "", fmtNum(cell)))); table.appendChild(tr); }
        matBox.appendChild(table); matWrap.appendChild(matBox); dockBody.appendChild(matWrap);
        const parBox = el("div", "lass-result-item"), parCtrl = el("div", "lass-parallel-bar"), parBadge = badge(s.par.label, s.par.isParallel ? "matcha" : "neutral");
        parCtrl.appendChild(el("span", "lass-result-label", "Parallel Check"));
        const updatePar = () => { s.par = vectors.isParallel(pickPairVec(state.combo.pairA, s.gens, s.target), pickPairVec(state.combo.pairB, s.gens, s.target)); parBadge.textContent = s.par.label; parBadge.className = `lass-badge lass-badge-${s.par.isParallel ? "matcha" : "neutral"}`; };
        const makeSel = (curKey, ariaLbl, onChange) => {
          const sel = /** @type {HTMLSelectElement} */ (attr(el("select", "lass-select"), [["aria-label", ariaLbl]]));
          for (let j = 0; j < s.gens.length; j++) { const opt = /** @type {HTMLOptionElement} */ (el("option", "", `v${SUB_DIGITS[j]}`)); opt.value = `g${j}`; sel.appendChild(opt); }
          const bOpt = /** @type {HTMLOptionElement} */ (el("option", "", "b")); bOpt.value = "b"; sel.appendChild(bOpt);
          sel.value = clampPairKey(curKey, s.gens.length); sel.addEventListener("change", () => onChange(sel.value)); return sel;
        };
        parCtrl.append(makeSel(state.combo.pairA, "First vector for parallel check", (v) => { state.combo.pairA = v; updatePar(); }), el("span", "lass-result-label", "and"), makeSel(state.combo.pairB, "Second vector for parallel check", (v) => { state.combo.pairB = v; updatePar(); }));
        parBox.append(parCtrl, parBadge); dockBody.appendChild(parBox);
      });
    }

    function renderCanvas(animate) {
      const st = activeState(), is2D = isCurrent2D();
      const showUnitCircle = Boolean(hasUnit && is2D && state.visuals.unitCircle);
      setHidden(visualsBar, !is2D); setNoticeVisible(!is2D); legendEl.replaceChildren();
      if (!st.solved || !is2D || (state.mode !== "expr" && st.solved.dim !== 2)) {
        canvasEl.setAttribute("aria-label", "2D Cartesian Plane available only for two-dimensional vectors");
        viewport.setScene({
          dim: is2D ? 2 : st.dim, aspectLock: true, vectors: [],
          unitCircle: showUnitCircle, unitCircleProgress: showUnitCircle ? 1 : 0,
          parallelogram: null, parallelogramProgress: 0,
          headToTail: [], headToTailProgress: 0,
          angleArc: null, angleArcProgress: 0
        }, { animate: false }); return;
      }
      const c = readVectorColors();
      const palette = [c.accentDeep, c.matcha, c.ochre, c.inkSecondary, c.accent];
      const labelInks = [c.accentInk, c.matchaInk, c.amberInk, c.vecB, c.accentInk];
      const vecs = [], legendVecs = [], headToTail = [];
      let parallelogram = null, angleArc = null;
      if (state.mode === "ops") {
        const s = state.ops.solved, ux = s.u[0].toNumber(), uy = s.u[1].toNumber(), vx = s.v[0].toNumber(), vy = s.v[1].toNumber();
        const vecU = { id: "u", x: ux, y: uy, color: c.accentDeep, labelColor: c.accentInk, label: "u" };
        const vecV = { id: "v", x: vx, y: vy, color: c.matcha, labelColor: c.matchaInk, label: "v" };
        const vecSum = { id: "sum", x: s.sum[0].toNumber(), y: s.sum[1].toNumber(), color: c.wisteria, labelColor: c.wisteriaInk, label: "u + v" };
        const vecCu = { id: "cu", x: s.scaled[0].toNumber(), y: s.scaled[1].toNumber(), color: c.ochre, labelColor: c.amberInk, label: "c u" };
        vecs.push(vecCu, vecSum, vecV, vecU);
        legendVecs.push(vecU, vecV, vecSum, vecCu);
        if (state.visuals.parallelogram) parallelogram = { u: [ux, uy], v: [vx, vy] };
        if (state.visuals.headToTail) headToTail.push({ from: [ux, uy], to: [ux + vx, uy + vy], color: c.matcha });
        if (hasInner && !s.uZero && !s.vZero && !(s.angle && s.angle.degrees === 0)) angleArc = { uId: "u", vId: "v", u: [ux, uy], v: [vx, vy], isOrthogonal: s.isOrth };
      } else if (state.mode === "combo") {
        const s = state.combo.solved;
        s.gens.forEach((g, idx) => vecs.push({ id: `g${idx}`, x: g[0].toNumber(), y: g[1].toNumber(), color: palette[idx % palette.length], labelColor: labelInks[idx % labelInks.length], label: "v" + SUB_DIGITS[idx], subBase: "v", subIdx: idx + 1 }));
        vecs.push({ id: "b", x: s.target[0].toNumber(), y: s.target[1].toNumber(), color: c.vecB, labelColor: c.vecB, label: "b" });
        legendVecs.push(...vecs);
        if (s.lc.isLinearCombination && s.lc.coefficients) {
          let curX = 0, curY = 0; const terms = [];
          s.lc.coefficients.forEach((coef, idx) => { const tx = coef.toNumber() * s.gens[idx][0].toNumber(), ty = coef.toNumber() * s.gens[idx][1].toNumber(); terms.push([tx, ty]); if (state.visuals.headToTail) headToTail.push({ from: [curX, curY], to: [curX + tx, curY + ty], color: palette[idx % palette.length] }); curX += tx; curY += ty; });
          if (state.visuals.parallelogram && terms.length >= 2) parallelogram = { u: terms[0], v: terms[1] };
        }
      } else {
        const s = state.expr.solved;
        [["u", c.accentDeep, c.accentInk], ["v", c.matcha, c.matchaInk], ["w", c.ochre, c.amberInk], ["z", c.inkSecondary, c.vecB]].forEach(([k, col, ink]) => vecs.push({ id: k, x: s[k][0].toNumber(), y: s[k][1].toNumber(), color: col, labelColor: ink, label: k }));
        if (s.res.kind === "vector" && s.res.dim === 2) vecs.push({ id: "res", x: s.res.approx[0], y: s.res.approx[1], color: c.accent, labelColor: c.accentInk, label: "Result" });
        legendVecs.push(...vecs);
      }
      canvasEl.setAttribute("aria-label", `2D Cartesian plane showing ${legendVecs.map((v) => v.label).join(", ")}`);
      for (const v of legendVecs) { const li = el("span", "lass-legend-item"), sw = el("span", "lass-legend-swatch"), txt = el("span"); sw.style.backgroundColor = v.color; if (v.subBase) appendSub(txt, v.subBase, v.subIdx); else txt.textContent = v.label; li.append(sw, txt); legendEl.appendChild(li); }
      viewport.setScene({
        dim: 2, aspectLock: true, vectors: vecs,
        parallelogram, parallelogramProgress: parallelogram ? 1 : 0,
        headToTail, headToTailProgress: headToTail.length > 0 ? 1 : 0,
        unitCircle: showUnitCircle, unitCircleProgress: showUnitCircle ? 1 : 0,
        angleArc, angleArcProgress: angleArc ? 1 : 0
      }, { animate });
    }

    function commitPendingClear() {
      const clearedMode = pendingClearMode;
      if (clearedMode === null) return;
      pendingClearMode = null;
      if (clearedMode === "expr") {
        state.expr.solved = null; state.expr.stale = false;
        if (state.mode === "expr") {
          if (main) main.clearToast();
          renderDock(); renderCanvas(false);
        }
      } else if (clearedMode === state.mode) {
        solveCurrent(false, false);
      } else {
        state[clearedMode].stale = true;
      }
    }

    function syncTabAria() { for (const m of modes) { const act = m.id === state.mode; pillBtns[m.id].classList.toggle("is-active", act); pillBtns[m.id].setAttribute("aria-selected", String(act)); pillBtns[m.id].tabIndex = act ? 0 : -1; } grid.setAttribute("aria-labelledby", `lass-vec-tab-${state.mode}`); }
    function switchMode(nextMode) {
      if (state.mode === nextMode) return;
      if (root.LASS && root.LASS.matrixMotion) root.LASS.matrixMotion.cancel(editorsArea);
      if (pendingClearMode !== null) commitPendingClear();
      state.mode = nextMode; syncTabAria(); renderEditors(true);
      if (root.LASS && root.LASS.sfx) root.LASS.sfx.tab();
      if (activeState().solved) { renderDock(); renderCanvas(false); } else solveCurrent(false, false);
    }
    function changeDim(delta) {
      const st = activeState(), next = Math.max(1, Math.min(6, st.dim + delta)); if (next === st.dim) return; st.dim = next;
      pendingClearMode = null;
      if (root.LASS && root.LASS.matrixMotion) root.LASS.matrixMotion.cancel(editorsArea);
      if (state.mode === "ops") { state.ops.u = resizeArr(state.ops.u, next); state.ops.v = resizeArr(state.ops.v, next); }
      else if (state.mode === "combo") { state.combo.generators = state.combo.generators.map((g) => resizeArr(g, next)); state.combo.target = resizeArr(state.combo.target, next); }
      else for (const k of ["u", "v", "w", "z"]) state.expr[k] = resizeArr(state.expr[k], next);
      markStale(); renderEditors(true); renderCanvas(false);
    }

    dimStp.dec.addEventListener("click", () => changeDim(-1)); dimStp.inc.addEventListener("click", () => changeDim(1));
    genStp.dec.addEventListener("click", () => { if (state.combo.k > 1) { pendingClearMode = null; if (root.LASS && root.LASS.matrixMotion) root.LASS.matrixMotion.cancel(editorsArea); state.combo.k--; markStale(); renderEditors(true); } });
    genStp.inc.addEventListener("click", () => { if (state.combo.k < 5) { pendingClearMode = null; if (root.LASS && root.LASS.matrixMotion) root.LASS.matrixMotion.cancel(editorsArea); state.combo.k++; while (state.combo.generators.length < state.combo.k) state.combo.generators.push(resizeArr([], state.combo.dim)); markStale(); renderEditors(true); } });
    solveBtn.addEventListener("click", () => { if (solveCurrent(true, true) && root.LASS && root.LASS.sfx) root.LASS.sfx.solve(); });
    presetBtn.addEventListener("click", () => {
      pendingClearMode = null;
      if (root.LASS && root.LASS.matrixMotion) root.LASS.matrixMotion.cancel(editorsArea);
      if (root.LASS && root.LASS.sfx) root.LASS.sfx.preset();
      const grp = state.mode === "expr" ? "innerProduct" : "vectors", st = activeState(), nextIdx = st.edited ? st.presetIdx : (st.presetIdx + 1) % presets.getPresetCount(grp), p = presets.getPreset(grp, nextIdx), dimChanged = st.dim !== p.dim;
      st.presetIdx = nextIdx; st.dim = p.dim; st.caption = p.title; st.edited = false;
      if (state.mode === "ops") { state.ops.u = p.u; state.ops.v = p.v; state.ops.c = p.c; state.ops.k = "1"; }
      else if (state.mode === "combo") { state.combo.k = p.generators.length; state.combo.generators = p.generators; state.combo.target = p.target; state.combo.pairA = "g0"; state.combo.pairB = p.generators.length > 1 ? "g1" : "b"; }
      else { state.expr.u = p.u; state.expr.v = p.v; state.expr.w = p.w; state.expr.z = p.z; state.expr.expression = p.expression; }
      renderEditors(true); solveCurrent(true, false);
    });
    clearBtn.addEventListener("click", () => {
      const motion = root.LASS && root.LASS.matrixMotion ? root.LASS.matrixMotion : null;
      if (root.LASS && root.LASS.sfx) root.LASS.sfx.clear();
      const st = activeState(); st.edited = true; st.caption = "Cleared"; captionEl.textContent = "Cleared";
      /** @type {Array<{ el: HTMLInputElement, r: number, c: number, nextVal: string }>} */
      const targets = [];
      if (state.mode === "ops") {
        state.ops.u = resizeArr([], st.dim); state.ops.v = resizeArr([], st.dim); state.ops.c = "1"; state.ops.k = "1";
        for (let r = 0; r < st.dim; r++) {
          if (cellGrid[0] && cellGrid[0][r]) targets.push({ el: cellGrid[0][r], r, c: 0, nextVal: "0" });
          if (cellGrid[1] && cellGrid[1][r]) targets.push({ el: cellGrid[1][r], r, c: 1, nextVal: "0" });
        }
        if (cellGrid[2] && cellGrid[2][0]) targets.push({ el: cellGrid[2][0], r: 0, c: 2, nextVal: "1" });
        if (cellGrid[3] && cellGrid[3][0]) targets.push({ el: cellGrid[3][0], r: 0, c: 3, nextVal: "1" });
      } else if (state.mode === "combo") {
        state.combo.generators = Array.from({ length: state.combo.k }, () => resizeArr([], st.dim)); state.combo.target = resizeArr([], st.dim);
        for (let cIdx = 0; cIdx <= state.combo.k; cIdx++) {
          for (let r = 0; r < st.dim; r++) {
            if (cellGrid[cIdx] && cellGrid[cIdx][r]) targets.push({ el: cellGrid[cIdx][r], r, c: cIdx, nextVal: "0" });
          }
        }
      } else {
        for (const k of ["u", "v", "w", "z"]) state.expr[k] = resizeArr([], st.dim);
        state.expr.expression = "";
        for (let cIdx = 0; cIdx < cellGrid.length; cIdx++) {
          for (let r = 0; r < cellGrid[cIdx].length; r++) targets.push({ el: cellGrid[cIdx][r], r, c: cIdx, nextVal: "0" });
        }
        if (exprInputEl) targets.push({ el: exprInputEl, r: st.dim, c: 0, nextVal: "" });
      }
      const finishClear = () => {
        pendingClearMode = null;
        if (state.mode === "expr") {
          state.expr.solved = null; state.expr.stale = false;
          if (main) main.clearToast();
          renderDock(); renderCanvas(false);
          if (exprInputEl) exprInputEl.focus();
        } else {
          solveCurrent(true, false);
        }
      };
      if (motion && typeof motion.waveClear === "function" && targets.length > 0) {
        pendingClearMode = /** @type {"ops" | "combo" | "expr"} */ (state.mode);
        motion.waveClear(editorsArea, [], { targets, silentSfx: true, onSettled: finishClear });
      } else {
        pendingClearMode = null;
        renderEditors(false);
        finishClear();
      }
    });
    if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
      window.addEventListener("lass-theme-change", () => renderCanvas(false));
    }
    syncTabAria(); renderEditors(false); solveCurrent(false, false);
    return Object.freeze({
      onTabActivate: () => viewport.onTabActivate(),
      onTabDeactivate: () => {
        if (root.LASS && root.LASS.matrixMotion) root.LASS.matrixMotion.cancel(editorsArea);
        if (pendingClearMode !== null) commitPendingClear();
        viewport.cancelMorph(true);
      }
    });
  }
  let controller = null; root.LASS = root.LASS || {};
  root.LASS.tabVectors = Object.freeze({ init: (c) => { controller = init(c); return controller; }, onTabActivate: () => { if (controller) controller.onTabActivate(); }, onTabDeactivate: () => { if (controller) controller.onTabDeactivate(); } });
})(typeof globalThis !== "undefined" ? globalThis : window);