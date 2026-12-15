// @ts-check
/**
 * LASS Studio — HiDPI 2D Canvas Engine (js/render/canvas2d.js)
 * Parent ResizeObserver, aspect-locked vectors & aspectLock: false Growth Graph mode,
 * niceStep ticks, worldToScreen(year, balance), 350ms lerp morphing, and 16px nearest hit-testing.
 */
(function (root) {
  "use strict";
  const isNode = typeof module !== "undefined" && module.exports;
  const MORPH_MS = 350;
  const HIT_RADIUS_PX = 16;
  const GROWTH_PAD = Object.freeze({ left: 64, right: 24, top: 24, bottom: 44 });
  const LIGHT_PALETTE = Object.freeze({
    bg: "#FCF9F2",
    grid: "#EDE6D8",
    axis: "#BFB39E",
    dot: "rgba(191, 179, 158, 0.52)",
    label: "#756A63",
    inkSecondary: "#5F554F",
    accent: "#4E9AF1",
    accentDeep: "#2F6FD6",
    accentInk: "#1F56B0",
    matcha: "#569E74",
    matchaInk: "#255E3D",
    wisteria: "#7667C9",
    card: "#FFFFFF",
    vecB: "#322B28",
    isDark: false
  });

  /** Read live CSS theme tokens for canvas rendering, with exact Warm Milk light hex fallback in Node/headless. */
  function readThemePalette() {
    if (typeof document === "undefined" || typeof getComputedStyle !== "function" || !document.documentElement) {
      return LIGHT_PALETTE;
    }
    const cs = getComputedStyle(document.documentElement);
    /** @param {string} prop @param {string} fallback */
    const tok = (prop, fallback) => {
      const val = cs.getPropertyValue(prop);
      return val && val.trim() ? val.trim() : fallback;
    };
    const isDark = Boolean(document.documentElement.dataset && document.documentElement.dataset.theme === "dark");
    return {
      bg: tok("--lass-canvas-bg", LIGHT_PALETTE.bg),
      grid: tok("--lass-canvas-grid", LIGHT_PALETTE.grid),
      axis: tok("--lass-canvas-axis", LIGHT_PALETTE.axis),
      dot: tok("--lass-canvas-dot", LIGHT_PALETTE.dot),
      label: tok("--lass-canvas-label", LIGHT_PALETTE.label),
      inkSecondary: tok("--lass-ink-secondary", LIGHT_PALETTE.inkSecondary),
      accent: tok("--lass-accent", LIGHT_PALETTE.accent),
      accentDeep: tok("--lass-accent-deep", LIGHT_PALETTE.accentDeep),
      accentInk: tok("--lass-accent-ink", LIGHT_PALETTE.accentInk),
      matcha: tok("--lass-matcha", LIGHT_PALETTE.matcha),
      matchaInk: tok("--lass-matcha-ink", LIGHT_PALETTE.matchaInk),
      wisteria: tok("--lass-wisteria", LIGHT_PALETTE.wisteria),
      card: tok("--lass-card", LIGHT_PALETTE.card),
      vecB: tok("--lass-canvas-vec-b", LIGHT_PALETTE.vecB),
      isDark
    };
  }

  /** Compute nice tick step s = m * 10^k (m in {1, 2, 5}) targeting 6-12 gridlines over span. @param {number} span @param {number} [targetTicks=8] @returns {number} */
  function niceStep(span, targetTicks = 8) {
    if (!Number.isFinite(span) || span <= 0) return 1;
    const raw = span / Math.max(1, targetTicks);
    const base = Math.pow(10, Math.floor(Math.log10(raw)));
    const frac = raw / base;
    if (frac <= 1.5) return base;
    if (frac <= 3.5) return 2 * base;
    if (frac <= 7.5) return 5 * base;
    return 10 * base;
  }

  /** Integer nice year step for Growth Graph x-axis (0..N), targeting 6-12 gridlines. @param {number} N @returns {number} */
  function niceYearStep(N) {
    return (!Number.isFinite(N) || N <= 10) ? 1 : Math.max(1, Math.round(niceStep(N, 8)));
  }

  /** @param {number} v @returns {string} */
  function fmtTick(v) {
    return Math.abs(v) < 1e-10 ? "0" : String(Math.round(v * 1e6) / 1e6);
  }

  /** Compact y-axis balance tick formatter so large N=50 balances never clip or overlap. @param {number} v @returns {string} */
  function fmtBalanceTick(v) {
    if (!Number.isFinite(v) || Math.abs(v) < 1e-10) return "0";
    const abs = Math.abs(v), sign = v < 0 ? "\u2212" : "";
    /** @param {number} s @param {string} u */
    const c = (s, u) => `${sign}${s >= 100 ? Math.round(s) : Math.round(s * 10) / 10}${u}`;
    if (abs >= 1e18) return `${sign}${abs.toExponential(1).replace("+", "")}`;
    if (abs >= 1e15) return c(abs / 1e15, "Q");
    if (abs >= 1e12) return c(abs / 1e12, "T");
    if (abs >= 1e9) return c(abs / 1e9, "B");
    if (abs >= 1e6) return c(abs / 1e6, "M");
    if (abs >= 1e3) return c(abs / 1e3, "k");
    return `${sign}${fmtTick(abs)}`;
  }

  /** Compute Growth Graph world bounds anchored at y = 0 with flatline floor yMax = Math.max(100, maxBalance * 1.12). @param {any} scene */
  function computeGrowthBounds(scene) {
    const comp = scene && Array.isArray(scene.compoundPoints) ? scene.compoundPoints : [];
    const simp = scene && scene.showSimple && Array.isArray(scene.simplePoints) ? scene.simplePoints : [];
    const N = Math.max(1, scene && Number.isFinite(scene.N) ? Math.round(scene.N) : Math.max(1, comp.length - 1));
    let maxBalance = 0;
    for (let i = 0; i < comp.length; i++) if (comp[i] && Number.isFinite(comp[i].y) && comp[i].y > maxBalance) maxBalance = comp[i].y;
    for (let i = 0; i < simp.length; i++) if (simp[i] && Number.isFinite(simp[i].y) && simp[i].y > maxBalance) maxBalance = simp[i].y;
    return { xMin: 0, xMax: N, yMin: 0, yMax: Math.max(100, maxBalance * 1.12) };
  }

  /** Project Growth Graph world coordinates (year, balance) to CSS pixel coordinates { x, y }. @param {number} year @param {number} balance @param {{ xMin: number, xMax: number, yMin: number, yMax: number }} bounds @param {number} cssW @param {number} cssH @param {{ left: number, right: number, top: number, bottom: number }} [pad] */
  function growthWorldToScreen(year, balance, bounds, cssW, cssH, pad = GROWTH_PAD) {
    const plotW = Math.max(1, cssW - pad.left - pad.right), plotH = Math.max(1, cssH - pad.top - pad.bottom);
    const xSpan = Math.max(1e-9, bounds.xMax - bounds.xMin), ySpan = Math.max(1e-9, bounds.yMax - bounds.yMin);
    return {
      x: pad.left + ((year - bounds.xMin) / xSpan) * plotW,
      y: pad.top + ((bounds.yMax - balance) / ySpan) * plotH
    };
  }

  /** Scan ALL 0..N Compound Balance points (t, B_t) and pick the strictly nearest point within radiusPx (default 16px). @param {ReadonlyArray<{ year?: number, x?: number, y: number, isOverridden?: boolean }>} compoundPoints @param {number} pointerX @param {number} pointerY @param {(year: number, balance: number) => { x: number, y: number }} projectFn @param {number} [radiusPx=16] */
  function hitTestGrowthPoints(compoundPoints, pointerX, pointerY, projectFn, radiusPx = HIT_RADIUS_PX) {
    if (!Array.isArray(compoundPoints) || compoundPoints.length === 0 || !Number.isFinite(pointerX) || !Number.isFinite(pointerY)) return null;
    /** @type {{ year: number, index: number, x: number, y: number, dist: number, point: any } | null} */
    let best = null;
    for (let i = 0; i < compoundPoints.length; i++) {
      const pt = compoundPoints[i];
      if (!pt || !Number.isFinite(pt.y)) continue;
      const year = typeof pt.year === "number" ? pt.year : (typeof pt.x === "number" ? pt.x : i);
      const s = projectFn(year, pt.y);
      const dist = Math.hypot(s.x - pointerX, s.y - pointerY);
      if (dist <= radiusPx && (!best || dist < best.dist)) best = { year, index: i, x: s.x, y: s.y, dist, point: pt };
    }
    return best;
  }

  /** Resolve normalized [0, 1] Unit Circle morph progress from scene flags. @param {any} sc @returns {number} */
  function readUnitCircleProgress(sc) {
    if (!sc) return 0;
    if (typeof sc.unitCircleProgress === "number" && Number.isFinite(sc.unitCircleProgress)) {
      return Math.max(0, Math.min(1, sc.unitCircleProgress));
    }
    return sc.unitCircle ? 1 : 0;
  }

  /** Resolve normalized [0, 1] Parallelogram morph progress from scene flags. @param {any} sc @returns {number} */
  function readParallelogramProgress(sc) {
    if (!sc) return 0;
    if (typeof sc.parallelogramProgress === "number" && Number.isFinite(sc.parallelogramProgress)) {
      return Math.max(0, Math.min(1, sc.parallelogramProgress));
    }
    return sc.parallelogram ? 1 : 0;
  }

  /** Resolve normalized [0, 1] Head-to-Tail morph progress from scene flags. @param {any} sc @returns {number} */
  function readHeadToTailProgress(sc) {
    if (!sc) return 0;
    if (typeof sc.headToTailProgress === "number" && Number.isFinite(sc.headToTailProgress)) {
      return Math.max(0, Math.min(1, sc.headToTailProgress));
    }
    return Array.isArray(sc.headToTail) && sc.headToTail.length > 0 ? 1 : 0;
  }

  /** Resolve valid angle-arc geometry from a 2D scene, or null when hidden, collinear, or zero. @param {any} sc */
  function resolveAngleArcGeometry(sc) {
    if (!sc || !sc.angleArc) return null;
    const arcSpec = typeof sc.angleArc === "object" ? sc.angleArc : {};
    const uId = arcSpec.uId || "u", vId = arcSpec.vId || "v";
    const vecs = Array.isArray(sc.vectors) ? sc.vectors : [];
    const useLocked = Boolean(arcSpec.lockVectors && Array.isArray(arcSpec.u) && Array.isArray(arcSpec.v));
    const vu = useLocked ? null : vecs.find((it) => it && it.id === uId && !it._departing);
    const vv = useLocked ? null : vecs.find((it) => it && it.id === vId && !it._departing);
    const ux = vu ? vu.x : (arcSpec.u ? arcSpec.u[0] : 0), uy = vu ? vu.y : (arcSpec.u ? arcSpec.u[1] : 0);
    const vx = vv ? vv.x : (arcSpec.v ? arcSpec.v[0] : 0), vy = vv ? vv.y : (arcSpec.v ? arcSpec.v[1] : 0);
    const lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
    if (lu < 1e-9 || lv < 1e-9) return null;
    const cosT = Math.max(-1, Math.min(1, (ux * vx + uy * vy) / (lu * lv)));
    const theta = Math.acos(cosT);
    if (theta < 1e-6) return null;
    return {
      uId,
      vId,
      u: [ux, uy],
      v: [vx, vy],
      cosT,
      theta,
      lockVectors: useLocked,
      isOrthogonal: typeof arcSpec.isOrthogonal === "boolean" ? arcSpec.isOrthogonal : Math.abs(cosT) < 1e-6
    };
  }

  /** Resolve normalized [0, 1] Angle Arc morph progress from scene flags and validity. @param {any} sc @returns {number} */
  function readAngleArcProgress(sc) {
    if (!sc) return 0;
    if (typeof sc.angleArcProgress === "number" && Number.isFinite(sc.angleArcProgress)) {
      return resolveAngleArcGeometry(sc) ? Math.max(0, Math.min(1, sc.angleArcProgress)) : 0;
    }
    return resolveAngleArcGeometry(sc) ? 1 : 0;
  }

  /** Resolve normalized [0, 1] Growth Graph Simple Interest curve morph progress. @param {any} sc @returns {number} */
  function readSimpleCurveProgress(sc) {
    if (!sc) return 0;
    if (typeof sc.simpleCurveProgress === "number" && Number.isFinite(sc.simpleCurveProgress)) {
      return Math.max(0, Math.min(1, sc.simpleCurveProgress));
    }
    return sc.showSimple && Array.isArray(sc.simplePoints) && sc.simplePoints.length >= 2 ? 1 : 0;
  }

  /** Compute world bounds { xMin, xMax, yMin, yMax } honoring aspectLock (1:1 vectors vs Growth Graph). @param {any} scene @param {number} cssW @param {number} cssH */
  function computeBounds(scene, cssW, cssH) {
    if (scene && scene.mode === "growthGraph") return computeGrowthBounds(scene);
    const aspect = Math.max(1, cssW) / Math.max(1, cssH);
    const lock = !scene || scene.aspectLock !== false;
    const pts = [[0, 0]];
    if (scene && Array.isArray(scene.vectors)) for (const v of scene.vectors) pts.push([v.x0 || 0, v.y0 || 0], [v.x || 0, v.y || 0]);
    if (scene && scene.parallelogram && readParallelogramProgress(scene) > 1e-4) { const p = scene.parallelogram; pts.push(p.u, p.v, [p.u[0] + p.v[0], p.u[1] + p.v[1]]); }
    if (scene && Array.isArray(scene.headToTail) && readHeadToTailProgress(scene) > 1e-4) for (const seg of scene.headToTail) pts.push(seg.from, seg.to);
    if (scene && readUnitCircleProgress(scene) > 0) pts.push([-1.2, -1.2], [1.2, 1.2]);
    if (scene && Array.isArray(scene.points)) for (const pt of scene.points) pts.push([pt.x, pt.y]);
    if (lock) {
      let maxAbs = 3.2;
      for (const [x, y] of pts) { if (Number.isFinite(x)) maxAbs = Math.max(maxAbs, Math.abs(x)); if (Number.isFinite(y)) maxAbs = Math.max(maxAbs, Math.abs(y)); }
      const half = Math.max(4, maxAbs * 1.22), xHalf = aspect >= 1 ? half * aspect : half, yHalf = aspect >= 1 ? half : half / aspect;
      return { xMin: -xHalf, xMax: xHalf, yMin: -yHalf, yMax: yHalf };
    }
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [x, y] of pts) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    const xSpan = Math.max(4, (maxX - minX) * 1.3), ySpan = Math.max(4, (maxY - minY) * 1.3);
    return { xMin: cx - xSpan / 2, xMax: cx + xSpan / 2, yMin: cy - ySpan / 2, yMax: cy + ySpan / 2 };
  }

  /** Sample growth series y linearly at fractional index for smooth 350ms morphing. @param {ReadonlyArray<{ y: number }>} pts @param {number} fracIdx */
  function sampleSeriesY(pts, fracIdx) {
    if (!Array.isArray(pts) || pts.length === 0) return 0;
    if (pts.length === 1) return pts[0].y || 0;
    const clamped = Math.max(0, Math.min(pts.length - 1, fracIdx));
    const lo = Math.floor(clamped), hi = Math.min(pts.length - 1, lo + 1), a = clamped - lo;
    return (pts[lo].y || 0) * (1 - a) + (pts[hi].y || 0) * a;
  }

  /** @param {any} frameEl @param {any} canvasEl @param {{ onPointClick?: (hit: any) => void, onEmptyClick?: () => void, onHoverYear?: (yr: number | null) => void, onResize?: (size: { cssW: number, cssH: number }) => void }} [viewportOpts] */
  function createViewport(frameEl, canvasEl, viewportOpts) {
    const opts = viewportOpts || {};
    const ctx = canvasEl.getContext("2d");
    const sizeCache = { cssW: 0, cssH: 0, dpr: 0 };
    let activeRafId = 0, redrawRafId = 0, morphStart = 0;
    /** @type {any} */
    let currentScene = null, targetScene = null, morphFrom = null;
    /** @type {number | null} */
    let hoveredYear = null, openYear = null;

    const isReducedMotion = () =>
      typeof window !== "undefined" && Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

    function syncSize() {
      const cssW = frameEl.clientWidth, cssH = frameEl.clientHeight;
      if (cssW <= 0 || cssH <= 0) return false;
      const dpr = (typeof window !== "undefined" && window.devicePixelRatio) ? window.devicePixelRatio : 1;
      if (cssW !== sizeCache.cssW || cssH !== sizeCache.cssH || dpr !== sizeCache.dpr) {
        sizeCache.cssW = cssW; sizeCache.cssH = cssH; sizeCache.dpr = dpr;
        canvasEl.width = Math.round(cssW * dpr); canvasEl.height = Math.round(cssH * dpr);
      }
      return true;
    }

    const toScreen = (wx, wy, b, w, h) => [
      ((wx - b.xMin) / (b.xMax - b.xMin)) * w,
      ((b.yMax - wy) / (b.yMax - b.yMin)) * h
    ];

    /** Map logical world coordinates (year, balance) to CSS pixel coordinates { x, y }. @param {number} wx @param {number} wy */
    function worldToScreen(wx, wy) {
      syncSize();
      const w = Math.max(1, sizeCache.cssW || (frameEl ? frameEl.clientWidth : 0) || 1);
      const h = Math.max(1, sizeCache.cssH || (frameEl ? frameEl.clientHeight : 0) || 1);
      const scene = targetScene || currentScene;
      const b = (scene && scene.bounds) || computeBounds(scene, w, h);
      if (scene && scene.mode === "growthGraph") return growthWorldToScreen(wx, wy, b, w, h, GROWTH_PAD);
      const [sx, sy] = toScreen(wx, wy, b, w, h);
      return { x: sx, y: sy };
    }

    function drawArrow(x0, y0, x1, y1, color, dashed, lw, pal) {
      const len = Math.hypot(x1 - x0, y1 - y0);
      ctx.save(); ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = lw; ctx.lineCap = "round";
      if (dashed) ctx.setLineDash([5, 5]);
      if (len < 1e-6) {
        ctx.beginPath(); ctx.arc(x0, y0, 4.5, 0, Math.PI * 2); ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = pal.bg; ctx.stroke(); ctx.restore(); return;
      }
      const head = Math.min(10, Math.max(6, len * 0.25)), ang = Math.atan2(y1 - y0, x1 - x0);
      const ex = x1 - Math.cos(ang) * head * 0.72, ey = y1 - Math.sin(ang) * head * 0.72;
      if (!dashed) {
        const baseAlpha = typeof ctx.globalAlpha === "number" ? ctx.globalAlpha : 1;
        ctx.save(); ctx.globalAlpha = baseAlpha * (pal.isDark ? 0.22 : 0.14); ctx.lineWidth = lw + 3.5;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(ex, ey); ctx.stroke(); ctx.restore();
      }
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(x1, y1);
      ctx.lineTo(x1 - head * Math.cos(ang - 0.42), y1 - head * Math.sin(ang - 0.42));
      ctx.lineTo(x1 - head * Math.cos(ang + 0.42), y1 - head * Math.sin(ang + 0.42));
      ctx.closePath(); ctx.fill(); ctx.restore();
    }

    function drawHaloText(text, x, y, color, w, h, align, font, haloBg) {
      ctx.save(); ctx.font = font || "600 12px 'Segoe UI', Arial, sans-serif";
      ctx.textAlign = align || "center"; ctx.textBaseline = "middle";
      const cx = Math.max(16, Math.min(w - 16, x)), cy = Math.max(11, Math.min(h - 9, y));
      ctx.lineJoin = "round"; ctx.lineWidth = 4; ctx.strokeStyle = haloBg || LIGHT_PALETTE.bg;
      ctx.strokeText(text, cx, cy); ctx.fillStyle = color; ctx.fillText(text, cx, cy); ctx.restore();
    }

    /** Draw aspectLock: false Growth Graph mode. @param {any} scene @param {number} w @param {number} h @param {any} pal */
    function drawGrowthScene(scene, w, h, pal) {
      const b = scene.bounds || computeGrowthBounds(scene), pad = GROWTH_PAD;
      const plotLeft = pad.left, plotRight = Math.max(plotLeft + 1, w - pad.right);
      const plotTop = pad.top, plotBottom = Math.max(plotTop + 1, h - pad.bottom);
      const proj = (/** @type {number} */ yr, /** @type {number} */ bal) => growthWorldToScreen(yr, bal, b, w, h, pad);
      const yStep = niceStep(b.yMax - b.yMin, 8), nSpan = Math.max(1, Math.round(b.xMax)), xStep = niceYearStep(nSpan);
      const monoTickFont = "600 11px 'Cascadia Mono', Consolas, monospace";

      ctx.save(); ctx.lineWidth = 1; ctx.strokeStyle = pal.grid;
      /** @type {number[]} */ const yTicks = [];
      for (let gy = 0, c = 0; gy <= b.yMax + yStep * 1e-6 && c < 40; gy += yStep, c++) {
        if (gy > b.yMax + 1e-6) break;
        yTicks.push(gy);
        const p = proj(0, gy); ctx.beginPath(); ctx.moveTo(plotLeft, p.y); ctx.lineTo(plotRight, p.y); ctx.stroke();
      }
      /** @type {number[]} */ const xTicks = [];
      for (let gx = 0, c = 0; gx <= b.xMax + 1e-6 && c < 60; gx += xStep, c++) {
        xTicks.push(gx);
        const p = proj(gx, 0); ctx.beginPath(); ctx.moveTo(p.x, plotTop); ctx.lineTo(p.x, plotBottom); ctx.stroke();
      }
      ctx.strokeStyle = pal.axis; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(plotLeft, plotTop); ctx.lineTo(plotLeft, plotBottom); ctx.lineTo(plotRight, plotBottom); ctx.stroke();
      ctx.restore();

      for (let i = 0; i < yTicks.length; i++) drawHaloText(fmtBalanceTick(yTicks[i]), plotLeft - 8, proj(0, yTicks[i]).y, pal.label, w, h, "right", monoTickFont, pal.bg);
      for (let i = 0; i < xTicks.length; i++) drawHaloText(fmtTick(xTicks[i]), proj(xTicks[i], 0).x, plotBottom + 13, pal.label, w, h, "center", monoTickFont, pal.bg);
      drawHaloText("Year", (plotLeft + plotRight) / 2, h - 9, pal.inkSecondary, w, h, "center", "600 11px 'Segoe UI', Arial, sans-serif", pal.bg);
      drawHaloText("Balance", plotLeft + 4, 12, pal.inkSecondary, w, h, "left", "600 11px 'Segoe UI', Arial, sans-serif", pal.bg);

      const comp = Array.isArray(scene.compoundPoints) ? scene.compoundPoints : [];
      if (comp.length === 0) return;
      const yrOf = (/** @type {any} */ pt, /** @type {number} */ i) => (typeof pt.year === "number" ? pt.year : i);
      const accentRgb = pal.isDark ? "110, 176, 255" : "78, 154, 241";
      const wistRgb = pal.isDark ? "155, 141, 242" : "118, 103, 201";

      if (openYear !== null && openYear >= 0 && openYear < comp.length) {
        const pTop = proj(yrOf(comp[openYear], openYear), comp[openYear].y), pBot = proj(yrOf(comp[openYear], openYear), 0);
        ctx.save(); ctx.setLineDash([3, 3]); ctx.strokeStyle = `rgba(${accentRgb}, 0.58)`; ctx.lineWidth = 1.25;
        ctx.beginPath(); ctx.moveTo(pTop.x, pTop.y); ctx.lineTo(pBot.x, pBot.y); ctx.stroke(); ctx.restore();
      }

      if (comp.length >= 2) {
        ctx.save();
        const grad = ctx.createLinearGradient(0, plotTop, 0, plotBottom);
        grad.addColorStop(0, `rgba(${accentRgb}, ${pal.isDark ? 0.22 : 0.16})`); grad.addColorStop(1, `rgba(${accentRgb}, 0.01)`);
        const p0 = proj(yrOf(comp[0], 0), comp[0].y), pN = proj(yrOf(comp[comp.length - 1], comp.length - 1), comp[comp.length - 1].y);
        ctx.beginPath(); ctx.moveTo(p0.x, plotBottom); ctx.lineTo(p0.x, p0.y);
        for (let i = 1; i < comp.length; i++) { const p = proj(yrOf(comp[i], i), comp[i].y); ctx.lineTo(p.x, p.y); }
        ctx.lineTo(pN.x, plotBottom); ctx.closePath(); ctx.fillStyle = grad; ctx.fill(); ctx.restore();
      }

      const simpProgress = readSimpleCurveProgress(scene);
      const simp = simpProgress > 1e-4 && Array.isArray(scene.simplePoints) ? scene.simplePoints : [];
      /** @type {{ x: number, y: number } | null} */ let lastSimple = null;
      if (simp.length >= 2) {
        const endIdx = simpProgress * (simp.length - 1);
        const fullSegs = Math.min(simp.length - 1, Math.floor(endIdx));
        const frac = endIdx - fullSegs;
        const prevAlpha = typeof ctx.globalAlpha === "number" ? ctx.globalAlpha : 1;
        ctx.save();
        ctx.globalAlpha = prevAlpha * simpProgress;
        ctx.strokeStyle = pal.matcha; ctx.lineWidth = 2; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.setLineDash([6, 4]);
        ctx.beginPath();
        for (let i = 0; i <= fullSegs; i++) {
          const p = proj(yrOf(simp[i], i), simp[i].y);
          if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
          lastSimple = p;
        }
        if (frac > 1e-4 && fullSegs + 1 < simp.length) {
          const pA = proj(yrOf(simp[fullSegs], fullSegs), simp[fullSegs].y);
          const pB = proj(yrOf(simp[fullSegs + 1], fullSegs + 1), simp[fullSegs + 1].y);
          const tip = { x: pA.x + (pB.x - pA.x) * frac, y: pA.y + (pB.y - pA.y) * frac };
          ctx.lineTo(tip.x, tip.y);
          lastSimple = tip;
        }
        ctx.stroke(); ctx.restore();
      }

      /** @type {{ x: number, y: number } | null} */ let lastComp = null;
      if (comp.length >= 2) {
        const traceComp = () => {
          ctx.beginPath();
          for (let i = 0; i < comp.length; i++) { const p = proj(yrOf(comp[i], i), comp[i].y); if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); lastComp = p; }
          ctx.stroke();
        };
        ctx.save(); ctx.lineCap = "round"; ctx.lineJoin = "round";
        ctx.strokeStyle = `rgba(${accentRgb}, ${pal.isDark ? 0.24 : 0.16})`; ctx.lineWidth = 6; traceComp();
        ctx.strokeStyle = pal.isDark ? pal.accent : pal.accentDeep; ctx.lineWidth = 2.5; traceComp();
        ctx.restore();
      }

      if (lastComp) drawHaloText("Compound", lastComp.x - 10, lastComp.y - 14, pal.accentInk, w, h, "right", "600 11.5px 'Segoe UI', Arial, sans-serif", pal.bg);
      if (lastSimple && lastComp && simpProgress > 1e-4) {
        const sy = Math.abs(lastSimple.y - lastComp.y) < 18 ? lastSimple.y + 16 : lastSimple.y + 12;
        const prevAlpha = typeof ctx.globalAlpha === "number" ? ctx.globalAlpha : 1;
        ctx.save();
        ctx.globalAlpha = prevAlpha * simpProgress;
        drawHaloText("Simple", lastSimple.x - 10, sy, pal.matchaInk, w, h, "right", "600 11.5px 'Segoe UI', Arial, sans-serif", pal.bg);
        ctx.restore();
      }

      // Dynamic Dots: all 0..N when N <= 20; ONLY overridden, hovered, and open years when N > 20
      const showAllDots = nSpan <= 20;
      const compDotFill = pal.isDark ? pal.accent : pal.accentDeep;
      for (let i = 0; i < comp.length; i++) {
        const pt = comp[i], yr = yrOf(pt, i), isOver = Boolean(pt.isOverridden), isHov = hoveredYear === yr, isOpen = openYear === yr;
        if (!showAllDots && !isOver && !isHov && !isOpen) continue;
        const p = proj(yr, pt.y);
        ctx.save();
        if (isOpen) {
          ctx.beginPath(); ctx.arc(p.x, p.y, 10, 0, Math.PI * 2); ctx.fillStyle = `rgba(${accentRgb}, 0.24)`; ctx.fill();
          ctx.beginPath(); ctx.arc(p.x, p.y, 7.2, 0, Math.PI * 2); ctx.strokeStyle = pal.accent; ctx.lineWidth = 1.6; ctx.stroke();
          ctx.beginPath(); ctx.arc(p.x, p.y, 4.4, 0, Math.PI * 2); ctx.fillStyle = isOver ? pal.card : compDotFill; ctx.fill();
          ctx.strokeStyle = isOver ? pal.wisteria : pal.card; ctx.lineWidth = isOver ? 2.2 : 1.6; ctx.stroke();
        } else if (isHov) {
          ctx.beginPath(); ctx.arc(p.x, p.y, 8.5, 0, Math.PI * 2); ctx.fillStyle = `rgba(${accentRgb}, 0.22)`; ctx.fill();
          ctx.beginPath(); ctx.arc(p.x, p.y, 4.8, 0, Math.PI * 2); ctx.fillStyle = isOver ? pal.card : compDotFill; ctx.fill();
          ctx.strokeStyle = isOver ? pal.wisteria : pal.bg; ctx.lineWidth = isOver ? 2.2 : 1.7; ctx.stroke();
        } else if (isOver) {
          ctx.beginPath(); ctx.arc(p.x, p.y, 7.2, 0, Math.PI * 2); ctx.fillStyle = `rgba(${wistRgb}, 0.22)`; ctx.fill();
          ctx.beginPath(); ctx.arc(p.x, p.y, 4.6, 0, Math.PI * 2); ctx.fillStyle = pal.card; ctx.fill();
          ctx.strokeStyle = pal.wisteria; ctx.lineWidth = 2.2; ctx.stroke();
        } else {
          ctx.beginPath(); ctx.arc(p.x, p.y, 3.6, 0, Math.PI * 2); ctx.fillStyle = compDotFill; ctx.fill();
          ctx.strokeStyle = pal.bg; ctx.lineWidth = 1.5; ctx.stroke();
        }
        ctx.restore();
      }
    }

    function drawScene() {
      if (!ctx || !syncSize()) return;
      const pal = readThemePalette();
      const w = sizeCache.cssW, h = sizeCache.cssH, dpr = sizeCache.dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = pal.bg; ctx.fillRect(0, 0, w, h);
      const scene = currentScene;
      if (!scene) return;
      if (scene.mode === "growthGraph") { drawGrowthScene(scene, w, h, pal); return; }
      if (scene.dim !== undefined && scene.dim !== 2) return;

      const b = scene.bounds || computeBounds(scene, w, h);
      const step = niceStep(Math.max(b.xMax - b.xMin, b.yMax - b.yMin), 8);
      const xStart = Math.ceil(b.xMin / step) * step, yStart = Math.ceil(b.yMin / step) * step;
      const accentRgb = pal.isDark ? "110, 176, 255" : "78, 154, 241";
      const matchaRgb = pal.isDark ? "106, 194, 142" : "86, 158, 116";

      ctx.save(); ctx.lineWidth = 1; ctx.strokeStyle = pal.grid;
      for (let gx = xStart, c = 0; gx <= b.xMax + 1e-9 && c < 60; gx += step, c++) { const [sx] = toScreen(gx, 0, b, w, h); ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, h); ctx.stroke(); }
      for (let gy = yStart, c = 0; gy <= b.yMax + 1e-9 && c < 60; gy += step, c++) { const [, sy] = toScreen(0, gy, b, w, h); ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(w, sy); ctx.stroke(); }
      ctx.fillStyle = pal.dot;
      for (let gx = xStart - step / 2, cx = 0; gx <= b.xMax + 1e-9 && cx < 40; gx += step, cx++) {
        const [sx] = toScreen(gx, 0, b, w, h);
        for (let gy = yStart - step / 2, cy = 0; gy <= b.yMax + 1e-9 && cy < 40; gy += step, cy++) { const [, sy] = toScreen(0, gy, b, w, h); ctx.fillRect(sx - 0.75, sy - 0.75, 1.5, 1.5); }
      }
      const [ox, oy] = toScreen(0, 0, b, w, h);
      ctx.strokeStyle = pal.axis; ctx.lineWidth = 1.4;
      if (ox >= 0 && ox <= w) { ctx.beginPath(); ctx.moveTo(ox, 0); ctx.lineTo(ox, h); ctx.stroke(); }
      if (oy >= 0 && oy <= h) { ctx.beginPath(); ctx.moveTo(0, oy); ctx.lineTo(w, oy); ctx.stroke(); }
      if (ox >= 0 && ox <= w && oy >= 0 && oy <= h) { ctx.beginPath(); ctx.moveTo(ox, oy - 3.5); ctx.lineTo(ox + 3.5, oy); ctx.lineTo(ox, oy + 3.5); ctx.lineTo(ox - 3.5, oy); ctx.closePath(); ctx.fillStyle = pal.bg; ctx.fill(); ctx.strokeStyle = pal.label; ctx.lineWidth = 1.4; ctx.stroke(); }
      ctx.restore();

      const ucProgress = readUnitCircleProgress(scene);
      if (ucProgress > 1e-4) {
        const rx = Math.abs(toScreen(ucProgress, 0, b, w, h)[0] - ox), ry = Math.abs(oy - toScreen(0, ucProgress, b, w, h)[1]);
        const fillRgb = pal.isDark ? "110, 176, 255" : "231, 242, 254";
        const fillAlpha = (pal.isDark ? 0.10 : 0.22) * ucProgress;
        const strokeAlpha = (pal.isDark ? 0.55 : 0.52) * ucProgress;
        ctx.save(); ctx.beginPath(); ctx.ellipse(ox, oy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${fillRgb}, ${fillAlpha})`; ctx.fill();
        ctx.setLineDash([5, 4]); ctx.lineWidth = 1.4; ctx.strokeStyle = `rgba(${accentRgb}, ${strokeAlpha})`; ctx.stroke(); ctx.restore();
      }
      const axisY = Math.max(16, Math.min(h - 16, oy + 12));
      for (let gx = xStart, c = 0; gx <= b.xMax + 1e-9 && c < 60; gx += step, c++) {
        if (Math.abs(gx) < 1e-9) continue;
        const [sx] = toScreen(gx, 0, b, w, h);
        if (sx > 18 && sx < w - 18) drawHaloText(fmtTick(gx), sx, axisY, pal.label, w, h, "center", undefined, pal.bg);
      }
      const axisX = Math.max(18, Math.min(w - 18, ox - 14));
      for (let gy = yStart, c = 0; gy <= b.yMax + 1e-9 && c < 60; gy += step, c++) {
        if (Math.abs(gy) < 1e-9) continue;
        const [, sy] = toScreen(0, gy, b, w, h);
        if (sy > 16 && sy < h - 16) drawHaloText(fmtTick(gy), axisX, sy, pal.label, w, h, "right", undefined, pal.bg);
      }
      const paraProgress = readParallelogramProgress(scene);
      if (scene.parallelogram && paraProgress > 1e-4) {
        const { u, v } = scene.parallelogram, p0 = toScreen(0, 0, b, w, h), pu = toScreen(u[0], u[1], b, w, h), pv = toScreen(v[0], v[1], b, w, h), puv = toScreen(u[0] + v[0], u[1] + v[1], b, w, h);
        ctx.save(); ctx.fillStyle = `rgba(${accentRgb}, ${(pal.isDark ? 0.14 : 0.09) * paraProgress})`;
        ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(pu[0], pu[1]); ctx.lineTo(puv[0], puv[1]); ctx.lineTo(pv[0], pv[1]); ctx.closePath(); ctx.fill();
        ctx.setLineDash([4, 4]); ctx.strokeStyle = `rgba(${accentRgb}, ${0.65 * paraProgress})`; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(pu[0], pu[1]); ctx.lineTo(puv[0], puv[1]); ctx.lineTo(pv[0], pv[1]); ctx.stroke(); ctx.restore();
      }
      const htProgress = readHeadToTailProgress(scene);
      if (Array.isArray(scene.headToTail) && htProgress > 1e-4) {
        for (const seg of scene.headToTail) {
          const segAlpha = (typeof seg.alpha === "number" ? Math.max(0, Math.min(1, seg.alpha)) : 1) * htProgress;
          if (segAlpha <= 1e-4) continue;
          const [sx0, sy0] = toScreen(seg.from[0], seg.from[1], b, w, h), [sx1, sy1] = toScreen(seg.to[0], seg.to[1], b, w, h);
          ctx.save();
          if (segAlpha < 1) {
            const prevAlpha = typeof ctx.globalAlpha === "number" ? ctx.globalAlpha : 1;
            ctx.globalAlpha = prevAlpha * segAlpha;
          }
          drawArrow(sx0, sy0, sx1, sy1, seg.color || pal.matcha, true, 2, pal);
          ctx.restore();
        }
      }
      const arcProgress = readAngleArcProgress(scene);
      const arcGeo = arcProgress > 1e-4 ? resolveAngleArcGeometry(scene) : null;
      if (arcGeo) {
        const [ux, uy] = arcGeo.u, [vx, vy] = arcGeo.v;
        const [sux, suy] = toScreen(ux, uy, b, w, h), [svx, svy] = toScreen(vx, vy, b, w, h);
        const sLenU = Math.hypot(sux - ox, suy - oy), sLenV = Math.hypot(svx - ox, svy - oy);
        if (sLenU >= 6 && sLenV >= 6) {
          const isOrth = (arcGeo.lockVectors || !morphFrom) ? arcGeo.isOrthogonal : Math.abs(arcGeo.cosT) < 1e-6;
          ctx.save();
          if (arcProgress < 1) {
            const prevAlpha = typeof ctx.globalAlpha === "number" ? ctx.globalAlpha : 1;
            ctx.globalAlpha = prevAlpha * arcProgress;
          }
          if (isOrth) {
            const dux = (sux - ox) / sLenU, duy = (suy - oy) / sLenU, dvx = (svx - ox) / sLenV, dvy = (svy - oy) / sLenV;
            const sz = Math.max(5, Math.min(14, Math.min(sLenU, sLenV) * 0.32)) * arcProgress;
            const pUx = ox + dux * sz, pUy = oy + duy * sz, pCx = ox + (dux + dvx) * sz, pCy = oy + (duy + dvy) * sz, pVx = ox + dvx * sz, pVy = oy + dvy * sz;
            ctx.fillStyle = `rgba(${matchaRgb}, 0.20)`; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(pUx, pUy); ctx.lineTo(pCx, pCy); ctx.lineTo(pVx, pVy); ctx.closePath(); ctx.fill();
            ctx.strokeStyle = pal.matcha; ctx.lineWidth = 1.75; ctx.lineJoin = "miter"; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(pUx, pUy); ctx.lineTo(pCx, pCy); ctx.lineTo(pVx, pVy); ctx.stroke();
          } else {
            const aU = Math.atan2(suy - oy, sux - ox), aV = Math.atan2(svy - oy, svx - ox);
            let diff = aV - aU; while (diff <= -Math.PI) diff += Math.PI * 2; while (diff > Math.PI) diff -= Math.PI * 2;
            if (Math.abs(Math.abs(diff) - Math.PI) < 1e-6 && Math.abs(aU) < 1e-6) diff = -Math.PI;
            const rad = Math.max(8, Math.min(22, Math.min(sLenU, sLenV) * 0.36)) * arcProgress;
            ctx.fillStyle = `rgba(${accentRgb}, 0.16)`; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.arc(ox, oy, rad, aU, aU + diff, diff < 0); ctx.closePath(); ctx.fill();
            ctx.strokeStyle = pal.isDark ? pal.accent : pal.accentDeep; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(ox, oy, rad, aU, aU + diff, diff < 0); ctx.stroke();
          }
          ctx.restore();
        }
      }
      if (Array.isArray(scene.vectors)) {
        /** @type {[number, number][]} */ const placed = [];
        for (const vec of scene.vectors) {
          const vecAlpha = typeof vec.alpha === "number" ? Math.max(0, Math.min(1, vec.alpha)) : 1;
          if (vecAlpha <= 1e-4) continue;
          const [sx0, sy0] = toScreen(vec.x0 || 0, vec.y0 || 0, b, w, h), [sx1, sy1] = toScreen(vec.x || 0, vec.y || 0, b, w, h);
          ctx.save();
          if (vecAlpha < 1) {
            const prevAlpha = typeof ctx.globalAlpha === "number" ? ctx.globalAlpha : 1;
            ctx.globalAlpha = prevAlpha * vecAlpha;
          }
          drawArrow(sx0, sy0, sx1, sy1, vec.color || pal.accentDeep, Boolean(vec.dashed), 2.5, pal);
          if (vec.label) {
            const dx = sx1 - sx0, dy = sy1 - sy0, len = Math.hypot(dx, dy);
            let lx = Math.max(18, Math.min(w - 18, len < 1e-6 ? sx0 + 14 : sx1 + (-dy / len) * 12 + (dx / len) * 8));
            let ly = Math.max(16, Math.min(h - 16, len < 1e-6 ? sy0 - 12 : sy1 + (dx / len) * 12 + (dy / len) * 8));
            for (let k = 0; k < 4 && placed.some(([px, py]) => Math.hypot(lx - px, ly - py) < 17); k++) ly = ly + 16 <= h - 16 ? ly + 16 : Math.max(16, ly - 32);
            placed.push([lx, ly]);
            drawHaloText(vec.label, lx, ly, vec.labelColor || vec.color || pal.accentInk, w, h, "center", undefined, pal.bg);
          }
          ctx.restore();
        }
      }
    }

    function scheduleRedraw() {
      if (redrawRafId || typeof requestAnimationFrame !== "function") return;
      redrawRafId = requestAnimationFrame(() => { redrawRafId = 0; drawScene(); });
    }

    function cancelMorph(snapToTarget = true) {
      if (activeRafId && typeof cancelAnimationFrame === "function") cancelAnimationFrame(activeRafId);
      activeRafId = 0; morphFrom = null;
      if (snapToTarget && targetScene) currentScene = targetScene;
      scheduleRedraw();
    }

    function setScene(nextScene, options) {
      targetScene = nextScene;
      const animate = !options || options.animate !== false;
      const isGrowthNext = nextScene && nextScene.mode === "growthGraph", isGrowthCur = currentScene && currentScene.mode === "growthGraph";
      if (!animate || !currentScene || !syncSize() || isReducedMotion() || isGrowthNext !== isGrowthCur ||
          (!isGrowthNext && ((nextScene.dim !== undefined && nextScene.dim !== 2) || (currentScene.dim !== undefined && currentScene.dim !== 2)))) {
        cancelMorph(true); return;
      }
      if (activeRafId && typeof cancelAnimationFrame === "function") cancelAnimationFrame(activeRafId);
      morphStart = performance.now();

      if (isGrowthNext) {
        const fromB = currentScene.bounds || computeGrowthBounds(currentScene), toB = nextScene.bounds || computeGrowthBounds(nextScene);
        const fromSimpleP = readSimpleCurveProgress(currentScene);
        const toSimpleP = readSimpleCurveProgress(nextScene);
        morphFrom = {
          bounds: fromB,
          compoundPoints: (currentScene.compoundPoints || []).map((/** @type {any} */ p) => ({ ...p })),
          simplePoints: (currentScene.simplePoints || []).map((/** @type {any} */ p) => ({ ...p })),
          simpleCurveProgress: fromSimpleP
        };
        const stepGrowth = (/** @type {number} */ now) => {
          const t = Math.min(1, (now - morphStart) / MORPH_MS);
          if (t >= 1) {
            activeRafId = 0; morphFrom = null; currentScene = targetScene; drawScene(); return;
          }
          const e = 1 - Math.pow(1 - t, 3), lerp = (a, b) => a + (b - a) * e;
          const nC = nextScene.compoundPoints || [];
          const nextSimpleRaw = Array.isArray(nextScene.simplePoints) && nextScene.simplePoints.length >= 2 ? nextScene.simplePoints : [];
          const fCL = Math.max(1, morphFrom.compoundPoints.length - 1), tCL = Math.max(1, nC.length - 1);
          const lerpedSimpleP = lerp(morphFrom.simpleCurveProgress, toSimpleP);
          /** @type {any[]} */
          let lerpedSimple = [];
          if (lerpedSimpleP > 1e-4) {
            const targetSimple = nextSimpleRaw.length >= 2 ? nextSimpleRaw : morphFrom.simplePoints;
            if (morphFrom.simpleCurveProgress <= 1e-4 || morphFrom.simplePoints.length < 2) {
              lerpedSimple = targetSimple.map((/** @type {any} */ tp) => ({ ...tp }));
            } else {
              const fSL = Math.max(1, morphFrom.simplePoints.length - 1), tSL = Math.max(1, targetSimple.length - 1);
              lerpedSimple = targetSimple.map((/** @type {any} */ tp, /** @type {number} */ i) => ({
                ...tp,
                y: lerp(sampleSeriesY(morphFrom.simplePoints, (i / tSL) * fSL), tp.y)
              }));
            }
          }
          currentScene = {
            ...nextScene,
            bounds: { xMin: 0, xMax: toB.xMax, yMin: 0, yMax: lerp(morphFrom.bounds.yMax, toB.yMax) },
            showSimple: lerpedSimpleP > 1e-4,
            simpleCurveProgress: lerpedSimpleP,
            compoundPoints: nC.map((/** @type {any} */ tp, /** @type {number} */ i) => ({ ...tp, y: lerp(sampleSeriesY(morphFrom.compoundPoints, (i / tCL) * fCL), tp.y) })),
            simplePoints: lerpedSimple
          };
          drawScene();
          activeRafId = requestAnimationFrame(stepGrowth);
        };
        activeRafId = requestAnimationFrame(stepGrowth);
        return;
      }

      const fromUC = readUnitCircleProgress(currentScene);
      const toUC = readUnitCircleProgress(nextScene);
      const fromParaP = readParallelogramProgress(currentScene);
      const toParaP = readParallelogramProgress(nextScene);
      const fromHTP = readHeadToTailProgress(currentScene);
      const toHTP = readHeadToTailProgress(nextScene);
      const fromAngleGeo = resolveAngleArcGeometry(currentScene);
      const fromAngleP = readAngleArcProgress(currentScene);
      const toAngleP = readAngleArcProgress(nextScene);
      morphFrom = {
        bounds: currentScene.bounds || computeBounds(currentScene, sizeCache.cssW, sizeCache.cssH),
        vectors: (currentScene.vectors || []).map((/** @type {any} */ v) => ({ ...v })),
        unitCircleProgress: fromUC,
        parallelogramProgress: fromParaP,
        parallelogram: currentScene.parallelogram
          ? { u: [currentScene.parallelogram.u[0], currentScene.parallelogram.u[1]], v: [currentScene.parallelogram.v[0], currentScene.parallelogram.v[1]] }
          : null,
        headToTailProgress: fromHTP,
        headToTail: Array.isArray(currentScene.headToTail)
          ? currentScene.headToTail.map((/** @type {any} */ seg) => ({
            from: [seg.from[0], seg.from[1]],
            to: [seg.to[0], seg.to[1]],
            color: seg.color,
            alpha: typeof seg.alpha === "number" ? seg.alpha : 1
          }))
          : [],
        angleArcProgress: fromAngleP,
        angleArc: fromAngleGeo
          ? {
            uId: fromAngleGeo.uId,
            vId: fromAngleGeo.vId,
            u: [fromAngleGeo.u[0], fromAngleGeo.u[1]],
            v: [fromAngleGeo.v[0], fromAngleGeo.v[1]],
            isOrthogonal: fromAngleGeo.isOrthogonal,
            lockVectors: true
          }
          : null
      };
      const toB = nextScene.bounds || computeBounds(nextScene, sizeCache.cssW, sizeCache.cssH);
      const fromMap = new Map(morphFrom.vectors.map((/** @type {any} */ v) => [v.id, v]));
      const nextVecs = Array.isArray(nextScene.vectors) ? nextScene.vectors : [];
      const nextVecIds = new Set(nextVecs.map((/** @type {any} */ v) => v.id));
      const departingVecs = morphFrom.vectors.filter((/** @type {any} */ fv) => !nextVecIds.has(fv.id));
      const stepFrame = (/** @type {number} */ now) => {
        const t = Math.min(1, (now - morphStart) / MORPH_MS);
        if (t >= 1) {
          activeRafId = 0; morphFrom = null; currentScene = targetScene; drawScene(); return;
        }
        const e = 1 - Math.pow(1 - t, 3), lerp = (a, b) => a + (b - a) * e;
        const lerpedUC = lerp(morphFrom.unitCircleProgress, toUC);
        const lerpedParaP = lerp(morphFrom.parallelogramProgress, toParaP);
        let lerpedPara = null;
        if (nextScene.parallelogram && toParaP > 1e-4) {
          const fp = morphFrom.parallelogram || { u: [0, 0], v: [0, 0] };
          const tp = nextScene.parallelogram;
          lerpedPara = {
            u: [lerp(fp.u[0], tp.u[0]), lerp(fp.u[1], tp.u[1])],
            v: [lerp(fp.v[0], tp.v[0]), lerp(fp.v[1], tp.v[1])]
          };
        } else if (morphFrom.parallelogram && lerpedParaP > 1e-4) {
          const fp = morphFrom.parallelogram;
          lerpedPara = {
            u: [lerp(fp.u[0], 0), lerp(fp.u[1], 0)],
            v: [lerp(fp.v[0], 0), lerp(fp.v[1], 0)]
          };
        }
        const lerpedHTP = lerp(morphFrom.headToTailProgress, toHTP);
        const nextHT = Array.isArray(nextScene.headToTail) && toHTP > 1e-4 ? nextScene.headToTail : [];
        /** @type {any[]} */
        let lerpedHeadToTail = [];
        if (nextHT.length > 0) {
          lerpedHeadToTail = nextHT.map((/** @type {any} */ seg, /** @type {number} */ idx) => {
            const fs = morphFrom.headToTail[idx] || { from: [0, 0], to: [0, 0], alpha: 0 };
            const startAlpha = morphFrom.headToTail[idx]
              ? (typeof fs.alpha === "number" ? fs.alpha : 1)
              : (morphFrom.headToTailProgress <= 1e-4 ? 1 : 0);
            return {
              ...seg,
              from: [lerp(fs.from[0], seg.from[0]), lerp(fs.from[1], seg.from[1])],
              to: [lerp(fs.to[0], seg.to[0]), lerp(fs.to[1], seg.to[1])],
              alpha: lerp(startAlpha, 1)
            };
          });
          for (let idx = nextHT.length; idx < morphFrom.headToTail.length; idx++) {
            const fs = morphFrom.headToTail[idx];
            const segAlpha = lerp(typeof fs.alpha === "number" ? fs.alpha : 1, 0);
            if (segAlpha > 1e-4) {
              lerpedHeadToTail.push({
                ...fs,
                from: [lerp(fs.from[0], 0), lerp(fs.from[1], 0)],
                to: [lerp(fs.to[0], 0), lerp(fs.to[1], 0)],
                alpha: segAlpha
              });
            }
          }
        } else if (morphFrom.headToTail.length > 0 && lerpedHTP > 1e-4) {
          lerpedHeadToTail = morphFrom.headToTail.map((/** @type {any} */ fs) => ({
            ...fs,
            from: [lerp(fs.from[0], 0), lerp(fs.from[1], 0)],
            to: [lerp(fs.to[0], 0), lerp(fs.to[1], 0)],
            alpha: typeof fs.alpha === "number" ? fs.alpha : 1
          }));
        }
        const lerpedAngleP = lerp(morphFrom.angleArcProgress, toAngleP);
        let lerpedAngleArc = null;
        if (toAngleP > 1e-4 && nextScene.angleArc) {
          lerpedAngleArc = nextScene.angleArc;
        } else if (morphFrom.angleArc && lerpedAngleP > 1e-4) {
          lerpedAngleArc = morphFrom.angleArc;
        }
        const lerpedVectors = nextVecs.map((/** @type {any} */ tv) => {
          const fv = fromMap.get(tv.id);
          if (!fv) {
            return { ...tv, x0: lerp(0, tv.x0 || 0), y0: lerp(0, tv.y0 || 0), x: lerp(0, tv.x || 0), y: lerp(0, tv.y || 0), alpha: lerp(0, 1) };
          }
          const startAlpha = typeof fv.alpha === "number" ? fv.alpha : 1;
          return { ...tv, x0: lerp(fv.x0 || 0, tv.x0 || 0), y0: lerp(fv.y0 || 0, tv.y0 || 0), x: lerp(fv.x || 0, tv.x || 0), y: lerp(fv.y || 0, tv.y || 0), alpha: lerp(startAlpha, 1) };
        });
        for (let i = 0; i < departingVecs.length; i++) {
          const fv = departingVecs[i];
          const depAlpha = lerp(typeof fv.alpha === "number" ? fv.alpha : 1, 0);
          if (depAlpha > 1e-4) {
            lerpedVectors.push({
              ...fv,
              x0: lerp(fv.x0 || 0, 0),
              y0: lerp(fv.y0 || 0, 0),
              x: lerp(fv.x || 0, 0),
              y: lerp(fv.y || 0, 0),
              alpha: depAlpha,
              _departing: true
            });
          }
        }
        currentScene = {
          ...nextScene,
          bounds: { xMin: lerp(morphFrom.bounds.xMin, toB.xMin), xMax: lerp(morphFrom.bounds.xMax, toB.xMax), yMin: lerp(morphFrom.bounds.yMin, toB.yMin), yMax: lerp(morphFrom.bounds.yMax, toB.yMax) },
          unitCircle: lerpedUC > 1e-4,
          unitCircleProgress: lerpedUC,
          parallelogram: lerpedPara,
          parallelogramProgress: lerpedParaP,
          headToTail: lerpedHeadToTail,
          headToTailProgress: lerpedHTP,
          angleArc: lerpedAngleArc,
          angleArcProgress: lerpedAngleP,
          vectors: lerpedVectors
        };
        drawScene();
        activeRafId = requestAnimationFrame(stepFrame);
      };
      activeRafId = requestAnimationFrame(stepFrame);
    }

    function screenToWorld(clientX, clientY, snapStep = 0.5) {
      const rect = canvasEl.getBoundingClientRect();
      const w = Math.max(1, sizeCache.cssW || rect.width), h = Math.max(1, sizeCache.cssH || rect.height);
      const b = (currentScene && currentScene.bounds) || computeBounds(currentScene, w, h);
      let wx = b.xMin + ((clientX - rect.left) / w) * (b.xMax - b.xMin), wy = b.yMax - ((clientY - rect.top) / h) * (b.yMax - b.yMin);
      if (snapStep > 0) { wx = Math.round(wx / snapStep) * snapStep; wy = Math.round(wy / snapStep) * snapStep; }
      return [wx, wy];
    }

    function setHoveredYear(year) {
      const next = typeof year === "number" && Number.isInteger(year) ? year : null;
      if (hoveredYear !== next) { hoveredYear = next; scheduleRedraw(); }
    }

    function setActiveYear(year) {
      const next = typeof year === "number" && Number.isInteger(year) ? year : null;
      if (openYear !== next) { openYear = next; scheduleRedraw(); }
    }

    function hitTestPointerEvent(e) {
      const scene = targetScene || currentScene;
      if (!scene || scene.mode !== "growthGraph" || !Array.isArray(scene.compoundPoints)) return null;
      const rect = canvasEl.getBoundingClientRect();
      return hitTestGrowthPoints(scene.compoundPoints, e.clientX - rect.left, e.clientY - rect.top, worldToScreen, HIT_RADIUS_PX);
    }

    if (canvasEl && typeof canvasEl.addEventListener === "function") {
      canvasEl.addEventListener("pointermove", (/** @type {PointerEvent} */ e) => {
        const scene = targetScene || currentScene;
        if (!scene || scene.mode !== "growthGraph") { canvasEl.classList.remove("lass-clickable"); return; }
        const hit = hitTestPointerEvent(e);
        canvasEl.classList.toggle("lass-clickable", hit !== null);
        const nextHover = hit ? hit.year : null;
        if (nextHover !== hoveredYear) {
          hoveredYear = nextHover; scheduleRedraw();
          if (typeof opts.onHoverYear === "function") opts.onHoverYear(hoveredYear);
        }
      });
      canvasEl.addEventListener("pointerleave", () => {
        canvasEl.classList.remove("lass-clickable");
        if (hoveredYear !== null) { hoveredYear = null; scheduleRedraw(); if (typeof opts.onHoverYear === "function") opts.onHoverYear(null); }
      });
      canvasEl.addEventListener("click", (/** @type {MouseEvent} */ e) => {
        const scene = targetScene || currentScene;
        if (!scene || scene.mode !== "growthGraph") return;
        const hit = hitTestPointerEvent(e);
        if (hit) { if (typeof opts.onPointClick === "function") opts.onPointClick(hit); }
        else if (typeof opts.onEmptyClick === "function") opts.onEmptyClick();
      });
    }

    if (typeof ResizeObserver !== "undefined" && frameEl) {
      new ResizeObserver(() => {
        scheduleRedraw();
        if (typeof opts.onResize === "function" && frameEl.clientWidth > 0 && frameEl.clientHeight > 0) {
          opts.onResize({ cssW: frameEl.clientWidth, cssH: frameEl.clientHeight });
        }
      }).observe(frameEl);
    }

    if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
      window.addEventListener("lass-theme-change", () => { drawScene(); });
    }

    return Object.freeze({ setScene, cancelMorph, screenToWorld, worldToScreen, setActiveYear, setHoveredYear, onTabActivate: () => { cancelMorph(true); scheduleRedraw(); } });
  }

  const api = Object.freeze({ HIT_RADIUS_PX, GROWTH_PAD, readThemePalette, niceStep, niceYearStep, fmtBalanceTick, computeGrowthBounds, growthWorldToScreen, hitTestGrowthPoints, computeBounds, createViewport });
  if (isNode) module.exports = api;
  else { root.LASS = root.LASS || {}; root.LASS.canvas2d = api; }
})(typeof globalThis !== "undefined" ? globalThis : window);
