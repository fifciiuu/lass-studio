// @ts-check
/**
 * LASS Studio — Lessons 2.3 & 2.4 Determinants Workspace (js/ui/tabDeterminants.js)
 * Strictly Prof. Lauren's 3 class methods (+ direct 1x1 / 2x2 formula display):
 *   1. Triangular Reduction (row & column operations, | | bars, Outside Factor Pill, zero-pivot highlighting)
 *   2. 3 x 3 Diagonal Shortcut (3 x 5 extended grid, downward + and upward - breakdowns)
 *   3. Permutation & Inversion (zero-pruned S_n table capped at 200 DOM rows, dense tip, empty state)
 * Strictly zero cofactor/Laplace expansion, zero emojis, zero title=, zero raw innerHTML.
 */
(function (root) {
  "use strict";

  const MODES = Object.freeze([
    Object.freeze({ id: "reduction", label: "Triangular Reduction" }),
    Object.freeze({ id: "diagonal3x3", label: "3 \u00d7 3 Diagonal" }),
    Object.freeze({ id: "permutation", label: "Permutation & Inversion" })
  ]);

  const MINUS = "\u2212";
  const MULT = "\u00d7";

  /** @type {Record<string, any>} */
  const st = {
    initialized: false,
    mode: "diagonal3x3",
    presetIdx: 0,
    edited: false,
    lastExportMatrix: [],
    matrixA: null,
    inputCardEl: null,
    controlRail: null,
    stageCtrl: null,
    badgeSlotEl: null,
    diagCardEl: null,
    diagStaleEl: null,
    diagBodyEl: null,
    permCardEl: null,
    permStaleEl: null,
    permBodyEl: null,
    dockCardEl: null,
    dockBadgeSlotEl: null,
    dockStaleEl: null,
    dockBodyEl: null,
    sendBarEl: null,
    modePills: {}
  };

  /** @returns {any} */
  function L() { return root.LASS || {}; }

  /** @param {string} tag @param {string} [cls] @param {string} [text] @returns {HTMLElement} */
  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  /** @param {"matcha" | "coral" | "neutral"} tone @param {string} text @returns {HTMLSpanElement} */
  function badge(tone, text) {
    return /** @type {HTMLSpanElement} */ (el("span", `lass-badge lass-badge-${tone}`, text));
  }

  /** @param {any} value @returns {string} */
  function fmtScalar(value) {
    const sr = L().stepRenderer;
    if (sr && typeof sr.formatScalar === "function") return sr.formatScalar(value);
    return String(value && typeof value.toString === "function" ? value.toString() : value).replace(/-/g, MINUS);
  }

  /** @param {any} value @returns {string} */
  function fmtFactorParen(value) {
    const s = fmtScalar(value);
    return (s.startsWith(MINUS) || s.includes("/")) ? `(${s})` : s;
  }

  /** @param {string} msg @param {string} [code] */
  function showToast(msg, code) {
    const m = L().main;
    if (m && typeof m.showToast === "function") m.showToast(msg, code);
  }

  function clearToast() {
    const m = L().main;
    if (m && typeof m.clearToast === "function") m.clearToast();
  }

  function stopMotion() {
    if (st.stageCtrl) st.stageCtrl.stop();
    const motion = L().matrixMotion;
    if (motion && typeof motion.cancel === "function") motion.cancel();
  }

  /** @param {boolean} dimmed */
  function applyDockDim(dimmed) {
    if (!st.dockCardEl) return;
    st.dockCardEl.classList.toggle("is-stage-dimmed", st.mode === "reduction" && Boolean(dimmed));
  }

  /** Glide element height cleanly via LASS.main.animateHeight. @param {HTMLElement | null} node @param {() => void} fn */
  function glide(node, fn) {
    const main = L().main;
    if (main && typeof main.animateHeight === "function") main.animateHeight(node, fn);
    else fn();
  }

  /** @param {boolean} stale */
  function setStale(stale) {
    const isStale = Boolean(stale);
    if (st.stageCtrl) st.stageCtrl.setStale(isStale);
    if (st.diagCardEl) st.diagCardEl.classList.toggle("is-stale", isStale);
    if (st.diagStaleEl) {
      st.diagStaleEl.classList.toggle("is-visible", isStale);
      st.diagStaleEl.setAttribute("aria-hidden", String(!isStale));
    }
    if (st.permCardEl) st.permCardEl.classList.toggle("is-stale", isStale);
    if (st.permStaleEl) {
      st.permStaleEl.classList.toggle("is-visible", isStale);
      st.permStaleEl.setAttribute("aria-hidden", String(!isStale));
    }
    if (st.dockCardEl) st.dockCardEl.classList.toggle("is-stale", isStale);
    if (st.dockStaleEl) {
      st.dockStaleEl.classList.toggle("is-visible", isStale);
      st.dockStaleEl.setAttribute("aria-hidden", String(!isStale));
    }
  }

  /** Build a collapsible GPU-transitioned stale-result banner (zero [hidden] snap-hiding). @returns {HTMLElement} */
  function createStaleBanner() {
    const wrap = el("div", "lass-stale-banner");
    wrap.setAttribute("aria-live", "polite");
    wrap.setAttribute("aria-hidden", "true");
    const inner = el("div", "lass-stale-banner-inner");
    inner.appendChild(el("div", "lass-stale-banner-pill", "Input changed \u2014 click Solve"));
    wrap.appendChild(inner);
    return wrap;
  }

  /** Trigger short GPU enter animation cleanly. @param {HTMLElement | null} node @param {string} cls */
  function triggerEnter(node, cls) {
    if (!node) return;
    node.classList.remove(cls);
    void node.offsetWidth;
    node.classList.add(cls);
  }

  /** @param {boolean} [wasEmpty] */
  function pulseAnswerDock(wasEmpty) {
    if (!st.dockCardEl) return;
    st.dockCardEl.classList.remove("lass-solve-pulse");
    void st.dockCardEl.offsetWidth;
    st.dockCardEl.classList.add("lass-solve-pulse");
    if (wasEmpty) triggerEnter(st.dockBodyEl, "lass-result-enter");
  }

  /** Recompute committed Nonsingular / Singular status badge on valid square matrices. @param {any[][] | null} parsedMatrix */
  function updateSingularityBadge(parsedMatrix) {
    if (!st.badgeSlotEl) return;
    const detMod = L().determinants;
    if (!detMod || !parsedMatrix || parsedMatrix.length === 0 || parsedMatrix.length !== parsedMatrix[0].length) {
      st.badgeSlotEl.replaceChildren();
      st.badgeSlotEl.hidden = true;
      return;
    }
    const res = detMod.determinant(parsedMatrix);
    st.badgeSlotEl.replaceChildren(badge(res.isSingular ? "coral" : "matcha", res.badge));
    st.badgeSlotEl.hidden = false;
  }

  /** Silently parse Matrix A on committed blur/clear to update badge without firing toasts. */
  function commitBadgeIfValid() {
    if (!st.matrixA) return;
    const parser = L().parser;
    if (!parser) return;
    try {
      const parsed = st.matrixA.getRawValues().map((/** @type {string[]} */ row) => row.map((c) => parser.parse(c)));
      updateSingularityBadge(parsed);
    } catch (_err) {
      // Invalid blur leaves committed badge intact without toasting.
    }
  }

  function syncModePillsAndCards() {
    for (let i = 0; i < MODES.length; i++) {
      const m = MODES[i];
      const btn = st.modePills[m.id];
      const active = m.id === st.mode;
      if (btn) {
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-selected", String(active));
        btn.tabIndex = active ? 0 : -1;
      }
    }
    if (st.stageCtrl) st.stageCtrl.root.hidden = st.mode !== "reduction";
    if (st.diagCardEl) st.diagCardEl.hidden = st.mode !== "diagonal3x3";
    if (st.permCardEl) st.permCardEl.hidden = st.mode !== "permutation";
    if (st.mode !== "reduction") applyDockDim(false);
  }

  /** @param {string | Node} label @param {string | Node} valueNode @param {boolean} [isHero] */
  function makeResultRow(label, valueNode, isHero) {
    const row = el("div", isHero ? "lass-result-item lass-det-hero-row" : "lass-result-item");
    const lbl = el("span", "lass-result-label");
    const val = el("div", isHero ? "lass-result-value lass-det-hero-val" : "lass-result-value");
    if (typeof label === "string") lbl.textContent = label; else lbl.appendChild(label);
    if (typeof valueNode === "string") val.textContent = valueNode; else val.appendChild(valueNode);
    row.append(lbl, val);
    return row;
  }

  /** Build semantic math label such as det(A^-1) or det(A^T) via stepRenderer. @param {string} prefix @param {string} base @param {string | null} sub @param {string | null} sup @param {string} [suffix] */
  function makeDetSymbolLabel(prefix, base, sub, sup, suffix) {
    const sr = L().stepRenderer;
    const span = el("span");
    if (prefix) span.appendChild(document.createTextNode(prefix));
    if (sr && typeof sr.createSymbol === "function") {
      span.appendChild(sr.createSymbol(base, sub, sup));
    } else {
      span.appendChild(document.createTextNode(base));
    }
    if (suffix) span.appendChild(document.createTextNode(suffix));
    return span;
  }

  /** Render "Send Result To" targets strictly from active main.hasTab / main.hasFeature registrations. @param {any[][] | null} matrix */
  function renderSendBar(matrix) {
    if (!st.sendBarEl) return;
    st.sendBarEl.replaceChildren();
    const main = L().main;
    if (!main || !matrix || matrix.length === 0 || !Array.isArray(matrix[0])) {
      st.sendBarEl.hidden = true;
      return;
    }
    const isSq = matrix.length === matrix[0].length;
    /** @type {Array<{ id: string, label: string, enabled: boolean }>} */
    const targets = [];
    if (main.hasTab("matrices")) targets.push({ id: "matrices", label: "Matrices", enabled: true });
    if (main.hasTab("gaussJordan")) targets.push({ id: "gaussJordan", label: "Gauss-Jordan", enabled: true });
    if (main.hasTab("gaussJordan") && main.hasFeature("gaussJordan.inverse")) {
      targets.push({ id: "invert", label: "Invert", enabled: isSq });
    }
    if (targets.length === 0) {
      st.sendBarEl.hidden = true;
      return;
    }

    st.lastExportMatrix = matrix;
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
        const payload = frac && typeof frac.cloneMatrix === "function"
          ? frac.cloneMatrix(st.lastExportMatrix)
          : st.lastExportMatrix;
        main.sendMatrixTo(t.id, payload);
      });
      group.appendChild(btn);
    }
    st.sendBarEl.appendChild(group);
  }

  /** Render the 3x5 extended matrix and downward (+) / upward (-) breakdowns for 3x3 Diagonal Shortcut. @param {any} res */
  function renderDiagonalPanel(res) {
    if (!st.diagBodyEl) return;
    const sr = L().stepRenderer;
    const motion = L().matrixMotion;
    st.diagBodyEl.replaceChildren();

    // Extended 3x5 grid with straight | | determinant bars around Col 1..3 and copied Col 1..2 on right
    const extWrap = el("div", "lass-det-ext-wrap");
    const colHeadRow = el("div", "lass-det-ext-headers");
    const colLabels = ["C_1", "C_2", "C_3", "C_1", "C_2"];
    for (let c = 0; c < 5; c++) {
      const tag = el("span", c >= 3 ? "lass-det-col-tag is-copied" : "lass-det-col-tag");
      if (sr) tag.appendChild(sr.renderMathText(colLabels[c])); else tag.textContent = colLabels[c];
      tag.style.gridColumn = String(c + 1);
      colHeadRow.appendChild(tag);
    }

    const scroll = el("div", "lass-matrix-scroll lass-stage-matrix-scroll");
    const extStage = el("div", "lass-det-ext-stage");
    const gridEl = el("div", "lass-matrix-grid lass-stage-grid lass-det-ext-grid");
    const strMat = res.extendedMatrix.map((/** @type {any[]} */ row) => row.map((v) => fmtScalar(v)));

    /** @type {HTMLElement[][]} */
    const cellRefs = Array.from({ length: 3 }, () => new Array(5));
    const barsOverlay = el("div", "lass-det-ext-bars");
    barsOverlay.setAttribute("aria-hidden", "true");
    gridEl.appendChild(barsOverlay);

    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 5; c++) {
        const cell = el("div", "lass-cell lass-det-ext-cell");
        if (c === 3) cell.classList.add("lass-det-ext-sep");
        if (c >= 3) cell.classList.add("lass-det-ext-copied");
        if (motion) motion.placeCell(cell, r, c);
        else {
          cell.style.gridRow = String(r + 1);
          cell.style.gridColumn = String(c + 1);
          cell.dataset.row = String(r);
          cell.dataset.col = String(c);
        }
        cell.appendChild(el("span", "lass-cell-text", strMat[r][c]));
        gridEl.appendChild(cell);
        cellRefs[r][c] = cell;
      }
    }

    const colChars = motion
      ? motion.computeColChars(strMat)
      : [0, 1, 2, 3, 4].map((c) => Math.max(1, strMat[0][c].length, strMat[1][c].length, strMat[2][c].length));
    const colTemplate = motion
      ? motion.buildColTemplate(colChars)
      : colChars.map((ch) => `max(56px, calc(${ch} * 1ch + 18px))`).join(" ");
    gridEl.style.gridTemplateColumns = colTemplate;
    colHeadRow.style.gridTemplateColumns = colTemplate;

    extStage.append(colHeadRow, gridEl);
    scroll.appendChild(extStage);
    extWrap.appendChild(scroll);

    const clearDiagHover = () => {
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 5; c++) {
          cellRefs[r][c].classList.remove("is-diag-down", "is-diag-up");
        }
      }
    };

    /** @param {any} diagItem */
    const highlightDiag = (diagItem) => {
      clearDiagHover();
      const cls = diagItem.direction === "downward" ? "is-diag-down" : "is-diag-up";
      for (let i = 0; i < diagItem.cells.length; i++) {
        const pt = diagItem.cells[i];
        if (cellRefs[pt.row] && cellRefs[pt.row][pt.extCol]) {
          cellRefs[pt.row][pt.extCol].classList.add(cls);
        }
      }
    };

    const groups = el("div", "lass-det-diag-groups");

    /** @param {string} title @param {string} badgeTone @param {string} signLabel @param {readonly any[]} items @param {any} sumVal @param {"downward" | "upward"} dir */
    const buildGroup = (title, badgeTone, signLabel, items, sumVal, dir) => {
      const box = el("div", `lass-det-diag-box is-${dir}`);
      const head = el("div", "lass-det-diag-head");
      head.append(el("span", "lass-det-diag-title", title), el("span", `lass-det-sign-pill ${badgeTone}`, signLabel));
      box.appendChild(head);

      const list = el("div", "lass-det-diag-list");
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const row = /** @type {HTMLButtonElement} */ (el("button", "lass-det-diag-row"));
        row.type = "button";
        const idxLbl = el("span", "lass-det-diag-idx");
        const sym = dir === "downward" ? "d" : "u";
        if (sr) idxLbl.appendChild(sr.createSymbol(sym, String(item.index), null));
        else idxLbl.textContent = `${sym}${item.index}`;
        const expr = el("span", "lass-det-diag-expr", item.factors.map(fmtFactorParen).join(` ${MULT} `));
        const prod = el("span", "lass-det-diag-prod", `= ${fmtScalar(item.product)}`);
        row.append(idxLbl, expr, prod);
        row.addEventListener("pointerenter", () => highlightDiag(item));
        row.addEventListener("focus", () => highlightDiag(item));
        row.addEventListener("click", () => highlightDiag(item));
        row.addEventListener("pointerleave", clearDiagHover);
        row.addEventListener("blur", clearDiagHover);
        list.appendChild(row);
      }

      const total = el("div", "lass-det-diag-sum");
      total.append(
        el("span", "lass-det-diag-sum-label", dir === "downward" ? "Downward Sum" : "Upward Sum"),
        el("span", "lass-det-diag-sum-val", fmtScalar(sumVal))
      );
      box.append(list, total);
      return box;
    };

    groups.append(
      buildGroup("Downward Diagonals", "is-plus", "Add (+)", res.downward, res.downwardSum, "downward"),
      buildGroup("Upward Diagonals", "is-minus", `Subtract (${MINUS})`, res.upward, res.upwardSum, "upward")
    );

    const summary = el("div", "lass-det-formula-bar");
    summary.append(
      el("span", "lass-det-formula-lhs", "det(A) ="),
      el("span", "lass-det-formula-rhs", `${fmtFactorParen(res.downwardSum)} ${MINUS} ${fmtFactorParen(res.upwardSum)} = ${fmtScalar(res.det)}`)
    );

    st.diagBodyEl.append(extWrap, groups, summary);
  }

  /** Render the zero-pruned S_n permutation & inversion table (capped at 200 DOM rows). @param {any} res */
  function renderPermutationPanel(res) {
    if (!st.permBodyEl) return;
    const sr = L().stepRenderer;
    st.permBodyEl.replaceChildren();

    const stats = el("div", "lass-det-perm-stats");
    const makeStat = (/** @type {string} */ label, /** @type {string} */ val) => {
      const box = el("div", "lass-det-stat-pill");
      box.append(el("span", "lass-det-stat-label", label), el("span", "lass-det-stat-val", val));
      return box;
    };
    stats.append(
      makeStat(`Total (${res.n}!)`, String(res.totalPermutations)),
      makeStat("Nonzero Terms", String(res.nonzeroCount)),
      makeStat("Zero Terms Skipped", String(res.skippedZeroCount))
    );
    st.permBodyEl.appendChild(stats);

    if (res.denseTip) {
      const tip = el("div", "lass-det-tip-banner");
      tip.textContent = `This matrix has ${res.nonzeroCount} nonzero permutations. Triangular Reduction computes the determinant in fewer steps.`;
      st.permBodyEl.appendChild(tip);
    }

    if (res.isCapped) {
      const capNotice = el("div", "lass-info-notice");
      capNotice.textContent = `Displaying the first ${res.displayCap} of ${res.nonzeroCount} nonzero permutations. The exact determinant sums all ${res.nonzeroCount} terms.`;
      st.permBodyEl.appendChild(capNotice);
    }

    if (res.nonzeroCount === 0) {
      const emptyBox = el("div", "lass-perm-empty");
      if (sr) emptyBox.appendChild(sr.renderMathText(res.emptyMessage || "No nonzero permutations exist -> det(A) = 0"));
      else emptyBox.textContent = res.emptyMessage || "No nonzero permutations exist -> det(A) = 0";
      st.permBodyEl.appendChild(emptyBox);
      return;
    }

    const wrap = el("div", "lass-perm-table-wrap");
    const table = el("table", "lass-perm-table");
    const thead = el("thead");
    const headRow = el("tr");

    const thPerm = el("th", "", "Permutation");
    const thPairs = el("th", "", "Inversion Pairs (i, j)");
    const thInv = el("th", "", "Inversions");
    const thParity = el("th");
    thParity.appendChild(document.createTextNode("Parity "));
    if (sr) thParity.appendChild(sr.createSymbol(`(${MINUS}1)`, null, "\u03c0"));
    else thParity.appendChild(document.createTextNode(`(${MINUS}1)`));
    const thProd = el("th", "", "Signed Product");
    headRow.append(thPerm, thPairs, thInv, thParity, thProd);
    thead.appendChild(headRow);
    table.appendChild(thead);

    const tbody = el("tbody");
    const rows = res.displayedTerms || [];
    for (let i = 0; i < rows.length; i++) {
      const term = rows[i];
      const tr = el("tr");
      const tdPerm = el("td", "lass-perm-code", term.permutation);
      const pairText = term.inversionPairs.length > 0
        ? term.inversionPairs.map((/** @type {readonly [number, number]} */ pair) => `(${pair[0]}, ${pair[1]})`).join(", ")
        : "None";
      const tdPairs = el("td", "lass-perm-pairs", pairText);
      const tdInv = el("td", "lass-perm-num", String(term.inversionCount));
      const tdPar = el("td", "lass-perm-num");
      tdPar.appendChild(el(
        "span",
        term.parity === 1 ? "lass-det-sign-pill is-plus" : "lass-det-sign-pill is-minus",
        term.parity === 1 ? "+1" : `${MINUS}1`
      ));
      const tdProd = el("td", "lass-perm-prod", fmtScalar(term.termProduct));
      tr.append(tdPerm, tdPairs, tdInv, tdPar, tdProd);
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    wrap.appendChild(table);
    st.permBodyEl.appendChild(wrap);
  }

  /** Populate Answer Dock with exact det(A), optional 1x1/2x2 formula, det(A^-1), and Send Result To. @param {any} res @param {any[][]} parsedMatrix */
  function renderAnswerDock(res, parsedMatrix) {
    if (!st.dockBodyEl || !st.dockBadgeSlotEl) return;
    const sr = L().stepRenderer;
    const detMod = L().determinants;

    const methodLabels = {
      reduction: "Triangular Reduction",
      diagonal3x3: "3 \u00d7 3 Diagonal",
      permutation: "Permutation & Inversion",
      direct1x1: "Direct 1 \u00d7 1",
      direct2x2: "Direct 2 \u00d7 2"
    };
    const methodLabel = methodLabels[res.method] || "Determinant";

    st.dockBadgeSlotEl.replaceChildren(
      badge(res.isSingular ? "coral" : "matcha", res.badge),
      badge("neutral", methodLabel)
    );

    const rows = [
      makeResultRow("Determinant det(A)", fmtScalar(res.det), true)
    ];

    // Direct 1x1 / 2x2 closed-form formula display when applicable
    if (res.n === 1 && detMod) {
      const direct1 = detMod.determinant1x1(parsedMatrix);
      const lbl = el("span", "", "Direct 1 \u00d7 1 Formula");
      const val = el("span");
      if (sr) val.appendChild(sr.renderMathText(`det([a_11]) = ${direct1.entry.toString()}`));
      else val.textContent = fmtScalar(direct1.entry);
      rows.push(makeResultRow(lbl, val));
    } else if (res.n === 2 && detMod) {
      const direct2 = detMod.determinant2x2(parsedMatrix);
      const lbl = el("span", "", "Direct 2 \u00d7 2 Formula");
      const val = el("span", "", `ad ${MINUS} bc = ${fmtFactorParen(direct2.mainProduct)} ${MINUS} ${fmtFactorParen(direct2.antiProduct)} = ${fmtScalar(direct2.det)}`);
      rows.push(makeResultRow(lbl, val));
    }

    if (res.isNonsingular && res.detInverse) {
      rows.push(makeResultRow(
        makeDetSymbolLabel("Inverse Determinant det(", "A", null, "-1", ")"),
        fmtScalar(res.detInverse)
      ));
    } else {
      rows.push(makeResultRow(
        makeDetSymbolLabel("Inverse Determinant det(", "A", null, "-1", ")"),
        "Does not exist (singular)"
      ));
    }

    rows.push(makeResultRow(
      makeDetSymbolLabel("Transpose Determinant det(", "A", null, "T", ")"),
      fmtScalar(res.detTranspose)
    ));
    rows.push(makeResultRow("Order", `${res.n} ${MULT} ${res.n}`));

    st.dockBodyEl.replaceChildren(...rows);
    renderSendBar(parsedMatrix);
  }

  /** Render an inline method-size rejection notice inside the active panel + dock without leaving stale math. @param {string} title @param {string} message @param {any[][]} parsedMatrix */
  function renderSizeRejection(title, message, parsedMatrix) {
    const box = el("div", "lass-contradiction-box");
    box.append(el("div", "lass-contradiction-title", title), el("div", "lass-contradiction-copy", message));
    if (st.mode === "diagonal3x3" && st.diagBodyEl) {
      st.diagBodyEl.replaceChildren(box);
    } else if (st.mode === "permutation" && st.permBodyEl) {
      st.permBodyEl.replaceChildren(box);
    }
    if (st.dockBadgeSlotEl) st.dockBadgeSlotEl.replaceChildren(badge("coral", title));
    if (st.dockBodyEl) {
      const dockBox = el("div", "lass-contradiction-box");
      dockBox.append(el("div", "lass-contradiction-title", title), el("div", "lass-contradiction-copy", message));
      st.dockBodyEl.replaceChildren(dockBox);
    }
    applyDockDim(false);
    renderSendBar(parsedMatrix);
  }

  function handleEdit() {
    if (st.stageCtrl) st.stageCtrl.stop();
    st.edited = true;
    if (st.controlRail) st.controlRail.captionEl.textContent = "Custom";
    if (st.mode === "diagonal3x3" && st.matrixA && st.matrixA.getDimensions().rows !== 3) {
      st.mode = "reduction";
      syncModePillsAndCards();
      if (st.stageCtrl) {
        const rawVals = st.matrixA.getRawValues();
        const parser = L().parser;
        const snapMatrix = rawVals.map((/** @type {string[]} */ row) =>
          row.map((cell) => {
            const trimmed = String(cell || "").trim();
            if (!trimmed) return "0";
            if (parser && typeof parser.parse === "function") {
              try { return parser.parse(trimmed); } catch (_err) { /* keep draft string */ }
            }
            return trimmed;
          })
        );
        st.stageCtrl.setSteps([{
          opLabel: "Initial Matrix",
          plainOp: "Initial matrix",
          opType: "INIT",
          opMeta: { kind: "INIT", i: 0 },
          matrix: snapMatrix,
          splitCol: null,
          factor: 1,
          changedRows: [],
          changedCols: [],
          culpritRows: [],
          culpritCols: [],
          note: "Matrix resized \u2014 click Solve to run Triangular Reduction."
        }], { bracket: "det" });
      }
    }
    setStale(true);
  }

  function solve() {
    const { parser, determinants } = L();
    if (!st.matrixA || !parser || !determinants) return;
    if (st.stageCtrl) st.stageCtrl.stop();

    const parsed = st.matrixA.validateAndParse(parser);
    if (!parsed.ok) {
      const loc = `Matrix A entry (${parsed.row}, ${parsed.col})`;
      if (parsed.input) {
        parsed.input.focus();
        parsed.input.select();
      }
      showToast(
        `${loc}: ${parsed.error && parsed.error.message ? parsed.error.message : "Enter an exact integer, fraction, or decimal."}`,
        parsed.error && parsed.error.code
      );
      return;
    }

    clearToast();
    updateSingularityBadge(parsed.matrix);
    const dockWasEmpty = !st.dockBodyEl || st.dockBodyEl.childElementCount === 0;

    try {
      if (st.mode === "reduction") {
        const res = determinants.determinantReduction(parsed.matrix);
        if (st.stageCtrl) st.stageCtrl.setSteps(res.steps, { bracket: "det" });
        glide(st.dockCardEl, () => { setStale(false); renderAnswerDock(res, parsed.matrix); });
      } else if (st.mode === "diagonal3x3") {
        const res = determinants.determinantDiagonal3x3(parsed.matrix);
        applyDockDim(false);
        glide(st.diagCardEl, () => renderDiagonalPanel(res));
        glide(st.dockCardEl, () => { setStale(false); renderAnswerDock(res, parsed.matrix); });
      } else if (st.mode === "permutation") {
        const res = determinants.determinantPermutation(parsed.matrix);
        applyDockDim(false);
        glide(st.permCardEl, () => renderPermutationPanel(res));
        glide(st.dockCardEl, () => { setStale(false); renderAnswerDock(res, parsed.matrix); });
      }
      pulseAnswerDock(dockWasEmpty);
      return true;
    } catch (err) {
      const e = /** @type {any} */ (err);
      const code = e && e.code ? e.code : "INVALID_INPUT";
      const msg = e && e.message ? e.message : "Unable to evaluate determinant.";
      showToast(msg, code);
      if (code === "UNSUPPORTED_METHOD_SIZE" || code === "SIZE_LIMIT_EXCEEDED") {
        glide(st.dockCardEl, () => {
          setStale(false);
          renderSizeRejection(
            code === "UNSUPPORTED_METHOD_SIZE" ? "Unsupported Matrix Size" : "Size Limit Exceeded",
            msg,
            parsed.matrix
          );
        });
      }
      return false;
    }
  }

  /** @param {string} nextMode @param {{ skipSolve?: boolean }} [cfg] */
  function setMode(nextMode, cfg) {
    if (!MODES.some((m) => m.id === nextMode)) return;
    if (nextMode === st.mode && (!cfg || !cfg.skipSolve)) return;
    stopMotion();
    st.mode = nextMode;
    syncModePillsAndCards();
    if (!cfg || !cfg.skipSolve) {
      const activeCard = st.mode === "reduction" ? (st.stageCtrl && st.stageCtrl.root)
        : (st.mode === "diagonal3x3" ? st.diagCardEl : st.permCardEl);
      triggerEnter(activeCard, "lass-subtab-enter");
      if (L().sfx) L().sfx.tab();
      solve();
    }
  }

  /** @param {number} idx @param {{ animate?: boolean }} [cfg] */
  function loadPreset(idx, cfg) {
    const presets = L().presets;
    if (!presets || !st.matrixA) return;
    stopMotion();
    st.matrixA.clearErrors();
    clearToast();

    const count = presets.getPresetCount("determinants") || 5;
    const normalized = ((idx % count) + count) % count;
    st.presetIdx = normalized;
    st.edited = false;
    const p = presets.getPreset("determinants", normalized);
    const animate = !cfg || cfg.animate !== false;

    if (p.method && MODES.some((m) => m.id === p.method)) {
      st.mode = p.method;
      syncModePillsAndCards();
    }
    const apply = () => {
      st.matrixA.setMatrix(p.A || p.matrix, { animate });
      if (st.controlRail) st.controlRail.setPresetMeta(normalized + 1, p.title);
    };
    if (animate) glide(st.inputCardEl, apply);
    else apply();
    solve();
  }

  function handlePresetClick() {
    if (L().sfx) L().sfx.preset();
    const presets = L().presets;
    const count = presets ? presets.getPresetCount("determinants") : 5;
    loadPreset(st.edited ? st.presetIdx : (st.presetIdx + 1) % count, { animate: true });
  }

  function handleClear() {
    if (L().sfx) L().sfx.clear();
    if (st.stageCtrl) st.stageCtrl.stop();
    st.edited = true;
    clearToast();
    if (st.matrixA) st.matrixA.clear({ animate: true, silentSfx: true });
    if (st.controlRail) st.controlRail.captionEl.textContent = "Cleared";
    commitBadgeIfValid();
    solve();
  }

  /**
   * Receive a square matrix piped from another workspace and auto-switch to a compatible method
   * (1x1/2x2 direct/reduction, Triangular Reduction for n >= 4; keeps compatible mode for 3x3).
   * @param {Array<Array<any>>} M
   */
  function receiveMatrix(M) {
    if (!st.initialized || !st.matrixA || !Array.isArray(M) || M.length === 0 || !Array.isArray(M[0])) return;
    if (M.length !== M[0].length) {
      showToast(`Determinant requires a square matrix; received ${M.length} ${MULT} ${M[0].length}.`, "NOT_SQUARE");
      return;
    }
    stopMotion();
    st.matrixA.clearErrors();
    clearToast();

    const n = M.length;
    if (n !== 3) {
      st.mode = "reduction";
      syncModePillsAndCards();
    }
    glide(st.inputCardEl, () => {
      st.matrixA.setMatrix(M, { animate: false });
      if (st.controlRail) st.controlRail.setPresetMeta(st.presetIdx + 1, "Received Matrix");
    });
    st.edited = true;
    solve();
  }

  /** @param {HTMLElement} sectionEl */
  function init(sectionEl) {
    if (st.initialized || !sectionEl) return;
    st.initialized = true;
    const { matrixInput, timelineStage } = L();
    if (!matrixInput || !timelineStage) return;

    sectionEl.replaceChildren();

    // Workspace header with 3 class-method mode pills
    const head = el("div", "lass-workspace-head");
    const pillBar = el("div", "lass-pill-bar");
    pillBar.setAttribute("role", "tablist");
    pillBar.setAttribute("aria-label", "Determinant Methods");
    for (let i = 0; i < MODES.length; i++) {
      const m = MODES[i];
      const active = m.id === st.mode;
      const btn = /** @type {HTMLButtonElement} */ (el("button", active ? "lass-pill is-active" : "lass-pill", m.label));
      btn.type = "button";
      btn.dataset.sfx = "custom";
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", String(active));
      btn.tabIndex = active ? 0 : -1;
      btn.addEventListener("click", () => setMode(m.id));
      st.modePills[m.id] = btn;
      pillBar.appendChild(btn);
    }
    pillBar.addEventListener("keydown", (e) => {
      const idx = MODES.findIndex((m) => m.id === st.mode);
      const next = e.key === "ArrowRight" ? (idx + 1) % MODES.length
        : e.key === "ArrowLeft" ? (idx - 1 + MODES.length) % MODES.length
          : e.key === "Home" ? 0 : e.key === "End" ? MODES.length - 1 : -1;
      if (next >= 0) {
        e.preventDefault();
        setMode(MODES[next].id);
        st.modePills[MODES[next].id].focus();
      }
    });
    head.appendChild(pillBar);

    // Two-column split workbench
    const grid = el("div", "lass-det-grid");
    const leftCol = el("div", "lass-det-col");
    const rightCol = el("div", "lass-det-col");

    // Left Input Card
    const inputCard = el("section", "lass-card");
    st.inputCardEl = inputCard;
    const inputHead = el("div", "lass-card-header");
    st.badgeSlotEl = el("div", "lass-badge-row");
    st.badgeSlotEl.hidden = true;
    inputHead.append(el("h2", "lass-card-heading", "Matrix Input"), st.badgeSlotEl);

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
    const editorsCol = el("div", "lass-editors-area");
    st.matrixA = matrixInput.createMatrixInput({
      name: "Matrix A",
      rows: 3,
      cols: 3,
      lockSquare: true,
      onEdit: handleEdit,
      onSolve: () => { if (solve() && L().sfx) L().sfx.solve(); }
    });
    st.matrixA.gridEl.addEventListener("focusout", (e) => {
      if (e.target instanceof HTMLInputElement && !e.target.readOnly) commitBadgeIfValid();
    });
    const hint = el("div", "lass-input-hint", "Integers, decimals, or fractions \u00b7 Arrow keys \u00b7 Enter to Solve");
    editorsCol.append(st.matrixA.root, hint);

    const wbBody = el("div", "lass-workbench-body");
    wbBody.append(st.controlRail.root, editorsCol);
    inputCard.append(inputHead, wbBody);
    leftCol.appendChild(inputCard);

    // Right Column: Method 1 (Triangular Reduction Stage), Method 2 (3x3 Diagonal), Method 3 (Permutation & Inversion)
    st.stageCtrl = timelineStage.createStage({
      heading: "Triangular Reduction",
      bracket: "det",
      onDockDimChange: applyDockDim
    });

    st.diagCardEl = el("section", "lass-card lass-det-method-card");
    const diagHead = el("div", "lass-card-header");
    diagHead.appendChild(el("h2", "lass-card-heading", "3 \u00d7 3 Diagonal Shortcut"));
    st.diagStaleEl = createStaleBanner();
    st.diagBodyEl = el("div", "lass-det-method-body");
    st.diagCardEl.append(diagHead, st.diagStaleEl, st.diagBodyEl);

    st.permCardEl = el("section", "lass-card lass-det-method-card");
    const permHead = el("div", "lass-card-header");
    permHead.appendChild(el("h2", "lass-card-heading", "Permutation & Inversion"));
    st.permStaleEl = createStaleBanner();
    st.permBodyEl = el("div", "lass-det-method-body");
    st.permCardEl.append(permHead, st.permStaleEl, st.permBodyEl);

    // Fixed Answer Dock directly beneath active stage / method card
    st.dockCardEl = el("section", "lass-card lass-answer-dock");
    const dockHead = el("div", "lass-card-header");
    st.dockBadgeSlotEl = el("div", "lass-badge-row");
    dockHead.append(el("h2", "lass-card-heading", "Result"), st.dockBadgeSlotEl);
    st.dockStaleEl = createStaleBanner();
    st.dockBodyEl = el("div", "lass-result-grid");
    st.sendBarEl = el("div", "lass-send-bar");
    st.sendBarEl.hidden = true;
    st.dockCardEl.append(dockHead, st.dockStaleEl, st.dockBodyEl, st.sendBarEl);

    rightCol.append(st.stageCtrl.root, st.diagCardEl, st.permCardEl, st.dockCardEl);
    grid.append(leftCol, rightCol);
    sectionEl.append(head, grid);

    syncModePillsAndCards();
    loadPreset(0, { animate: false });
  }

  const api = Object.freeze({
    init,
    solve,
    receiveMatrix,
    setMode,
    onTabDeactivate: stopMotion,
    getMode: () => st.mode
  });

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else { root.LASS = root.LASS || {}; root.LASS.tabDeterminants = api; }
})(typeof globalThis !== "undefined" ? globalThis : window);
