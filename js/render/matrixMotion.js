// @ts-check
/**
 * LASS Studio — Shared Matrix Motion Engine (js/render/matrixMotion.js)
 * Two-layer 520ms odometer spin, 400ms pure fade row/column swaps, column-width stability, and cancel().
 */
(function (root) {
  "use strict";

  const SPIN_MS = 520, SWAP_OUT_MS = 160, SWAP_IN_MS = 240, SWAP_TOTAL_MS = 400, FALLBACK_MS = 600;
  const WAVE_STEP_MS = 25, WAVE_COMMIT_MS = 110, WAVE_TOTAL_MS = 280, WAVE_COOLDOWN_MS = 140;

  let motionToken = 0, cancelWatermark = 0, lastWaveSfxAt = -Infinity;
  /** @type {WeakMap<HTMLElement, number>} */
  const gridTokens = new WeakMap();
  /** @type {WeakMap<HTMLElement, number[]>} */
  const colWidthCache = new WeakMap();
  /** @type {WeakMap<HTMLElement, number>} */
  const gridWaveStartAt = new WeakMap();
  /** @type {Set<{ token: number, gridEl: HTMLElement, kind?: string, abort: () => void }>} */
  const activeRecords = new Set();

  /** @returns {boolean} */
  function prefersReducedMotion() {
    return typeof window !== "undefined" && typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  /** Enforce explicit 1-based CSS Grid coordinates. @param {HTMLElement} cellEl @param {number} r @param {number} c */
  function placeCell(cellEl, r, c) {
    cellEl.style.gridRow = String(r + 1);
    cellEl.style.gridColumn = String(c + 1);
    cellEl.dataset.row = String(r);
    cellEl.dataset.col = String(c);
  }

  /** Max character count per column. @param {string[][]} values @param {number[]} [minChars] @returns {number[]} */
  function computeColChars(values, minChars) {
    const rows = Array.isArray(values) ? values.length : 0, cols = rows > 0 && Array.isArray(values[0]) ? values[0].length : 0;
    /** @type {number[]} */
    const out = new Array(cols);
    for (let c = 0; c < cols; c++) {
      let maxLen = minChars && typeof minChars[c] === "number" ? Math.max(1, minChars[c]) : 1;
      for (let r = 0; r < rows; r++) {
        const s = values[r] && values[r][c] !== undefined ? String(values[r][c]) : "";
        if (s.length > maxLen) maxLen = s.length;
      }
      out[c] = maxLen;
    }
    return out;
  }

  /** @param {number[]} colChars @returns {string} */
  function buildColTemplate(colChars) {
    return colChars.map((ch) => `max(56px, calc(${Math.max(1, Math.ceil(ch))} * 1ch + 18px))`).join(" ");
  }

  /** Apply stabilized column widths. @param {HTMLElement} gridEl @param {string[][] | number[]} valuesOrChars @param {number[]} [minChars] */
  function applyColWidths(gridEl, valuesOrChars, minChars) {
    if (!gridEl) return [];
    const chars = Array.isArray(valuesOrChars) && typeof valuesOrChars[0] === "number"
      ? /** @type {number[]} */ (valuesOrChars).map((n, i) => Math.max(1, n, minChars && minChars[i] ? minChars[i] : 1))
      : computeColChars(/** @type {string[][]} */ (valuesOrChars), minChars);
    if (chars.length > 0) { gridEl.style.gridTemplateColumns = buildColTemplate(chars); colWidthCache.set(gridEl, chars); }
    return chars;
  }

  /** @param {HTMLElement} cellEl @returns {HTMLElement} */
  function ensureContentNode(cellEl) {
    const input = /** @type {HTMLInputElement | null} */ (cellEl.querySelector("input"));
    if (input) return input;
    let span = /** @type {HTMLElement | null} */ (cellEl.querySelector(".lass-cell-text"));
    if (!span) {
      if (typeof document === "undefined") return cellEl;
      const existing = cellEl.textContent || "";
      cellEl.textContent = "";
      span = document.createElement("span");
      span.className = "lass-cell-text";
      span.textContent = existing;
      cellEl.appendChild(span);
    }
    return span;
  }

  /** @param {HTMLElement} cellEl @returns {string} */
  function readCellText(cellEl) {
    const input = /** @type {HTMLInputElement | null} */ (cellEl.querySelector("input"));
    if (input) return input.value.trim();
    const span = /** @type {HTMLElement | null} */ (cellEl.querySelector(".lass-cell-text"));
    const raw = span ? span.textContent : (cellEl.dataset.value !== undefined ? cellEl.dataset.value : cellEl.textContent);
    return String(raw || "").trim();
  }

  /** @param {HTMLInputElement} input */
  function lockInput(input) {
    input.blur(); input.readOnly = true; input.tabIndex = -1; input.style.pointerEvents = "none";
  }

  /** @param {HTMLElement} cellEl @param {string} [val] */
  function restoreCell(cellEl, val) {
    cellEl.classList.remove("is-spinning", "is-clearing");
    cellEl.style.removeProperty("--lass-clear-delay");
    const drums = cellEl.querySelectorAll(".odometer-drum");
    for (let i = 0; i < drums.length; i++) drums[i].remove();
    const input = /** @type {HTMLInputElement | null} */ (cellEl.querySelector("input"));
    if (input) {
      if (val !== undefined) {
        input.value = val;
        cellEl.dataset.value = val;
      }
      input.readOnly = false; input.tabIndex = 0;
      input.classList.remove("lass-swap-text-out", "lass-swap-text-in", "is-clearing");
      input.style.removeProperty("--lass-clear-delay");
      input.style.opacity = ""; input.style.pointerEvents = ""; input.style.transition = "";
    } else {
      const span = ensureContentNode(cellEl);
      if (val !== undefined) {
        span.textContent = val;
        cellEl.dataset.value = val;
      } else if (cellEl.dataset.value === undefined) {
        cellEl.dataset.value = (span.textContent || "").trim();
      }
      span.classList.remove("lass-swap-text-out", "lass-swap-text-in", "is-clearing");
      span.style.removeProperty("--lass-clear-delay");
      span.style.opacity = ""; span.style.transition = "";
    }
  }

  /** @param {HTMLElement[][]} cells @param {string[][]} nextValues */
  function commitAllCells(cells, nextValues) {
    for (let r = 0; r < nextValues.length; r++) {
      for (let c = 0; c < nextValues[0].length; c++) {
        if (cells[r][c]) restoreCell(cells[r][c], String(nextValues[r][c]));
      }
    }
  }

  /** @param {HTMLElement} gridEl */
  function cancelGrid(gridEl) {
    for (const rec of Array.from(activeRecords)) if (rec.gridEl === gridEl) rec.abort();
    gridWaveStartAt.delete(gridEl);
    if (!gridEl || typeof gridEl.querySelectorAll !== "function") return;
    const leftovers = gridEl.querySelectorAll(".odometer-drum, .lass-swap-halo");
    for (let i = 0; i < leftovers.length; i++) leftovers[i].remove();
    const activeCells = gridEl.querySelectorAll(".lass-cell.is-spinning, .lass-cell.is-clearing");
    for (let i = 0; i < activeCells.length; i++) restoreCell(/** @type {HTMLElement} */ (activeCells[i]));
    const staleNodes = gridEl.querySelectorAll(".lass-swap-text-out, .lass-swap-text-in, .is-clearing");
    for (let i = 0; i < staleNodes.length; i++) {
      const n = /** @type {HTMLElement} */ (staleNodes[i]);
      n.classList.remove("lass-swap-text-out", "lass-swap-text-in", "is-clearing");
      n.style.removeProperty("--lass-clear-delay");
      if (typeof HTMLInputElement !== "undefined" && n instanceof HTMLInputElement) {
        n.readOnly = false; n.tabIndex = 0; n.style.pointerEvents = "";
      }
    }
  }

  /** Immediately cancel active motion (for one grid or globally across document). @param {HTMLElement} [targetGridEl] */
  function cancel(targetGridEl) {
    if (targetGridEl) { cancelGrid(targetGridEl); return; }
    cancelWatermark = ++motionToken;
    for (const rec of Array.from(activeRecords)) {
      gridWaveStartAt.delete(rec.gridEl);
      rec.abort();
    }
    activeRecords.clear();
    if (typeof document === "undefined") return;
    const leftovers = document.querySelectorAll(".odometer-drum, .lass-swap-halo");
    for (let i = 0; i < leftovers.length; i++) leftovers[i].remove();
    const activeCells = document.querySelectorAll(".lass-cell.is-spinning, .lass-cell.is-clearing");
    for (let i = 0; i < activeCells.length; i++) restoreCell(/** @type {HTMLElement} */ (activeCells[i]));
    const staleNodes = document.querySelectorAll(".lass-swap-text-out, .lass-swap-text-in, .is-clearing");
    for (let i = 0; i < staleNodes.length; i++) {
      const n = /** @type {HTMLElement} */ (staleNodes[i]);
      n.classList.remove("lass-swap-text-out", "lass-swap-text-in", "is-clearing");
      n.style.removeProperty("--lass-clear-delay");
      if (typeof HTMLInputElement !== "undefined" && n instanceof HTMLInputElement) {
        n.readOnly = false; n.tabIndex = 0; n.style.pointerEvents = "";
      }
    }
  }

  /** @param {HTMLElement} gridEl @param {string[][]} nextValues @param {number[]} [minChars] @param {boolean} [shrink] */
  function prepareGrid(gridEl, nextValues, minChars, shrink) {
    cancelGrid(gridEl);
    const rows = nextValues.length, cols = nextValues[0].length;
    /** @type {HTMLElement[][]} */
    const cells = Array.from({ length: rows }, () => new Array(cols));
    const list = gridEl.querySelectorAll(".lass-cell");
    for (let idx = 0; idx < list.length; idx++) {
      const el = /** @type {HTMLElement} */ (list[idx]);
      const r = el.dataset.row !== undefined ? Number(el.dataset.row) : Math.floor(idx / cols);
      const c = el.dataset.col !== undefined ? Number(el.dataset.col) : (idx % cols);
      if (r >= 0 && r < rows && c >= 0 && c < cols) { placeCell(el, r, c); cells[r][c] = el; }
    }
    const prevValues = cells.map((row) => row.map((cell) => (cell ? readCellText(cell) : "")));
    const oldChars = colWidthCache.get(gridEl) || computeColChars(prevValues, minChars);
    const newChars = computeColChars(nextValues, minChars);
    const expandedChars = newChars.map((ch, c) => Math.max(ch, oldChars[c] || 1));
    return { rows, cols, cells, prevValues, expandedChars, settledChars: shrink ? newChars : expandedChars };
  }

  /** Two-layer 520ms odometer spin with subtle inward glow strictly on mutated cells. @param {HTMLElement} gridEl @param {string[][]} nextValues @param {{ shrinkAfterSpin?: boolean, instant?: boolean, minColChars?: number[], onSettled?: () => void }} [options] */
  function spinGrid(gridEl, nextValues, options) {
    if (!gridEl || !Array.isArray(nextValues) || nextValues.length === 0) return;
    const opts = options || {};
    const st = prepareGrid(gridEl, nextValues, opts.minColChars, opts.shrinkAfterSpin !== false);
    if (opts.instant || prefersReducedMotion() || typeof document === "undefined") {
      commitAllCells(st.cells, nextValues);
      applyColWidths(gridEl, st.settledChars);
      if (typeof opts.onSettled === "function") opts.onSettled();
      return;
    }
    applyColWidths(gridEl, st.expandedChars);
    const token = ++motionToken;
    gridTokens.set(gridEl, token);
    /** @type {Array<{ cell: HTMLElement, prevVal: string, nextVal: string }>} */
    const changes = [];
    for (let r = 0; r < st.rows; r++) {
      for (let c = 0; c < st.cols; c++) {
        const cell = st.cells[r][c];
        if (!cell) continue;
        const prevVal = st.prevValues[r][c], nextVal = String(nextValues[r][c]).trim();
        if (prevVal === nextVal) { restoreCell(cell, nextVal); continue; }
        changes.push({ cell, prevVal, nextVal });
      }
    }
    if (changes.length === 0) {
      applyColWidths(gridEl, st.settledChars);
      if (typeof opts.onSettled === "function") opts.onSettled();
      return;
    }

    let finished = 0, done = false;
    /** @type {number | null} */
    let startRafId = null;
    /** @type {ReturnType<typeof setTimeout> | null} */
    let fallback = null;
    const finalize = (/** @type {boolean} */ notify) => {
      if (done) return;
      done = true;
      if (startRafId !== null && typeof cancelAnimationFrame === "function") cancelAnimationFrame(startRafId);
      if (fallback !== null) clearTimeout(fallback);
      activeRecords.delete(record);
      commitAllCells(st.cells, nextValues);
      applyColWidths(gridEl, st.settledChars);
      if (notify && token > cancelWatermark && gridTokens.get(gridEl) === token && typeof opts.onSettled === "function") opts.onSettled();
    };
    const record = { token, gridEl, abort: () => finalize(false) };
    activeRecords.add(record);

    // Defer spin kickoff to a clean animation frame so Step 0 -> Step 1 header/Play button DOM
    // mutations lay out before mutated-cell glows and odometer drums begin animating.
    const beginSpin = () => {
      startRafId = null;
      if (done || token <= cancelWatermark || gridTokens.get(gridEl) !== token) return;
      for (let i = 0; i < changes.length; i++) {
        const { cell, prevVal, nextVal } = changes[i];
        cell.classList.add("is-spinning");
        const input = /** @type {HTMLInputElement | null} */ (cell.querySelector("input"));
        if (input) { lockInput(input); input.style.opacity = "0"; input.value = nextVal; }
        else { const span = ensureContentNode(cell); span.textContent = nextVal; span.style.opacity = "0"; }
        cell.dataset.value = nextVal;

        const drumEl = document.createElement("div"), trackEl = document.createElement("div");
        const f1 = document.createElement("div"), f2 = document.createElement("div");
        drumEl.className = "lass-odometer-drum odometer-drum"; drumEl.setAttribute("aria-hidden", "true");
        trackEl.className = "lass-odometer-track";
        f1.className = f2.className = "lass-odometer-face odometer-slot";
        f1.textContent = prevVal; f2.textContent = nextVal;
        trackEl.append(f1, f2); drumEl.appendChild(trackEl);
        drumEl.addEventListener("animationend", (e) => {
          if (e.target !== drumEl || token <= cancelWatermark || gridTokens.get(gridEl) !== token) return;
          if (++finished >= changes.length) finalize(true);
        });
        cell.appendChild(drumEl);
      }
      fallback = setTimeout(() => finalize(true), FALLBACK_MS);
    };

    if (typeof requestAnimationFrame === "function") startRafId = requestAnimationFrame(beginSpin);
    else beginSpin();
  }

  /** Pure 400ms GPU keyframe fade swap (160ms out -> swap -> 240ms in) with unified rectangular .lass-swap-halo. @param {HTMLElement} gridEl @param {{ kind: "row" | "col", indices: number[], nextValues: string[][], shrinkAfterSpin?: boolean, instant?: boolean, minColChars?: number[], onSettled?: () => void }} config */
  function fadeSwap(gridEl, config) {
    if (!gridEl || !config || !Array.isArray(config.nextValues) || config.nextValues.length === 0) return;
    const st = prepareGrid(gridEl, config.nextValues, config.minColChars, config.shrinkAfterSpin !== false);
    if (config.instant || prefersReducedMotion() || typeof document === "undefined") {
      commitAllCells(st.cells, config.nextValues);
      applyColWidths(gridEl, st.settledChars);
      if (typeof config.onSettled === "function") config.onSettled();
      return;
    }
    applyColWidths(gridEl, st.expandedChars);
    const token = ++motionToken;
    gridTokens.set(gridEl, token);
    const isRow = config.kind !== "col", limit = isRow ? st.rows : st.cols;
    const tracks = Array.from(new Set((config.indices || []).filter((i) => Number.isInteger(i) && i >= 0 && i < limit)));
    /** @type {HTMLDivElement[]} */
    let halos = [];

    /** @type {Array<{ r: number, c: number, cell: HTMLElement, node: HTMLElement }>} */
    const affected = [];
    for (let r = 0; r < st.rows; r++) {
      for (let c = 0; c < st.cols; c++) {
        if (!st.cells[r][c] || !tracks.includes(isRow ? r : c)) continue;
        const cell = st.cells[r][c];
        const node = ensureContentNode(cell);
        if (typeof HTMLInputElement !== "undefined" && node instanceof HTMLInputElement) lockInput(node);
        node.classList.remove("lass-swap-text-out", "lass-swap-text-in");
        affected.push({ r, c, cell, node });
      }
    }
    let done = false;
    let swapped = false;
    /** @type {number | null} */
    let startRafId = null;
    /** @type {Array<ReturnType<typeof setTimeout>>} */
    const timers = [];
    /** @type {((e: AnimationEvent) => void) | null} */
    let outEndHandler = null;
    /** @type {((e: AnimationEvent) => void) | null} */
    let inEndHandler = null;
    const watchNode = affected.length > 0 ? affected[0].node : null;

    const detachListeners = () => {
      if (watchNode && outEndHandler) { watchNode.removeEventListener("animationend", outEndHandler); outEndHandler = null; }
      if (watchNode && inEndHandler) { watchNode.removeEventListener("animationend", inEndHandler); inEndHandler = null; }
    };

    const finalize = (/** @type {boolean} */ notify) => {
      if (done) return;
      done = true;
      detachListeners();
      if (startRafId !== null && typeof cancelAnimationFrame === "function") cancelAnimationFrame(startRafId);
      for (let i = 0; i < timers.length; i++) clearTimeout(timers[i]);
      activeRecords.delete(record);
      for (let i = 0; i < halos.length; i++) halos[i].remove();
      halos = [];
      commitAllCells(st.cells, config.nextValues);
      applyColWidths(gridEl, st.settledChars);
      if (notify && token > cancelWatermark && gridTokens.get(gridEl) === token && typeof config.onSettled === "function") config.onSettled();
    };
    const record = { token, gridEl, abort: () => finalize(false) };
    activeRecords.add(record);

    const performSwapAndFadeIn = () => {
      if (done || swapped || token <= cancelWatermark || gridTokens.get(gridEl) !== token) return;
      swapped = true;
      if (watchNode && outEndHandler) { watchNode.removeEventListener("animationend", outEndHandler); outEndHandler = null; }
      for (let i = 0; i < affected.length; i++) {
        const it = affected[i], v = String(config.nextValues[it.r][it.c]).trim();
        if (typeof HTMLInputElement !== "undefined" && it.node instanceof HTMLInputElement) it.node.value = v;
        else it.node.textContent = v;
        it.cell.dataset.value = v;
        it.node.classList.remove("lass-swap-text-out");
        it.node.classList.add("lass-swap-text-in");
      }
      if (watchNode) {
        inEndHandler = (/** @type {AnimationEvent} */ e) => {
          if (e.target !== watchNode || (e.animationName && e.animationName !== "lassSwapTextIn")) return;
          finalize(true);
        };
        watchNode.addEventListener("animationend", inEndHandler);
      }
      timers.push(setTimeout(() => finalize(true), SWAP_IN_MS + 40));
    };

    const beginFadeOut = () => {
      startRafId = null;
      if (done || token <= cancelWatermark || gridTokens.get(gridEl) !== token) return;
      // Mount unified row/column swap halos on the exact same animation frame that cell fade-out begins
      halos = tracks.map((idx) => {
        const halo = document.createElement("div");
        halo.className = "lass-swap-halo";
        halo.setAttribute("aria-hidden", "true");
        halo.style.gridRow = isRow ? String(idx + 1) : "1 / -1";
        halo.style.gridColumn = isRow ? "1 / -1" : String(idx + 1);
        gridEl.appendChild(halo);
        return halo;
      });
      if (root.LASS && root.LASS.sfx && typeof root.LASS.sfx.swap === "function") root.LASS.sfx.swap();
      if (affected.length === 0) {
        timers.push(setTimeout(() => finalize(true), SWAP_TOTAL_MS));
        return;
      }
      for (let i = 0; i < affected.length; i++) {
        affected[i].node.classList.add("lass-swap-text-out");
      }
      if (watchNode) {
        outEndHandler = (/** @type {AnimationEvent} */ e) => {
          if (e.target !== watchNode || (e.animationName && e.animationName !== "lassSwapTextOut")) return;
          performSwapAndFadeIn();
        };
        watchNode.addEventListener("animationend", outEndHandler);
      }
      timers.push(setTimeout(performSwapAndFadeIn, SWAP_OUT_MS + 24));
    };

    if (typeof requestAnimationFrame === "function") startRafId = requestAnimationFrame(beginFadeOut);
    else beginFadeOut();
    timers.push(setTimeout(() => finalize(true), Math.max(FALLBACK_MS, SWAP_TOTAL_MS + 220)));
  }

  /**
   * Check whether a waveClear is currently in-flight on gridEl.
   * @param {HTMLElement} gridEl
   * @returns {boolean}
   */
  function hasActiveWave(gridEl) {
    for (const rec of activeRecords) {
      if (rec.gridEl === gridEl && rec.kind === "wave") return true;
    }
    return false;
  }

  /**
   * Check whether an in-flight waveClear on gridEl is within the audio throttle window (~140ms).
   * Note: NEVER blocks the visual wave — only throttles sfx.clear().
   * @param {HTMLElement} gridEl
   * @returns {boolean}
   */
  function isWithinWaveCooldown(gridEl) {
    const startedAt = gridWaveStartAt.get(gridEl);
    if (startedAt === undefined || Date.now() - startedAt >= WAVE_COOLDOWN_MS) return false;
    return hasActiveWave(gridEl);
  }

  function playClearSfxThrottled() {
    const now = Date.now();
    if (now - lastWaveSfxAt < WAVE_COOLDOWN_MS) return;
    lastWaveSfxAt = now;
    if (root.LASS && root.LASS.sfx && typeof root.LASS.sfx.clear === "function") root.LASS.sfx.clear();
  }

  /**
   * Full-grid Blueberry diagonal wave clear (25ms * (r + c) stagger across ALL cells, including zeros).
   * First/normal Clear commits each cell at its wave peak (delay + 110ms).
   * Spam Clear (while a wave is active) commits all cells to "0" synchronously, strips stale classes,
   * forces reflow, and restarts the diagonal wave from (0, 0) with only sfx.clear() throttled (~140ms).
   * @param {HTMLElement} gridEl
   * @param {string[][]} nextValues
   * @param {{ shrinkAfterSpin?: boolean, instant?: boolean, minColChars?: number[], silentSfx?: boolean, targets?: Array<{ el: HTMLInputElement, r: number, c: number, nextVal: string }>, onSettled?: () => void }} [options]
   */
  function waveClear(gridEl, nextValues, options) {
    if (!gridEl) return;
    const opts = options || {};
    const isSpamRestart = !opts.instant && hasActiveWave(gridEl);
    const hasMatrixCells = typeof gridEl.querySelectorAll === "function" && gridEl.querySelectorAll(".lass-cell").length > 0;

    if (hasMatrixCells && Array.isArray(nextValues) && nextValues.length > 0) {
      const st = prepareGrid(gridEl, nextValues, opts.minColChars, opts.shrinkAfterSpin !== false);
      /** @type {Array<{ r: number, c: number, cell: HTMLElement, nextVal: string }>} */
      const waveCells = [];
      for (let r = 0; r < st.rows; r++) {
        for (let c = 0; c < st.cols; c++) {
          const cell = st.cells[r][c];
          if (!cell) continue;
          const nextVal = String(nextValues[r][c]).trim();
          cell.classList.remove("is-clearing");
          cell.style.removeProperty("--lass-clear-delay");
          waveCells.push({ r, c, cell, nextVal });
        }
      }
      if (isSpamRestart) commitAllCells(st.cells, nextValues);

      if (opts.instant || prefersReducedMotion() || typeof document === "undefined" || waveCells.length === 0) {
        commitAllCells(st.cells, nextValues);
        applyColWidths(gridEl, st.settledChars);
        if (typeof opts.onSettled === "function") opts.onSettled();
        return;
      }

      if (typeof gridEl.offsetWidth === "number") void gridEl.offsetWidth;
      applyColWidths(gridEl, st.expandedChars);
      const token = ++motionToken;
      gridTokens.set(gridEl, token);
      gridWaveStartAt.set(gridEl, Date.now());
      let done = false;
      /** @type {number | null} */
      let startRafId = null;
      /** @type {Array<ReturnType<typeof setTimeout>>} */
      const timers = [];

      const finalize = (/** @type {boolean} */ notify) => {
        if (done) return;
        done = true;
        if (startRafId !== null && typeof cancelAnimationFrame === "function") cancelAnimationFrame(startRafId);
        for (let i = 0; i < timers.length; i++) clearTimeout(timers[i]);
        activeRecords.delete(record);
        gridWaveStartAt.delete(gridEl);
        commitAllCells(st.cells, nextValues);
        applyColWidths(gridEl, st.settledChars);
        if (notify && token > cancelWatermark && gridTokens.get(gridEl) === token && typeof opts.onSettled === "function") opts.onSettled();
      };
      const record = { token, gridEl, kind: "wave", abort: () => finalize(false) };
      activeRecords.add(record);

      const beginWave = () => {
        startRafId = null;
        if (done || token <= cancelWatermark || gridTokens.get(gridEl) !== token) return;
        for (let i = 0; i < waveCells.length; i++) {
          waveCells[i].cell.classList.remove("is-clearing");
          waveCells[i].cell.style.removeProperty("--lass-clear-delay");
        }
        if (typeof gridEl.offsetWidth === "number") void gridEl.offsetWidth;
        if (!opts.silentSfx) playClearSfxThrottled();
        let maxDelay = 0;
        for (let i = 0; i < waveCells.length; i++) {
          const item = waveCells[i];
          const delay = WAVE_STEP_MS * (item.r + item.c);
          if (delay > maxDelay) maxDelay = delay;
          const input = /** @type {HTMLInputElement | null} */ (item.cell.querySelector("input"));
          if (input) lockInput(input);
          item.cell.style.setProperty("--lass-clear-delay", `${delay}ms`);
          item.cell.classList.add("is-clearing");
          if (!isSpamRestart) {
            timers.push(setTimeout(() => {
              if (done || token <= cancelWatermark || gridTokens.get(gridEl) !== token) return;
              if (input) input.value = item.nextVal;
              else ensureContentNode(item.cell).textContent = item.nextVal;
              item.cell.dataset.value = item.nextVal;
            }, delay + WAVE_COMMIT_MS));
          }
        }
        timers.push(setTimeout(() => finalize(true), maxDelay + WAVE_TOTAL_MS));
      };

      if (typeof requestAnimationFrame === "function") startRafId = requestAnimationFrame(beginWave);
      else beginWave();
      return;
    }

    // Flexible input-grid path (Vectors & Applications workspaces)
    cancelGrid(gridEl);
    /** @type {Array<{ el: HTMLInputElement, r: number, c: number, nextVal: string }>} */
    let items = [];
    if (Array.isArray(opts.targets) && opts.targets.length > 0) {
      items = opts.targets.filter((t) => Boolean(t && t.el)).map((t) => ({ el: t.el, r: t.r, c: t.c, nextVal: String(t.nextVal) }));
    } else if (typeof gridEl.querySelectorAll === "function" && Array.isArray(nextValues)) {
      const flatVals = nextValues.reduce((acc, row) => acc.concat(Array.isArray(row) ? row : [row]), /** @type {any[]} */ ([]));
      const cols = Array.isArray(nextValues[0]) && nextValues[0].length > 0 ? nextValues[0].length : 1;
      const nodes = gridEl.querySelectorAll(".lass-cell-input");
      for (let i = 0; i < nodes.length && i < flatVals.length; i++) {
        const inp = /** @type {HTMLInputElement} */ (nodes[i]);
        const r = inp.dataset && inp.dataset.row !== undefined ? Number(inp.dataset.row) : Math.floor(i / cols);
        const c = inp.dataset && inp.dataset.col !== undefined ? Number(inp.dataset.col) : (i % cols);
        items.push({ el: inp, r, c, nextVal: String(flatVals[i]) });
      }
    }

    const commitFlexible = () => {
      for (let i = 0; i < items.length; i++) {
        const inp = items[i].el;
        if (!inp) continue;
        inp.value = items[i].nextVal;
        inp.readOnly = false;
        inp.tabIndex = 0;
        inp.style.pointerEvents = "";
        inp.classList.remove("is-clearing");
        inp.style.removeProperty("--lass-clear-delay");
      }
    };

    for (let i = 0; i < items.length; i++) {
      items[i].el.classList.remove("is-clearing");
      items[i].el.style.removeProperty("--lass-clear-delay");
    }
    if (isSpamRestart) commitFlexible();

    if (opts.instant || prefersReducedMotion() || typeof document === "undefined" || items.length === 0) {
      commitFlexible();
      if (typeof opts.onSettled === "function") opts.onSettled();
      return;
    }

    if (typeof gridEl.offsetWidth === "number") void gridEl.offsetWidth;
    const token = ++motionToken;
    gridTokens.set(gridEl, token);
    gridWaveStartAt.set(gridEl, Date.now());
    let done = false;
    /** @type {number | null} */
    let startRafId = null;
    /** @type {Array<ReturnType<typeof setTimeout>>} */
    const timers = [];

    const finalize = (/** @type {boolean} */ notify) => {
      if (done) return;
      done = true;
      if (startRafId !== null && typeof cancelAnimationFrame === "function") cancelAnimationFrame(startRafId);
      for (let i = 0; i < timers.length; i++) clearTimeout(timers[i]);
      activeRecords.delete(record);
      gridWaveStartAt.delete(gridEl);
      commitFlexible();
      if (notify && token > cancelWatermark && gridTokens.get(gridEl) === token && typeof opts.onSettled === "function") opts.onSettled();
    };
    const record = { token, gridEl, kind: "wave", abort: () => finalize(false) };
    activeRecords.add(record);

    const beginWave = () => {
      startRafId = null;
      if (done || token <= cancelWatermark || gridTokens.get(gridEl) !== token) return;
      for (let i = 0; i < items.length; i++) {
        items[i].el.classList.remove("is-clearing");
        items[i].el.style.removeProperty("--lass-clear-delay");
      }
      if (typeof gridEl.offsetWidth === "number") void gridEl.offsetWidth;
      if (!opts.silentSfx) playClearSfxThrottled();
      let maxDelay = 0;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const delay = WAVE_STEP_MS * (item.r + item.c);
        if (delay > maxDelay) maxDelay = delay;
        lockInput(item.el);
        item.el.style.setProperty("--lass-clear-delay", `${delay}ms`);
        item.el.classList.add("is-clearing");
        if (!isSpamRestart) {
          timers.push(setTimeout(() => {
            if (done || token <= cancelWatermark || gridTokens.get(gridEl) !== token) return;
            item.el.value = item.nextVal;
          }, delay + WAVE_COMMIT_MS));
        }
      }
      timers.push(setTimeout(() => finalize(true), maxDelay + WAVE_TOTAL_MS));
    };

    if (typeof requestAnimationFrame === "function") startRafId = requestAnimationFrame(beginWave);
    else beginWave();
  }

  const api = Object.freeze({
    SPIN_MS, SWAP_OUT_MS, SWAP_IN_MS, SWAP_TOTAL_MS, FALLBACK_MS, WAVE_STEP_MS, WAVE_COMMIT_MS, WAVE_TOTAL_MS, WAVE_COOLDOWN_MS,
    prefersReducedMotion, isWithinWaveCooldown, placeCell, computeColChars, buildColTemplate, applyColWidths, spinGrid, fadeSwap, waveClear, cancel
  });
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else { root.LASS = root.LASS || {}; root.LASS.matrixMotion = api; }
})(typeof globalThis !== "undefined" ? globalThis : window);
