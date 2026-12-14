// @ts-check
/**
 * LASS Studio — Home-Only Guide Workspace UI (js/ui/tabGuide.js)
 * Three-subtab stationery guide: Overview & Controls, Workspace Walkthrough, and Group 4 & Credits.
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
        "Enter 2D, 3D, or 4D components, or click Preset to cycle through five sample problems covering orthogonal vectors, scaling with radicals, and linear combination checks.",
        "For 2D vectors, toggle Unit Circle, Parallelogram, Head-to-Tail, and Angle Arc on the Cartesian Plane to see the geometry alongside the exact answers."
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
        "Pick a mode from the top bar: REF / RREF, Linear System, Matrix Inverse, Solve via Inverse, Factorization, or Homogeneous, then enter values or load a preset.",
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
        "Permutation & Inversion lists every nonzero permutation with its inversion count and sign up to 5\u00D75.",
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
      contribution: "Documentation, Vectors, Inner Products, and 2D Cartesian Plane"
    }),
    Object.freeze({
      name: "Bernabe, Wilfredo",
      contribution: "Matrix Operations, Matrix Powers, Classifications, and Matrix Input"
    }),
    Object.freeze({
      name: "Custodio, AJ Nash",
      contribution: "Gauss-Jordan Elimination, Echelon Checking, and Matrix Inversion"
    }),
    Object.freeze({
      name: "Dela Cruz, Michael",
      contribution: "Visual Design, Page Layout, Styling, and Playtesting"
    }),
    Object.freeze({
      name: "Ingalla, Gian Cedric",
      contribution: "Determinants and Step-by-Step Verification"
    }),
    Object.freeze({
      name: "Solon, Ian Gabrielle",
      contribution: "Exact Fraction and Expression Calculations, Interest Simulator, Built-in Sample Problems, and Step Animations"
    })
  ]);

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

    const head = el("div", "lass-workspace-head");
    const subtabBar = attr(el("div", "lass-pill-bar"), [
      ["role", "tablist"],
      ["aria-label", "Guide sections"]
    ]);

    /** @type {Record<string, HTMLButtonElement>} */
    const subtabBtns = {};
    SUBTABS.forEach((tab, idx) => {
      const btn = /** @type {HTMLButtonElement} */ (attr(el("button", "lass-pill", tab.label), [
        ["type", "button"],
        ["id", `lass-guide-tab-${tab.id}`],
        ["role", "tab"],
        ["aria-controls", `lass-guide-panel-${tab.id}`],
        ["data-sfx", "custom"]
      ]));
      btn.addEventListener("click", () => switchSubtab(tab.id, true));
      btn.addEventListener("keydown", (e) => {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        e.preventDefault();
        const next = SUBTABS[(idx + (e.key === "ArrowRight" ? 1 : SUBTABS.length - 1)) % SUBTABS.length];
        switchSubtab(next.id, true);
        subtabBtns[next.id].focus();
      });
      subtabBtns[tab.id] = btn;
      subtabBar.appendChild(btn);
    });
    head.appendChild(subtabBar);

    const body = el("div", "lass-guide-body");

    // ------------------------------------------------------------------------
    // Sub-Tab 1: Overview & Controls
    // ------------------------------------------------------------------------
    const overviewPanel = attr(el("div", "lass-guide-panel"), [
      ["id", "lass-guide-panel-overview"],
      ["role", "tabpanel"],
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
    // Sub-Tab 2: Workspace Walkthrough
    // ------------------------------------------------------------------------
    const walkthroughPanel = attr(el("div", "lass-guide-panel"), [
      ["id", "lass-guide-panel-walkthrough"],
      ["role", "tabpanel"],
      ["aria-labelledby", "lass-guide-tab-walkthrough"]
    ]);
    walkthroughPanel.hidden = true;

    const wsSelectorWrap = el("div", "lass-guide-ws-selector");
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
        wsBtns[next.id].focus();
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
    // Sub-Tab 3: Group 4 & Credits
    // ------------------------------------------------------------------------
    const creditsPanel = attr(el("div", "lass-guide-panel"), [
      ["id", "lass-guide-panel-credits"],
      ["role", "tabpanel"],
      ["aria-labelledby", "lass-guide-tab-credits"]
    ]);
    creditsPanel.hidden = true;

    const creditsHeader = el("h2", "lass-guide-credits-heading", CREDITS_HEADING);
    const creditsGrid = el("div", "lass-guide-credits-grid");
    for (let i = 0; i < GROUP_MEMBERS.length; i++) {
      const member = GROUP_MEMBERS[i];
      const card = el("article", "lass-card lass-guide-member-card");
      const nameEl = el("h3", "lass-guide-member-name", member.name);
      const contribEl = el("p", "lass-guide-member-contrib", member.contribution);
      card.append(nameEl, contribEl);
      creditsGrid.appendChild(card);
    }
    creditsPanel.append(creditsHeader, creditsGrid);

    body.append(overviewPanel, walkthroughPanel, creditsPanel);
    container.append(head, body);

    /** @type {Record<string, HTMLElement>} */
    const panels = {
      overview: overviewPanel,
      walkthrough: walkthroughPanel,
      credits: creditsPanel
    };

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
      activeSubtab = targetId;

      for (let i = 0; i < SUBTABS.length; i++) {
        const tab = SUBTABS[i];
        const isSelected = tab.id === targetId;
        const btn = subtabBtns[tab.id];
        btn.classList.toggle("is-active", isSelected);
        btn.setAttribute("aria-selected", isSelected ? "true" : "false");
        btn.tabIndex = isSelected ? 0 : -1;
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

  const api = Object.freeze({
    SUBTABS,
    WORKSPACE_GUIDES,
    GROUP_MEMBERS,
    init
  });

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else {
    root.LASS = root.LASS || {};
    root.LASS.tabGuide = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
