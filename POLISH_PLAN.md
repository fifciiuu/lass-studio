# LASS Studio — Final Visual, Motion, Audio & UX Overhaul Plan (`POLISH_PLAN.md`)

> **Temporary Planning Artifact** — Delete before final submission packaging.  
> **Guardrails (Item 20):** 100% offline `file://` vanilla HTML/CSS/JS; zero external CDNs/fonts/audio files; zero Unicode emojis (`\p{Extended_Pictographic}`); zero native `title="..."` attributes; zero raw `innerHTML`; zero `<input type="number">`; zero `getBoundingClientRect()` in `js/ui/tabApplications.js`; zero `JSON.stringify` or DOM/`window` access in `js/math/*.js`; canonical 20-tag `<script defer>` order in `lass.html`; all 112+ math & architecture tests passing.

---

## 1. Baseline Diagnostics

### A. `impeccable detect` Audit (v0.1.35 local engine)
- **Browser URL scan** (`file:///.../lass.html` at `1280x800`): **0 primary findings, 0 advisories** (`[]`).
- **Static repo scan** (`lass.html css js`): **0 primary anti-patterns, 6 advisory notes** (all slated for cleanup in Phase 1):
  1. `lass.html` (via `css/components.css:3027` `.lass-swatch-simple`): `[repeating-stripes-gradient]` — replace `repeating-linear-gradient(...)` with `border-top: 2px dashed var(--lass-matcha); background: transparent; height: 0;`.
  2. `css/components.css:3028` (`.lass-swatch-simple`): `[design-system-radius]` `border-radius: 2px` — removed by the dashed-border swatch fix above.
  3. `css/components.css:2443` (`.lass-det-hero-val`): `[design-system-font-size]` `1.05rem` -> align to `1rem` (weight `700`).
  4. `css/components.css:2891` (`.lass-apps-field-range`): `[design-system-font-size]` `0.7rem` -> align to `0.75rem`.
  5. `css/components.css:3179` (`.lass-popover-subline`): `[design-system-font-size]` `0.71rem` -> align to `0.75rem`.
  6. `css/components.css:3228` (`.lass-popover-base-note`): `[design-system-font-size]` `0.69rem` -> align to `0.75rem`.

### B. Baseline Test Suite (`node --test tests/run_tests.js`)
- **112 / 112 tests passing** (39 suites, ~1.8s).

---

## 2. Execution Phases (Dependency-Ordered)

1. **Phase 1 — Tokens, Dark Mode & 60fps Tactile Shadows** *(Items 7, 9, 14 + 6 detect advisories)*  
   Update `css/tokens.css`, `css/layout.css`, and `css/components.css` with `[data-theme="dark"]` ("Midnight Blueberry Stationery"), Honey-Gold completion tokens, deeper static multi-layered shadows + GPU `::after` hover glow layers, and strip every animated `box-shadow` from `transition:` lists.
2. **Phase 2 — Topbar Cleanup, Home 5-Card Panorama, Footer & Looped SVG Medallions** *(Items 1, 2, 3, 10)*  
   Update `lass.html`, `css/layout.css`, `css/components.css`, and `js/ui/main.js` for Home topbar cleanup (brand left, SFX + Dark Mode right), 5-column desktop Home panorama, updated footer copy, and symmetric `0% === 100%` SVG hover loops.
3. **Phase 3 — 100dvh Workbench Shell, Full Preset Titles & Blueberry Pipeline Dock** *(Items 5, 6, 14, 15)*  
   Lock desktop workspace panes to balanced `100dvh` stretch with internal pane scroll, remove preset-caption ellipsis truncation across all 5 tabs, add `140ms` sub-tab GPU motion (`.lass-subtab-enter`), and upgrade `.lass-send-bar` into the Blueberry Pipeline Ribbon.
4. **Phase 4 — Offline Web Audio Synth (`LASS.sfx`) & Theme Event Bus** *(Items 8, 9)*  
   Implement `LASS.sfx` (10 procedural stationery voices) and `try/catch` `localStorage` persistence for SFX + Dark Mode inside `js/ui/main.js`, dispatching `lass-theme-change` for live canvas redraws.
5. **Phase 5 — Matrix Motion, Zero-Blink Resize, Wave Clear, Timeline Replay & Completion Aura** *(Items 4, 11, 12, 16, 17)*  
   Fix `fadeSwap` and add `waveClear` in `js/render/matrixMotion.js`; diff-patch cells in `js/ui/matrixInput.js`; add Honey-Gold Completion Aura + Play->Replay button + SFX hooks in `js/render/timelineStage.js`.
6. **Phase 6 — Cartesian Plane Upgrade & Applications Custom-Years Popover + Big Number Hygiene** *(Items 13, 18)*  
   Wire live theme tokens + full geometry lerp in `js/render/canvas2d.js`; rename "Visuals" -> "Cartesian Plane" with locked fallback height + SVG axis watermark in `js/ui/tabVectors.js`; build clickable custom-years popover + adaptive numeric scaling in `js/ui/tabApplications.js`.
7. **Phase 7 — Test Updates, SPEC Sync & Verification** *(Items 19, 20)*  
   Update `tests/run_tests.js` (math-only 800-line ceiling, `main.js`-only `localStorage` preference exception, Replay & SFX/theme/waveClear coverage), update `SPEC.md` notes, run `node --test tests/run_tests.js`, `node --check js/**/*.js`, `impeccable detect`, and follow up with `/impeccable critique` & `/impeccable polish`.

---

## 3. File-by-File Blueprint

### `lass.html` *(Items 1, 3, 8, 9, 20)*
- **Topbar (`header.lass-topbar`):**
  - Keep `#lass-brand-btn` on left; replace hardcoded SVG hex strokes/fills (`#E7F2FE`, `#322B28`, `#2F6FD6`, `#4E9AF1`) with `var(--lass-accent-wash)`, `var(--lass-ink)`, `var(--lass-accent-deep)`, `var(--lass-accent)` so Dark Mode adapts automatically.
  - Keep `<nav id="lass-topbar-nav" class="lass-topbar-nav" aria-label="Workspaces"></nav>` in middle (`hidden` when Home view is active).
  - Wrap right controls in `<div class="lass-topbar-actions">`:
    - `#lass-home-btn` (existing Home button, SVG converted to `var(--lass-*)`, `hidden` when Home view is active).
    - `#lass-sfx-btn` (`class="lass-icon-btn"`, `aria-label="Mute sound effects"`, `aria-pressed="true"`, inline 20x20 Speaker SVG with toggleable `.lass-sfx-waves` & `.lass-sfx-mute-slash`).
    - `#lass-theme-btn` (`class="lass-icon-btn"`, `aria-label="Switch to dark mode"`, `aria-pressed="false"`, inline 20x20 Moon/Sun SVG with toggleable `.lass-icon-moon` / `.lass-icon-sun` groups).
- **Home Footer (`footer.lass-home-footer`):**
  - Change to: `MATH 018 &middot; Linear Algebra with Simulation Software &middot; Group 4`.
- **Scripts:** Do **not** add or reorder any `<script defer>` tags (`tests/run_tests.js:2728-2749` asserts the exact 20-file list).

---

### `css/tokens.css` *(Items 7, 9, 11)*
- **Light Mode (`:root, .lass-root`) Additions:**
  - Surface & glow tokens replacing hardcoded `rgba()` in `layout.css`/`components.css`:
    - `--lass-topbar-bg`, `--lass-shell-glow-1`, `--lass-shell-glow-2`, `--lass-canvas-notice-bg`, `--lass-spin-glow-bg`, `--lass-swap-halo-bg`, `--lass-cell-changed-bg`, `--lass-ext-copied-bg`.
  - Honey-Gold Completion Aura tokens:
    - `--lass-honey: #D89B3C`, `--lass-honey-ink: #7A4E0B`, `--lass-honey-wash: #FBF1DC`, `--lass-honey-glow: rgba(216, 155, 60, 0.24)`, `--lass-honey-border: rgba(216, 155, 60, 0.62)`.
  - Richer static multi-layer shadows (never animated directly):
    - `--lass-shadow-card`, `--lass-shadow-card-hover`, `--lass-shadow-tile`, `--lass-shadow-tile-hover`, `--lass-shadow-float`, `--lass-shadow-inset`, `--lass-shadow-tray`, `--lass-shadow-pill-active`, `--lass-shadow-keycap`, `--lass-shadow-keycap-primary`.
  - Canvas palette tokens (`--lass-canvas-bg`, `--lass-canvas-grid`, `--lass-canvas-axis`, `--lass-canvas-dot`, `--lass-canvas-label`, `--lass-canvas-vec-b`) consumed via `getComputedStyle` in `canvas2d.js` and `tabVectors.js`.
- **Dark Mode (`[data-theme="dark"], [data-theme="dark"] .lass-root`) — "Midnight Blueberry Stationery":**
  - Core surfaces: `--lass-bg: #151821`, `--lass-bg-subtle: #1C212E`, `--lass-bg-hover: #252C3D`, `--lass-paper-well: #11141C`, `--lass-paper-dot: rgba(168, 184, 214, 0.14)`, `--lass-card: #1D2230`, `--lass-card-sheen: #191E2B`.
  - Ink & borders: `--lass-ink: #F2EEE6`, `--lass-ink-secondary: #C5BFAF`, `--lass-ink-muted: #928C80`, `--lass-border: #2E3548`, `--lass-border-strong: #414B66`.
  - Luminous accessible accents: Blueberry (`#6EB0FF`, wash `#1E2E47`, glint `#243857`, deep `#3A7BE0`, ink `#9AC7FF`), Matcha (`#6AC28E`, ink `#8EE0B0`, wash `#1B3328`), Wisteria (`#9B8DF2`, ink `#C0B6FF`, wash `#272242`), Coral (`#F08288`, ink `#FFAAB0`, wash `#3B1F24`), Honey-Gold (`#E6A94C`, ink `#F7C97E`, wash `#342A18`, glow `rgba(230, 169, 76, 0.28)`).
  - Deeper dark shadows (`rgba(4, 6, 12, 0.45)` + crisp `rgba(255, 255, 255, 0.06)` top edge).
  - Dark-mode 24x24 custom SVG cursors (`--cursor-default`, `--cursor-pointer`, `--cursor-text`) with `#1D2230` fill, `#F2EEE6` light outline, and `#6EB0FF` blueberry accent.

---

### `css/layout.css` *(Items 1, 2, 5, 9, 14)*
- **Shell & Topbar:**
  - `.lass-shell` background gradients switch to `var(--lass-shell-glow-1)` / `var(--lass-shell-glow-2)`; `.lass-topbar` uses `var(--lass-topbar-bg)`.
  - `.lass-topbar-actions`: `display: inline-flex; align-items: center; gap: 8px; justify-self: end;`.
  - When Home is active (`.lass-topbar.is-home`), `#lass-topbar-nav` and `#lass-home-btn` are `[hidden]`, keeping brand left and SFX + Theme buttons cleanly right-aligned.
- **Home 5-Card Panorama (Item 2):**
  - `.lass-home-center`: `max-width: 1120px; gap: 26px;`.
  - `.lass-home-cards`: `grid-template-columns: repeat(5, minmax(0, 1fr)); max-width: 1080px; gap: 16px;`.
  - Responsive wrapping: `@media (max-width: 1079px)` -> `repeat(3, minmax(0, 210px))`; `@media (max-width: 680px)` -> `repeat(2, minmax(0, 1fr))`; `@media (max-width: 420px)` -> `minmax(0, 1fr)`.
- **Screenshot-Ready `100dvh` Workbench (Item 5):**
  - Desktop (`min-width: 901px`):
    - `.lass-main.is-workspace-active`: `overflow: hidden;` (Home keeps `overflow-y: auto` for very short viewports).
    - `.lass-workspace:not([hidden])`: `height: 100%; max-width: 1320px; display: flex; flex-direction: column; overflow: hidden; padding: 10px 20px 12px;`.
    - Shared two-pane grids (`.lass-vectors-grid`, `.lass-matrices-grid`, `.lass-gj-grid`, `.lass-det-grid`, `.lass-apps-grid`): `flex: 1 1 auto; min-height: 0; align-items: stretch; gap: 14px;`.
    - Left/right pane columns (`.lass-vectors-col`, `.lass-gj-col`, `.lass-det-col`, `.lass-apps-col`, and Matrices `.lass-matrices-grid > .lass-vectors-col` / `.lass-matrices-col`): `min-height: 0; max-height: 100%; overflow-y: auto; scrollbar-gutter: stable; padding-right: 4px; gap: 10px;` with thin stationery scrollbar styling.
    - Right primary cards (`.lass-canvas-card`, `.lass-stage-card`): `flex: 1 1 auto; display: flex; flex-direction: column;` so no bottom empty voids appear at `1280x800`.
  - `@media (max-width: 900px)`: `.lass-main.is-workspace-active { overflow-y: auto; }`, `.lass-workspace:not([hidden]) { height: auto; overflow: visible; }`, columns `overflow: visible; max-height: none;`.
- **Unified GPU Transitions (Item 14):**
  - `.lass-enter`: `animation: lassFadeSlideIn 220ms var(--lass-ease) both;` (`opacity: 0; transform: translateY(6px)` -> `1, 0`).
  - `.lass-subtab-enter`: `animation: lassFadeSlideIn 140ms var(--lass-ease) both;`.
  - `@media (prefers-reduced-motion: reduce)`: disable both animations.

---

### `css/components.css` *(Items 4, 6, 7, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18)*
- **60fps Hygiene & Tactile Craft (Items 7, 14):**
  - Strip `box-shadow` from **every** `transition:` rule (`.lass-home-card`, `.lass-topbar-tab`, `.lass-home-btn`, `.lass-pill`, `.lass-btn`, `.lass-cell-input`, `.lass-expr-input`, `.lass-answer-dock`, `.lass-matrix-grid .lass-cell`, `.lass-stage-slider` thumb, `.lass-proof-card`). Never add `backdrop-filter`.
  - For hover elevation on `.lass-home-card`, `.lass-btn-primary`, `.lass-btn-secondary`, `.lass-icon-btn`, `.lass-send-btn`: set `position: relative; isolation: isolate;`, apply static resting `box-shadow`, and place elevated shadow on `::after { content: ""; position: absolute; inset: 0; border-radius: inherit; box-shadow: ...; opacity: 0; pointer-events: none; transition: opacity 180ms var(--lass-ease); }` -> `:hover::after { opacity: 1; }`.
  - Recessed `.lass-pill-bar` (`box-shadow: var(--lass-shadow-tray)`) with raised glossy `.lass-pill.is-active` (`box-shadow: var(--lass-shadow-pill-active)`).
  - Light `160ms` GPU result text enter (`.lass-result-enter`: `@keyframes lassResultIn` `opacity: 0; transform: translateY(4px)` -> `1, 0`).
  - Topbar icon buttons (`.lass-icon-btn`): shared tactile 34x34 keycap style for `#lass-home-btn`, `#lass-sfx-btn`, `#lass-theme-btn`, with gentle hover icon scale (`transform: scale(1.06)`).
- **Home Card Looped SVG Hover Animations (Item 10):**
  - All animated child SVG shapes set `transform-box: fill-box; transform-origin: center;`.
  - Strictly symmetric `0%, 100%` keyframes triggered only on `.lass-home-card:hover` and `.lass-home-card:focus-visible`:
    - `@keyframes lassEmblemVecBreath` (2.2s): Vectors arrows gently extend/breathe + `@keyframes lassEmblemAnglePulse` right-angle mark pulse.
    - `@keyframes lassEmblemBracketL` / `lassEmblemBracketR` (2.4s): Matrices brackets breathe `translateX(±1.2px)` + `@keyframes lassEmblemCellPulse` highlighted cells pulse.
    - `@keyframes lassEmblemEchelonWave` (2.1s, staggered `0ms / 280ms / 560ms`): Gauss-Jordan 3 pivot dots wave along echelon stairs.
    - `@keyframes lassEmblemDetDown` / `lassEmblemDetUp` (2.4s, phase offset `-1.2s`): Determinants alternating `+` / `-` diagonal glides.
    - `@keyframes lassEmblemAppDot` (2.2s, staggered `0ms / 260ms / 520ms`): Applications rising data-dot ripple.
  - `@media (prefers-reduced-motion: reduce)`: disable all emblem keyframes.
- **Full Preset Titles (Item 6):**
  - Widen `.lass-workbench-body` left column from `104px` -> `118px` (`108px` at `<= 1120px`); `.lass-controls-col { width: 118px; }`.
  - `.lass-preset-caption`: remove `white-space: nowrap; overflow: hidden; text-overflow: ellipsis;` -> use `white-space: normal; text-wrap: balance; overflow-wrap: break-word; line-height: 1.28; font-size: 0.75rem;`.
- **Swap Text Sync, Zero-Blink Cell Pop & Diagonal Wave Clear (Items 4, 12, 17):**
  - Swap text keyframes synced to `lassSwapHaloFade 400ms linear forwards` (preserve exact `animation: lassSwapHaloFade 400ms linear forwards;` string for `tests/run_tests.js:4550`!):
    - `.lass-swap-text-out { will-change: opacity; animation: lassSwapTextOut 160ms ease-out forwards; }` (`1 -> 0`)
    - `.lass-swap-text-in { will-change: opacity; animation: lassSwapTextIn 240ms var(--lass-ease) forwards; }` (`0 -> 1`)
  - Zero-blink cell enter: `.lass-cell.is-entering { animation: lassCellPopIn 180ms var(--lass-ease) both; }` (`opacity: 0; transform: scale(0.9)` -> `1, 1`).
  - Diagonal wave clear: `.lass-cell.is-clearing` with `--lass-clear-delay` -> brief scale dip (`lassWaveClearDip 260ms var(--lass-ease)`) + `::before` warm-oat paper wipe flash (`lassWaveClearWash 280ms ease-out` using `var(--lass-stale-wash)` / `var(--lass-honey-glow)`).
- **Completion Aura & Replay Button (Items 11, 16):**
  - `.lass-stage-viewport.is-complete`: warm Honey-Gold frame tint + `::after` soft glow (`var(--lass-honey-glow)`); `.lass-bracket-complete::before, .lass-bracket-complete::after { border-color: var(--lass-honey); background-color: ... }`.
  - `.lass-stage-complete-stamp`: crisp Honey-Gold pill with inline SVG check (`position: absolute; top: 8px; right: 10px;` inside `position: relative` `.lass-stage-viewport`), distinct from coral-berry `.is-contradiction`.
  - `.lass-transport-play.is-replay`: Honey-Blueberry active replay accent (`border-color: var(--lass-accent); color: var(--lass-accent-ink);`).
- **Cartesian Plane Locked Fallback & Dark Notice (Items 9, 13):**
  - Remove `.lass-canvas-frame.is-non-2d { height: 132px; }` height collapse so non-$\mathbb{R}^2$ keeps exact full canvas height (`flex: 1 1 316px; min-height: 280px;`).
  - `.lass-canvas-notice`: `background-color: var(--lass-canvas-notice-bg);` with `.lass-canvas-watermark` faint centered inline SVG axes (`opacity: 0.16; pointer-events: none;`).
- **Flagship Blueberry Pipeline Ribbon (Item 15):**
  - `.lass-send-bar`: rounded pill/ribbon surface (`padding: 9px 12px; border-radius: var(--lass-radius-md); background: linear-gradient(135deg, var(--lass-sky-glint) 0%, var(--lass-accent-wash) 100%); border: 1px solid rgba(78, 154, 241, 0.38); border-left: 3.5px solid var(--lass-accent-deep);`).
  - `.lass-send-head` (`display: inline-flex; align-items: center; gap: 6px;`), `.lass-send-icon` (16x16 inline SVG arrow), `.lass-send-btn` (raised keycap chip with crisp hover lift).
- **Applications Custom-Years Popover & Big Number Hygiene (Item 18):**
  - `.lass-custom-years-btn`: clickable wisteria badge button with subtle chevron SVG & focus ring.
  - `.lass-overrides-popover`: compact floating stationery card (`position: absolute; top: 44px; right: 12px; width: 256px; max-height: 224px; overflow-y: auto; z-index: var(--z-overlay);`) toggled strictly via `.is-open` (zero `[hidden]`, matching singleton popover pattern).
  - `.lass-override-row`, `.lass-override-jump`, `.lass-override-remove` (inline `×` SVG).
  - Big-number classes: `.lass-apps-dec-val.is-num-compact { font-size: 0.875rem; }`, `.lass-apps-dec-val.is-num-ultra { font-size: 0.78rem; }`, plus `min-width: 0; overflow-wrap: anywhere;` on `.lass-apps-val-stack` and `.lass-popover-stat-val`.
- **Dark-Mode Hardcoded Color Replacements:**
  - Replace hardcoded `rgba(252, 249, 242, ...)`, `rgba(207, 230, 253, ...)`, `rgba(231, 242, 254, ...)` across `.lass-canvas-notice`, `.lass-cell.is-spinning::before`, `.lass-swap-halo`, `.lass-stage-grid .lass-cell.lass-cell-changed`, `.lass-det-ext-cell.lass-det-ext-copied`, and `.lass-odometer-drum` mask (`#000` alpha mask works in both themes!) with token variables.
- **Reduced Motion:** Extend `@media (prefers-reduced-motion: reduce)` blocks to cover `.lass-swap-text-out`, `.lass-swap-text-in`, `.lass-cell.is-entering`, `.lass-cell.is-clearing`, `.lass-result-enter`, `.lass-subtab-enter`, `.lass-overrides-popover`, and all 5 Home emblem hover animations.

---

### `js/ui/main.js` *(Items 1, 2, 8, 9, 10, 15, 20)*
- **Node VM Sandbox Safety:** Remember `tests/run_tests.js` runs `main.js` in Node `vm` without `document`, `AudioContext`, `localStorage`, or `CustomEvent`! Guard every browser API cleanly (`typeof window !== "undefined"`, `try/catch`).
- **Offline Procedural Web Audio Engine (`root.LASS.sfx`):**
  - Lazy `AudioContext` (`window.AudioContext || window.webkitAudioContext`) unlocked on first user gesture; master `GainNode` at `0.18`; exponential gain envelopes to prevent audio clicks.
  - Persisted mute toggle in `localStorage` key `"lass_sfx"` (`"1"` / `"0"`) inside `try/catch`.
  - Expose frozen `root.LASS.sfx` with: `click()`, `tab()`, `preset()`, `popover(isOpen)`, `tick()`, `swap()`, `clear()`, `send()`, `solve()`, `complete()`, `error()`, `isEnabled()`, `setEnabled(flag)`, `toggle()`.
  - Delegated document `click` listener plays `sfx.click()` on `.lass-btn`, `.lass-pill`, `.lass-topbar-tab`, `.lass-stepper-btn`, `.lass-icon-btn`, `.lass-home-card`, `.lass-transport-btn` **unless** the button carries `data-sfx="custom"` (used by Preset, Clear, Solve, Send, Play/Next/Prev, Tab buttons that fire their own specialized voice so zero double-sounds occur).
  - Throttle `sfx.tick()` to `>= 45ms` min interval so range-slider scrubbing feels like a crisp mechanical ratchet.
- **Dark Mode Controller (`getTheme()`, `setTheme(theme)`, `toggleTheme()`):**
  - Reads `"lass_theme"` from `localStorage` inside `try/catch` (`"dark"` | `"light"`, default `"light"`).
  - Applies `document.documentElement.dataset.theme = theme`, updates `#lass-theme-btn` `aria-pressed` / `aria-label` and toggles `.lass-icon-sun` / `.lass-icon-moon` visibility, and dispatches `window.dispatchEvent(new CustomEvent("lass-theme-change", { detail: { theme } }))` (guarded for environments without `CustomEvent`).
- **Topbar Visibility & Shell Mode (`navigateTo(viewId)`):**
  - Toggle `isHome = target === "home"` on `topNav.hidden = isHome`, `homeBtn.hidden = isHome`, `topbar.classList.toggle("is-home", isHome)`, and `mainEl.classList.toggle("is-workspace-active", !isHome)`.
  - Fire `sfx.tab()` on navigation transitions (after initial boot `hasNavigated`).
  - Fire `sfx.error()` inside `showToast()` and `sfx.send()` inside `sendMatrixTo()`.
- **Home Medallions (`createHomeEmblem(tabId)`):**
  - Attach `cardBtn.dataset.tab = tab.id` and `cardBtn.dataset.sfx = "custom"`.
  - Replace hardcoded hex colors in all 5 SVG emblems with `var(--lass-*)` CSS custom properties, split Matrices brackets into left/right `<path>` elements, add Vectors right-angle indicator, and tag animatable paths/circles with the Item 10 classes (`.lass-emblem-*`).
- **Shared Helper (optional on `LASS.main`):** `createSendIcon()` returning the 16x16 inline SVG transfer arrow so all 4 matrix-producing tabs share identical Blueberry Pipeline Ribbon iconography.

---

### `js/render/matrixMotion.js` *(Items 4, 8, 17)*
- **Fix `fadeSwap(gridEl, config)` (Item 4):**
  - Preserve `requestAnimationFrame(beginFadeOut)` and mounting `.lass-swap-halo` inside `beginFadeOut` (`tests/run_tests.js:3996, 4547`).
  - Replace inline `style.transition` / `offsetWidth` choreography with GPU keyframe classes on affected `.lass-cell-text` / `<input>` nodes:
    1. Inside `beginFadeOut`: mount `.lass-swap-halo` (`z-index: 0`), call `sfx.swap()` if available, and add `.lass-swap-text-out` (`160ms ease-out forwards`, `opacity: 1 -> 0`) to every affected inner node.
    2. Listen for `animationend` on the first affected node (guarded by `SWAP_OUT_MS + 24` fallback timer) -> swap cell values while hidden at `opacity: 0` -> remove `.lass-swap-text-out`, add `.lass-swap-text-in` (`240ms var(--lass-ease) forwards`, `opacity: 0 -> 1`).
    3. Listen for `animationend` (guarded by `SWAP_IN_MS + 40` fallback timer) -> `finalize(true)`.
  - Clean up `.lass-swap-text-out` and `.lass-swap-text-in` in `restoreCell()`, `cancelGrid()`, and `cancel()`.
- **Add `waveClear(gridEl, nextValues, options)` (Item 17):**
  - Export `waveClear` on `LASS.matrixMotion`.
  - Compute `changed` cells where `prevVal !== nextVal`; if none or `instant || prefersReducedMotion()`, commit immediately.
  - Lock inputs during wave, set `--lass-clear-delay: ${25 * (r + c)}ms` and add `.is-clearing` to each changed cell inside `requestAnimationFrame(beginWave)`, fire `sfx.clear()`.
  - Schedule per-cell value commit at `delay + 110ms` (at bottom of scale dip) and `finalize(true)` at `maxDelay + 280ms`, all registered in `activeRecords` so `cancel()` aborts cleanly with zero stray classes or timers.
  - Update `restoreCell()` and `cancel()` to remove `.is-clearing` and `--lass-clear-delay`.

---

### `js/ui/matrixInput.js` *(Items 6, 8, 12, 17)*
- **Zero-Blink Matrix Resize (`patchGrid`) (Item 12):**
  - Track both `cells[r][c]` (`.lass-cell` wrapper) and `inputs[r][c]` (`<input>`).
  - Replace full-wipe `rebuildDOM()` during `resize()` and dimension-changing `setMatrix()` with in-place diff-patching:
    - Call `motion.cancel(gridEl)`.
    - Remove ONLY cells with `r >= targetR || c >= targetC`.
    - Keep ALL surviving `(r < min(oldR, targetR), c < min(oldC, targetC))` DOM nodes & `<input>` elements mounted untouched (preserving values, listeners, and focus if still in bounds).
    - Append ONLY newly added cells (`r >= oldR || c >= oldC`) with `.lass-cell-enter` (removed on `animationend` / `220ms` timeout; skipped under `prefers-reduced-motion: reduce`).
    - Never toggle `.lass-resize-fade` on `bracketEl` during `resize()`.
- **Diagonal Wave Clear (Item 17):**
  - Update `clear(cfg)` to call `motion.waveClear(gridEl, zeroVals, { shrinkAfterSpin: true, instant: cfg && cfg.animate === false, onSettled: ... })` (falling back cleanly to instant commit if `motion` is absent).
- **Control Rail SFX Tags (Item 8):**
  - Mark `solveBtn`, `presetBtn`, `clearBtn` with `data-sfx="custom"` in `createControlRail()` so specialized voices (`solve`, `preset`, `clear`) don't double-fire with generic click.

---

### `js/render/timelineStage.js` *(Items 8, 11, 14, 16)*
- **Play -> Replay Button (Item 16):**
  - Add `"replay"` to `createTransportIcon(kind)` with crisp circular-arrow inline SVG path (`M12.5 8A4.5 4.5 0 1 1 11.18 4.82M12.5 3.25V5.75H10`).
  - In `updatePlayButtonIcon()`:
    - Playing -> `"pause"`, `aria-label="Pause playback"`, `.is-playing`.
    - At Final Step (`steps.length > 1 && currentStepIndex >= steps.length - 1`) -> `"replay"`, `aria-label="Replay steps from start"`, `.is-replay`.
    - Otherwise -> `"play"`, `aria-label="Play steps"`.
  - In `syncControls()`: `playBtn.disabled = total <= 1 ? true : (isAutoPlaying ? false : isAnimating);` (stays enabled at Final Step!).
  - In `playBtn` click handler: when at Final Step (`!isAutoPlaying && currentStepIndex >= steps.length - 1`), reset instantaneously to Step 0 (`transitionTo(0, { instant: true, token })`), set `isAutoPlaying = true; syncControls();`, and start `runAutoStep(token)` on next `requestAnimationFrame` so Step 0 -> Step 1 animates cleanly.
- **Completion Aura on Final Step (Item 11):**
  - Create persistent `.lass-stage-complete-stamp` inside `viewportEl` (inline SVG checkmark + `"Solved"` text, `hidden = true` initially).
  - Add `syncCompletionAura(step, isFinal)`:
    - `isSolvedFinal = isFinal && step && step.opType === "RESULT" && !(step.culpritRows && step.culpritRows.length) && !(step.culpritCols && step.culpritCols.length)`.
    - Toggle `viewportEl.classList.toggle("is-complete", Boolean(isSolvedFinal))`, `completeStampEl.hidden = !isSolvedFinal`, and `.lass-bracket-complete` on `.lass-stage-bracket, .lass-det-bracket` inside `liveWrapEl`.
    - Distinct from coral-berry `CONTRADICTION` (which keeps `.is-contradiction` and fires `sfx.error()`).
    - Fire `sfx.complete()` when landing on `isSolvedFinal` via user step/playback/skip (not initial silent mount).
- **Sub-Tab Motion & Ratchet SFX (Items 8, 14):**
  - In `setViewMode()`: add `.lass-subtab-enter` to the newly visible pane (`stagePaneEl` or `proofPaneEl`) and play `sfx.tab()`.
  - Tag transport buttons `data-sfx="custom"`; play `sfx.tick()` on `prevBtn`, `nextBtn`, `skipBtn`, and throttled `handleSliderScrub`.

---

### `js/render/canvas2d.js` *(Items 9, 13)*
- **Live CSS Theme Palette + Dark-Mode Redraw (Item 9):**
  - Add `readThemePalette()` querying `getComputedStyle(document.documentElement)` for `--lass-canvas-bg`, `--lass-canvas-grid`, `--lass-canvas-axis`, `--lass-canvas-dot`, `--lass-canvas-label`, `--lass-ink-secondary`, `--lass-accent`, `--lass-accent-deep`, `--lass-accent-ink`, `--lass-matcha`, `--lass-matcha-ink`, `--lass-wisteria`, `--lass-card`.
  - **Node Test Fallback:** When `typeof document === "undefined"` or `typeof getComputedStyle !== "function"`, return exact Warm Milk light hex defaults (`#FCF9F2`, `#EDE6D8`, `#BFB39E`, `#756A63`, `#569E74`, `#2F6FD6`, etc.) so `tests/run_tests.js:1728` passes untouched.
  - Inside `createViewport()`, subscribe to `window.addEventListener("lass-theme-change", drawScene)` so toggling Dark Mode redraws Cartesian Plane & Growth Graph on the exact same frame with zero white flash!
- **Full 350ms 2D Vector Lerp Morphing (Item 13):**
  - Extend `morphFrom` and `stepFrame` in `setScene()` (2D vector branch) to lerp not only `bounds` and `vectors`, but also:
    - `parallelogram` (`u` and `v` endpoints lerped from previous parallelogram or origin `[0, 0]`).
    - `headToTail` segments (`from` and `to` endpoints lerped index-by-index).
  - Keep `angleArc` smoothly tracking the live lerped `u` and `v` vectors during morph (already reads from `scene.vectors`!).

---

### `js/ui/tabVectors.js` *(Items 6, 8, 9, 13, 14, 17)*
- **Cartesian Plane Upgrade (Item 13):**
  - Rename canvas card heading `"Visuals"` -> `"Cartesian Plane"`.
  - Add a faint decorative inline SVG coordinate-axis watermark (`.lass-canvas-watermark`, `aria-hidden="true"`) inside `noticeEl` behind `"2D Cartesian Plane available for ℝ² vectors"`.
  - Remove `.is-non-2d` height shrinkage behavior; trigger animated lerp (`renderCanvas(true)`) on visual checkbox toggles and preset/solve updates.
- **Dark Mode Live Vector Colors (Item 9):**
  - Resolve vector & legend colors from live CSS tokens (using `var(--lass-ink)` for target `b` instead of `#322B28`), and re-render canvas + legend swatches on `"lass-theme-change"`.
- **Sub-Tab Motion, Wave Clear & SFX (Items 8, 14, 17):**
  - Add `.lass-subtab-enter` to `editorsArea` / `dockBody` on `switchMode()`, `.lass-result-enter` on `renderDock()`, and staggered `.is-clearing` wave on `clearBtn`.
  - Wire `LASS.sfx.tab()`, `preset()`, `solve()`, `clear()`, and mark `solveBtn`, `presetBtn`, `clearBtn`, and mode pills `data-sfx="custom"`.

---

### `js/ui/tabApplications.js` *(Items 6, 8, 14, 15, 17, 18)*
- **Clickable Custom Years Summary Popover (Item 18):**
  - In `updateGraphMeta()`: render custom-years pill as `<button type="button" class="lass-badge lass-badge-wisteria lass-custom-years-btn">` with chevron SVG and `aria-expanded` / `aria-haspopup="dialog"`.
  - Build a singleton `.lass-overrides-popover` mounted inside `graphCard` (`position: relative`), toggled strictly via `.is-open` (zero `[hidden]`, zero `getBoundingClientRect()` — complies with `tests/run_tests.js:4612`).
  - Populate sorted rows for every overridden year `t` (`Year t`, custom deposit vs scheduled base):
    - Clicking row body closes list popover and calls `openPopoverForYear(t)` to inspect/edit Year `t` on the curve.
    - Clicking row's inline `×` SVG button removes `overrides[t]`, plays `sfx.click()`, and calls `rerunCommittedWithOverrides()` (auto-closing list if empty).
  - Dismiss list popover on `onEscape()`, outside click, `openPopoverForYear()`, `applyPreset()`, `handleClear()`, and `onTabDeactivate()`.
- **Big Number Hygiene (Item 18):**
  - In `renderGuardedAmount(container, displayObj)`: compute `formatted = formatDecimalWithCommas(displayObj.decimal)` and apply `.is-num-ultra` (`length >= 20`) or `.is-num-compact` (`length >= 14`) on `.lass-apps-dec-val`.
- **Pipeline Ribbon, Wave Clear & SFX (Items 8, 15, 17):**
  - Upgrade `dom.sendBar` with `.lass-send-head` + `main.createSendIcon()` while keeping exact `"Send Transition Matrix C To"` label (`tests/run_tests.js:4623`).
  - Fire `LASS.sfx.popover(true/false)` in `openPopoverForYear`/`closePopover` and list popover open/close, plus `solve()`, `preset()`, `clear()`, and staggered `.is-clearing` flash on `fieldInputs` during `handleClear()`.

---

### Targeted Touchpoints in `tabMatrices.js`, `tabGaussJordan.js`, `tabDeterminants.js` *(Items 5, 8, 14, 15)*
*(Inspect and apply minimal glue updates during execution Phase 3/4 without changing math logic or breaking existing wiring tests:)*
- **Item 5 (100dvh stretch):** Ensure left/right column wrappers have scroll-capable classes aligned with `.lass-matrices-grid`, `.lass-gj-grid`, `.lass-det-grid`.
- **Item 8 (SFX):** Wire `sfx.tab()` on sub-mode switches, `sfx.preset()` on preset cycling, `sfx.solve()` on successful solve, and `data-sfx="custom"` on those buttons.
- **Item 14 (Sub-tab & Result motion):** Trigger `.lass-subtab-enter` on mode pill switches and `.lass-result-enter` on Answer Dock refreshes.
- **Item 15 (Blueberry Pipeline Ribbon):** Add `.lass-send-head` + `main.createSendIcon()` to `.lass-send-bar` while strictly preserving `"Send Result To"` (`tests/run_tests.js:4090`) and `"invert"`/`"determinant"` target wiring (`tests/run_tests.js:3455-3457`).

---

## 4. `tests/run_tests.js` & `SPEC.md` Updates

### Intentional Assertions to Update in `tests/run_tests.js`
1. **Item 19 — Math-Only 800-Line Ceiling (5 places):**
   - `tests/run_tests.js:330-341` (`Tier 0`): Keep `// @ts-check` and `"use strict";` on all `js/**/*.js`, but enforce `lines.length <= 800` **strictly** when `rel.startsWith("js/math/")`.
   - `tests/run_tests.js:2118-2123`: Remove `<= 800` checks on `matrixMotion.js`, `matrixInput.js`, `tabMatrices.js` (replace with zero-`innerHTML` / module contract checks).
   - `tests/run_tests.js:2708-2720`: Remove `<= 800` checks on `stepRenderer.js`, `timelineStage.js`, `tabGaussJordan.js` (keep zero-`innerHTML` check).
   - `tests/run_tests.js:4073-4076`: Remove `<= 800` check on `tabDeterminants.js` (keep all L2.3/2.4 wiring, zero-`innerHTML`, zero-cofactor assertions).
   - `tests/run_tests.js:4605-4608`: Remove `<= 800` check on `tabApplications.js` (keep singleton popover, zero-`getBoundingClientRect`, and wiring assertions).
2. **Item 9 — `Rule 0.2` (`tests/run_tests.js:356-362`):**
   - Currently `bannedWebApisRx` bans `localStorage` in **all** `js/**/*.js`.
   - Split check: keep `fetch`, `XMLHttpRequest`, and `history.pushState(` banned across **all** `js/**/*.js`; keep `localStorage` banned everywhere **except** `js/ui/main.js` (where theme & SFX preference persistence is wrapped in `try/catch` for `file://`).
3. **Item 16 & New Overhaul Regression Tests (Add to `tests/run_tests.js`):**
   - Verify `timelineStage.js` Replay mode: at Final Step, `playBtn.disabled === false`, `playBtn.getAttribute("aria-label") === "Replay steps from start"`, `.is-replay` class present, and clicking Replay resets to Step 0 and begins playback.
   - Verify `LASS.sfx` attaches cleanly in Node `vm` sandbox without `AudioContext` / `localStorage`, and `main.setTheme("dark")` safely no-ops without DOM.
   - Verify `matrixMotion.waveClear` exports and `canvas2d` works cleanly without `getComputedStyle` (preserving `#569E74` orthogonal stroke assertion at line 1728).
4. **Preserved Assertions (Do NOT break):**
   - Exact 20 `<script defer>` tags (`2728-2749`), `requestAnimationFrame(beginFadeOut)` (`3996`), `.lass-swap-halo` inside `beginFadeOut` (`4547`), `animation: lassSwapHaloFade 400ms linear forwards;` (`4550`), `stepForward(` (`4000-4002`), zero `getBoundingClientRect(` in `tabApplications.js` (`4612`), `"Send Result To"` (`4090`), `"Send Transition Matrix C To"` (`4623`), and all 100+ math & preset tests.

### `SPEC.md` Note Updates
- Update Section 1 line 13: clarify that external audio files/CDNs remain banned while offline procedural Web Audio API SFX (`LASS.sfx`) and `try/catch`-guarded `localStorage` UI preferences (Dark Mode + SFX mute) in `js/ui/main.js` are permitted.
- Update Section 1 line 28: state that the `<= 800`-line cap applies strictly to `js/math/*.js` (core math engines).

---

## 5. 20-Item Traceability Checklist

| # | Overhaul Item | Phase | Primary Files |
|---|---|---|---|
| 1 | Home Topbar Cleanup (brand left, SFX + Dark Mode right) | 2 | `lass.html`, `css/layout.css`, `js/ui/main.js` |
| 2 | Home 5-Card Panorama (`>= 1080px` single row) | 2 | `css/layout.css`, `css/components.css`, `js/ui/main.js` |
| 3 | Home Footer Copy (`MATH 018 · Linear Algebra... · Group 4`) | 2 | `lass.html` |
| 4 | Smooth Row/Col Swap (`160ms out -> swap -> 240ms in` + halo) | 5 | `js/render/matrixMotion.js`, `css/components.css` |
| 5 | Screenshot-Ready `100dvh` Two-Pane Workbench Layout | 3 | `css/layout.css`, `css/components.css` |
| 6 | Full Preset Titles (zero ellipsis truncation across 5 tabs) | 3 | `css/components.css`, `js/ui/matrixInput.js` |
| 7 | Tactile Craft, Richer Static Shadows, GPU `::after` Glow, 160ms Result In | 1 | `css/tokens.css`, `css/components.css` |
| 8 | Offline Procedural Web Audio Synth (`LASS.sfx`, 10 voices) | 4 | `js/ui/main.js`, `lass.html`, UI/render hooks |
| 9 | Dark Mode ("Midnight Blueberry Stationery") + Live Canvas Redraw | 1, 4, 6 | `css/tokens.css`, `css/layout.css`, `css/components.css`, `js/ui/main.js`, `js/render/canvas2d.js`, `js/ui/tabVectors.js`, `tests/run_tests.js` |
| 10 | Seamless `0% === 100%` Looped SVG Hover Animations on 5 Home Cards | 2 | `js/ui/main.js`, `css/components.css` |
| 11 | Honey-Gold Completion Aura + Stamp + Chime on Final Step | 5 | `js/render/timelineStage.js`, `css/tokens.css`, `css/components.css` |
| 12 | Zero-Blink In-Place Diff-Patched Matrix Resize | 5 | `js/ui/matrixInput.js`, `css/components.css` |
| 13 | Cartesian Plane Rename + Full 350ms Lerp + Locked Fallback + SVG Axes | 6 | `js/ui/tabVectors.js`, `js/render/canvas2d.js`, `css/components.css` |
| 14 | 60fps Potato-Laptop Transitions + `140ms` Sub-Tab Motion | 1, 3 | `css/layout.css`, `css/components.css`, tab UI modules |
| 15 | Flagship Blueberry Pipeline Ribbon ("Send Result To") | 3 | `css/components.css`, `js/ui/main.js`, 4 tab modules |
| 16 | Timeline Play -> Active Replay Button at Final Step | 5 | `js/render/timelineStage.js`, `css/components.css`, `tests/run_tests.js` |
| 17 | Unique Diagonal Wave Clear (`25ms * (r + c)` + warm-oat wipe) | 5 | `js/render/matrixMotion.js`, `js/ui/matrixInput.js`, `js/ui/tabVectors.js`, `js/ui/tabApplications.js`, `css/components.css` |
| 18 | Clickable Custom Years Popover + Big Number Hygiene | 6 | `js/ui/tabApplications.js`, `css/components.css` |
| 19 | Relax 800-Line Cap Strictly to `js/math/*.js` | 7 | `tests/run_tests.js`, `SPEC.md` |
| 20 | All Offline / Zero-Emoji / Zero-`title` / Zero-`innerHTML` Guardrails | All | Verified via `node --test`, `node --check`, `impeccable detect` |

---

## 6. Post-Execution Verification Sequence
1. `node --check` on every `.js` file in `js/`.
2. `node --test tests/run_tests.js` (100% pass, all 112+ math & architecture tests green).
3. Run `impeccable detect lass.html css js` and `impeccable detect "file:///.../lass.html"` (verify 0 primary findings and 0 static advisories).
4. Follow immediately with `/impeccable critique` and `/impeccable polish` across all 5 tabs in both Light and Dark themes at `1280x800` and `900px` breakpoints.
