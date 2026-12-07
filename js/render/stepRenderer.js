// @ts-check
/**
 * LASS Studio — XSS-Safe Mathematical Typography, Matrix & Step Renderer (js/render/stepRenderer.js)
 * Builds all DOM via document.createElement / textContent (zero raw innerHTML), rendering semantic
 * <sup>/<sub> math notation, CSS brackets/determinant bars, Outside Factor Pills, and parametric vectors.
 */
(function (root) {
  "use strict";

  const MINUS = "\u2212";
  const ARROW_LEFT = "\u2190";
  const ARROW_RIGHT = "\u2192";
  const MID_DOT = "\u00B7";
  const REAL_R = "\u211D";
  const IN_SET = "\u2208";

  /** @returns {any} */
  function getMotion() {
    return root.LASS && root.LASS.matrixMotion ? root.LASS.matrixMotion : null;
  }

  /**
   * Format an exact Fraction, bigint, number, or numeric string using typographic Unicode minus.
   * @param {any} value
   * @returns {string}
   */
  function formatScalar(value) {
    if (value === null || value === undefined) return "0";
    const raw = typeof value === "object" && typeof value.toString === "function"
      ? value.toString()
      : String(value);
    return raw.replace(/-/g, MINUS);
  }

  /**
   * Convert a 2D matrix of Fractions or scalars into formatted display strings using Unicode minus.
   * @param {readonly (readonly any[])[] | any[][]} matrix
   * @returns {string[][]}
   */
  function formatMatrixStrings(matrix) {
    if (!Array.isArray(matrix) || matrix.length === 0) return [];
    return matrix.map((row) => row.map((cell) => formatScalar(cell)));
  }

  /**
   * Normalize ASCII math arrows, signs, and multiplication asterisks before semantic DOM tokenization.
   * @param {string} raw
   * @returns {string}
   */
  function preprocessMathText(raw) {
    let s = String(raw || "");
    s = s.replace(/\s*<-\s*/g, ` ${ARROW_LEFT} `);
    s = s.replace(/\s*->\s*/g, ` ${ARROW_RIGHT} `);
    s = s.replace(/\bR\^(\{[^}]+\}|-?\d+|n)\b/g, `${REAL_R}^$1`);
    s = s.replace(/(\d+|\))\s*\*\s*([RCtxv]\d+)\b/g, "$1$2");
    s = s.replace(/\s-\s/g, ` ${MINUS} `);
    s = s.replace(/(^|[(\[,|^\s{])-(\d)/g, `$1${MINUS}$2`);
    return s;
  }

  /**
   * Parse mathematical notation into a DocumentFragment of text nodes and semantic <sub>/<sup> nodes.
   * Never exposes raw ASCII ^ or _{} tokens in the rendered DOM.
   * @param {string} rawText
   * @returns {DocumentFragment}
   */
  function renderMathText(rawText) {
    const frag = document.createDocumentFragment();
    const s = preprocessMathText(rawText);
    const tokenRx = /_\{([^}]+)\}|_([A-Za-z0-9,]+)|\^\{([^}]+)\}|\^(\u2212?\d+|-\d+|T|n)|\b([RCxtv])(\d+)\b/g;
    let last = 0;
    let match;

    while ((match = tokenRx.exec(s)) !== null) {
      if (match.index > last) {
        frag.appendChild(document.createTextNode(s.slice(last, match.index)));
      }
      if (match[1] !== undefined || match[2] !== undefined) {
        const sub = document.createElement("sub");
        sub.textContent = (match[1] !== undefined ? match[1] : match[2]).replace(/-/g, MINUS);
        frag.appendChild(sub);
      } else if (match[3] !== undefined || match[4] !== undefined) {
        const supText = (match[3] !== undefined ? match[3] : match[4]).replace(/-/g, MINUS);
        const sup = document.createElement("sup");
        if (supText === "T") sup.className = "lass-sup-transpose";
        sup.textContent = supText;
        frag.appendChild(sup);
      } else if (match[5] !== undefined && match[6] !== undefined) {
        frag.appendChild(document.createTextNode(match[5]));
        const sub = document.createElement("sub");
        sub.textContent = match[6];
        frag.appendChild(sub);
      }
      last = tokenRx.lastIndex;
    }

    if (last < s.length) {
      frag.appendChild(document.createTextNode(s.slice(last)));
    }
    return frag;
  }

  /**
   * Build a semantic mathematical symbol span with optional subscript and superscript.
   * @param {string} base
   * @param {string | null} [sub]
   * @param {string | null} [sup]
   * @returns {HTMLSpanElement}
   */
  function createSymbol(base, sub, sup) {
    const span = document.createElement("span");
    span.className = "lass-math-sym";
    span.appendChild(document.createTextNode(base));
    if (sub !== undefined && sub !== null && sub !== "") {
      const subEl = document.createElement("sub");
      subEl.textContent = String(sub).replace(/-/g, MINUS);
      span.appendChild(subEl);
    }
    if (sup !== undefined && sup !== null && sup !== "") {
      const supStr = String(sup).replace(/-/g, MINUS);
      const supEl = document.createElement("sup");
      if (supStr === "T") supEl.className = "lass-sup-transpose";
      supEl.textContent = supStr;
      span.appendChild(supEl);
    }
    return span;
  }

  /**
   * Determine Outside Factor Pill display text: hidden ("") on 1, "−" on -1, "p/q ·" otherwise.
   * @param {any} factor
   * @returns {string}
   */
  function formatFactorText(factor) {
    if (factor === null || factor === undefined) return "";
    if (typeof factor === "object" && typeof factor.isOne === "function") {
      if (factor.isOne()) return "";
      if (typeof factor.isNegOne === "function" && factor.isNegOne()) return MINUS;
      return `${formatScalar(factor)} ${MID_DOT}`;
    }
    const raw = String(factor).trim();
    if (raw === "" || raw === "1") return "";
    if (raw === "-1" || raw === MINUS + "1") return MINUS;
    return `${formatScalar(raw)} ${MID_DOT}`;
  }

  /**
   * Build the Outside Factor Pill sitting left of a determinant bar or matrix bracket.
   * Returns null when factor is 1 (hidden).
   * @param {any} factor
   * @returns {HTMLSpanElement | null}
   */
  function renderFactorPill(factor) {
    const text = formatFactorText(factor);
    if (!text) return null;
    const pill = document.createElement("span");
    pill.className = text === MINUS ? "lass-factor-pill lass-factor-pill-neg" : "lass-factor-pill";
    pill.textContent = text;
    return pill;
  }

  /**
   * Apply culprit and optional changed-row/col classes to an existing stage matrix grid in place.
   * @param {HTMLElement} gridEl
   * @param {{ culpritRows?: readonly number[], culpritCols?: readonly number[], changedRows?: readonly number[], changedCols?: readonly number[], highlightChanged?: boolean }} [opts]
   */
  function applyCellHighlights(gridEl, opts) {
    if (!gridEl) return;
    const cfg = opts || {};
    const cRows = new Set(cfg.culpritRows || []);
    const cCols = new Set(cfg.culpritCols || []);
    const chRows = cfg.highlightChanged ? new Set(cfg.changedRows || []) : new Set();
    const chCols = cfg.highlightChanged ? new Set(cfg.changedCols || []) : new Set();
    const cells = gridEl.querySelectorAll(".lass-cell");
    for (let i = 0; i < cells.length; i++) {
      const cell = /** @type {HTMLElement} */ (cells[i]);
      const r = Number(cell.dataset.row);
      const c = Number(cell.dataset.col);
      const isCulprit = cRows.has(r) || cCols.has(c);
      const isChanged = !isCulprit && (chRows.has(r) || chCols.has(c));
      cell.classList.toggle("lass-cell-culprit", isCulprit);
      cell.classList.toggle("lass-cell-changed", isChanged);
    }
  }

  /**
   * Render a static or live-animatable matrix with CSS [ ] brackets or | | determinant bars,
   * optional Outside Factor Pill, augmented border-left divider at splitCol (row-gap: 0),
   * and explicit 1-based grid-row/grid-column coordinates on transparent z-index: 1 .lass-cell nodes.
   * @param {readonly (readonly any[])[] | any[][]} matrix
   * @param {{
   *   bracket?: "square" | "det",
   *   splitCol?: number | null,
   *   factor?: any,
   *   culpritRows?: readonly number[],
   *   culpritCols?: readonly number[],
   *   changedRows?: readonly number[],
   *   changedCols?: readonly number[],
   *   highlightChanged?: boolean,
   *   colChars?: number[]
   * }} [options]
   */
  function renderMatrix(matrix, options) {
    const opts = options || {};
    const values = formatMatrixStrings(matrix);
    const rows = values.length;
    const cols = rows > 0 ? values[0].length : 0;
    const splitCol = typeof opts.splitCol === "number" && opts.splitCol > 0 && opts.splitCol < cols
      ? opts.splitCol
      : null;

    const wrap = document.createElement("div");
    wrap.className = "lass-matrix-display";

    const factorEl = renderFactorPill(opts.factor);
    if (factorEl) wrap.appendChild(factorEl);

    const bracketEl = document.createElement("div");
    bracketEl.className = opts.bracket === "det"
      ? "lass-det-bracket"
      : "lass-matrix-bracket lass-stage-bracket";

    const gridEl = document.createElement("div");
    gridEl.className = splitCol !== null
      ? "lass-matrix-grid lass-stage-grid is-augmented"
      : "lass-matrix-grid lass-stage-grid";

    const motion = getMotion();
    /** @type {HTMLElement[][]} */
    const cells = Array.from({ length: rows }, () => new Array(cols));

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cell = document.createElement("div");
        cell.className = "lass-cell";
        if (splitCol !== null && c === splitCol) cell.classList.add("lass-aug-divider");
        if (splitCol !== null && c >= splitCol) cell.classList.add("lass-aug-rhs");
        if (motion) {
          motion.placeCell(cell, r, c);
        } else {
          cell.style.gridRow = String(r + 1);
          cell.style.gridColumn = String(c + 1);
          cell.dataset.row = String(r);
          cell.dataset.col = String(c);
        }
        const span = document.createElement("span");
        span.className = "lass-cell-text";
        span.textContent = values[r][c];
        cell.appendChild(span);
        gridEl.appendChild(cell);
        cells[r][c] = cell;
      }
    }

    if (motion) {
      motion.applyColWidths(gridEl, opts.colChars && opts.colChars.length === cols ? opts.colChars : values);
    } else if (cols > 0) {
      const colLens = opts.colChars && opts.colChars.length === cols
        ? opts.colChars
        : values[0].map((_, c) => Math.max(1, ...values.map((row) => row[c].length)));
      gridEl.style.gridTemplateColumns = colLens
        .map((ch) => `max(56px, calc(${Math.max(1, Math.ceil(ch))} * 1ch + 18px))`)
        .join(" ");
    }

    applyCellHighlights(gridEl, {
      culpritRows: opts.culpritRows,
      culpritCols: opts.culpritCols,
      changedRows: opts.changedRows,
      changedCols: opts.changedCols,
      highlightChanged: Boolean(opts.highlightChanged)
    });

    bracketEl.appendChild(gridEl);
    wrap.appendChild(bracketEl);
    return { root: wrap, bracketEl, gridEl, cells, values };
  }

  /**
   * Render a full-width TimelineStep header bar.
   * Step 0 (INIT) renders "Step 0 · Initial Matrix" cleanly with no empty ERO pill or arrow.
   * Operation steps display the step index, semantic ERO pill (<sub>/<sup>), and plainOp.
   * @param {TimelineStep} step
   * @param {number} stepIndex
   * @param {number} [totalSteps]
   * @returns {HTMLDivElement}
   */
  function renderStepHeader(step, stepIndex, totalSteps) {
    const bar = document.createElement("div");
    bar.className = "lass-step-header";

    const left = document.createElement("div");
    left.className = "lass-step-header-main";

    if (step.opType === "INIT" && stepIndex === 0) {
      const initLabel = document.createElement("span");
      initLabel.className = "lass-step-init-title";
      initLabel.textContent = `Step 0 ${MID_DOT} Initial Matrix`;
      left.appendChild(initLabel);
    } else {
      const idxEl = document.createElement("span");
      idxEl.className = "lass-step-index";
      idxEl.textContent = `Step ${stepIndex}`;
      left.appendChild(idxEl);

      if (step.opLabel) {
        const pill = document.createElement("span");
        pill.className = "lass-ero-pill";
        if (step.opType === "CONTRADICTION") pill.classList.add("lass-ero-pill-coral");
        else if (step.opType === "RESULT") pill.classList.add("lass-ero-pill-matcha");
        pill.appendChild(renderMathText(step.opLabel));
        left.appendChild(pill);
      }

      if (step.plainOp) {
        const plain = document.createElement("span");
        plain.className = step.opType === "CONTRADICTION"
          ? "lass-step-plain lass-step-plain-coral"
          : "lass-step-plain";
        plain.appendChild(renderMathText(step.plainOp));
        left.appendChild(plain);
      }
    }

    bar.appendChild(left);

    if (typeof totalSteps === "number" && totalSteps > 0) {
      const count = document.createElement("span");
      count.className = "lass-step-counter";
      count.textContent = `${stepIndex} / ${totalSteps - 1}`;
      bar.appendChild(count);
    }

    return bar;
  }

  /**
   * Render a vertical column vector in CSS square brackets [ ] for parametric solutions.
   * @param {readonly any[]} entries
   * @returns {HTMLDivElement}
   */
  function renderColumnVector(entries) {
    const bracket = document.createElement("div");
    bracket.className = "lass-col-vec-bracket";
    for (let i = 0; i < entries.length; i++) {
      const row = document.createElement("div");
      row.className = "lass-col-vec-entry";
      row.textContent = formatScalar(entries[i]);
      bracket.appendChild(row);
    }
    return bracket;
  }

  /**
   * Render a uniform parametric solution x = x_p + sum(param_k * v_k) using exact Fraction
   * column vectors with flex-wrap: wrap layout.
   * @param {{ particular: readonly any[], freeVectors: readonly { param: string, vector: readonly any[] }[] }} solution
   * @returns {HTMLDivElement}
   */
  function renderParametricSolution(solution) {
    const wrap = document.createElement("div");
    wrap.className = "lass-parametric-wrap";

    const expr = document.createElement("div");
    expr.className = "lass-parametric-expr";

    const lhs = document.createElement("span");
    lhs.className = "lass-parametric-lhs";
    lhs.textContent = "x =";
    expr.appendChild(lhs);

    expr.appendChild(renderColumnVector(solution.particular));

    for (let k = 0; k < solution.freeVectors.length; k++) {
      const term = solution.freeVectors[k];
      const termWrap = document.createElement("div");
      termWrap.className = "lass-parametric-term";

      const plus = document.createElement("span");
      plus.className = "lass-parametric-op";
      plus.textContent = "+";
      termWrap.appendChild(plus);

      const paramEl = document.createElement("span");
      paramEl.className = "lass-parametric-param";
      paramEl.appendChild(renderMathText(term.param));
      termWrap.appendChild(paramEl);

      termWrap.appendChild(renderColumnVector(term.vector));
      expr.appendChild(termWrap);
    }

    wrap.appendChild(expr);

    if (solution.freeVectors.length > 0) {
      const domain = document.createElement("div");
      domain.className = "lass-parametric-domain";
      for (let k = 0; k < solution.freeVectors.length; k++) {
        if (k > 0) domain.appendChild(document.createTextNode(", "));
        domain.appendChild(renderMathText(solution.freeVectors[k].param));
      }
      domain.appendChild(document.createTextNode(` ${IN_SET} ${REAL_R}`));
      wrap.appendChild(domain);
    }

    return wrap;
  }

  const api = Object.freeze({
    MINUS,
    ARROW_LEFT,
    ARROW_RIGHT,
    MID_DOT,
    REAL_R,
    IN_SET,
    formatScalar,
    formatMatrixStrings,
    renderMathText,
    createSymbol,
    formatFactorText,
    renderFactorPill,
    applyCellHighlights,
    renderMatrix,
    renderStepHeader,
    renderColumnVector,
    renderParametricSolution
  });

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else { root.LASS = root.LASS || {}; root.LASS.stepRenderer = api; }
})(typeof globalThis !== "undefined" ? globalThis : window);
