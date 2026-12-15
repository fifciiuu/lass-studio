// @ts-check
/**
 * LASS Studio — Shared Editable Matrix Grid & Control Rail (js/ui/matrixInput.js)
 * Uniform 1..6 text-cell matrix editor with SVG steppers, top-left resize, keyboard nav, and odometer integration.
 */
(function (root) {
  "use strict";

  const MIN_DIM = 1, MAX_DIM = 6, SVG_NS = "http://www.w3.org/2000/svg";

  /** @param {number} n @param {number} lo @param {number} hi @returns {number} */
  function clampInt(n, lo, hi) {
    const v = Math.trunc(Number(n));
    return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo;
  }

  /** @param {string} tag @param {string} [cls] @param {string} [text] @returns {HTMLElement} */
  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  /** Pure inline SVG icon-only minus/plus button (zero text, zero title attribute). @param {"minus" | "plus"} kind @param {string} ariaLabel @returns {HTMLButtonElement} */
  function makeStepButton(kind, ariaLabel) {
    const btn = /** @type {HTMLButtonElement} */ (el("button", "lass-stepper-btn"));
    btn.type = "button"; btn.setAttribute("aria-label", ariaLabel);
    const svg = document.createElementNS(SVG_NS, "svg"), path = document.createElementNS(SVG_NS, "path");
    svg.setAttribute("width", "14"); svg.setAttribute("height", "14"); svg.setAttribute("viewBox", "0 0 14 14");
    svg.setAttribute("fill", "none"); svg.setAttribute("aria-hidden", "true");
    path.setAttribute("d", kind === "minus" ? "M3.5 7H10.5" : "M7 3.5V10.5M3.5 7H10.5");
    path.setAttribute("stroke", "currentColor"); path.setAttribute("stroke-width", "1.75"); path.setAttribute("stroke-linecap", "round");
    svg.appendChild(path); btn.appendChild(svg);
    return btn;
  }

  /** Reusable integer stepper with pure inline SVG minus/plus buttons. @param {{ label: string, ariaName?: string, min?: number, max?: number, initial?: number, onChange?: (val: number) => void }} opts */
  function createStepper(opts) {
    const min = opts.min !== undefined ? opts.min : MIN_DIM, max = opts.max !== undefined ? opts.max : MAX_DIM;
    let current = clampInt(opts.initial !== undefined ? opts.initial : min, min, max);
    const ariaTarget = opts.ariaName || opts.label;
    const group = el("div", "lass-stepper-group"), box = el("div", "lass-stepper"), valEl = el("span", "lass-stepper-val");
    const minusBtn = makeStepButton("minus", `Decrease ${ariaTarget}`), plusBtn = makeStepButton("plus", `Increase ${ariaTarget}`);
    box.append(minusBtn, valEl, plusBtn);
    group.append(el("span", "lass-stepper-label", opts.label), box);

    const syncUI = () => { valEl.textContent = String(current); minusBtn.disabled = current <= min; plusBtn.disabled = current >= max; };
    /** @param {number} next @param {boolean} [silent] */
    const setValue = (next, silent) => {
      const clamped = clampInt(next, min, max), changed = clamped !== current;
      current = clamped; syncUI();
      if (changed && !silent && typeof opts.onChange === "function") opts.onChange(current);
    };
    minusBtn.addEventListener("click", () => setValue(current - 1, false));
    plusBtn.addEventListener("click", () => setValue(current + 1, false));
    syncUI();
    return { root: group, getValue: () => current, setValue };
  }

  /** Canonical 104px stacked left control rail (Solve + Preset 1..5 with caption + Clear). @param {{ onSolve?: () => void, onPreset?: () => void, onClear?: () => void, presetNumber?: number, presetTitle?: string }} opts */
  function createControlRail(opts) {
    const col = el("div", "lass-controls-col");
    const solveBtn = /** @type {HTMLButtonElement} */ (el("button", "lass-btn lass-btn-primary", "Solve"));
    const presetGroup = el("div", "lass-preset-group");
    const presetBtn = /** @type {HTMLButtonElement} */ (el("button", "lass-btn lass-btn-secondary"));
    const captionEl = el("div", "lass-preset-caption");
    const clearBtn = /** @type {HTMLButtonElement} */ (el("button", "lass-btn lass-btn-ghost", "Clear"));
    solveBtn.type = presetBtn.type = clearBtn.type = "button";
    solveBtn.dataset.sfx = "custom";
    presetBtn.dataset.sfx = "custom";
    clearBtn.dataset.sfx = "custom";
    if (opts.onSolve) solveBtn.addEventListener("click", opts.onSolve);
    if (opts.onPreset) presetBtn.addEventListener("click", opts.onPreset);
    if (opts.onClear) clearBtn.addEventListener("click", opts.onClear);
    presetGroup.append(presetBtn, captionEl);
    col.append(solveBtn, presetGroup, clearBtn);

    /** @param {number} num @param {string} [shortTitle] */
    const setPresetMeta = (num, shortTitle) => {
      presetBtn.textContent = `Preset ${num}`;
      captionEl.textContent = shortTitle || "";
    };
    setPresetMeta(opts.presetNumber || 1, opts.presetTitle || "");
    return { root: col, solveBtn, presetBtn, clearBtn, captionEl, setPresetMeta };
  }

  /** Create a shared 1..6 editable matrix grid widget. @param {{ name?: string, labelNode?: Node, rows?: number, cols?: number, initialValues?: Array<Array<any>>, lockSquare?: boolean, withControls?: boolean, presetNumber?: number, presetTitle?: string, onEdit?: () => void, onSolve?: () => void, onPreset?: () => void, onClear?: () => void }} [options] */
  function createMatrixInput(options) {
    const opts = options || {};
    const matrixLabel = opts.name || "Matrix A";
    let rows = clampInt(opts.rows || (opts.initialValues ? opts.initialValues.length : 2), MIN_DIM, MAX_DIM);
    let cols = clampInt(opts.cols || (opts.initialValues && opts.initialValues[0] ? opts.initialValues[0].length : rows), MIN_DIM, MAX_DIM);
    if (opts.lockSquare) cols = rows;

    /** @type {HTMLElement[][]} */
    let cells = [];
    /** @type {HTMLInputElement[][]} */
    let inputs = [];
    /** @type {number[]} */
    let liveChars = [];
    /** @type {string[][] | null} */
    let pendingValues = null;
    /** @type {ReturnType<typeof setTimeout> | null} */
    let bracketAnimTimer = null;
    /** @type {((e: TransitionEvent) => void) | null} */
    let bracketEndHandler = null;

    const editorEl = el("div", "lass-matrix-editor");
    const headEl = el("div", "lass-matrix-editor-head");
    const titleEl = el("div", "lass-matrix-title");
    if (opts.labelNode) titleEl.appendChild(opts.labelNode);
    else titleEl.textContent = matrixLabel;

    const dimsEl = el("div", "lass-matrix-dims");
    const rowStepper = createStepper({
      label: opts.lockSquare ? "Order" : "Rows",
      ariaName: opts.lockSquare ? `${matrixLabel} order` : `${matrixLabel} rows`,
      initial: rows,
      onChange: (nextR) => resize(nextR, opts.lockSquare ? nextR : cols, { animate: true, triggerEdit: true })
    });
    const colStepper = opts.lockSquare ? null : createStepper({
      label: "Columns",
      ariaName: `${matrixLabel} columns`,
      initial: cols,
      onChange: (nextC) => resize(rows, nextC, { animate: true, triggerEdit: true })
    });
    dimsEl.appendChild(rowStepper.root);
    if (colStepper) dimsEl.appendChild(colStepper.root);
    headEl.append(titleEl, dimsEl);

    const scrollEl = el("div", "lass-matrix-scroll");
    const bracketEl = el("div", "lass-matrix-bracket");
    const gridEl = el("div", "lass-matrix-grid");
    bracketEl.appendChild(gridEl);
    scrollEl.appendChild(bracketEl);
    editorEl.append(headEl, scrollEl);

    const getMotion = () => (root.LASS && root.LASS.matrixMotion ? root.LASS.matrixMotion : null);
    const getMain = () => (root.LASS && root.LASS.main ? root.LASS.main : null);

    function clearBracketAnim() {
      if (bracketAnimTimer !== null) {
        clearTimeout(bracketAnimTimer);
        bracketAnimTimer = null;
      }
      if (bracketEndHandler && typeof bracketEl.removeEventListener === "function") {
        bracketEl.removeEventListener("transitionend", bracketEndHandler);
        bracketEndHandler = null;
      }
      bracketEl.style.transition = "";
      bracketEl.style.width = "";
      bracketEl.style.height = "";
      bracketEl.style.overflow = "";
    }

    /** @param {boolean} allowShrink */
    function syncColWidths(allowShrink) {
      const motion = getMotion();
      if (!motion) return;
      const vals = inputs.map((r) => r.map((inp) => inp.value));
      liveChars = motion.applyColWidths(gridEl, vals, allowShrink ? undefined : liveChars);
    }

    function clearErrors() {
      for (let r = 0; r < inputs.length; r++) {
        for (let c = 0; c < inputs[r].length; c++) inputs[r][c].classList.remove("lass-cell-error");
      }
    }

    /** @param {HTMLInputElement} [editedInp] */
    function notifyEdit(editedInp) {
      if (editedInp) editedInp.classList.remove("lass-cell-error");
      else clearErrors();
      if (typeof opts.onEdit === "function") opts.onEdit();
    }

    /** @param {number} r @param {number} c */
    function focusCell(r, c) {
      if (inputs[r] && inputs[r][c] && !inputs[r][c].readOnly) {
        inputs[r][c].focus();
        inputs[r][c].select();
      }
    }

    /** @param {number} r @param {number} c @param {string} val @param {boolean} animateEnter */
    function createCellNode(r, c, val, animateEnter) {
      const motion = getMotion();
      const cell = el("div", "lass-cell");
      if (motion) motion.placeCell(cell, r, c);
      else {
        cell.style.gridRow = String(r + 1);
        cell.style.gridColumn = String(c + 1);
        cell.dataset.row = String(r);
        cell.dataset.col = String(c);
      }
      cell.dataset.value = val;
      const inp = /** @type {HTMLInputElement} */ (el("input", "lass-cell-input"));
      inp.type = "text"; inp.inputMode = "text"; inp.autocomplete = "off"; inp.spellcheck = false;
      inp.dataset.row = String(r); inp.dataset.col = String(c);
      inp.setAttribute("aria-label", `${matrixLabel} row ${r + 1} column ${c + 1}`);
      inp.value = val;
      cell.appendChild(inp);
      if (animateEnter && (!motion || !motion.prefersReducedMotion())) {
        cell.classList.add("is-entering");
        let cleared = false;
        const doneEnter = () => {
          if (cleared) return;
          cleared = true;
          cell.classList.remove("is-entering");
          cell.removeEventListener("animationend", onEnd);
        };
        const onEnd = (/** @type {AnimationEvent} */ e) => { if (e.target === cell) doneEnter(); };
        cell.addEventListener("animationend", onEnd);
        setTimeout(doneEnter, 260);
      }
      return { cell, inp };
    }

    /** Zero-blink in-place diff-patch resize: keeps all surviving <input> nodes mounted untouched and smoothly glides brackets. @param {string[][]} values @param {boolean} animateEnter */
    function patchGrid(values, animateEnter) {
      pendingValues = null;
      const motion = getMotion();
      if (motion) motion.cancel(gridEl);
      const oldRows = cells.length;
      const oldCols = oldRows > 0 ? cells[0].length : 0;
      const targetR = values.length;
      const targetC = values[0].length;
      const dimChanged = oldRows > 0 && (targetR !== oldRows || targetC !== oldCols);
      const reduced = Boolean(motion && typeof motion.prefersReducedMotion === "function" && motion.prefersReducedMotion());
      const oldW = typeof bracketEl.offsetWidth === "number" ? bracketEl.offsetWidth : 0;
      const oldH = typeof bracketEl.offsetHeight === "number" ? bracketEl.offsetHeight : 0;
      clearBracketAnim();

      for (let r = 0; r < oldRows; r++) {
        for (let c = 0; c < oldCols; c++) {
          if ((r >= targetR || c >= targetC) && cells[r] && cells[r][c]) {
            cells[r][c].remove();
          }
        }
      }

      /** @type {HTMLElement[][]} */
      const nextCells = Array.from({ length: targetR }, () => new Array(targetC));
      /** @type {HTMLInputElement[][]} */
      const nextInputs = Array.from({ length: targetR }, () => new Array(targetC));

      for (let r = 0; r < targetR; r++) {
        for (let c = 0; c < targetC; c++) {
          const val = values[r][c];
          if (r < oldRows && c < oldCols && cells[r] && cells[r][c] && inputs[r] && inputs[r][c]) {
            const cell = cells[r][c];
            const inp = inputs[r][c];
            if (motion) motion.placeCell(cell, r, c);
            else {
              cell.style.gridRow = String(r + 1);
              cell.style.gridColumn = String(c + 1);
              cell.dataset.row = String(r);
              cell.dataset.col = String(c);
            }
            if (inp.value !== val) inp.value = val;
            cell.dataset.value = inp.value;
            nextCells[r][c] = cell;
            nextInputs[r][c] = inp;
          } else {
            const created = createCellNode(r, c, val, Boolean(animateEnter && oldRows > 0));
            gridEl.appendChild(created.cell);
            nextCells[r][c] = created.cell;
            nextInputs[r][c] = created.inp;
          }
        }
      }

      rows = targetR;
      cols = targetC;
      cells = nextCells;
      inputs = nextInputs;
      rowStepper.setValue(rows, true);
      if (colStepper) colStepper.setValue(cols, true);
      syncColWidths(true);

      if (animateEnter && dimChanged && !reduced && oldW > 0 && oldH > 0) {
        const newW = typeof bracketEl.offsetWidth === "number" ? bracketEl.offsetWidth : 0;
        const newH = typeof bracketEl.offsetHeight === "number" ? bracketEl.offsetHeight : 0;
        if (newW > 0 && newH > 0 && (oldW !== newW || oldH !== newH)) {
          const startFlip = () => {
            bracketEl.style.width = `${oldW}px`;
            bracketEl.style.height = `${oldH}px`;
            bracketEl.style.overflow = "hidden";
            void bracketEl.offsetWidth;
            bracketEl.style.transition = "width 200ms cubic-bezier(0.22, 1, 0.36, 1), height 200ms cubic-bezier(0.22, 1, 0.36, 1)";
            bracketEl.style.width = `${newW}px`;
            bracketEl.style.height = `${newH}px`;
            let settled = false;
            const finishFlip = () => {
              if (settled) return;
              settled = true;
              clearBracketAnim();
            };
            bracketEndHandler = (/** @type {TransitionEvent} */ e) => {
              if (e.target === bracketEl && (e.propertyName === "width" || e.propertyName === "height")) finishFlip();
            };
            if (typeof bracketEl.addEventListener === "function") bracketEl.addEventListener("transitionend", bracketEndHandler);
            bracketAnimTimer = setTimeout(finishFlip, 240);
          };
          const main = getMain();
          if (main && typeof main.deferAfterHeightMeasure === "function") main.deferAfterHeightMeasure(startFlip);
          else startFlip();
        }
      }
    }

    /** @param {number} nextR @param {number} nextC @param {{ animate?: boolean, triggerEdit?: boolean }} [cfg] */
    function resize(nextR, nextC, cfg) {
      const targetR = clampInt(nextR, MIN_DIM, MAX_DIM);
      const targetC = opts.lockSquare ? targetR : clampInt(nextC, MIN_DIM, MAX_DIM);
      if (targetR === rows && targetC === cols && inputs.length === rows) return;
      const nextVals = Array.from({ length: targetR }, (_, r) =>
        Array.from({ length: targetC }, (__, c) => {
          if (pendingValues && pendingValues[r] && pendingValues[r][c] !== undefined) {
            return String(pendingValues[r][c]);
          }
          return r < inputs.length && c < (inputs[0] ? inputs[0].length : 0) ? inputs[r][c].value : "0";
        })
      );
      patchGrid(nextVals, Boolean(!cfg || cfg.animate !== false));
      if (cfg && cfg.triggerEdit) notifyEdit();
    }

    /** @param {Array<Array<any>>} rawMatrix @param {{ animate?: boolean }} [cfg] */
    function setMatrix(rawMatrix, cfg) {
      if (!Array.isArray(rawMatrix) || rawMatrix.length === 0 || !Array.isArray(rawMatrix[0])) return;
      const nr = clampInt(rawMatrix.length, MIN_DIM, MAX_DIM);
      const nc = opts.lockSquare ? nr : clampInt(rawMatrix[0].length, MIN_DIM, MAX_DIM);
      const nextVals = Array.from({ length: nr }, (_, r) =>
        Array.from({ length: nc }, (__, c) => {
          const v = rawMatrix[r] && rawMatrix[r][c] !== undefined ? rawMatrix[r][c] : "0";
          return v !== null && typeof v === "object" && typeof v.toString === "function" ? v.toString() : String(v);
        })
      );
      clearErrors();
      const animate = !cfg || cfg.animate !== false;
      const motion = getMotion();
      if (nr === rows && nc === cols && inputs.length === rows) {
        if (animate && motion) {
          pendingValues = nextVals;
          motion.spinGrid(gridEl, nextVals, {
            shrinkAfterSpin: true,
            onSettled: () => {
              pendingValues = null;
              liveChars = motion.computeColChars(nextVals);
            }
          });
        } else {
          pendingValues = null;
          if (motion) motion.cancel(gridEl);
          for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++) { inputs[r][c].value = nextVals[r][c]; if (cells[r] && cells[r][c]) cells[r][c].dataset.value = nextVals[r][c]; }
          syncColWidths(true);
        }
      } else {
        patchGrid(nextVals, animate);
      }
    }

    /** @param {{ animate?: boolean, silentSfx?: boolean }} [cfg] */
    function clear(cfg) {
      const zeroVals = Array.from({ length: rows }, () => Array.from({ length: cols }, () => "0"));
      clearErrors();
      const motion = getMotion();
      const instant = Boolean(cfg && cfg.animate === false);
      if (motion && typeof motion.waveClear === "function") {
        pendingValues = instant ? null : zeroVals;
        motion.waveClear(gridEl, zeroVals, {
          shrinkAfterSpin: true,
          instant,
          silentSfx: Boolean(cfg && cfg.silentSfx),
          onSettled: () => {
            pendingValues = null;
            liveChars = motion.computeColChars(zeroVals);
          }
        });
      } else {
        pendingValues = null;
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { inputs[r][c].value = "0"; if (cells[r] && cells[r][c]) cells[r][c].dataset.value = "0"; }
        syncColWidths(true);
      }
    }

    /** @param {{ parse: (s: string) => any }} parserMod */
    function validateAndParse(parserMod) {
      /** @type {any[][]} */
      const matrix = Array.from({ length: rows }, () => new Array(cols));
      /** @type {any} */ let firstError = null;
      /** @type {HTMLInputElement | null} */ let firstInput = null;
      let firstRow = 1, firstCol = 1;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const inp = inputs[r][c];
          const usePending = Boolean(pendingValues && pendingValues[r] && pendingValues[r][c] !== undefined);
          const raw = usePending ? String(/** @type {string[][]} */ (pendingValues)[r][c]).trim() : inp.value.trim();
          if (!usePending) inp.value = raw;
          try { matrix[r][c] = parserMod.parse(raw); inp.classList.remove("lass-cell-error"); }
          catch (err) {
            inp.classList.add("lass-cell-error");
            if (!firstError) { firstError = err; firstInput = inp; firstRow = r + 1; firstCol = c + 1; }
          }
        }
      }
      return firstError
        ? { ok: false, error: firstError, input: firstInput, row: firstRow, col: firstCol, matrix: null }
        : { ok: true, error: null, input: null, row: 0, col: 0, matrix };
    }

    gridEl.addEventListener("focusin", (e) => { if (e.target instanceof HTMLInputElement && !e.target.readOnly) { pendingValues = null; e.target.select(); } });
    gridEl.addEventListener("focusout", (e) => { if (e.target instanceof HTMLInputElement && !e.target.readOnly) { e.target.value = e.target.value.trim(); syncColWidths(true); } });
    gridEl.addEventListener("input", (e) => { if (e.target instanceof HTMLInputElement && !e.target.readOnly) { pendingValues = null; syncColWidths(false); notifyEdit(e.target); } });
    gridEl.addEventListener("keydown", (e) => {
      if (!(e.target instanceof HTMLInputElement) || e.target.readOnly) return;
      const r = Number(e.target.dataset.row), c = Number(e.target.dataset.col);
      if (e.key === "Enter") { e.preventDefault(); e.target.value = e.target.value.trim(); if (opts.onSolve) opts.onSolve(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); if (r > 0) focusCell(r - 1, c); }
      else if (e.key === "ArrowDown") { e.preventDefault(); if (r + 1 < rows) focusCell(r + 1, c); }
      else if (e.key === "ArrowLeft" && e.target.selectionStart === 0 && e.target.selectionEnd === 0 && c > 0) {
        e.preventDefault(); focusCell(r, c - 1);
      } else if (e.key === "ArrowRight" && e.target.selectionStart === e.target.value.length && e.target.selectionEnd === e.target.value.length && c + 1 < cols) {
        e.preventDefault(); focusCell(r, c + 1);
      }
    });

    const seed = Array.from({ length: rows }, (_, r) =>
      Array.from({ length: cols }, (__, c) => String((opts.initialValues && opts.initialValues[r] && opts.initialValues[r][c]) ?? "0"))
    );
    patchGrid(seed, false);

    let rootEl = editorEl, rail = null;
    if (opts.withControls) {
      rail = createControlRail({
        onSolve: opts.onSolve, onPreset: opts.onPreset,
        onClear: () => { clear({ animate: true }); if (opts.onClear) opts.onClear(); },
        presetNumber: opts.presetNumber, presetTitle: opts.presetTitle
      });
      rootEl = el("div", "lass-workbench-body");
      rootEl.append(rail.root, editorEl);
    }
    return {
      root: rootEl, editorEl, gridEl, bracketEl, rail,
      getDimensions: () => ({ rows, cols }),
      getRawValues: () => inputs.map((row, r) => row.map((inp, c) =>
        (pendingValues && pendingValues[r] && pendingValues[r][c] !== undefined ? String(pendingValues[r][c]).trim() : inp.value.trim())
      )),
      resize, setMatrix, clear, clearErrors, validateAndParse, focusCell
    };
  }
  const api = Object.freeze({ MIN_DIM, MAX_DIM, createStepper, createControlRail, createMatrixInput });
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else { root.LASS = root.LASS || {}; root.LASS.matrixInput = api; }
})(typeof globalThis !== "undefined" ? globalThis : window);
