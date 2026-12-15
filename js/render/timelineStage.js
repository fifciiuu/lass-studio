// @ts-check
/**
 * LASS Studio — Shared Auto-Solve Stage & Full Proof Controller (js/render/timelineStage.js)
 * Coordinates Stage View | Full Proof toggling, SVG-only transport controls, playToken-guarded
 * chained 900ms dwell playback, global column-width stability, matrixMotion spins/swaps, and Answer Dock dimming.
 */
(function (root) {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";
  const DWELL_MS = 900;

  /** @type {Set<{ stop: () => void }>} */
  const activeStages = new Set();

  /** @returns {any} */
  function getMotion() {
    return root.LASS && root.LASS.matrixMotion ? root.LASS.matrixMotion : null;
  }

  /** @returns {any} */
  function getRenderer() {
    return root.LASS && root.LASS.stepRenderer ? root.LASS.stepRenderer : null;
  }

  /** @returns {any} */
  function getSfx() {
    return root.LASS && root.LASS.sfx ? root.LASS.sfx : null;
  }

  /**
   * Build a pure inline SVG icon element (zero text inside, aria-hidden="true").
   * @param {"skipStart" | "prev" | "play" | "pause" | "replay" | "next" | "skip"} kind
   * @returns {SVGSVGElement}
   */
  function createTransportIcon(kind) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("width", "16");
    svg.setAttribute("height", "16");
    svg.setAttribute("viewBox", "0 0 16 16");
    svg.setAttribute("fill", "none");
    svg.setAttribute("aria-hidden", "true");

    /** @param {string} d @param {boolean} [filled] */
    const addPath = (d, filled) => {
      const p = document.createElementNS(SVG_NS, "path");
      p.setAttribute("d", d);
      if (filled) {
        p.setAttribute("fill", "currentColor");
        p.setAttribute("stroke", "currentColor");
        p.setAttribute("stroke-width", "1.2");
        p.setAttribute("stroke-linejoin", "round");
      } else {
        p.setAttribute("stroke", "currentColor");
        p.setAttribute("stroke-width", "1.8");
        p.setAttribute("stroke-linecap", "round");
        p.setAttribute("stroke-linejoin", "round");
      }
      svg.appendChild(p);
    };

    if (kind === "skipStart") {
      addPath("M3.75 3.5V12.5M12 3.5L7.25 8L12 12.5", false);
    } else if (kind === "prev") {
      addPath("M10.25 3.5L5.75 8L10.25 12.5", false);
    } else if (kind === "next") {
      addPath("M5.75 3.5L10.25 8L5.75 12.5", false);
    } else if (kind === "play") {
      addPath("M5 3.5L12.25 8L5 12.5V3.5Z", true);
    } else if (kind === "pause") {
      addPath("M5.25 3.5V12.5M10.75 3.5V12.5", false);
    } else if (kind === "replay") {
      addPath("M12.5 8A4.5 4.5 0 1 1 11.18 4.82M12.5 3.25V5.75H10", false);
    } else if (kind === "skip") {
      addPath("M4 3.5L8.75 8L4 12.5M12.25 3.5V12.5", false);
    }
    return svg;
  }

  /**
   * Build an SVG-only transport button with aria-label (strictly zero text, zero title attribute).
   * @param {"skipStart" | "prev" | "play" | "pause" | "replay" | "next" | "skip"} iconKind
   * @param {string} ariaLabel
   * @param {string} extraClass
   * @returns {HTMLButtonElement}
   */
  function createIconButton(iconKind, ariaLabel, extraClass) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `lass-transport-btn ${extraClass}`.trim();
    btn.dataset.sfx = "custom";
    btn.setAttribute("aria-label", ariaLabel);
    btn.appendChild(createTransportIcon(iconKind));
    return btn;
  }

  /** Build the inline checkmark SVG for the Honey-Gold "Solved" completion stamp. @returns {SVGSVGElement} */
  function createSolvedCheckIcon() {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("width", "12");
    svg.setAttribute("height", "12");
    svg.setAttribute("viewBox", "0 0 12 12");
    svg.setAttribute("fill", "none");
    svg.setAttribute("aria-hidden", "true");
    const p = document.createElementNS(SVG_NS, "path");
    p.setAttribute("d", "M2.25 6.25L4.75 8.75L9.75 3.5");
    p.setAttribute("stroke", "currentColor");
    p.setAttribute("stroke-width", "1.9");
    p.setAttribute("stroke-linecap", "round");
    p.setAttribute("stroke-linejoin", "round");
    svg.appendChild(p);
    return svg;
  }

  /**
   * Compute global maximum character width per column across every TimelineStep matrix so columns
   * never shift horizontally during stepping or playback.
   * @param {TimelineStep[]} steps
   * @returns {number[]}
   */
  function computeTimelineColChars(steps) {
    if (!Array.isArray(steps) || steps.length === 0) return [];
    const renderer = getRenderer();
    const motion = getMotion();
    /** @type {number[] | undefined} */
    let maxChars;
    let hasColSwap = false;
    for (let i = 0; i < steps.length; i++) {
      if (steps[i] && steps[i].opType === "COL_SWAP") hasColSwap = true;
      const strMat = renderer
        ? renderer.formatMatrixStrings(steps[i].matrix)
        : steps[i].matrix.map((row) => row.map((c) => String(c)));
      if (motion) {
        maxChars = motion.computeColChars(strMat, maxChars);
      } else if (strMat.length > 0) {
        const cols = strMat[0].length;
        if (!maxChars) maxChars = new Array(cols).fill(1);
        for (let r = 0; r < strMat.length; r++) {
          for (let c = 0; c < cols; c++) {
            if (strMat[r][c].length > maxChars[c]) maxChars[c] = strMat[r][c].length;
          }
        }
      }
    }
    if (!maxChars) return [];
    if (hasColSwap && maxChars.length > 1) {
      let globalMax = 1;
      for (let c = 0; c < maxChars.length; c++) {
        if (maxChars[c] > globalMax) globalMax = maxChars[c];
      }
      return maxChars.map(() => globalMax);
    }
    return maxChars;
  }

  /**
   * Stop all active timeline stages globally and cancel active matrix motion.
   */
  function stop() {
    for (const stage of Array.from(activeStages)) {
      stage.stop();
    }
    const motion = getMotion();
    if (motion && typeof motion.cancel === "function") motion.cancel();
  }

  /**
   * Create a shared Auto-Solve Stage + Full Proof widget.
   * @param {{
   *   heading?: string,
   *   bracket?: "square" | "det",
   *   onStepChange?: (info: { index: number, total: number, step: TimelineStep | null, viewMode: "stage" | "proof", isFinal: boolean, isDimmed: boolean }) => void,
   *   onDockDimChange?: (dimmed: boolean) => void
   * }} [options]
   */
  function createStage(options) {
    const opts = options || {};
    let bracket = opts.bracket === "det" ? "det" : "square";
    /** @type {TimelineStep[]} */
    let steps = [];
    let currentStepIndex = 0;
    /** @type {"stage" | "proof"} */
    let viewMode = "stage";
    let isAnimating = false;
    let isAutoPlaying = false;
    let hasReachedFinal = false;
    let isStale = false;
    let playToken = 0;
    /** @type {"play" | "pause" | "replay" | null} */
    let lastPlayIconKind = null;
    /** @type {ReturnType<typeof setTimeout> | null} */
    let dwellTimer = null;
    /** @type {number | null} */
    let replayRafId = null;
    /** @type {number[]} */
    let globalColChars = [];
    /** @type {HTMLElement | null} */
    let liveGridEl = null;
    /** @type {HTMLElement | null} */
    let liveWrapEl = null;
    /** @type {HTMLElement | null} */
    let liveFactorEl = null;

    // Outer stationery card
    const cardEl = document.createElement("section");
    cardEl.className = "lass-card lass-stage-card";

    // Card header with heading + Stage View | Full Proof pill switcher
    const cardHead = document.createElement("div");
    cardHead.className = "lass-card-header";

    const headingEl = document.createElement("h2");
    headingEl.className = "lass-card-heading";
    headingEl.textContent = opts.heading || "Elimination Stage";

    const viewBar = document.createElement("div");
    viewBar.className = "lass-pill-bar lass-pill-bar-compact";
    viewBar.setAttribute("role", "tablist");
    viewBar.setAttribute("aria-label", "Stage Display Mode");

    const stageTabBtn = document.createElement("button");
    stageTabBtn.type = "button";
    stageTabBtn.className = "lass-pill is-active";
    stageTabBtn.dataset.sfx = "custom";
    stageTabBtn.setAttribute("role", "tab");
    stageTabBtn.setAttribute("aria-selected", "true");
    stageTabBtn.textContent = "Stage View";

    const proofTabBtn = document.createElement("button");
    proofTabBtn.type = "button";
    proofTabBtn.className = "lass-pill";
    proofTabBtn.dataset.sfx = "custom";
    proofTabBtn.setAttribute("role", "tab");
    proofTabBtn.setAttribute("aria-selected", "false");
    proofTabBtn.textContent = "Full Proof";

    viewBar.append(stageTabBtn, proofTabBtn);
    cardHead.append(headingEl, viewBar);

    const staleBannerEl = document.createElement("div");
    staleBannerEl.className = "lass-stale-banner";
    staleBannerEl.setAttribute("aria-live", "polite");
    staleBannerEl.setAttribute("aria-hidden", "true");
    const staleInnerEl = document.createElement("div");
    staleInnerEl.className = "lass-stale-banner-inner";
    const stalePillEl = document.createElement("div");
    stalePillEl.className = "lass-stale-banner-pill";
    stalePillEl.textContent = "Input changed \u2014 click Solve";
    staleInnerEl.appendChild(stalePillEl);
    staleBannerEl.appendChild(staleInnerEl);

    // Stage View container
    const stagePaneEl = document.createElement("div");
    stagePaneEl.className = "lass-stage-pane";

    const stepHeadSlot = document.createElement("div");
    stepHeadSlot.className = "lass-stage-step-head";

    const viewportEl = document.createElement("div");
    viewportEl.className = "lass-stage-viewport";

    const completeStampEl = document.createElement("div");
    completeStampEl.className = "lass-stage-complete-stamp";
    completeStampEl.setAttribute("aria-live", "polite");
    completeStampEl.setAttribute("aria-hidden", "true");
    const stampLabelEl = document.createElement("span");
    stampLabelEl.textContent = "Solved";
    completeStampEl.append(createSolvedCheckIcon(), stampLabelEl);

    const matrixScrollEl = document.createElement("div");
    matrixScrollEl.className = "lass-matrix-scroll lass-stage-matrix-scroll";
    viewportEl.append(completeStampEl, matrixScrollEl);

    const noteEl = document.createElement("div");
    noteEl.className = "lass-stage-note";

    // Transport Controls (Tier 1 Centered 5-Button SVG Row + Tier 2 Counter & Full-Width Scrubber)
    const transportEl = document.createElement("div");
    transportEl.className = "lass-transport";

    const tier1El = document.createElement("div");
    tier1El.className = "lass-transport-tier1";
    const skipStartBtn = createIconButton("skipStart", "Skip to initial step", "lass-transport-skip lass-transport-skip-start");
    const prevBtn = createIconButton("prev", "Previous step", "lass-transport-step lass-transport-prev");
    const playBtn = createIconButton("play", "Play steps", "lass-transport-play");
    const nextBtn = createIconButton("next", "Next step", "lass-transport-step lass-transport-next");
    const skipBtn = createIconButton("skip", "Skip to final step", "lass-transport-skip lass-transport-skip-end");
    tier1El.append(skipStartBtn, prevBtn, playBtn, nextBtn, skipBtn);

    const tier2El = document.createElement("div");
    tier2El.className = "lass-transport-tier2";
    const counterEl = document.createElement("span");
    counterEl.className = "lass-transport-counter";
    counterEl.textContent = "Step 0 / 0";
    const sliderEl = document.createElement("input");
    sliderEl.type = "range";
    sliderEl.className = "lass-stage-slider";
    sliderEl.min = "0";
    sliderEl.max = "0";
    sliderEl.step = "1";
    sliderEl.value = "0";
    sliderEl.disabled = true;
    sliderEl.setAttribute("aria-label", "Timeline step position");
    tier2El.append(counterEl, sliderEl);

    transportEl.append(tier1El, tier2El);
    stagePaneEl.append(stepHeadSlot, viewportEl, noteEl, transportEl);

    // Full Proof container
    const proofPaneEl = document.createElement("div");
    proofPaneEl.className = "lass-proof-pane";
    proofPaneEl.hidden = true;

    cardEl.append(cardHead, staleBannerEl, stagePaneEl, proofPaneEl);

    /** @returns {boolean} */
    function isDockDimmed() {
      if (steps.length === 0) return false;
      if (viewMode === "proof") return false;
      if (hasReachedFinal || currentStepIndex >= steps.length - 1) return false;
      return true;
    }

    function notifyDockDim() {
      if (typeof opts.onDockDimChange === "function") {
        opts.onDockDimChange(isDockDimmed());
      }
    }

    function notifyStepChange() {
      const step = steps[currentStepIndex] || null;
      const isFinal = steps.length > 0 && currentStepIndex >= steps.length - 1;
      if (isFinal) hasReachedFinal = true;
      notifyDockDim();
      if (typeof opts.onStepChange === "function") {
        opts.onStepChange({
          index: currentStepIndex,
          total: steps.length,
          step,
          viewMode,
          isFinal,
          isDimmed: isDockDimmed()
        });
      }
    }

    function updatePlayButtonIcon() {
      const isAtEnd = !isAutoPlaying && steps.length > 1 && currentStepIndex >= steps.length - 1;
      const nextKind = isAutoPlaying ? "pause" : (isAtEnd ? "replay" : "play");
      if (lastPlayIconKind !== nextKind) {
        lastPlayIconKind = nextKind;
        playBtn.replaceChildren(createTransportIcon(nextKind));
      }
      playBtn.setAttribute("aria-label", isAutoPlaying ? "Pause playback" : (isAtEnd ? "Replay steps from start" : "Play steps"));
      playBtn.classList.toggle("is-playing", isAutoPlaying);
      playBtn.classList.toggle("is-replay", isAtEnd);
    }

    /**
     * Sync Honey-Gold Completion Aura + "Solved" stamp on solved final steps, keeping coral-berry CONTRADICTION distinct.
     * @param {TimelineStep | null} step
     * @param {boolean} isFinal
     * @param {boolean} playSound
     */
    function syncCompletionAura(step, isFinal, playSound) {
      const isContradiction = Boolean(step && step.opType === "CONTRADICTION");
      const isSolvedFinal = Boolean(
        isFinal &&
        step &&
        step.opType === "RESULT" &&
        (!step.culpritRows || step.culpritRows.length === 0) &&
        (!step.culpritCols || step.culpritCols.length === 0)
      );
      viewportEl.classList.toggle("is-complete", isSolvedFinal);
      viewportEl.classList.toggle("is-contradiction", isContradiction);
      completeStampEl.classList.toggle("is-visible", isSolvedFinal);
      completeStampEl.setAttribute("aria-hidden", String(!isSolvedFinal));
      if (liveWrapEl && typeof liveWrapEl.querySelectorAll === "function") {
        const brackets = liveWrapEl.querySelectorAll(".lass-stage-bracket, .lass-det-bracket");
        for (let i = 0; i < brackets.length; i++) {
          brackets[i].classList.toggle("lass-bracket-complete", isSolvedFinal);
        }
      }
      if (playSound) {
        const sfx = getSfx();
        if (sfx) {
          if (isSolvedFinal && typeof sfx.complete === "function") sfx.complete();
          else if (isContradiction && typeof sfx.error === "function") sfx.error();
        }
      }
    }

    function syncControls() {
      const total = steps.length;
      updatePlayButtonIcon();
      counterEl.textContent = total > 0 ? `Step ${currentStepIndex} / ${total - 1}` : "Step 0 / 0";

      if (total <= 1) {
        sliderEl.min = "0";
        sliderEl.max = "0";
        sliderEl.step = "1";
        sliderEl.value = "0";
        sliderEl.disabled = true;
        skipStartBtn.disabled = true;
        prevBtn.disabled = true;
        playBtn.disabled = true;
        nextBtn.disabled = true;
        skipBtn.disabled = true;
        return;
      }

      const atStart = currentStepIndex <= 0;
      const atEnd = currentStepIndex >= total - 1;
      const locked = isAnimating || isAutoPlaying;

      sliderEl.min = "0";
      sliderEl.max = String(total - 1);
      sliderEl.step = "1";
      sliderEl.value = String(currentStepIndex);
      sliderEl.disabled = false;

      skipStartBtn.disabled = locked || atStart;
      prevBtn.disabled = locked || atStart;
      nextBtn.disabled = locked || atEnd;
      skipBtn.disabled = locked || atEnd;
      // Non-deadlocking lock: Pause remains clickable during autoplay, and Replay stays active at Final Step
      playBtn.disabled = isAutoPlaying ? false : isAnimating;
    }

    function updateStepHeaderAndNote(step, index) {
      const renderer = getRenderer();
      stepHeadSlot.replaceChildren();
      if (!step) {
        noteEl.textContent = "";
        noteEl.classList.remove("is-contradiction");
        return;
      }
      if (renderer) {
        stepHeadSlot.appendChild(renderer.renderStepHeader(step, index, steps.length));
      } else {
        stepHeadSlot.textContent = `Step ${index}`;
      }
      noteEl.replaceChildren();
      if (step.note) {
        if (renderer) noteEl.appendChild(renderer.renderMathText(step.note));
        else noteEl.textContent = step.note;
      }
      noteEl.classList.toggle("is-contradiction", step.opType === "CONTRADICTION");
    }

    /** @param {TimelineStep | null} step @param {boolean} [instant] */
    function syncOutsideFactor(step, instant) {
      if (!liveWrapEl) return;
      const renderer = getRenderer();
      const targetPill = liveFactorEl || (typeof liveWrapEl.querySelector === "function" ? liveWrapEl.querySelector(".lass-factor-pill") : null);
      if (targetPill && renderer && typeof renderer.updateFactorPill === "function") {
        renderer.updateFactorPill(targetPill, step ? step.factor : undefined, { instant: Boolean(instant) });
        return;
      }
      if (targetPill) targetPill.remove();
      liveFactorEl = null;
      if (renderer && step && step.factor !== undefined) {
        const nextPill = renderer.renderFactorPill(step.factor);
        if (nextPill) {
          liveWrapEl.insertBefore(nextPill, liveWrapEl.firstChild);
          liveFactorEl = nextPill;
        }
      }
    }

    function mountLiveMatrix(step) {
      matrixScrollEl.replaceChildren();
      liveGridEl = null;
      liveWrapEl = null;
      liveFactorEl = null;
      if (!step) return;
      const renderer = getRenderer();
      if (!renderer) return;
      const isDetResultDiag = bracket === "det" &&
        step.opType === "RESULT" &&
        (!step.culpritCols || step.culpritCols.length === 0) &&
        (!step.culpritRows || step.culpritRows.length === 0);
      const built = renderer.renderMatrix(step.matrix, {
        bracket,
        splitCol: step.splitCol,
        factor: step.factor,
        stageFactorSlot: bracket === "det",
        culpritRows: step.culpritRows,
        culpritCols: step.culpritCols,
        culpritColsFromDiag: bracket === "det",
        highlightDiagonal: isDetResultDiag,
        highlightChanged: false,
        colChars: globalColChars
      });
      liveWrapEl = built.root;
      liveGridEl = built.gridEl;
      liveFactorEl = built.factorEl || (built.root && typeof built.root.querySelector === "function" ? built.root.querySelector(".lass-factor-pill") : null);
      matrixScrollEl.appendChild(built.root);
    }

    function renderFullProof() {
      proofPaneEl.replaceChildren();
      const renderer = getRenderer();
      if (!renderer || steps.length === 0) return;

      const list = document.createElement("div");
      list.className = "lass-proof-list";

      for (let i = 0; i < steps.length; i++) {
        const step = steps[i];
        const item = document.createElement("article");
        item.className = "lass-proof-card";
        if (i === currentStepIndex) item.classList.add("is-current");
        if (step.opType === "CONTRADICTION") item.classList.add("is-contradiction");
        item.dataset.stepIndex = String(i);

        // Full-width header bar ABOVE each step's own .lass-matrix-scroll
        const headBar = document.createElement("div");
        headBar.className = "lass-proof-head";
        headBar.appendChild(renderer.renderStepHeader(step, i, steps.length));

        const scroll = document.createElement("div");
        scroll.className = "lass-matrix-scroll";
        const isDetResultDiag = bracket === "det" &&
          step.opType === "RESULT" &&
          (!step.culpritCols || step.culpritCols.length === 0) &&
          (!step.culpritRows || step.culpritRows.length === 0);
        const built = renderer.renderMatrix(step.matrix, {
          bracket,
          splitCol: step.splitCol,
          factor: step.factor,
          culpritRows: step.culpritRows,
          culpritCols: step.culpritCols,
          culpritColsFromDiag: bracket === "det",
          highlightDiagonal: isDetResultDiag,
          changedRows: step.changedRows,
          changedCols: step.changedCols,
          highlightChanged: i > 0 && step.opType !== "RESULT",
          colChars: globalColChars
        });
        scroll.appendChild(built.root);

        item.append(headBar, scroll);
        if (step.opType === "CONTRADICTION" && step.note) {
          const note = document.createElement("div");
          note.className = "lass-stage-note is-contradiction";
          note.appendChild(renderer.renderMathText(step.note));
          item.appendChild(note);
        }

        list.appendChild(item);
      }

      proofPaneEl.appendChild(list);
    }

    function syncProofHighlight() {
      const cards = proofPaneEl.querySelectorAll(".lass-proof-card");
      for (let i = 0; i < cards.length; i++) {
        cards[i].classList.toggle("is-current", i === currentStepIndex);
      }
    }

    /**
     * Immediately stop autoplay timers, invalidate playToken, and cancel in-flight matrixMotion.
     */
    function stopStage() {
      playToken++;
      if (dwellTimer !== null) {
        clearTimeout(dwellTimer);
        dwellTimer = null;
      }
      if (replayRafId !== null && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(replayRafId);
        replayRafId = null;
      }
      isAutoPlaying = false;
      isAnimating = false;
      const motion = getMotion();
      if (liveGridEl && motion && typeof motion.cancel === "function") motion.cancel(liveGridEl);
      const curStep = steps[currentStepIndex] || null;
      if (curStep) {
        const renderer = getRenderer();
        const isFinal = currentStepIndex >= steps.length - 1;
        if (renderer && liveGridEl) {
          const isDetResultDiag = bracket === "det" &&
            curStep.opType === "RESULT" &&
            (!curStep.culpritCols || curStep.culpritCols.length === 0) &&
            (!curStep.culpritRows || curStep.culpritRows.length === 0);
          renderer.applyCellHighlights(liveGridEl, {
            culpritRows: curStep.culpritRows,
            culpritCols: curStep.culpritCols,
            culpritColsFromDiag: bracket === "det",
            highlightDiagonal: isDetResultDiag,
            highlightChanged: false
          });
        }
        syncCompletionAura(curStep, isFinal, false);
      }
      syncControls();
    }

    /**
     * Transition live Stage View grid from currentStepIndex to targetIdx.
     * @param {number} targetIdx
     * @param {{ instant?: boolean, forceSpin?: boolean, silentSfx?: boolean, token?: number, onComplete?: () => void }} [cfg]
     */
    function transitionTo(targetIdx, cfg) {
      if (steps.length === 0) return;
      const clamped = Math.max(0, Math.min(steps.length - 1, targetIdx));
      const optsRun = cfg || {};
      const prevIdx = currentStepIndex;
      const nextStep = steps[clamped];
      const renderer = getRenderer();
      const motion = getMotion();

      currentStepIndex = clamped;
      const isFinal = steps.length > 0 && currentStepIndex >= steps.length - 1;
      if (isFinal) hasReachedFinal = true;

      if (!liveGridEl) {
        mountLiveMatrix(nextStep);
        updateStepHeaderAndNote(nextStep, clamped);
        syncCompletionAura(nextStep, isFinal, !optsRun.silentSfx && clamped !== prevIdx);
        syncControls();
        notifyStepChange();
        if (typeof optsRun.onComplete === "function") optsRun.onComplete();
        return;
      }

      const nextValues = renderer
        ? renderer.formatMatrixStrings(nextStep.matrix)
        : nextStep.matrix.map((row) => row.map((c) => String(c)));

      const useInstant = Boolean(optsRun.instant || !motion || motion.prefersReducedMotion());
      updateStepHeaderAndNote(nextStep, clamped);
      syncOutsideFactor(nextStep, useInstant);

      const finish = () => {
        if (optsRun.token !== undefined && optsRun.token !== playToken) return;
        isAnimating = false;
        if (renderer && liveGridEl) {
          const isDetResultDiag = bracket === "det" &&
            nextStep.opType === "RESULT" &&
            (!nextStep.culpritCols || nextStep.culpritCols.length === 0) &&
            (!nextStep.culpritRows || nextStep.culpritRows.length === 0);
          renderer.applyCellHighlights(liveGridEl, {
            culpritRows: nextStep.culpritRows,
            culpritCols: nextStep.culpritCols,
            culpritColsFromDiag: bracket === "det",
            highlightDiagonal: isDetResultDiag,
            highlightChanged: false
          });
        }
        syncCompletionAura(nextStep, isFinal, !optsRun.silentSfx && clamped !== prevIdx);
        syncControls();
        notifyStepChange();
        if (typeof optsRun.onComplete === "function") optsRun.onComplete();
      };

      if (useInstant) {
        if (motion) {
          motion.spinGrid(liveGridEl, nextValues, {
            instant: true,
            shrinkAfterSpin: false,
            minColChars: globalColChars,
            onSettled: finish
          });
        } else {
          mountLiveMatrix(nextStep);
          finish();
        }
        return;
      }

      // Clear stale culprit, diagonal highlights, and completion aura before animated transition
      syncCompletionAura(null, false, false);
      if (renderer && liveGridEl) {
        renderer.applyCellHighlights(liveGridEl, {
          culpritRows: [],
          culpritCols: [],
          highlightDiagonal: false,
          highlightChanged: false
        });
      }

      isAnimating = true;
      syncControls();

      const isForwardSwap = !optsRun.forceSpin &&
        clamped === prevIdx + 1 &&
        (nextStep.opType === "SWAP" || nextStep.opType === "COL_SWAP") &&
        nextStep.opMeta &&
        typeof nextStep.opMeta.i === "number" &&
        typeof nextStep.opMeta.j === "number" &&
        nextStep.opMeta.i !== nextStep.opMeta.j;

      if (isForwardSwap && nextStep.opMeta) {
        motion.fadeSwap(liveGridEl, {
          kind: nextStep.opType === "COL_SWAP" ? "col" : "row",
          indices: [nextStep.opMeta.i, /** @type {number} */ (nextStep.opMeta.j)],
          nextValues,
          shrinkAfterSpin: false,
          minColChars: globalColChars,
          onSettled: finish
        });
      } else {
        motion.spinGrid(liveGridEl, nextValues, {
          shrinkAfterSpin: false,
          minColChars: globalColChars,
          onSettled: finish
        });
      }
    }

    /**
     * Unified single-step forward transition shared identically by manual Next and Play autoplay
     * so Step 0 -> Step 1 SWAP / COL_SWAP transitions follow the exact same fadeSwap path.
     * @param {number} token
     * @param {() => void} [onComplete]
     */
    function stepForward(token, onComplete) {
      if (currentStepIndex >= steps.length - 1) return;
      transitionTo(currentStepIndex + 1, { token, onComplete });
    }

    /**
     * Chained setTimeout autoplay loop guarded strictly by playToken (never setInterval).
     * Waits 900ms dwell AFTER the 520ms odometer spin or 400ms fade swap settles.
     * @param {number} token
     */
    function runAutoStep(token) {
      if (token !== playToken || !isAutoPlaying) return;
      if (currentStepIndex >= steps.length - 1) {
        isAutoPlaying = false;
        isAnimating = false;
        syncControls();
        notifyStepChange();
        return;
      }
      stepForward(token, () => {
        if (token !== playToken || !isAutoPlaying) return;
        if (currentStepIndex >= steps.length - 1) {
          isAutoPlaying = false;
          syncControls();
          notifyStepChange();
          return;
        }
        dwellTimer = setTimeout(() => {
          dwellTimer = null;
          runAutoStep(token);
        }, DWELL_MS);
      });
    }

    /** @param {"stage" | "proof"} mode */
    function setViewMode(mode) {
      const next = mode === "proof" ? "proof" : "stage";
      if (next === viewMode) return;
      stopStage();
      viewMode = next;
      const isStage = viewMode === "stage";
      stageTabBtn.classList.toggle("is-active", isStage);
      stageTabBtn.setAttribute("aria-selected", String(isStage));
      proofTabBtn.classList.toggle("is-active", !isStage);
      proofTabBtn.setAttribute("aria-selected", String(!isStage));
      stagePaneEl.hidden = !isStage;
      proofPaneEl.hidden = isStage;

      if (isStage) {
        if (steps[currentStepIndex]) {
          mountLiveMatrix(steps[currentStepIndex]);
          updateStepHeaderAndNote(steps[currentStepIndex], currentStepIndex);
          syncCompletionAura(steps[currentStepIndex], currentStepIndex >= steps.length - 1, false);
        } else {
          syncCompletionAura(null, false, false);
        }
        syncControls();
      } else {
        renderFullProof();
      }
      const enterPane = isStage ? stagePaneEl : proofPaneEl;
      enterPane.classList.remove("lass-subtab-enter");
      void enterPane.offsetWidth;
      enterPane.classList.add("lass-subtab-enter");
      const sfx = getSfx();
      if (sfx && typeof sfx.tab === "function") sfx.tab();
      notifyStepChange();
    }

    /**
     * Load a fresh TimelineStep[] sequence, resetting to Step 0 with stabilized global column widths.
     * @param {TimelineStep[]} nextSteps
     * @param {{ bracket?: "square" | "det", startIndex?: number }} [cfg]
     */
    function setSteps(nextSteps, cfg) {
      stopStage();
      steps = Array.isArray(nextSteps) ? nextSteps.slice() : [];
      if (cfg && (cfg.bracket === "det" || cfg.bracket === "square")) bracket = cfg.bracket;
      globalColChars = computeTimelineColChars(steps);
      const startIdx = cfg && typeof cfg.startIndex === "number"
        ? Math.max(0, Math.min(Math.max(0, steps.length - 1), cfg.startIndex))
        : 0;
      currentStepIndex = startIdx;
      hasReachedFinal = steps.length <= 1 || currentStepIndex >= steps.length - 1;
      setStale(false);

      if (steps.length > 0) {
        mountLiveMatrix(steps[currentStepIndex]);
        updateStepHeaderAndNote(steps[currentStepIndex], currentStepIndex);
        syncCompletionAura(steps[currentStepIndex], currentStepIndex >= steps.length - 1, false);
      } else {
        matrixScrollEl.replaceChildren();
        liveGridEl = null;
        liveWrapEl = null;
        liveFactorEl = null;
        updateStepHeaderAndNote(null, 0);
        syncCompletionAura(null, false, false);
      }
      if (viewMode === "proof") renderFullProof();
      syncControls();
      notifyStepChange();
    }

    /** @param {boolean} stale */
    function setStale(stale) {
      isStale = Boolean(stale);
      staleBannerEl.classList.toggle("is-visible", isStale);
      staleBannerEl.setAttribute("aria-hidden", String(!isStale));
      cardEl.classList.toggle("is-stale", isStale);
    }

    // Event bindings (bound once)
    stageTabBtn.addEventListener("click", () => setViewMode("stage"));
    proofTabBtn.addEventListener("click", () => setViewMode("proof"));

    viewBar.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        const nextMode = viewMode === "stage" ? "proof" : "stage";
        setViewMode(nextMode);
        (nextMode === "stage" ? stageTabBtn : proofTabBtn).focus();
      }
    });

    skipStartBtn.addEventListener("click", () => {
      if (isAnimating || isAutoPlaying || steps.length <= 1 || currentStepIndex <= 0) return;
      const sfx = getSfx();
      if (sfx && typeof sfx.tick === "function") sfx.tick();
      hasReachedFinal = false;
      const token = ++playToken;
      transitionTo(0, { token, forceSpin: true });
      notifyDockDim();
    });

    prevBtn.addEventListener("click", () => {
      if (isAnimating || isAutoPlaying || currentStepIndex <= 0) return;
      const sfx = getSfx();
      if (sfx && typeof sfx.tick === "function") sfx.tick();
      const token = ++playToken;
      transitionTo(currentStepIndex - 1, { token });
    });

    nextBtn.addEventListener("click", () => {
      if (isAnimating || isAutoPlaying || currentStepIndex >= steps.length - 1) return;
      const sfx = getSfx();
      if (sfx && typeof sfx.tick === "function") sfx.tick();
      const token = ++playToken;
      stepForward(token);
    });

    playBtn.addEventListener("click", () => {
      const sfx = getSfx();
      if (isAutoPlaying) {
        if (sfx && typeof sfx.click === "function") sfx.click();
        stopStage();
        return;
      }
      if (isAnimating || steps.length <= 1) return;
      if (sfx && typeof sfx.click === "function") sfx.click();
      // Replay mode at Final Step: cleanly reset to Step 0 and play forward
      if (currentStepIndex >= steps.length - 1) {
        const token = ++playToken;
        transitionTo(0, { instant: true, silentSfx: true, token });
        isAutoPlaying = true;
        syncControls();
        const kickoff = () => {
          replayRafId = null;
          if (token !== playToken || !isAutoPlaying) return;
          runAutoStep(token);
        };
        if (typeof requestAnimationFrame === "function") replayRafId = requestAnimationFrame(kickoff);
        else kickoff();
        return;
      }
      isAutoPlaying = true;
      const token = ++playToken;
      syncControls();
      runAutoStep(token);
    });

    skipBtn.addEventListener("click", () => {
      if (isAnimating || isAutoPlaying || steps.length <= 1 || currentStepIndex >= steps.length - 1) return;
      const sfx = getSfx();
      if (sfx && typeof sfx.tick === "function") sfx.tick();
      hasReachedFinal = true;
      notifyDockDim();
      const token = ++playToken;
      transitionTo(steps.length - 1, { token, forceSpin: true });
    });

    // Instant non-animated range slider — permanently active even mid-playback
    /** @param {Event} [event] */
    function handleSliderScrub(event) {
      if (steps.length <= 1) return;
      const rawTarget = Number(sliderEl.value);
      const target = Number.isFinite(rawTarget)
        ? Math.max(0, Math.min(steps.length - 1, Math.round(rawTarget)))
        : currentStepIndex;
      if (event && event.type === "change" && target === currentStepIndex && !isAutoPlaying && !isAnimating) {
        return;
      }
      const prevStep = currentStepIndex;
      if (target !== prevStep) {
        const sfx = getSfx();
        if (sfx && typeof sfx.tick === "function") sfx.tick();
      }
      currentStepIndex = target;
      stopStage();
      const motion = getMotion();
      if (motion && typeof motion.cancel === "function") motion.cancel();
      const token = ++playToken;
      transitionTo(target, { instant: true, token });
    }

    sliderEl.addEventListener("input", handleSliderScrub);
    sliderEl.addEventListener("change", handleSliderScrub);

    // Event delegation on Full Proof cards so clicking a step selects it for Stage View
    proofPaneEl.addEventListener("click", (e) => {
      const target = e.target instanceof Element ? e.target.closest(".lass-proof-card") : null;
      if (!target || !(target instanceof HTMLElement)) return;
      const idx = Number(target.dataset.stepIndex);
      if (Number.isInteger(idx) && idx >= 0 && idx < steps.length) {
        currentStepIndex = idx;
        syncProofHighlight();
        syncControls();
        notifyStepChange();
      }
    });

    const instance = {
      root: cardEl,
      sliderEl,
      skipStartBtn,
      prevBtn,
      playBtn,
      nextBtn,
      skipBtn,
      stageTabBtn,
      proofTabBtn,
      setSteps,
      setViewMode,
      setStale,
      stop: stopStage,
      getCurrentStepIndex: () => currentStepIndex,
      getViewMode: () => viewMode,
      getStepCount: () => steps.length,
      isDimmed: isDockDimmed,
      isPlaying: () => isAutoPlaying,
      isAnimating: () => isAnimating,
      destroy: () => {
        stopStage();
        activeStages.delete(instance);
      }
    };

    activeStages.add(instance);
    syncControls();
    return instance;
  }

  const api = Object.freeze({
    DWELL_MS,
    computeTimelineColChars,
    createStage,
    stop
  });

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else { root.LASS = root.LASS || {}; root.LASS.timelineStage = api; }
})(typeof globalThis !== "undefined" ? globalThis : window);
