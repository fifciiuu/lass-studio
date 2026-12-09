// @ts-check
/**
 * LASS Studio — Lessons 2.3 & 2.4 Exact Matrix Determinants (js/math/determinants.js)
 * Pure BigInt Fraction determinant engines strictly implementing Prof. Lauren's 3 class methods
 * (+ direct 1x1 and 2x2):
 *   1. 3x3 Diagonal Shortcut (copying Col 1 & Col 2 right)
 *   2. Permutation & Inversion over S_n (zero-pruned DFS backtracking, n <= 6)
 *   3. Triangular Reduction via Elementary Row & Column Operations
 * Strictly zero cofactor/Laplace expansion, zero DOM/window.* access, zero JSON.stringify.
 */
(function (root) {
  "use strict";

  const isNode = typeof module !== "undefined" && module.exports;
  const {
    Fraction, cloneMatrix, ERROR_CODES, createError
  } = isNode ? require("../core/fraction.js") : root.LASS.fraction;
  const { MAX_MATRIX_DIM } = isNode ? require("./matrices.js") : root.LASS.matrices;
  const { createStep } = isNode ? require("./gaussJordan.js") : root.LASS.gaussJordan;

  const MAX_PERMUTATION_DIM = 6;
  const PERMUTATION_DISPLAY_CAP = 200;
  const DENSE_TERM_THRESHOLD = 12;
  const EMPTY_PERMUTATION_MESSAGE = "No nonzero permutations exist -> det(A) = 0";

  /** Exact factorials k! for 0 <= k <= 6. @readonly */
  const FACTORIALS = Object.freeze([1, 1, 2, 6, 24, 120, 720]);

  /** Deeply freeze a freshly cloned 2D Fraction matrix. @param {Array<Array<Fraction | bigint | number>>} M @returns {Fraction[][]} */
  function freezeMatrix(M) {
    const snap = cloneMatrix(M);
    for (let r = 0; r < snap.length; r++) Object.freeze(snap[r]);
    return Object.freeze(snap);
  }

  /**
   * Validate A in Q^{n x n} (1 <= n <= maxDim), checking rectangularity (INVALID_INPUT) and
   * squareness (NOT_SQUARE) before dimension bounds (SIZE_LIMIT_EXCEEDED).
   * @param {Array<Array<any>>} A
   * @param {number} [maxDim=MAX_MATRIX_DIM]
   * @returns {Fraction[][]}
   */
  function validateSquareMatrix(A, maxDim = MAX_MATRIX_DIM) {
    if (!Array.isArray(A) || A.length === 0 || !Array.isArray(A[0]) || A[0].length === 0) {
      throw createError(ERROR_CODES.INVALID_INPUT, "Matrix must be a non-empty 2D rectangular array.");
    }
    const rows = A.length;
    const cols = A[0].length;
    for (let r = 0; r < rows; r++) {
      if (!Array.isArray(A[r]) || A[r].length !== cols) {
        throw createError(ERROR_CODES.INVALID_INPUT, "All matrix rows must have identical length.");
      }
    }
    if (rows !== cols) {
      throw createError(ERROR_CODES.NOT_SQUARE, `Determinant is defined only for square matrices (received ${rows}x${cols}).`);
    }
    if (rows > maxDim) {
      throw createError(ERROR_CODES.SIZE_LIMIT_EXCEEDED, `Matrix dimension ${rows}x${rows} exceeds method limit ${maxDim}x${maxDim}.`);
    }
    /** @type {Fraction[][]} */
    const out = new Array(rows);
    for (let r = 0; r < rows; r++) {
      const row = new Array(rows);
      for (let c = 0; c < rows; c++) {
        const cell = A[r][c];
        row[c] = cell instanceof Fraction ? cell : Fraction.from(cell);
      }
      out[r] = row;
    }
    return out;
  }

  /**
   * Build nonsingularity and inverse/transpose theorem summary fields:
   * A nonsingular iff det(A) != 0; det(A^T) = det(A); det(A^-1) = 1 / det(A) when det(A) != 0.
   * @param {Fraction} det
   * @param {number} n
   */
  function buildDeterminantSummary(det, n) {
    const isSingular = det.isZero();
    const isNonsingular = !isSingular;
    return {
      n,
      det,
      determinant: det,
      isSingular,
      isNonsingular,
      invertible: isNonsingular,
      status: isSingular ? "singular" : "nonsingular",
      badge: isSingular ? "Singular" : "Nonsingular",
      detTranspose: det,
      detInverse: isSingular ? null : det.inv()
    };
  }

  /** Direct 1x1 determinant: det([a_{11}]) = a_{11}. @param {Array<Array<any>>} A */
  function determinant1x1(A) {
    const M = validateSquareMatrix(A);
    if (M.length !== 1) {
      throw createError(ERROR_CODES.UNSUPPORTED_METHOD_SIZE, `Direct 1x1 determinant requires a 1x1 matrix (received ${M.length}x${M.length}).`);
    }
    const entry = M[0][0];
    return Object.freeze(Object.assign(
      { method: "direct1x1", matrix: freezeMatrix(M), entry },
      buildDeterminantSummary(entry, 1)
    ));
  }

  /** Direct 2x2 determinant: det([[a, b], [c, d]]) = a*d - b*c. @param {Array<Array<any>>} A */
  function determinant2x2(A) {
    const M = validateSquareMatrix(A);
    if (M.length !== 2) {
      throw createError(ERROR_CODES.UNSUPPORTED_METHOD_SIZE, `Direct 2x2 determinant requires a 2x2 matrix (received ${M.length}x${M.length}).`);
    }
    const a = M[0][0], b = M[0][1], c = M[1][0], d = M[1][1];
    const mainProduct = a.mul(d);
    const antiProduct = b.mul(c);
    const det = mainProduct.sub(antiProduct);
    return Object.freeze(Object.assign(
      { method: "direct2x2", matrix: freezeMatrix(M), a, b, c, d, mainProduct, antiProduct },
      buildDeterminantSummary(det, 2)
    ));
  }

  /**
   * Direct 1x1 (det([a]) = a) or 2x2 (det([[a, b], [c, d]]) = a*d - b*c) closed-form helper.
   * Rejects n >= 3 with UNSUPPORTED_METHOD_SIZE.
   * @param {Array<Array<any>>} A
   */
  function determinantDirect(A) {
    const M = validateSquareMatrix(A);
    if (M.length === 1) return determinant1x1(M);
    if (M.length === 2) return determinant2x2(M);
    throw createError(
      ERROR_CODES.UNSUPPORTED_METHOD_SIZE,
      `Direct closed-form determinant supports only 1x1 and 2x2 matrices (received ${M.length}x${M.length}).`
    );
  }

  /**
   * Method 1 — 3x3 Diagonal Shortcut (copying Col 1 and Col 2 to the right to form a 3x5 grid):
   *   det(A) = (a_{11}a_{22}a_{33} + a_{12}a_{23}a_{31} + a_{13}a_{21}a_{32})
   *          - (a_{31}a_{22}a_{13} + a_{32}a_{23}a_{11} + a_{33}a_{21}a_{12}).
   * Rejects non-square matrices with NOT_SQUARE and n !== 3 with UNSUPPORTED_METHOD_SIZE.
   * @param {Array<Array<any>>} A
   */
  function determinantDiagonal3x3(A) {
    const M = validateSquareMatrix(A);
    if (M.length !== 3) {
      throw createError(
        ERROR_CODES.UNSUPPORTED_METHOD_SIZE,
        `3x3 Diagonal Shortcut applies strictly to 3x3 matrices (received ${M.length}x${M.length}).`
      );
    }

    /** @type {Fraction[][]} */
    const ext = new Array(3);
    for (let r = 0; r < 3; r++) {
      ext[r] = /** @type {Fraction[]} */ (/** @type {unknown} */ (
        Object.freeze([M[r][0], M[r][1], M[r][2], M[r][0], M[r][1]])
      ));
    }
    const extendedMatrix = Object.freeze(ext);

    const downward = [];
    const downwardProducts = [];
    let downwardSum = Fraction.ZERO;
    for (let k = 0; k < 3; k++) {
      const v0 = ext[0][k], v1 = ext[1][k + 1], v2 = ext[2][k + 2];
      const product = v0.mul(v1).mul(v2);
      downwardProducts.push(product);
      downwardSum = downwardSum.add(product);
      downward.push(Object.freeze({
        index: k + 1,
        direction: "downward",
        sign: 1,
        cells: Object.freeze([
          Object.freeze({ row: 0, extCol: k, origCol: k, value: v0 }),
          Object.freeze({ row: 1, extCol: k + 1, origCol: (k + 1) % 3, value: v1 }),
          Object.freeze({ row: 2, extCol: k + 2, origCol: (k + 2) % 3, value: v2 })
        ]),
        factors: Object.freeze([v0, v1, v2]),
        product,
        signedContribution: product
      }));
    }

    const upward = [];
    const upwardProducts = [];
    let upwardSum = Fraction.ZERO;
    for (let k = 0; k < 3; k++) {
      const v0 = ext[2][k], v1 = ext[1][k + 1], v2 = ext[0][k + 2];
      const product = v0.mul(v1).mul(v2);
      upwardProducts.push(product);
      upwardSum = upwardSum.add(product);
      upward.push(Object.freeze({
        index: k + 1,
        direction: "upward",
        sign: -1,
        cells: Object.freeze([
          Object.freeze({ row: 2, extCol: k, origCol: k, value: v0 }),
          Object.freeze({ row: 1, extCol: k + 1, origCol: (k + 1) % 3, value: v1 }),
          Object.freeze({ row: 0, extCol: k + 2, origCol: (k + 2) % 3, value: v2 })
        ]),
        factors: Object.freeze([v0, v1, v2]),
        product,
        signedContribution: product.neg()
      }));
    }

    const det = downwardSum.sub(upwardSum);
    return Object.freeze(Object.assign(
      {
        method: "diagonal3x3",
        matrix: freezeMatrix(M),
        extendedMatrix,
        downward: Object.freeze(downward),
        upward: Object.freeze(upward),
        downwardProducts: Object.freeze(downwardProducts),
        upwardProducts: Object.freeze(upwardProducts),
        downwardSum,
        upwardSum
      },
      buildDeterminantSummary(det, 3)
    ));
  }

  /**
   * Compute 1-based inversion pairs (i, j) with 1 <= i < j <= n and pi(i) > pi(j),
   * along with value pairs (pi(i), pi(j)).
   * @param {number[]} sigma1Based
   */
  function computeInversions(sigma1Based) {
    const n = sigma1Based.length;
    /** @type {Array<readonly [number, number]>} */
    const inversionPairs = [];
    /** @type {Array<readonly [number, number]>} */
    const inversionValuePairs = [];
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (sigma1Based[i] > sigma1Based[j]) {
          inversionPairs.push(Object.freeze([i + 1, j + 1]));
          inversionValuePairs.push(Object.freeze([sigma1Based[i], sigma1Based[j]]));
        }
      }
    }
    return {
      inversionPairs: Object.freeze(inversionPairs),
      inversionValuePairs: Object.freeze(inversionValuePairs),
      inversionCount: inversionPairs.length
    };
  }

  /**
   * Method 2 — Permutation & Inversion Determinant over S_n (1 <= n <= 6):
   *   det(A) = \sum_{\pi \in S_n} (-1)^{inv(\pi)} * a_{1,\pi(1)} * a_{2,\pi(2)} * ... * a_{n,\pi(n)},
   * where inv(\pi) = |{ (i, j) : 1 <= i < j <= n and \pi(i) > \pi(j) }|.
   * Uses zero-pruned DFS backtracking (immediately skipping any branch with A[row][col] = 0).
   * Rejects non-square matrices with NOT_SQUARE and n > 6 with SIZE_LIMIT_EXCEEDED.
   * @param {Array<Array<any>>} A
   */
  function determinantPermutation(A) {
    const M = validateSquareMatrix(A, MAX_PERMUTATION_DIM);
    const n = M.length;
    /** @type {boolean[]} */
    const usedCols = new Array(n).fill(false);
    /** @type {number[]} */
    const pickedCols0 = new Array(n).fill(0);

    let skippedZeroBranches = 0;
    let skippedZeroPermutations = 0;
    let det = Fraction.ZERO;
    /** @type {Array<any>} */
    const terms = [];

    /** @param {number} row @param {Fraction} runningProd */
    function dfs(row, runningProd) {
      for (let col = 0; col < n; col++) {
        if (usedCols[col]) continue;
        const entry = M[row][col];
        if (entry.isZero()) {
          skippedZeroBranches += 1;
          skippedZeroPermutations += FACTORIALS[n - 1 - row];
          continue;
        }
        pickedCols0[row] = col;
        const nextProd = runningProd.mul(entry);
        if (row === n - 1) {
          const cols0 = pickedCols0.slice();
          const sigma = cols0.map((c) => c + 1);
          const invInfo = computeInversions(sigma);
          const parity = invInfo.inversionCount % 2 === 0 ? 1 : -1;
          const parityFraction = parity === 1 ? Fraction.ONE : Fraction.NEG_ONE;
          const termProduct = parity === 1 ? nextProd : nextProd.neg();
          det = det.add(termProduct);
          terms.push(Object.freeze({
            index: terms.length + 1,
            permutation: sigma.join(""),
            sigma: Object.freeze(sigma),
            cols0: Object.freeze(cols0),
            inversionPairs: invInfo.inversionPairs,
            inversionValuePairs: invInfo.inversionValuePairs,
            inversionCount: invInfo.inversionCount,
            parity,
            parityFraction,
            sign: parity === 1 ? "+" : "-",
            entries: Object.freeze(cols0.map((c, r) => M[r][c])),
            unsignedProduct: nextProd,
            termProduct,
            signedProduct: termProduct
          }));
        } else {
          usedCols[col] = true;
          dfs(row + 1, nextProd);
          usedCols[col] = false;
        }
      }
    }

    dfs(0, Fraction.ONE);

    const nonzeroCount = terms.length;
    const isCapped = nonzeroCount > PERMUTATION_DISPLAY_CAP;
    return Object.freeze(Object.assign(
      {
        method: "permutation",
        matrix: freezeMatrix(M),
        totalPermutations: FACTORIALS[n],
        nonzeroCount,
        skippedZeroCount: skippedZeroPermutations,
        skippedZeroPermutations,
        skippedZeroBranches,
        terms: Object.freeze(terms),
        displayedTerms: Object.freeze(terms.slice(0, PERMUTATION_DISPLAY_CAP)),
        displayCap: PERMUTATION_DISPLAY_CAP,
        isCapped,
        hiddenTermCount: isCapped ? nonzeroCount - PERMUTATION_DISPLAY_CAP : 0,
        denseTip: nonzeroCount > DENSE_TERM_THRESHOLD,
        emptyMessage: nonzeroCount === 0 ? EMPTY_PERMUTATION_MESSAGE : null
      },
      buildDeterminantSummary(det, n)
    ));
  }

  /** Format 1-based row/col swap labels (E_{ij} / C_{ij}). @param {"R" | "C"} axis @param {number} i0 @param {number} j0 */
  function formatAxisSwapLabels(axis, i0, j0) {
    const I = i0 + 1, J = j0 + 1;
    const sub = I < 10 && J < 10 ? `${I}${J}` : `${I},${J}`;
    return { opLabel: `${axis === "R" ? "E" : "C"}_{${sub}}`, plainOp: `Swap ${axis}${I} and ${axis}${J}` };
  }

  /** Format 1-based row/col scaling labels (E_i(alpha) / C_i(alpha)). @param {"R" | "C"} axis @param {number} i0 @param {Fraction} alpha */
  function formatAxisScaleLabels(axis, i0, alpha) {
    const I = i0 + 1;
    const sub = I < 10 ? `${I}` : `{${I}}`;
    const coefText = alpha.isInteger() ? alpha.toString() : `(${alpha.toString()})`;
    return { opLabel: `${axis === "R" ? "E" : "C"}_${sub}(${alpha.toString()})`, plainOp: `${axis}${I} <- ${coefText}*${axis}${I}` };
  }

  /** Format 1-based row/col replacement labels (E_{ij}(alpha) / C_{ij}(alpha)). @param {"R" | "C"} axis @param {number} target0 @param {number} source0 @param {Fraction} alpha */
  function formatAxisAddLabels(axis, target0, source0, alpha) {
    const I = target0 + 1, J = source0 + 1;
    const sub = I < 10 && J < 10 ? `${I}${J}` : `${I},${J}`;
    const signOp = alpha.isNegative() ? "-" : "+";
    const mag = alpha.abs();
    const termText = mag.isOne() ? `${axis}${J}` : (mag.isInteger() ? `${mag.toString()}*${axis}${J}` : `(${mag.toString()})*${axis}${J}`);
    return {
      opLabel: `${axis === "R" ? "E" : "C"}_{${sub}}(${alpha.toString()})`,
      plainOp: `${axis}${I} <- ${axis}${I} ${signOp} ${termText}`
    };
  }

  /**
   * Apply a single determinant-tracking elementary row or column operation in place on M,
   * preserving nextFactor * det(M_after) === factor * det(M_before):
   *   - SWAP / COL_SWAP:                 nextFactor = -factor
   *   - SCALE / COL_SCALE inside by a:   nextFactor = factor / a  (a != 0; SCALE(0) strictly banned)
   *   - ADD_MULTIPLE / COL_ADD_MULTIPLE: nextFactor = factor
   * @param {Fraction[][]} M
   * @param {Fraction} factor
   * @param {{ opType: "SWAP" | "SCALE" | "ADD_MULTIPLE" | "COL_SWAP" | "COL_SCALE" | "COL_ADD_MULTIPLE", i: number, j?: number, alpha?: Fraction | bigint | number, note?: string }} op
   * @returns {{ factor: Fraction, step: TimelineStep }}
   */
  function applyDeterminantOp(M, factor, op) {
    const n = M.length;
    const curFactor = Fraction.from(factor);
    const i = op.i;
    if (!Number.isInteger(i) || i < 0 || i >= n) {
      throw createError(ERROR_CODES.INVALID_INPUT, "Elementary operation index i is out of bounds.");
    }

    if (op.opType === "SWAP" || op.opType === "COL_SWAP") {
      const j = op.j;
      if (j === undefined || !Number.isInteger(j) || j < 0 || j >= n || j === i) {
        throw createError(ERROR_CODES.INVALID_INPUT, "Swap operation requires two distinct valid indices.");
      }
      const isRow = op.opType === "SWAP";
      if (isRow) {
        const tmp = M[i]; M[i] = M[j]; M[j] = tmp;
      } else {
        for (let r = 0; r < n; r++) {
          const tmp = M[r][i]; M[r][i] = M[r][j]; M[r][j] = tmp;
        }
      }
      const nextFactor = curFactor.neg();
      const axis = isRow ? "R" : "C";
      const labels = formatAxisSwapLabels(axis, i, j);
      const step = createStep({
        opLabel: labels.opLabel,
        plainOp: labels.plainOp,
        opType: op.opType,
        opMeta: { kind: op.opType, i, j },
        matrix: M,
        factor: nextFactor,
        changedRows: isRow ? [i, j] : [],
        changedCols: isRow ? [] : [i, j],
        note: op.note || `Interchange ${axis}${i + 1} and ${axis}${j + 1} -> outside factor flips sign.`
      });
      return { factor: nextFactor, step };
    }

    if (op.opType === "SCALE" || op.opType === "COL_SCALE") {
      if (op.alpha === undefined) {
        throw createError(ERROR_CODES.INVALID_INPUT, "Scale operation requires nonzero scalar alpha.");
      }
      const alpha = Fraction.from(op.alpha);
      if (alpha.isZero()) {
        throw createError(ERROR_CODES.INVALID_INPUT, "Zero scaling SCALE(0) is strictly forbidden in determinant reduction.");
      }
      const isRow = op.opType === "SCALE";
      if (isRow) {
        for (let c = 0; c < n; c++) M[i][c] = M[i][c].mul(alpha);
      } else {
        for (let r = 0; r < n; r++) M[r][i] = M[r][i].mul(alpha);
      }
      const factoredOut = alpha.inv();
      const nextFactor = curFactor.mul(factoredOut);
      const axis = isRow ? "R" : "C";
      const labels = formatAxisScaleLabels(axis, i, alpha);
      const step = createStep({
        opLabel: labels.opLabel,
        plainOp: labels.plainOp,
        opType: op.opType,
        opMeta: { kind: op.opType, i, alpha },
        matrix: M,
        factor: nextFactor,
        changedRows: isRow ? [i] : [],
        changedCols: isRow ? [] : [i],
        note: op.note || `Factor ${factoredOut.toString()} out of ${axis}${i + 1} -> outside factor becomes ${nextFactor.toString()}.`
      });
      return { factor: nextFactor, step };
    }

    if (op.opType === "ADD_MULTIPLE" || op.opType === "COL_ADD_MULTIPLE") {
      const j = op.j;
      if (j === undefined || !Number.isInteger(j) || j < 0 || j >= n || j === i || op.alpha === undefined) {
        throw createError(ERROR_CODES.INVALID_INPUT, "Replacement operation requires distinct indices and nonzero alpha.");
      }
      const alpha = Fraction.from(op.alpha);
      if (alpha.isZero()) {
        throw createError(ERROR_CODES.INVALID_INPUT, "Replacement scalar alpha must be nonzero.");
      }
      const isRow = op.opType === "ADD_MULTIPLE";
      if (isRow) {
        for (let c = 0; c < n; c++) M[i][c] = M[i][c].add(alpha.mul(M[j][c]));
      } else {
        for (let r = 0; r < n; r++) M[r][i] = M[r][i].add(alpha.mul(M[r][j]));
      }
      const axis = isRow ? "R" : "C";
      const labels = formatAxisAddLabels(axis, i, j, alpha);
      const step = createStep({
        opLabel: labels.opLabel,
        plainOp: labels.plainOp,
        opType: op.opType,
        opMeta: { kind: op.opType, i, j, alpha },
        matrix: M,
        factor: curFactor,
        changedRows: isRow ? [i] : [],
        changedCols: isRow ? [] : [i],
        note: op.note || `Replace ${axis}${i + 1} using ${axis}${j + 1} (determinant unchanged).`
      });
      return { factor: curFactor, step };
    }

    throw createError(ERROR_CODES.INVALID_INPUT, `Unsupported determinant operation type: "${String(op.opType)}".`);
  }

  /**
   * Method 3 — Triangular Reduction via Elementary Row & Column Operations:
   *   det(A) = factor * (u_{11} * u_{22} * ... * u_{nn}),
   * strictly preserving step.factor * det(step.matrix) === det(A) at EVERY step.
   * Deterministic pivot priority per column k:
   *   - Step 0a: All A[r][k] === 0 for r >= k -> early-exit det(A) = 0 with culpritCols: [k].
   *   - Step 0b: A[k][k] !== 0 and all A[r][k] === 0 for r > k -> continue to k + 1.
   *   - Steps 1-3 (only when |A[k][k]| !== 1): (1) |A[r][k]| === 1 (r > k) -> SWAP;
   *     (2) |A[k][c]| === 1 (c > k) -> COL_SWAP; (3) A[k][k] === 0 -> SWAP with first nonzero r > k.
   * @param {Array<Array<any>>} A
   */
  function determinantReduction(A) {
    const M = validateSquareMatrix(A);
    const origFrozen = freezeMatrix(M);
    const n = M.length;

    // Handle 1x1 immediately in 1 step
    if (n === 1) {
      const val = M[0][0];
      const isZero = val.isZero();
      const singleStep = createStep({
        opLabel: isZero ? "Zero Pivot Column" : "1x1 Determinant",
        plainOp: isZero ? "1x1 zero matrix -> det(A) is 0" : `1x1 matrix -> det(A) is ${val.toString()}`,
        opType: "RESULT",
        opMeta: { kind: "RESULT", i: 0 },
        matrix: M,
        factor: Fraction.ONE,
        changedRows: [],
        changedCols: [],
        culpritCols: isZero ? [0] : [],
        note: isZero ? "Entry at (1, 1) is 0 -> det(A) vanishes." : `Single diagonal entry at (1, 1) -> det(A) is ${val.toString()}.`
      });
      return Object.freeze(Object.assign(
        {
          method: "reduction",
          matrix: origFrozen,
          upperTriangular: freezeMatrix(M),
          factor: Fraction.ONE,
          diagonal: Object.freeze([val]),
          diagonalProduct: val,
          earlyExit: isZero,
          zeroPivotCol: isZero ? 0 : null,
          culpritCols: Object.freeze(isZero ? [0] : []),
          operationCount: 0,
          steps: Object.freeze([singleStep])
        },
        buildDeterminantSummary(val, 1)
      ));
    }

    let factor = Fraction.ONE;
    let operationCount = 0;
    /** @type {TimelineStep[]} */
    const steps = [
      createStep({
        opLabel: "Initial Matrix",
        plainOp: "Initial matrix",
        opType: "INIT",
        opMeta: { kind: "INIT", i: 0 },
        matrix: M,
        factor: Fraction.ONE,
        note: "Starting square matrix."
      })
    ];

    for (let k = 0; k < n; k++) {
      // Step 0a: Check if M[r][k] === 0 for all r >= k
      let allZeroFromK = true;
      for (let r = k; r < n; r++) {
        if (!M[r][k].isZero()) { allZeroFromK = false; break; }
      }
      if (allZeroFromK) {
        steps.push(createStep({
          opLabel: "Zero Pivot Column",
          plainOp: `Column C${k + 1} has zeros at and below diagonal -> det(A) is 0`,
          opType: "RESULT",
          opMeta: { kind: "RESULT", i: k },
          matrix: M,
          factor,
          changedRows: [],
          changedCols: [],
          culpritCols: [k],
          note: `All entries in column C${k + 1} from row ${k + 1} to row ${n} are 0 -> det(A) vanishes.`
        }));
        const partialDiag = [];
        for (let d = 0; d < n; d++) partialDiag.push(M[d][d]);
        return Object.freeze(Object.assign(
          {
            method: "reduction",
            matrix: origFrozen,
            upperTriangular: freezeMatrix(M),
            factor,
            diagonal: Object.freeze(partialDiag),
            diagonalProduct: Fraction.ZERO,
            earlyExit: true,
            zeroPivotCol: k,
            culpritCols: Object.freeze([k]),
            operationCount,
            steps: Object.freeze(steps)
          },
          buildDeterminantSummary(Fraction.ZERO, n)
        ));
      }

      // Step 0b: Check if M[k][k] !== 0 and M[r][k] === 0 for all r > k
      let allZeroBelowK = true;
      for (let r = k + 1; r < n; r++) {
        if (!M[r][k].isZero()) { allZeroBelowK = false; break; }
      }
      if (!M[k][k].isZero() && allZeroBelowK) continue;

      // Steps 1-3: Execute ONLY when |M[k][k]| !== 1
      if (!M[k][k].abs().isOne()) {
        let unitRow = -1;
        for (let r = k + 1; r < n; r++) {
          if (M[r][k].abs().isOne()) { unitRow = r; break; }
        }
        if (unitRow !== -1) {
          const applied = applyDeterminantOp(M, factor, {
            opType: "SWAP", i: k, j: unitRow,
            note: `Move unit pivot into (${k + 1}, ${k + 1}) via row swap -> outside factor flips sign.`
          });
          factor = applied.factor;
          steps.push(applied.step);
          operationCount++;
        } else {
          let unitCol = -1;
          for (let c = k + 1; c < n; c++) {
            if (M[k][c].abs().isOne()) { unitCol = c; break; }
          }
          if (unitCol !== -1) {
            const applied = applyDeterminantOp(M, factor, {
              opType: "COL_SWAP", i: k, j: unitCol,
              note: `Move unit pivot into (${k + 1}, ${k + 1}) via column swap -> outside factor flips sign.`
            });
            factor = applied.factor;
            steps.push(applied.step);
            operationCount++;
          } else if (M[k][k].isZero()) {
            let firstNonzeroRow = -1;
            for (let r = k + 1; r < n; r++) {
              if (!M[r][k].isZero()) { firstNonzeroRow = r; break; }
            }
            const applied = applyDeterminantOp(M, factor, {
              opType: "SWAP", i: k, j: firstNonzeroRow,
              note: `Move nonzero pivot into (${k + 1}, ${k + 1}) via row swap -> outside factor flips sign.`
            });
            factor = applied.factor;
            steps.push(applied.step);
            operationCount++;
          }
        }
      }

      // Re-check whether entries below row k in col k still need elimination after any swap
      let hasNonzeroBelow = false;
      for (let r = k + 1; r < n; r++) {
        if (!M[r][k].isZero()) { hasNonzeroBelow = true; break; }
      }
      if (!hasNonzeroBelow) continue;

      // Factor non-unit pivot M[k][k] out of row k (scaling row k inside by 1 / M[k][k])
      if (!M[k][k].abs().isOne()) {
        const pivot = M[k][k];
        const applied = applyDeterminantOp(M, factor, {
          opType: "SCALE", i: k, alpha: pivot.inv(),
          note: `Factor ${pivot.toString()} out of R${k + 1} -> leading 1 at (${k + 1}, ${k + 1}), outside factor becomes ${factor.mul(pivot).toString()}.`
        });
        factor = applied.factor;
        steps.push(applied.step);
        operationCount++;
      }

      // Eliminate all nonzero entries below pivot M[k][k] in column k
      const pivotVal = M[k][k];
      for (let r = k + 1; r < n; r++) {
        const entry = M[r][k];
        if (!entry.isZero()) {
          const applied = applyDeterminantOp(M, factor, {
            opType: "ADD_MULTIPLE", i: r, j: k, alpha: entry.neg().div(pivotVal),
            note: `Eliminate entry at (${r + 1}, ${k + 1}) -> 0 (determinant unchanged).`
          });
          factor = applied.factor;
          steps.push(applied.step);
          operationCount++;
        }
      }
    }

    /** @type {Fraction[]} */
    const diagonal = [];
    let diagonalProduct = Fraction.ONE;
    for (let d = 0; d < n; d++) {
      diagonal.push(M[d][d]);
      diagonalProduct = diagonalProduct.mul(M[d][d]);
    }
    const det = factor.mul(diagonalProduct);

    steps.push(createStep({
      opLabel: "Upper Triangular",
      plainOp: `Upper triangular form reached -> det(A) is ${det.toString()}`,
      opType: "RESULT",
      opMeta: { kind: "RESULT", i: 0 },
      matrix: M,
      factor,
      changedRows: [],
      changedCols: [],
      culpritCols: [],
      note: `Outside factor (${factor.toString()}) times diagonal product (${diagonalProduct.toString()}) -> ${det.toString()}.`
    }));

    return Object.freeze(Object.assign(
      {
        method: "reduction",
        matrix: origFrozen,
        upperTriangular: freezeMatrix(M),
        factor,
        diagonal: Object.freeze(diagonal),
        diagonalProduct,
        earlyExit: false,
        zeroPivotCol: null,
        culpritCols: Object.freeze([]),
        operationCount,
        steps: Object.freeze(steps)
      },
      buildDeterminantSummary(det, n)
    ));
  }

  /**
   * Unified determinant convenience wrapper ("auto", "direct", "direct1x1", "direct2x2",
   * "diagonal3x3", "permutation", "reduction") with nonsingularity & det(A^-1) = 1 / det(A) summary fields.
   * Strictly bans cofactor / Laplace expansion.
   * @param {Array<Array<any>>} A
   * @param {string | { method?: string }} [methodOrOptions]
   */
  function determinant(A, methodOrOptions) {
    const M = validateSquareMatrix(A);
    const n = M.length;
    const rawMethod = typeof methodOrOptions === "string"
      ? methodOrOptions
      : (methodOrOptions && typeof methodOrOptions === "object" && methodOrOptions.method !== undefined
        ? methodOrOptions.method
        : "auto");

    if (typeof rawMethod !== "string") {
      throw createError(ERROR_CODES.INVALID_INPUT, "Determinant method must be a string.");
    }

    switch (rawMethod) {
      case "auto":
        if (n <= 2) return determinantDirect(M);
        if (n === 3) return determinantDiagonal3x3(M);
        return determinantReduction(M);
      case "direct":
        return determinantDirect(M);
      case "direct1x1":
        return determinant1x1(M);
      case "direct2x2":
        return determinant2x2(M);
      case "diagonal":
      case "diagonal3x3":
        return determinantDiagonal3x3(M);
      case "permutation":
      case "permutations":
        return determinantPermutation(M);
      case "reduction":
      case "triangular":
      case "triangularReduction":
        return determinantReduction(M);
      default:
        throw createError(
          ERROR_CODES.INVALID_INPUT,
          `Unsupported determinant method "${rawMethod}" (only direct 1x1/2x2, diagonal3x3, permutation, and reduction are allowed).`
        );
    }
  }

  const api = Object.freeze({
    MAX_PERMUTATION_DIM, PERMUTATION_DISPLAY_CAP, DENSE_TERM_THRESHOLD, EMPTY_PERMUTATION_MESSAGE,
    determinant1x1, determinant2x2, determinantDirect, determinantDiagonal3x3,
    determinantPermutation, applyDeterminantOp, determinantReduction, determinant
  });

  if (isNode) module.exports = api;
  else { root.LASS = root.LASS || {}; root.LASS.determinants = api; }
})(typeof globalThis !== "undefined" ? globalThis : window);
