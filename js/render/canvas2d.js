// @ts-check
/**
 * LASS Studio — HiDPI 2D Canvas Engine (js/render/canvas2d.js)
 * Parent ResizeObserver, aspect-locked/auto-fit bounds, niceStep ticks, 350ms lerp morphing.
 */
(function (root) {
  "use strict";
  const isNode = typeof module !== "undefined" && module.exports;
  const MORPH_MS = 350;

  /** Compute nice tick step s = m * 10^k (m in {1, 2, 5}) targeting ~8 ticks over span. @param {number} span @param {number} [targetTicks=8] @returns {number} */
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

  /** @param {number} v @returns {string} */
  function fmtTick(v) {
    return Math.abs(v) < 1e-10 ? "0" : String(Math.round(v * 1e6) / 1e6);
  }

  /** Compute world bounds { xMin, xMax, yMin, yMax } honoring aspectLock (1:1 vs 15%-padded). @param {any} scene @param {number} cssW @param {number} cssH */
  function computeBounds(scene, cssW, cssH) {
    const aspect = Math.max(1, cssW) / Math.max(1, cssH);
    const lock = !scene || scene.aspectLock !== false;
    const pts = [[0, 0]];
    if (scene && Array.isArray(scene.vectors)) {
      for (const v of scene.vectors) pts.push([v.x0 || 0, v.y0 || 0], [v.x || 0, v.y || 0]);
    }
    if (scene && scene.parallelogram) {
      const p = scene.parallelogram;
      pts.push(p.u, p.v, [p.u[0] + p.v[0], p.u[1] + p.v[1]]);
    }
    if (scene && Array.isArray(scene.headToTail)) {
      for (const seg of scene.headToTail) pts.push(seg.from, seg.to);
    }
    if (scene && scene.unitCircle) pts.push([-1.2, -1.2], [1.2, 1.2]);
    if (scene && Array.isArray(scene.points)) {
      for (const pt of scene.points) pts.push([pt.x, pt.y]);
    }
    if (lock) {
      let maxAbs = 3.2;
      for (const [x, y] of pts) {
        if (Number.isFinite(x)) maxAbs = Math.max(maxAbs, Math.abs(x));
        if (Number.isFinite(y)) maxAbs = Math.max(maxAbs, Math.abs(y));
      }
      const half = Math.max(4, maxAbs * 1.22);
      const xHalf = aspect >= 1 ? half * aspect : half;
      const yHalf = aspect >= 1 ? half : half / aspect;
      return { xMin: -xHalf, xMax: xHalf, yMin: -yHalf, yMax: yHalf };
    }
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [x, y] of pts) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    const xSpan = Math.max(4, (maxX - minX) * 1.3), ySpan = Math.max(4, (maxY - minY) * 1.3);
    return { xMin: cx - xSpan / 2, xMax: cx + xSpan / 2, yMin: cy - ySpan / 2, yMax: cy + ySpan / 2 };
  }

  /** @param {any} frameEl @param {any} canvasEl */
  function createViewport(frameEl, canvasEl) {
    const ctx = canvasEl.getContext("2d");
    const sizeCache = { cssW: 0, cssH: 0, dpr: 0 };
    let activeRafId = 0, redrawRafId = 0, morphStart = 0;
    /** @type {any} */
    let currentScene = null, targetScene = null, morphFrom = null;

    const isReducedMotion = () =>
      typeof window !== "undefined" && Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

    function syncSize() {
      const cssW = frameEl.clientWidth, cssH = frameEl.clientHeight;
      if (cssW <= 0 || cssH <= 0) return false;
      const dpr = (typeof window !== "undefined" && window.devicePixelRatio) ? window.devicePixelRatio : 1;
      if (cssW !== sizeCache.cssW || cssH !== sizeCache.cssH || dpr !== sizeCache.dpr) {
        sizeCache.cssW = cssW; sizeCache.cssH = cssH; sizeCache.dpr = dpr;
        canvasEl.width = Math.round(cssW * dpr);
        canvasEl.height = Math.round(cssH * dpr);
      }
      return true;
    }

    const toScreen = (wx, wy, b, w, h) => [
      ((wx - b.xMin) / (b.xMax - b.xMin)) * w,
      ((b.yMax - wy) / (b.yMax - b.yMin)) * h
    ];

    function drawArrow(x0, y0, x1, y1, color, dashed, lw) {
      const len = Math.hypot(x1 - x0, y1 - y0);
      ctx.save();
      ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = lw; ctx.lineCap = "round";
      if (dashed) ctx.setLineDash([5, 5]);
      if (len < 1e-6) {
        ctx.beginPath(); ctx.arc(x0, y0, 4.5, 0, Math.PI * 2); ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = "#FCF9F2"; ctx.stroke();
        ctx.restore(); return;
      }
      const head = Math.min(10, Math.max(6, len * 0.25)), ang = Math.atan2(y1 - y0, x1 - x0);
      ctx.beginPath(); ctx.moveTo(x0, y0);
      ctx.lineTo(x1 - Math.cos(ang) * head * 0.72, y1 - Math.sin(ang) * head * 0.72);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(x1, y1);
      ctx.lineTo(x1 - head * Math.cos(ang - 0.42), y1 - head * Math.sin(ang - 0.42));
      ctx.lineTo(x1 - head * Math.cos(ang + 0.42), y1 - head * Math.sin(ang + 0.42));
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }

    function drawHaloText(text, x, y, color, w, h, align) {
      ctx.save();
      ctx.font = "600 12px 'Segoe UI', Arial, sans-serif";
      ctx.textAlign = align || "center"; ctx.textBaseline = "middle";
      const cx = Math.max(16, Math.min(w - 16, x)), cy = Math.max(16, Math.min(h - 16, y));
      ctx.lineJoin = "round"; ctx.lineWidth = 4; ctx.strokeStyle = "#FCF9F2";
      ctx.strokeText(text, cx, cy);
      ctx.fillStyle = color; ctx.fillText(text, cx, cy);
      ctx.restore();
    }

    function drawScene() {
      if (!ctx || !syncSize()) return;
      const w = sizeCache.cssW, h = sizeCache.cssH, dpr = sizeCache.dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#FCF9F2"; ctx.fillRect(0, 0, w, h);
      const scene = currentScene;
      if (!scene || (scene.dim !== undefined && scene.dim !== 2)) return;

      const b = scene.bounds || computeBounds(scene, w, h);
      const step = niceStep(Math.max(b.xMax - b.xMin, b.yMax - b.yMin), 8);
      const xStart = Math.ceil(b.xMin / step) * step, yStart = Math.ceil(b.yMin / step) * step;

      ctx.save();
      ctx.lineWidth = 1; ctx.strokeStyle = "#EDE6D8";
      for (let gx = xStart, c = 0; gx <= b.xMax + 1e-9 && c < 60; gx += step, c++) {
        const [sx] = toScreen(gx, 0, b, w, h);
        ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, h); ctx.stroke();
      }
      for (let gy = yStart, c = 0; gy <= b.yMax + 1e-9 && c < 60; gy += step, c++) {
        const [, sy] = toScreen(0, gy, b, w, h);
        ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(w, sy); ctx.stroke();
      }
      const [ox, oy] = toScreen(0, 0, b, w, h);
      ctx.strokeStyle = "#BFB39E"; ctx.lineWidth = 1.4;
      if (ox >= 0 && ox <= w) { ctx.beginPath(); ctx.moveTo(ox, 0); ctx.lineTo(ox, h); ctx.stroke(); }
      if (oy >= 0 && oy <= h) { ctx.beginPath(); ctx.moveTo(0, oy); ctx.lineTo(w, oy); ctx.stroke(); }
      ctx.restore();

      const axisY = Math.max(16, Math.min(h - 16, oy + 12));
      for (let gx = xStart, c = 0; gx <= b.xMax + 1e-9 && c < 60; gx += step, c++) {
        if (Math.abs(gx) < 1e-9) continue;
        const [sx] = toScreen(gx, 0, b, w, h);
        if (sx > 18 && sx < w - 18) drawHaloText(fmtTick(gx), sx, axisY, "#756A63", w, h, "center");
      }
      const axisX = Math.max(18, Math.min(w - 18, ox - 14));
      for (let gy = yStart, c = 0; gy <= b.yMax + 1e-9 && c < 60; gy += step, c++) {
        if (Math.abs(gy) < 1e-9) continue;
        const [, sy] = toScreen(0, gy, b, w, h);
        if (sy > 16 && sy < h - 16) drawHaloText(fmtTick(gy), axisX, sy, "#756A63", w, h, "right");
      }

      if (scene.parallelogram) {
        const { u, v } = scene.parallelogram;
        const p0 = toScreen(0, 0, b, w, h), pu = toScreen(u[0], u[1], b, w, h);
        const pv = toScreen(v[0], v[1], b, w, h), puv = toScreen(u[0] + v[0], u[1] + v[1], b, w, h);
        ctx.save();
        ctx.fillStyle = "rgba(78, 154, 241, 0.09)";
        ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(pu[0], pu[1]);
        ctx.lineTo(puv[0], puv[1]); ctx.lineTo(pv[0], pv[1]); ctx.closePath(); ctx.fill();
        ctx.setLineDash([4, 4]); ctx.strokeStyle = "rgba(78, 154, 241, 0.65)"; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(pu[0], pu[1]); ctx.lineTo(puv[0], puv[1]); ctx.lineTo(pv[0], pv[1]); ctx.stroke();
        ctx.restore();
      }

      if (Array.isArray(scene.headToTail)) {
        for (const seg of scene.headToTail) {
          const [sx0, sy0] = toScreen(seg.from[0], seg.from[1], b, w, h);
          const [sx1, sy1] = toScreen(seg.to[0], seg.to[1], b, w, h);
          drawArrow(sx0, sy0, sx1, sy1, seg.color || "#569E74", true, 2);
        }
      }

      if (Array.isArray(scene.vectors)) {
        /** @type {[number, number][]} */
        const placed = [];
        for (const vec of scene.vectors) {
          const [sx0, sy0] = toScreen(vec.x0 || 0, vec.y0 || 0, b, w, h);
          const [sx1, sy1] = toScreen(vec.x || 0, vec.y || 0, b, w, h);
          drawArrow(sx0, sy0, sx1, sy1, vec.color || "#2F6FD6", Boolean(vec.dashed), 2.5);
          if (vec.label) {
            const dx = sx1 - sx0, dy = sy1 - sy0, len = Math.hypot(dx, dy);
            let lx = Math.max(18, Math.min(w - 18, len < 1e-6 ? sx0 + 14 : sx1 + (-dy / len) * 12 + (dx / len) * 8));
            let ly = Math.max(16, Math.min(h - 16, len < 1e-6 ? sy0 - 12 : sy1 + (dx / len) * 12 + (dy / len) * 8));
            for (let k = 0; k < 4 && placed.some(([px, py]) => Math.hypot(lx - px, ly - py) < 17); k++) {
              ly = ly + 16 <= h - 16 ? ly + 16 : Math.max(16, ly - 32);
            }
            placed.push([lx, ly]);
            drawHaloText(vec.label, lx, ly, vec.labelColor || vec.color || "#1F56B0", w, h, "center");
          }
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
      if (!animate || !currentScene || !syncSize() || isReducedMotion() ||
          (nextScene.dim !== undefined && nextScene.dim !== 2) ||
          (currentScene.dim !== undefined && currentScene.dim !== 2)) {
        cancelMorph(true); return;
      }
      if (activeRafId && typeof cancelAnimationFrame === "function") cancelAnimationFrame(activeRafId);
      morphFrom = {
        bounds: currentScene.bounds || computeBounds(currentScene, sizeCache.cssW, sizeCache.cssH),
        vectors: (currentScene.vectors || []).map((v) => ({ ...v }))
      };
      const toB = nextScene.bounds || computeBounds(nextScene, sizeCache.cssW, sizeCache.cssH);
      const fromMap = new Map(morphFrom.vectors.map((v) => [v.id, v]));
      morphStart = performance.now();

      const stepFrame = (now) => {
        const t = Math.min(1, (now - morphStart) / MORPH_MS);
        const e = 1 - Math.pow(1 - t, 3);
        const lerp = (a, b) => a + (b - a) * e;
        currentScene = {
          ...nextScene,
          bounds: {
            xMin: lerp(morphFrom.bounds.xMin, toB.xMin), xMax: lerp(morphFrom.bounds.xMax, toB.xMax),
            yMin: lerp(morphFrom.bounds.yMin, toB.yMin), yMax: lerp(morphFrom.bounds.yMax, toB.yMax)
          },
          vectors: (nextScene.vectors || []).map((tv) => {
            const fv = fromMap.get(tv.id) || { x0: 0, y0: 0, x: 0, y: 0 };
            return {
              ...tv, x0: lerp(fv.x0 || 0, tv.x0 || 0), y0: lerp(fv.y0 || 0, tv.y0 || 0),
              x: lerp(fv.x || 0, tv.x || 0), y: lerp(fv.y || 0, tv.y || 0)
            };
          })
        };
        drawScene();
        if (t < 1) activeRafId = requestAnimationFrame(stepFrame);
        else { activeRafId = 0; morphFrom = null; currentScene = targetScene; drawScene(); }
      };
      activeRafId = requestAnimationFrame(stepFrame);
    }

    function screenToWorld(clientX, clientY, snapStep = 0.5) {
      const rect = canvasEl.getBoundingClientRect();
      const w = Math.max(1, sizeCache.cssW || rect.width), h = Math.max(1, sizeCache.cssH || rect.height);
      const b = (currentScene && currentScene.bounds) || computeBounds(currentScene, w, h);
      let wx = b.xMin + ((clientX - rect.left) / w) * (b.xMax - b.xMin);
      let wy = b.yMax - ((clientY - rect.top) / h) * (b.yMax - b.yMin);
      if (snapStep > 0) { wx = Math.round(wx / snapStep) * snapStep; wy = Math.round(wy / snapStep) * snapStep; }
      return [wx, wy];
    }

    if (typeof ResizeObserver !== "undefined" && frameEl) new ResizeObserver(() => scheduleRedraw()).observe(frameEl);
    return Object.freeze({ setScene, cancelMorph, screenToWorld, onTabActivate: () => { cancelMorph(true); scheduleRedraw(); } });
  }

  const api = Object.freeze({ niceStep, computeBounds, createViewport });
  if (isNode) module.exports = api;
  else { root.LASS = root.LASS || {}; root.LASS.canvas2d = api; }
})(typeof globalThis !== "undefined" ? globalThis : window);
