// @ts-check
/**
 * LASS Studio — Home-Only Guide Workspace UI (js/ui/tabGuide.js)
 * Topbar-switched three-section stationery guide with uniform Group 4 Details modal.
 */
(function (root) {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";

  const SUBTABS = Object.freeze([
    Object.freeze({ id: "overview", label: "Overview & Controls" }),
    Object.freeze({ id: "walkthrough", label: "Workspace Walkthrough" }),
    Object.freeze({ id: "credits", label: "Group 4 & Credits" })
  ]);

  const ABOUT_TEXT =
    "LASS Studio is a linear algebra tool prepared for MATH 018. Calculations use exact fractions and simplified radicals rather than rounded decimals, except when a decimal estimate is helpful for incompatible radical sums or long-term interest balances.";

  const OVERVIEW_CARDS = Object.freeze([
    Object.freeze({
      heading: "Entering Values",
      body: "Type whole numbers, decimals, or fractions such as -3/4 or 1.5 into any box. Press Enter to solve, use the Arrow keys to move across matrix entries, and press Escape to close any open message or panel."
    }),
    Object.freeze({
      heading: "Step Timeline",
      body: "Workspaces with step-by-step solutions include five playback buttons: Skip to Start, Previous, Play or Pause, Next, and Skip to Final. Use the slider bar underneath to jump straight to any step, or switch between Stage View and Full Proof."
    }),
    Object.freeze({
      heading: "Send Result To",
      body: "Matrix answers can be passed directly into another workspace without retyping. Use the Send Result To bar below the results panel to move a matrix straight into Matrices, Gauss-Jordan, Matrix Inverse, or Determinants."
    }),
    Object.freeze({
      heading: "Theme & Sound",
      body: "Use the two buttons in the top-right corner to switch between Light and Dark Mode or turn sound effects on and off. Your choices stay active across every screen."
    })
  ]);

  const WORKSPACE_GUIDES = Object.freeze([
    Object.freeze({
      id: "vectors",
      label: "Vectors",
      topics: "Vector arithmetic, parallelism, linear combinations, dot products, norms, angles, vector inequalities, and vector expressions.",
      bullets: Object.freeze([
        "Switch between Operations, Linear Combination, and Expression at the top of the panel.",
        "Enter 1D to 6D components, or click Preset to cycle through five sample problems covering orthogonal vectors, scaling with radicals, and linear combination checks.",
        "For 2D vectors, toggle Parallelogram, Head-to-Tail, and Unit Circle on the Cartesian Plane while the angle arc and right-angle marker display automatically alongside the exact answers."
      ])
    }),
    Object.freeze({
      id: "matrices",
      label: "Matrices",
      topics: "Matrix addition, subtraction, scalar multiplication, matrix multiplication, transpose, matrix powers, and matrix classification.",
      bullets: Object.freeze([
        "Adjust the row and column counts of Matrix A and Matrix B anywhere from 1\u00D71 up to 6\u00D76.",
        "Choose an operation from the mode bar, enter scalar weights or whole-number powers from 1 to 12, and click Solve.",
        "Properties such as Square, Diagonal, Symmetric, and Upper Triangular appear automatically, and any matrix answer can be forwarded with Send Result To."
      ])
    }),
    Object.freeze({
      id: "gaussJordan",
      label: "Gauss-Jordan",
      topics: "Row echelon form, reduced row echelon form, echelon checking, linear systems, matrix inversion, elementary matrix factorization, and homogeneous systems.",
      bullets: Object.freeze([
        "Pick a mode from the top bar: Linear System, Echelon Audit, Homogeneous, Matrix Inverse, or Elementary Factorization, then enter values or load a preset.",
        "Watch each elementary row operation one move at a time in Stage View, or switch to Full Proof to read every step from start to finish.",
        "Inconsistent systems and singular matrices stop at the exact row that causes the contradiction and highlight it in place."
      ])
    }),
    Object.freeze({
      id: "determinants",
      label: "Determinants",
      topics: "3\u00D73 diagonal method, permutation and inversion expansion, and triangular reduction using elementary row and column operations.",
      bullets: Object.freeze([
        "Choose one of the three determinant methods: 3\u00D73 Diagonal, Permutation & Inversion, or Triangular Reduction.",
        "3\u00D73 Diagonal extends the matrix into a 3\u00D75 display and pairs the downward and upward diagonal products.",
        "Permutation & Inversion lists every nonzero permutation with its inversion count and sign up to 6\u00D76.",
        "Triangular Reduction steps through row and column operations while tracking the outside factor to the left of the determinant bars."
      ])
    }),
    Object.freeze({
      id: "applications",
      label: "Interest Simulator",
      topics: "2\u00D72 matrix dynamical systems, compound and simple interest comparison, transition matrix determinants, and single-year deposit changes.",
      bullets: Object.freeze([
        "Enter the starting principal, annual rate, yearly deposit, annual deposit change, and number of years from 1 to 50, then click Solve to build the transition matrix C and growth graph.",
        "Turn on Compare Simple Interest to plot the simple interest line beside compound growth.",
        "Click any plotted year from Year 1 onward to set a custom deposit for that single year without changing later scheduled deposits, or click the Custom Years button to review and clear custom entries."
      ])
    })
  ]);

  const CREDITS_HEADING = "MATH 018 \u00B7 Linear Algebra with Simulation Software \u00B7 Group 4";

  const GROUP_MEMBERS = Object.freeze([
    Object.freeze({
      name: "Antonio, Jairell Drake",
      contribution: "Documentation, Vectors, Inner Products, and 2D Cartesian Plane",
      details: Object.freeze([
        "Compiled the project documentation, user walkthroughs, and mathematical verification records covering all course topics.",
        "Implemented arbitrary-dimension vector arithmetic, parallelism checks with symmetric zero-vector handling, and linear combination solving through reduced row echelon form.",
        "Built inner product analysis covering dot products, exact simplified radical norms, unit vector scaling, angle classification, and live verification of the Cauchy-Schwarz, Triangle, and Pythagorean inequalities.",
        "Built the high-DPI 2D Cartesian Plane renderer with smooth geometric morphing for vectors, the unit circle, parallelograms, head-to-tail chains, and orthogonal right-angle indicators."
      ])
    }),
    Object.freeze({
      name: "Bernabe, Wilfredo",
      contribution: "Matrix Operations, Matrix Powers, Classifications, and Matrix Input",
      details: Object.freeze([
        "Implemented exact rational matrix addition, subtraction, linear combinations, multiplication, transposition, identity generation, and whole-number matrix powers up to the twelfth power.",
        "Built non-exclusive matrix property detection that evaluates square, zero, identity, diagonal, symmetric, upper triangular, and lower triangular traits independently.",
        "Designed the interactive matrix editor with zero-blink in-place resizing from 1\u00D71 to 6\u00D76, smooth bracket expansion, keyboard arrow-cell navigation, and cross-tab matrix forwarding."
      ])
    }),
    Object.freeze({
      name: "Custodio, AJ Nash",
      contribution: "Gauss-Jordan Elimination, Echelon Checking, and Matrix Inversion",
      details: Object.freeze([
        "Built the step-by-step elimination solver separating forward row echelon form from full reduced row echelon form, recording every elementary row operation as an inspectable timeline step.",
        "Implemented an independent four-axiom echelon auditor that verifies leading ones, zero-row placement, stair-step pivot order, and zeroed pivot columns separately.",
        "Developed parametric solution builders for underdetermined and homogeneous systems, augmented matrix inversion, two-by-two direct shortcuts, elementary matrix factorization, and immediate contradiction detection on inconsistent or singular inputs."
      ])
    }),
    Object.freeze({
      name: "Dela Cruz, Michael",
      contribution: "Visual Design, Page Layout, Styling, and Playtesting",
      details: Object.freeze([
        "Established the Warm Milk and Midnight Blueberry stationery design system with full Light and Dark Mode color palettes, layered elevation depth, and semantic mathematical superscript and subscript formatting.",
        "Designed the fixed-viewport split-pane workbench layout, responsive card grids, custom vector cursors, and accessible reduced-motion fallbacks.",
        "Led multi-device playtesting across all workspaces, refining visual hierarchy, hover responsiveness, contrast legibility, and navigation clarity."
      ])
    }),
    Object.freeze({
      name: "Ingalla, Gian Cedric",
      contribution: "Determinants and Step-by-Step Verification",
      details: Object.freeze([
        "Implemented all three course-approved determinant methods without cofactor expansion: extended 3\u00D75 diagonal products, full permutation and inversion-count expansion up to 6\u00D76, and triangular reduction.",
        "Built unit-pivot prioritization across both row and column swaps to minimize fraction growth during triangular reduction while tracking the live outside scalar multiplier at every step.",
        "Verified invariant consistency across all methods, confirming exact preservation of determinant scaling rules, multiplicative identities, and early zero-pivot detection."
      ])
    }),
    Object.freeze({
      name: "Solon, Ian Gabrielle",
      contribution: "Exact Fraction and Expression Calculations, Interest Simulator, Built-in Sample Problems, and Step Animations",
      details: Object.freeze([
        "Constructed an exact rational number system over unbounded integers with Euclidean greatest-common-divisor reduction, canonical sign normalization, and overflow-safe decimal conversion across extreme multi-hundred-digit ratios so multi-step eliminations and matrix powers never accumulate floating-point rounding drift.",
        "Implemented square-free integer factorization and denominator rationalization so vector norms, unit vectors, and rescaled vectors remain in exact radical form whenever possible, automatically combining like radicals and falling back cleanly to four-decimal precision only for incompatible radical sums.",
        "Designed a recursive-descent expression evaluator supporting linear combinations, nested Euclidean norms, dot products, whole-number exponents, cross-dimension subexpressions, and algebraic type checking that separates scalars from vectors and rejects invalid forms such as scalar-vector addition or negative vector exponents.",
        "Formulated compound and simple interest schedules as an exact two-by-two state-transition matrix system tracking principal and accrued interest over horizons up to fifty years, verifying transition determinant invariants alongside isolated single-year deposit overrides that leave later scheduled deposits unchanged.",
        "Curated all thirty-five course-aligned sample problems verified directly against lecture and midterm solutions, backed by an automated mathematical verification suite testing over a hundred seeded algebraic laws including RREF idempotence, matrix invertibility, elementary factorization reconstruction, Rank-Nullity, Cauchy-Schwarz, Triangle and Pythagorean inequalities, and determinant scaling invariants.",
        "Built the timeline and transition system driving vertical odometer value updates, over-under row and column swap choreography, diagonal ripple clears, smooth geometric canvas morphing, and offline procedural audio feedback while keeping every intermediate matrix state mathematically faithful."
      ])
    })
  ]);

  /** @type {((playSfx: boolean, restoreFocus: boolean) => void) | null} */
  let closeModalRef = null;
  /** @type {() => boolean} */
  let isModalOpenRef = () => false;

  /** @param {string} tag @param {string} [cls] @param {string} [text] */
  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  /** @param {Element} node @param {Array<[string, string]>} pairs */
  function attr(node, pairs) {
    for (let i = 0; i < pairs.length; i++) {
      node.setAttribute(pairs[i][0], pairs[i][1]);
    }
    return node;
  }

  /** Build crisp inline SVG right arrow for workspace jump button. */
  function createArrowIcon() {
    const svg = attr(document.createElementNS(SVG_NS, "svg"), [
      ["class", "lass-guide-jump-arrow"],
      ["width", "15"],
      ["height", "15"],
      ["viewBox", "0 0 16 16"],
      ["fill", "none"],
      ["aria-hidden", "true"]
    ]);
    const path = attr(document.createElementNS(SVG_NS, "path"), [
      ["d", "M3 8H13M9.25 4.25L13 8L9.25 11.75"],
      ["stroke", "currentColor"],
      ["stroke-width", "1.85"],
      ["stroke-linecap", "round"],
      ["stroke-linejoin", "round"]
    ]);
    svg.appendChild(path);
    return svg;
  }

  /** Build crisp inline SVG close mark for modal header button. */
  function createCloseIcon() {
    const svg = attr(document.createElementNS(SVG_NS, "svg"), [
      ["width", "14"],
      ["height", "14"],
      ["viewBox", "0 0 14 14"],
      ["fill", "none"],
      ["aria-hidden", "true"]
    ]);
    const path = attr(document.createElementNS(SVG_NS, "path"), [
      ["d", "M3.5 3.5L10.5 10.5M10.5 3.5L3.5 10.5"],
      ["stroke", "currentColor"],
      ["stroke-width", "1.8"],
      ["stroke-linecap", "round"]
    ]);
    svg.appendChild(path);
    return svg;
  }

  /** Trigger smooth 140ms sub-tab enter motion on a freshly revealed element. @param {HTMLElement} node */
  function playSubtabEnter(node) {
    node.classList.remove("lass-subtab-enter");
    if (typeof node.offsetWidth === "number") void node.offsetWidth;
    node.classList.add("lass-subtab-enter");
  }

  /** @param {HTMLElement} container */
  function init(container) {
    if (!container || typeof document === "undefined") return;
    container.replaceChildren();

    let activeSubtab = "overview";
    let activeWorkspaceId = "vectors";
    let modalOpen = false;
    let activeMemberIdx = 0;
    /** @type {HTMLButtonElement | null} */
    let lastTriggerBtn = null;

    // ------------------------------------------------------------------------
    // Topbar Guide Sub-Tabs (#lass-guide-topbar-nav)
    // ------------------------------------------------------------------------
    const guideTopNav = document.getElementById("lass-guide-topbar-nav");
    /** @type {Record<string, HTMLButtonElement>} */
    const subtabBtns = {};
    if (guideTopNav) {
      guideTopNav.replaceChildren();
      SUBTABS.forEach((tab, idx) => {
        const btn = /** @type {HTMLButtonElement} */ (attr(el("button", "lass-topbar-tab", tab.label), [
          ["type", "button"],
          ["id", `lass-guide-tab-${tab.id}`],
          ["aria-controls", `lass-guide-panel-${tab.id}`],
          ["data-sfx", "custom"]
        ]));
        btn.addEventListener("click", () => switchSubtab(tab.id, true));
        btn.addEventListener("keydown", (e) => {
          if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
          e.preventDefault();
          const next = SUBTABS[(idx + (e.key === "ArrowRight" ? 1 : SUBTABS.length - 1)) % SUBTABS.length];
          switchSubtab(next.id, true);
          if (subtabBtns[next.id] && typeof subtabBtns[next.id].focus === "function") {
            subtabBtns[next.id].focus();
          }
        });
        subtabBtns[tab.id] = btn;
        guideTopNav.appendChild(btn);
      });
    }

    const body = el("div", "lass-guide-body");

    // ------------------------------------------------------------------------
    // Sub-Tab 1: Overview & Controls
    // ------------------------------------------------------------------------
    const overviewPanel = attr(el("section", "lass-guide-panel"), [
      ["id", "lass-guide-panel-overview"],
      ["aria-labelledby", "lass-guide-tab-overview"]
    ]);

    const aboutCard = el("section", "lass-card lass-guide-about-card");
    const aboutHead = el("div", "lass-card-header");
    aboutHead.appendChild(el("h2", "lass-card-heading", "About LASS Studio"));
    const aboutPara = el("p", "lass-guide-copy", ABOUT_TEXT);
    aboutCard.append(aboutHead, aboutPara);

    const overviewGrid = el("div", "lass-guide-overview-grid");
    for (let i = 0; i < OVERVIEW_CARDS.length; i++) {
      const item = OVERVIEW_CARDS[i];
      const card = el("section", "lass-card lass-guide-feature-card");
      const cardHead = el("div", "lass-card-header");
      cardHead.appendChild(el("h3", "lass-card-heading", item.heading));
      const cardCopy = el("p", "lass-guide-copy", item.body);
      card.append(cardHead, cardCopy);
      overviewGrid.appendChild(card);
    }
    overviewPanel.append(aboutCard, overviewGrid);

    // ------------------------------------------------------------------------
    // Sub-Tab 2: Workspace Walkthrough (5 Workspace Pills Promoted to Top)
    // ------------------------------------------------------------------------
    const walkthroughPanel = attr(el("section", "lass-guide-panel"), [
      ["id", "lass-guide-panel-walkthrough"],
      ["aria-labelledby", "lass-guide-tab-walkthrough"]
    ]);
    walkthroughPanel.hidden = true;

    const wsSelectorWrap = el("div", "lass-workspace-head lass-guide-ws-selector");
    const wsBar = attr(el("div", "lass-pill-bar lass-guide-ws-bar"), [
      ["role", "tablist"],
      ["aria-label", "Workspace walkthrough selector"]
    ]);

    /** @type {Record<string, HTMLButtonElement>} */
    const wsBtns = {};
    WORKSPACE_GUIDES.forEach((ws, idx) => {
      const btn = /** @type {HTMLButtonElement} */ (attr(el("button", "lass-pill", ws.label), [
        ["type", "button"],
        ["id", `lass-guide-ws-tab-${ws.id}`],
        ["role", "tab"],
        ["aria-controls", "lass-guide-ws-detail"],
        ["data-sfx", "custom"]
      ]));
      btn.addEventListener("click", () => selectWorkspace(ws.id, true));
      btn.addEventListener("keydown", (e) => {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        e.preventDefault();
        const next = WORKSPACE_GUIDES[(idx + (e.key === "ArrowRight" ? 1 : WORKSPACE_GUIDES.length - 1)) % WORKSPACE_GUIDES.length];
        selectWorkspace(next.id, true);
        if (typeof wsBtns[next.id].focus === "function") wsBtns[next.id].focus();
      });
      wsBtns[ws.id] = btn;
      wsBar.appendChild(btn);
    });
    wsSelectorWrap.appendChild(wsBar);

    const detailCard = attr(el("section", "lass-card lass-guide-detail-card"), [
      ["id", "lass-guide-ws-detail"],
      ["role", "tabpanel"]
    ]);
    const detailHead = el("div", "lass-card-header");
    const detailTitle = el("h2", "lass-card-heading");
    detailHead.appendChild(detailTitle);

    const detailContent = el("div", "lass-guide-detail-content");
    const topicsBlock = el("div", "lass-guide-detail-block");
    topicsBlock.appendChild(el("h3", "lass-guide-subheading", "Topics Covered"));
    const topicsText = el("p", "lass-guide-copy");
    topicsBlock.appendChild(topicsText);

    const howBlock = el("div", "lass-guide-detail-block");
    howBlock.appendChild(el("h3", "lass-guide-subheading", "How to Use"));
    const howList = el("ul", "lass-guide-list");
    howBlock.appendChild(howList);

    const detailFooter = el("div", "lass-guide-detail-footer");
    const jumpBtn = /** @type {HTMLButtonElement} */ (attr(el("button", "lass-btn lass-btn-primary lass-guide-jump-btn"), [
      ["type", "button"],
      ["data-sfx", "custom"]
    ]));
    const jumpLabel = el("span", "lass-guide-jump-label");
    jumpBtn.append(jumpLabel, createArrowIcon());
    jumpBtn.addEventListener("click", () => {
      const LASS = root.LASS || {};
      if (LASS.main && typeof LASS.main.navigateTo === "function") {
        LASS.main.navigateTo(activeWorkspaceId);
      }
    });
    detailFooter.appendChild(jumpBtn);

    detailContent.append(topicsBlock, howBlock, detailFooter);
    detailCard.append(detailHead, detailContent);
    walkthroughPanel.append(wsSelectorWrap, detailCard);

    // ------------------------------------------------------------------------
    // Sub-Tab 3: Group 4 & Credits + Singleton Details Modal
    // ------------------------------------------------------------------------
    const creditsPanel = attr(el("section", "lass-guide-panel"), [
      ["id", "lass-guide-panel-credits"],
      ["aria-labelledby", "lass-guide-tab-credits"]
    ]);
    creditsPanel.hidden = true;

    const creditsHeader = el("h2", "lass-guide-credits-heading", CREDITS_HEADING);
    const creditsGrid = el("div", "lass-guide-credits-grid");
    for (let i = 0; i < GROUP_MEMBERS.length; i++) {
      const memberIdx = i;
      const member = GROUP_MEMBERS[memberIdx];
      const card = el("article", "lass-card lass-guide-member-card");
      const nameEl = el("h3", "lass-guide-member-name", member.name);
      const contribEl = el("p", "lass-guide-member-contrib", member.contribution);
      const actionsEl = el("div", "lass-guide-member-actions");
      const detailsBtn = /** @type {HTMLButtonElement} */ (attr(el("button", "lass-btn lass-btn-secondary lass-guide-member-details-btn", "Details"), [
        ["type", "button"],
        ["aria-label", `Details for ${member.name}`],
        ["data-member-index", String(memberIdx)],
        ["data-sfx", "custom"]
      ]));
      detailsBtn.addEventListener("click", () => openModal(memberIdx, detailsBtn));
      actionsEl.appendChild(detailsBtn);
      card.append(nameEl, contribEl, actionsEl);
      creditsGrid.appendChild(card);
    }
    creditsPanel.append(creditsHeader, creditsGrid);

    // Reusable Singleton Stationery Details Modal inside #lass-view-guide
    const modalBackdrop = attr(el("div", "lass-guide-modal-backdrop"), [
      ["id", "lass-guide-modal-backdrop"],
      ["aria-hidden", "true"]
    ]);
    const modalDialog = attr(el("div", "lass-guide-modal"), [
      ["id", "lass-guide-modal"],
      ["role", "dialog"],
      ["aria-modal", "true"],
      ["aria-labelledby", "lass-guide-modal-name"]
    ]);

    const modalHead = el("div", "lass-guide-modal-head");
    const modalTitleGroup = el("div", "lass-guide-modal-title-group");
    const modalName = attr(el("h3", "lass-guide-modal-name"), [["id", "lass-guide-modal-name"]]);
    const modalFocus = attr(el("p", "lass-guide-modal-focus"), [["id", "lass-guide-modal-focus"]]);
    modalTitleGroup.append(modalName, modalFocus);

    const modalCloseBtn = /** @type {HTMLButtonElement} */ (attr(el("button", "lass-guide-modal-close"), [
      ["type", "button"],
      ["id", "lass-guide-modal-close"],
      ["aria-label", "Close member details"],
      ["data-sfx", "custom"]
    ]));
    modalCloseBtn.appendChild(createCloseIcon());
    modalCloseBtn.addEventListener("click", () => closeModal(true, true));
    modalHead.append(modalTitleGroup, modalCloseBtn);

    const modalBody = el("div", "lass-guide-modal-body");
    const modalSectionLabel = el("h4", "lass-guide-modal-section-label", "Key Contributions");
    const modalList = el("ul", "lass-guide-modal-list");
    modalBody.append(modalSectionLabel, modalList);

    const modalFoot = el("div", "lass-guide-modal-foot");
    const modalPrevBtn = /** @type {HTMLButtonElement} */ (attr(el("button", "lass-btn lass-btn-secondary lass-guide-modal-nav-btn", "Previous"), [
      ["type", "button"],
      ["id", "lass-guide-modal-prev"],
      ["aria-label", "Previous group member"],
      ["data-sfx", "custom"]
    ]));
    const modalCounter = attr(el("span", "lass-guide-modal-counter"), [
      ["id", "lass-guide-modal-counter"],
      ["aria-live", "polite"]
    ]);
    const modalNextBtn = /** @type {HTMLButtonElement} */ (attr(el("button", "lass-btn lass-btn-secondary lass-guide-modal-nav-btn", "Next"), [
      ["type", "button"],
      ["id", "lass-guide-modal-next"],
      ["aria-label", "Next group member"],
      ["data-sfx", "custom"]
    ]));
    modalPrevBtn.addEventListener("click", () => stepModal(-1));
    modalNextBtn.addEventListener("click", () => stepModal(1));
    modalFoot.append(modalPrevBtn, modalCounter, modalNextBtn);

    modalDialog.append(modalHead, modalBody, modalFoot);
    modalBackdrop.appendChild(modalDialog);
    modalBackdrop.addEventListener("click", (e) => {
      if (e.target === modalBackdrop) closeModal(true, true);
    });

    body.append(overviewPanel, walkthroughPanel, creditsPanel);
    container.append(body, modalBackdrop);

    /** @type {Record<string, HTMLElement>} */
    const panels = {
      overview: overviewPanel,
      walkthrough: walkthroughPanel,
      credits: creditsPanel
    };

    /** @param {number} idx */
    function renderModalMember(idx) {
      const safeIdx = ((idx % GROUP_MEMBERS.length) + GROUP_MEMBERS.length) % GROUP_MEMBERS.length;
      activeMemberIdx = safeIdx;
      const member = GROUP_MEMBERS[safeIdx];
      modalName.textContent = member.name;
      modalFocus.textContent = `Focus: ${member.contribution}`;
      modalList.replaceChildren();
      for (let i = 0; i < member.details.length; i++) {
        modalList.appendChild(el("li", "lass-guide-modal-item", member.details[i]));
      }
      modalCounter.textContent = `${safeIdx + 1} / ${GROUP_MEMBERS.length}`;
      if (typeof modalBody.scrollTop === "number") modalBody.scrollTop = 0;
    }

    /** @param {number} idx @param {HTMLButtonElement | null} [triggerBtn] */
    function openModal(idx, triggerBtn) {
      const wasOpen = modalOpen;
      if (triggerBtn) lastTriggerBtn = triggerBtn;
      renderModalMember(idx);
      modalOpen = true;
      modalBackdrop.classList.add("is-open");
      modalBackdrop.setAttribute("aria-hidden", "false");
      if (!wasOpen) {
        const LASS = root.LASS || {};
        if (LASS.sfx && typeof LASS.sfx.popover === "function") LASS.sfx.popover(true);
      }
      if (typeof modalCloseBtn.focus === "function") modalCloseBtn.focus();
    }

    /** @param {number} delta */
    function stepModal(delta) {
      if (!modalOpen) return;
      renderModalMember(activeMemberIdx + delta);
      const LASS = root.LASS || {};
      if (LASS.sfx && typeof LASS.sfx.tab === "function") LASS.sfx.tab();
    }

    /** @param {boolean} playSfx @param {boolean} restoreFocus */
    function closeModal(playSfx, restoreFocus) {
      if (!modalOpen) return;
      modalOpen = false;
      modalBackdrop.classList.remove("is-open");
      modalBackdrop.setAttribute("aria-hidden", "true");
      if (playSfx) {
        const LASS = root.LASS || {};
        if (LASS.sfx && typeof LASS.sfx.popover === "function") LASS.sfx.popover(false);
      }
      const targetFocus = lastTriggerBtn;
      lastTriggerBtn = null;
      if (restoreFocus && targetFocus && typeof targetFocus.focus === "function") {
        targetFocus.focus();
      }
    }

    closeModalRef = closeModal;
    isModalOpenRef = () => modalOpen;

    /** @param {string} wsId @param {boolean} playMotion */
    function selectWorkspace(wsId, playMotion) {
      const entry = WORKSPACE_GUIDES.find((item) => item.id === wsId) || WORKSPACE_GUIDES[0];
      const changed = entry.id !== activeWorkspaceId;
      activeWorkspaceId = entry.id;

      for (let i = 0; i < WORKSPACE_GUIDES.length; i++) {
        const w = WORKSPACE_GUIDES[i];
        const isSelected = w.id === entry.id;
        const btn = wsBtns[w.id];
        btn.classList.toggle("is-active", isSelected);
        btn.setAttribute("aria-selected", isSelected ? "true" : "false");
        btn.tabIndex = isSelected ? 0 : -1;
      }

      detailCard.setAttribute("aria-labelledby", `lass-guide-ws-tab-${entry.id}`);
      detailTitle.textContent = entry.label;
      topicsText.textContent = entry.topics;
      howList.replaceChildren();
      for (let i = 0; i < entry.bullets.length; i++) {
        howList.appendChild(el("li", "lass-guide-list-item", entry.bullets[i]));
      }
      jumpLabel.textContent = entry.label;

      if (playMotion && changed) {
        const LASS = root.LASS || {};
        if (LASS.sfx && typeof LASS.sfx.tab === "function") LASS.sfx.tab();
        playSubtabEnter(detailCard);
      }
    }

    /** @param {string} subtabId @param {boolean} playMotion */
    function switchSubtab(subtabId, playMotion) {
      const targetId = Object.prototype.hasOwnProperty.call(panels, subtabId) ? subtabId : "overview";
      const changed = targetId !== activeSubtab;
      if (modalOpen) closeModal(false, false);
      activeSubtab = targetId;

      for (let i = 0; i < SUBTABS.length; i++) {
        const tab = SUBTABS[i];
        const isSelected = tab.id === targetId;
        const btn = subtabBtns[tab.id];
        if (btn) {
          btn.classList.toggle("is-active", isSelected);
          if (isSelected) btn.setAttribute("aria-current", "page");
          else btn.removeAttribute("aria-current");
        }
        panels[tab.id].hidden = !isSelected;
      }

      if (typeof body.scrollTop === "number") body.scrollTop = 0;

      if (playMotion && changed) {
        const LASS = root.LASS || {};
        if (LASS.sfx && typeof LASS.sfx.tab === "function") LASS.sfx.tab();
        playSubtabEnter(panels[targetId]);
      }
    }

    selectWorkspace(activeWorkspaceId, false);
    switchSubtab(activeSubtab, false);
  }

  function onEscape() {
    if (closeModalRef) closeModalRef(true, true);
  }

  function onTabActivate() {
    if (closeModalRef) closeModalRef(false, false);
  }

  function onTabDeactivate() {
    if (closeModalRef) closeModalRef(false, false);
  }

  /** @returns {boolean} */
  function isModalOpen() {
    return isModalOpenRef();
  }

  const api = Object.freeze({
    SUBTABS,
    WORKSPACE_GUIDES,
    GROUP_MEMBERS,
    init,
    onTabActivate,
    onEscape,
    onTabDeactivate,
    isModalOpen
  });

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else {
    root.LASS = root.LASS || {};
    root.LASS.tabGuide = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
