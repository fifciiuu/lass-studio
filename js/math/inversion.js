// @ts-check
/**
 * LASS Studio — Lesson 2.2 Homogeneous Systems, Matrix Inversion & Elementary Factorization (js/math/inversion.js)
 * Pure BigInt Fraction linear algebra over Q: ker(A) basis solver, [A | I_n] Gauss-Jordan inverter,
 * 2x2 adjugate shortcut, exact x = A^-1 b multiplication, and opMeta-driven E_1^-1 ... E_k^-1 factorization.
 * Zero DOM access, zero window.*, zero JSON.stringify.
 */
(function (root) {
  "use strict";

  const isNode = typeof module !== "undefined" && module.exports;
  const {
    Fraction, cloneMatrix, ERROR_CODES, createError
  } = isNode ? require("../core/fraction.js") : root.LASS.fraction;
  const matrices = isNode ? require("./matrices.js") : root.LASS.matrices;
  const gaussJordan = isNode ? require("./gaussJordan.js") : root.LASS.gaussJordan;

  /**
   * Deeply freeze a freshly cloned 2D Fraction matrix snapshot.
   * @param {Array<Array<Fraction | bigint | number>>} M
   * @returns {Fraction[][]}
   */
  function freezeMatrixSnapshot(M) {
    const snap = cloneMatrix(M);
    for (let r = 0; r < snap.length; r++) {
      Object.freeze(snap[r]);
    }
    return Object.freeze(snap);
  }

  /**
   * Validate an optional 1D RHS vector b in Q^n and convert entries to exact Fractions.
   * Formula: b = [b_1, ..., b_n]^T in Q^n matching dim(A) = n x n.
   * @param {Array<Fraction | bigint | number> | null | undefined} b
   * @param {number} expectedLen
   * @returns {readonly Fraction[] | null}
   */
  function validateOptionalVector(b, expectedLen) {
    if (b === undefined || b === null) return null;
    if (!Array.isArray(b) || b.length === 0) {
      throw createError(ERROR_CODES.INVALID_INPUT, "Right-hand side vector b must be a non-empty 1D array.");
    }
    for (let i = 0; i < b.length; i++) {
      if (Array.isArray(b[i])) {
        throw createError(ERROR_CODES.INVALID_INPUT, "Right-hand side vector b must be a 1D array of scalars.");
      }
    }
    if (b.length !== expectedLen) {
      throw createError(
        ERROR_CODES.DIMENSION_MISMATCH,
        `Dimension of vector b (${b.length}) must match matrix order (${expectedLen}).`
      );
    }
    return Object.freeze(b.map((entry) => (entry instanceof Fraction ? entry : Fraction.from(entry))));
  }

  /**
   * Pre-check a matrix A in Q^{m x n} for all-zero rows or all-zero columns (Section 3.C UI Split helper).
   * Formula:
   *   zeroRows = { r : \forall c, A_{r,c} = 0 },
   *   zeroCols = { c : \forall r, A_{r,c} = 0 }.
   * @param {Array<Array<Fraction | bigint | number>>} A
   */
  function inspectZeroRowOrCol(A) {
    const M = matrices.validateMatrix(A);
    const m = M.length;
    const n = M[0].length;
    /** @type {number[]} */
    const zeroRows = [];
    /** @type {number[]} */
    const zeroCols = [];

    for (let r = 0; r < m; r++) {
      let allZero = true;
      for (let c = 0; c < n; c++) {
        if (!M[r][c].isZero()) {
          allZero = false;
          break;
        }
      }
      if (allZero) zeroRows.push(r);
    }

    for (let c = 0; c < n; c++) {
      let allZero = true;
      for (let r = 0; r < m; r++) {
        if (!M[r][c].isZero()) {
          allZero = false;
          break;
        }
      }
      if (allZero) zeroCols.push(c);
    }

    return Object.freeze({
      hasZeroRowOrCol: zeroRows.length > 0 || zeroCols.length > 0,
      zeroRows: Object.freeze(zeroRows),
      zeroCols: Object.freeze(zeroCols)
    });
  }

  /**
   * Solve the homogeneous linear system A * x = 0 over Q for A in Q^{m x n}.
   * Formula:
   *   ker(A) = { x in Q^n : A x = 0 },  dim(ker(A)) = n - rank(A).
   *   - Full column rank (rank(A) = n): trivial solution x = 0 in Q^n only (freeVectors = []).
   *   - Rank-deficient (rank(A) < n): x = \sum_{k=1}^{n - rank(A)} param_k * v_k with A * v_k = 0.
   * Always consistent; flags omitParticularInDisplay: true when nontrivial so UI omits redundant "0 +".
   * @param {Array<Array<Fraction | bigint | number>>} A
   */
  function solveHomogeneous(A) {
    const cleanA = matrices.validateMatrix(A);
    const m = cleanA.length;
    const n = cleanA[0].length;
    const zeroRhs = Array.from({ length: m }, () => Fraction.ZERO);
    const base = gaussJordan.solveLinearSystem(cleanA, zeroRhs);

    const isTrivial = base.freeCols.length === 0;
    const rrefA = freezeMatrixSnapshot(base.matrix.map((row) => row.slice(0, n)));
    const trivialVector = /** @type {readonly Fraction[]} */ (base.particular);
    const basis = Object.freeze(base.freeVectors.map((fv) => fv.vector));

    return Object.freeze({
      consistent: true,
      isConsistent: true,
      isHomogeneous: true,
      isTrivial,
      hasNontrivial: !isTrivial,
      isUnique: isTrivial,
      omitParticularInDisplay: !isTrivial,
      status: isTrivial ? "trivial" : "nontrivial",
      numEquations: m,
      numVars: n,
      rank: base.rank,
      nullity: base.freeCols.length,
      pivotCols: base.pivotCols,
      freeCols: base.freeCols,
      matrix: base.matrix,
      rrefA,
      trivialVector,
      particular: trivialVector,
      freeVectors: base.freeVectors,
      basis,
      parametric: base.parametric,
      steps: base.steps
    });
  }

  /**
   * Format 1-based ERO symbol and plain text companion directly from structured opMeta (zero string parsing).
   * Conventions (1-based I = i + 1, J = j + 1):
   *   SWAP:         E_{IJ}           ("Swap RI and RJ")
   *   SCALE:        E_I(alpha)       ("RI <- alpha*RI")
   *   ADD_MULTIPLE: E_{IJ}(alpha)    ("RI <- RI +/- |alpha|*RJ")
   * @param {TimelineOpMeta} meta
   * @returns {{ opLabel: string, plainOp: string }}
   */
  function formatMetaLabels(meta) {
    if (!meta || typeof meta !== "object" || typeof meta.i !== "number" || !Number.isInteger(meta.i)) {
      throw createError(ERROR_CODES.INVALID_INPUT, "Invalid elementary operation metadata.");
    }
    const I = meta.i + 1;

    if (meta.kind === "SWAP") {
      if (typeof meta.j !== "number" || !Number.isInteger(meta.j) || meta.j === meta.i) {
        throw createError(ERROR_CODES.INVALID_INPUT, "SWAP opMeta requires distinct integer row indices i and j.");
      }
      const J = meta.j + 1;
      const sub = I < 10 && J < 10 ? `${I}${J}` : `${I},${J}`;
      return {
        opLabel: `E_{${sub}}`,
        plainOp: `Swap R${I} and R${J}`
      };
    }

    if (meta.kind === "SCALE") {
      const alpha = Fraction.from(meta.alpha);
      if (alpha.isZero()) {
        throw createError(ERROR_CODES.INVALID_INPUT, "SCALE opMeta scalar alpha must be nonzero.");
      }
      const sub = I < 10 ? `${I}` : `{${I}}`;
      const coefText = alpha.isInteger() ? alpha.toString() : `(${alpha.toString()})`;
      return {
        opLabel: `E_${sub}(${alpha.toString()})`,
        plainOp: `R${I} <- ${coefText}*R${I}`
      };
    }

    if (meta.kind === "ADD_MULTIPLE") {
      if (typeof meta.j !== "number" || !Number.isInteger(meta.j) || meta.j === meta.i) {
        throw createError(ERROR_CODES.INVALID_INPUT, "ADD_MULTIPLE opMeta requires distinct integer row indices i and j.");
      }
      const alpha = Fraction.from(meta.alpha);
      if (alpha.isZero()) {
        throw createError(ERROR_CODES.INVALID_INPUT, "ADD_MULTIPLE opMeta scalar alpha must be nonzero.");
      }
      const J = meta.j + 1;
      const sub = I < 10 && J < 10 ? `${I}${J}` : `${I},${J}`;
      const signOp = alpha.isNegative() ? "-" : "+";
      const mag = alpha.abs();
      let termText;
      if (mag.isOne()) termText = `R${J}`;
      else if (mag.isInteger()) termText = `${mag.toString()}*R${J}`;
      else termText = `(${mag.toString()})*R${J}`;
      return {
        opLabel: `E_{${sub}}(${alpha.toString()})`,
        plainOp: `R${I} <- R${I} ${signOp} ${termText}`
      };
    }

    throw createError(ERROR_CODES.INVALID_INPUT, `Unsupported elementary opMeta kind: "${String(meta.kind)}".`);
  }

  /**
   * Compute the exact inverse elementary row operation metadata strictly from structured opMeta:
   *   Type I:   (E_{ij})^-1        = E_{ij}
   *   Type II:  (E_i(alpha))^-1    = E_i(1 / alpha),  alpha != 0
   *   Type III: (E_{ij}(alpha))^-1 = E_{ij}(-alpha)
   * @param {TimelineOpMeta} meta
   * @returns {TimelineOpMeta}
   */
  function invertOpMeta(meta) {
    if (!meta || typeof meta !== "object") {
      throw createError(ERROR_CODES.INVALID_INPUT, "Elementary opMeta must be a non-null object.");
    }
    if (meta.kind === "SWAP") {
      if (typeof meta.i !== "number" || typeof meta.j !== "number" || meta.i === meta.j) {
        throw createError(ERROR_CODES.INVALID_INPUT, "SWAP opMeta requires distinct row indices i and j.");
      }
      return Object.freeze({ kind: "SWAP", i: meta.i, j: meta.j });
    }
    if (meta.kind === "SCALE") {
      const alpha = Fraction.from(meta.alpha);
      if (alpha.isZero()) {
        throw createError(ERROR_CODES.DIVIDE_BY_ZERO, "Cannot invert zero row-scaling factor.");
      }
      return Object.freeze({ kind: "SCALE", i: meta.i, alpha: alpha.inv() });
    }
    if (meta.kind === "ADD_MULTIPLE") {
      if (typeof meta.i !== "number" || typeof meta.j !== "number" || meta.i === meta.j) {
        throw createError(ERROR_CODES.INVALID_INPUT, "ADD_MULTIPLE opMeta requires distinct row indices i and j.");
      }
      const alpha = Fraction.from(meta.alpha);
      if (alpha.isZero()) {
        throw createError(ERROR_CODES.INVALID_INPUT, "ADD_MULTIPLE opMeta requires nonzero alpha.");
      }
      return Object.freeze({ kind: "ADD_MULTIPLE", i: meta.i, j: meta.j, alpha: alpha.neg() });
    }
    throw createError(ERROR_CODES.INVALID_INPUT, `Unsupported elementary opMeta kind: "${String(meta.kind)}".`);
  }

  /**
   * Materialize the explicit n x n elementary matrix E in Q^{n x n} by applying structured opMeta to I_n:
   *   - SWAP(i, j):                 E = I_n with rows i and j interchanged
   *   - SCALE(i, alpha):            E = I_n + (alpha - 1) * e_{i,i}
   *   - ADD_MULTIPLE(i, j, alpha):  E = I_n + alpha * e_{i,j}  (so (E * M)_i = R_i + alpha * R_j)
   * @param {number} n
   * @param {TimelineOpMeta} meta
   */
  function buildElementaryFromMeta(n, meta) {
    const E = matrices.identity(n);
    const labels = formatMetaLabels(meta);
    const i = meta.i;
    if (i < 0 || i >= n) {
      throw createError(ERROR_CODES.INVALID_INPUT, `Row index ${i} out of bounds for ${n}x${n} elementary matrix.`);
    }

    if (meta.kind === "SWAP") {
      const j = /** @type {number} */ (meta.j);
      if (j < 0 || j >= n) {
        throw createError(ERROR_CODES.INVALID_INPUT, `Row index ${j} out of bounds for ${n}x${n} elementary matrix.`);
      }
      const tmp = E[i];
      E[i] = E[j];
      E[j] = tmp;
      return Object.freeze({
        opLabel: labels.opLabel,
        plainOp: labels.plainOp,
        opMeta: Object.freeze({ kind: "SWAP", i, j }),
        matrix: freezeMatrixSnapshot(E)
      });
    }

    if (meta.kind === "SCALE") {
      const alpha = Fraction.from(meta.alpha);
      E[i][i] = alpha;
      return Object.freeze({
        opLabel: labels.opLabel,
        plainOp: labels.plainOp,
        opMeta: Object.freeze({ kind: "SCALE", i, alpha }),
        matrix: freezeMatrixSnapshot(E)
      });
    }

    const j = /** @type {number} */ (meta.j);
    if (j < 0 || j >= n) {
      throw createError(ERROR_CODES.INVALID_INPUT, `Row index ${j} out of bounds for ${n}x${n} elementary matrix.`);
    }
    const alpha = Fraction.from(meta.alpha);
    E[i][j] = alpha;
    return Object.freeze({
      opLabel: labels.opLabel,
      plainOp: labels.plainOp,
      opMeta: Object.freeze({ kind: "ADD_MULTIPLE", i, j, alpha }),
      matrix: freezeMatrixSnapshot(E)
    });
  }

  /**
   * Compute exact x = A^-1 * b via matrices.multiply() on (n x n) inverse and (n x 1) column vector b.
   * @param {Fraction[][]} invMat
   * @param {readonly Fraction[] | null} bVec
   * @returns {readonly Fraction[] | null}
   */
  function multiplyInverseByVector(invMat, bVec) {
    if (bVec === null) return null;
    const bCol = bVec.map((entry) => [entry]);
    const prodCol = matrices.multiply(invMat, bCol);
    return Object.freeze(prodCol.map((row) => row[0]));
  }

  /**
   * Invert a square matrix A in Q^{n x n} (and optionally solve x = A^-1 b via matrices.multiply()):
   *   1. method: "gaussJordan" (default):
   *      Reduces [A | I_n] -> [I_n | A^-1] over Q with splitCol = n (including 1x1 [a]^-1 = [1/a]).
   *      Halts cleanly on singular matrices with opType: "CONTRADICTION", culpritRows, and SINGULAR_MATRIX state.
   *   2. method: "shortcut2x2":
   *      Closed-form A^-1 = (1 / (ad - bc)) * [[d, -b], [-c, a]] for n = 2 (rejects n != 2 with UNSUPPORTED_METHOD_SIZE).
   * Rejects non-square matrices with NOT_SQUARE.
   * @param {Array<Array<Fraction | bigint | number>>} A
   * @param {{ method?: "gaussJordan" | "shortcut2x2", b?: Array<Fraction | bigint | number> | null, throwOnSingular?: boolean } | Array<Fraction | bigint | number>} [options]
   */
  function invertMatrix(A, options) {
    /** @type {{ method?: "gaussJordan" | "shortcut2x2", b?: Array<Fraction | bigint | number> | null, throwOnSingular?: boolean }} */
    let opts = {};
    if (Array.isArray(options)) {
      opts = { b: options };
    } else if (options !== undefined && options !== null) {
      if (typeof options !== "object") {
        throw createError(ERROR_CODES.INVALID_INPUT, "invertMatrix options must be an object.");
      }
      opts = options;
    }

    const cleanA = matrices.validateMatrix(A);
    const m = cleanA.length;
    const n = cleanA[0].length;
    if (m !== n) {
      throw createError(ERROR_CODES.NOT_SQUARE, `Matrix inversion requires a square matrix (received ${m}x${n}).`);
    }

    const method = opts.method === undefined ? "gaussJordan" : opts.method;
    if (method !== "gaussJordan" && method !== "shortcut2x2") {
      throw createError(ERROR_CODES.INVALID_INPUT, `Unsupported inversion method: "${String(method)}".`);
    }
    if (method === "shortcut2x2" && n !== 2) {
      throw createError(
        ERROR_CODES.UNSUPPORTED_METHOD_SIZE,
        `The 2x2 closed-form inverse shortcut requires a 2x2 matrix (received ${n}x${n}).`
      );
    }

    const bVec = validateOptionalVector(opts.b, n);
    const zeroCheck = inspectZeroRowOrCol(cleanA);

    // Closed-form 2x2 shortcut: A^-1 = 1/(ad - bc) * [[d, -b], [-c, a]]
    if (method === "shortcut2x2") {
      const a = cleanA[0][0];
      const b = cleanA[0][1];
      const c = cleanA[1][0];
      const d = cleanA[1][1];
      const det = a.mul(d).sub(b.mul(c));
      const adjugate = freezeMatrixSnapshot([
        [d, b.neg()],
        [c.neg(), a]
      ]);

      const initStep = gaussJordan.createStep({
        opLabel: "Initial Matrix",
        plainOp: "Initial 2x2 matrix",
        opType: "INIT",
        opMeta: { kind: "INIT", i: 0 },
        matrix: cleanA,
        splitCol: null,
        note: "Starting 2x2 matrix for closed-form inversion."
      });

      if (det.isZero()) {
        const culpritRows = zeroCheck.zeroRows.length > 0 ? zeroCheck.zeroRows : Object.freeze([1]);
        const contraStep = gaussJordan.createStep({
          opLabel: "Singular",
          plainOp: "Determinant ad - bc -> 0 (singular 2x2 matrix)",
          opType: "CONTRADICTION",
          opMeta: { kind: "CONTRADICTION", i: culpritRows[0] },
          matrix: cleanA,
          splitCol: null,
          culpritRows: Array.from(culpritRows),
          culpritCols: Array.from(zeroCheck.zeroCols),
          note: "ad - bc is 0 -> matrix is singular and has no inverse."
        });
        const steps = Object.freeze([initStep, contraStep]);
        const msg = "Matrix is singular (ad - bc is 0); A^-1 does not exist.";
        if (opts.throwOnSingular) {
          throw createError(ERROR_CODES.SINGULAR_MATRIX, msg);
        }
        return Object.freeze({
          invertible: false,
          isInvertible: false,
          isSingular: true,
          status: "singular",
          badge: "Singular",
          method,
          n,
          rank: zeroCheck.zeroRows.length === 2 ? 0 : 1,
          determinant: Fraction.ZERO,
          adjugate,
          matrix: freezeMatrixSnapshot(cleanA),
          inverse: null,
          augmentedRref: null,
          b: bVec,
          x: null,
          solution: null,
          culpritRows,
          culpritCols: zeroCheck.zeroCols,
          hasZeroRowOrCol: zeroCheck.hasZeroRowOrCol,
          errorCode: ERROR_CODES.SINGULAR_MATRIX,
          error: Object.freeze({ code: ERROR_CODES.SINGULAR_MATRIX, message: msg }),
          steps
        });
      }

      const invDet = det.inv();
      const invMat = freezeMatrixSnapshot(matrices.scalarMultiply(invDet, adjugate));
      const xVec = multiplyInverseByVector(invMat, bVec);
      const resStep = gaussJordan.createStep({
        opLabel: "2x2 Formula",
        plainOp: `Swap main diagonal, negate off-diagonal, scale by ${invDet.toString()}`,
        opType: "RESULT",
        opMeta: { kind: "RESULT", i: 0 },
        matrix: invMat,
        splitCol: null,
        changedRows: [0, 1],
        note: `ad - bc -> ${det.toString()}; scaled adjugate by ${invDet.toString()} to obtain A^-1.`
      });

      return Object.freeze({
        invertible: true,
        isInvertible: true,
        isSingular: false,
        status: "nonsingular",
        badge: "Nonsingular",
        method,
        n,
        rank: 2,
        determinant: det,
        adjugate,
        matrix: freezeMatrixSnapshot(cleanA),
        inverse: invMat,
        augmentedRref: null,
        b: bVec,
        x: xVec,
        solution: xVec,
        culpritRows: Object.freeze([]),
        culpritCols: Object.freeze([]),
        hasZeroRowOrCol: false,
        errorCode: null,
        error: null,
        steps: Object.freeze([initStep, resStep])
      });
    }

    // Gauss-Jordan augmented reduction: [A | I_n] -> [I_n | A^-1] with splitCol = n
    const In = matrices.identity(n);
    const augAI = cleanA.map((row, r) => row.concat(In[r]));
    const elim = gaussJordan.rrefDetailed(augAI, {
      splitCol: n,
      stopOnContradiction: true,
      pivotLimit: n
    });

    if (!elim.consistent || elim.rank < n) {
      const culpritRows = elim.culpritRows.length > 0
        ? Object.freeze(elim.culpritRows.slice())
        : Object.freeze([n - 1]);
      const firstCulprit = culpritRows[0];
      const R = firstCulprit + 1;
      const rhsEntries = elim.matrix[firstCulprit].slice(n).map((f) => f.toString()).join(" ");
      const lhsZeros = Array.from({ length: n }, () => "0").join(" ");

      const rawSteps = elim.steps.slice(0, Math.max(1, elim.steps.length - 1));
      rawSteps.push(gaussJordan.createStep({
        opLabel: "Singular",
        plainOp: `Zero left row in R${R} -> [${lhsZeros} | ${rhsEntries}]`,
        opType: "CONTRADICTION",
        opMeta: { kind: "CONTRADICTION", i: firstCulprit },
        matrix: elim.matrix,
        splitCol: n,
        culpritRows: Array.from(culpritRows),
        culpritCols: Array.from(zeroCheck.zeroCols),
        note: `Row ${R} of the left block reduced to all zeros (rank < ${n}) -> matrix is singular.`
      }));
      const steps = Object.freeze(rawSteps);
      const msg = `Matrix is singular (row ${R} reduces to zero on the left of [A | I_${n}]); A^-1 does not exist.`;

      if (opts.throwOnSingular) {
        throw createError(ERROR_CODES.SINGULAR_MATRIX, msg);
      }

      return Object.freeze({
        invertible: false,
        isInvertible: false,
        isSingular: true,
        status: "singular",
        badge: "Singular",
        method,
        n,
        rank: elim.rank,
        determinant: Fraction.ZERO,
        adjugate: null,
        matrix: freezeMatrixSnapshot(cleanA),
        inverse: null,
        augmentedRref: freezeMatrixSnapshot(elim.matrix),
        b: bVec,
        x: null,
        solution: null,
        culpritRows,
        culpritCols: zeroCheck.zeroCols,
        hasZeroRowOrCol: zeroCheck.hasZeroRowOrCol,
        errorCode: ERROR_CODES.SINGULAR_MATRIX,
        error: Object.freeze({ code: ERROR_CODES.SINGULAR_MATRIX, message: msg }),
        steps
      });
    }

    const invMat = freezeMatrixSnapshot(elim.matrix.map((row) => row.slice(n)));
    const xVec = multiplyInverseByVector(invMat, bVec);

    const rawSteps = elim.steps.slice(0, elim.steps.length - 1);
    rawSteps.push(gaussJordan.createStep({
      opLabel: `[I_${n} | A^-1]`,
      plainOp: "Identity reached on left -> inverse extracted on right",
      opType: "RESULT",
      opMeta: { kind: "RESULT", i: 0 },
      matrix: elim.matrix,
      splitCol: n,
      note: `Left block reduced to I_${n} -> right block yields A^-1.`
    }));

    const knownDet = n === 1
      ? cleanA[0][0]
      : (n === 2 ? cleanA[0][0].mul(cleanA[1][1]).sub(cleanA[0][1].mul(cleanA[1][0])) : null);

    return Object.freeze({
      invertible: true,
      isInvertible: true,
      isSingular: false,
      status: "nonsingular",
      badge: "Nonsingular",
      method,
      n,
      rank: n,
      determinant: knownDet,
      adjugate: null,
      matrix: freezeMatrixSnapshot(cleanA),
      inverse: invMat,
      augmentedRref: freezeMatrixSnapshot(elim.matrix),
      b: bVec,
      x: xVec,
      solution: xVec,
      culpritRows: Object.freeze([]),
      culpritCols: Object.freeze([]),
      hasZeroRowOrCol: false,
      errorCode: null,
      error: null,
      steps: Object.freeze(rawSteps)
    });
  }

  /**
   * Solve a square linear system A * x = b via matrix inversion: x = A^-1 * b (using matrices.multiply()).
   * @param {Array<Array<Fraction | bigint | number>>} A
   * @param {Array<Fraction | bigint | number>} b
   * @param {{ method?: "gaussJordan" | "shortcut2x2", throwOnSingular?: boolean }} [options]
   */
  function solveByInverse(A, b, options) {
    if (b === undefined || b === null) {
      throw createError(ERROR_CODES.INVALID_INPUT, "Right-hand side vector b is required.");
    }
    return invertMatrix(A, {
      method: options && options.method !== undefined ? options.method : "gaussJordan",
      b,
      throwOnSingular: Boolean(options && options.throwOnSingular)
    });
  }

  /**
   * Express an invertible matrix A in Q^{n x n} as an exact product of elementary matrices:
   *   E_k ... E_2 E_1 A = I_n  ==>  A^-1 = E_k ... E_2 E_1  and  A = E_1^-1 E_2^-1 ... E_k^-1.
   * Builds each factor strictly from structured step.opMeta (NEVER regex-parsing opLabel):
   *   (E_{ij})^-1 = E_{ij},  (E_i(alpha))^-1 = E_i(1/alpha),  (E_{ij}(alpha))^-1 = E_{ij}(-alpha).
   * Handles A = I_n (0 operations message & empty factor list) and singular A cleanly.
   * @param {Array<Array<Fraction | bigint | number>>} A
   * @param {{ throwOnSingular?: boolean }} [options]
   */
  function factorElementary(A, options) {
    const invRes = invertMatrix(A, {
      method: "gaussJordan",
      throwOnSingular: Boolean(options && options.throwOnSingular)
    });
    const n = invRes.n;

    if (!invRes.invertible) {
      return Object.freeze({
        invertible: false,
        isInvertible: false,
        isSingular: true,
        isIdentity: false,
        status: "singular",
        badge: "Singular",
        n,
        rank: invRes.rank,
        operationCount: 0,
        factors: Object.freeze([]),
        forwardFactors: Object.freeze([]),
        inverseProductFactors: Object.freeze([]),
        matrix: invRes.matrix,
        inverse: null,
        culpritRows: invRes.culpritRows,
        culpritCols: invRes.culpritCols,
        hasZeroRowOrCol: invRes.hasZeroRowOrCol,
        errorCode: invRes.errorCode,
        error: invRes.error,
        message: "Matrix is singular -> cannot be expressed as a product of elementary matrices.",
        steps: invRes.steps
      });
    }

    /** @type {Array<any>} */
    const factors = [];
    /** @type {Array<any>} */
    const forwardFactors = [];
    let stepCounter = 0;

    for (let s = 0; s < invRes.steps.length; s++) {
      const step = invRes.steps[s];
      const meta = step.opMeta;
      if (!meta) continue;
      if (meta.kind !== "SWAP" && meta.kind !== "SCALE" && meta.kind !== "ADD_MULTIPLE") {
        continue;
      }
      stepCounter++;
      const fwdElem = buildElementaryFromMeta(n, meta);
      const invMeta = invertOpMeta(meta);
      const invElem = buildElementaryFromMeta(n, invMeta);

      forwardFactors.push(Object.freeze({
        stepIndex: stepCounter,
        symbol: `E_${stepCounter}`,
        opLabel: fwdElem.opLabel,
        plainOp: fwdElem.plainOp,
        opMeta: fwdElem.opMeta,
        matrix: fwdElem.matrix
      }));

      factors.push(Object.freeze({
        stepIndex: stepCounter,
        symbol: `E_${stepCounter}^-1`,
        opLabel: invElem.opLabel,
        plainOp: invElem.plainOp,
        opMeta: invElem.opMeta,
        matrix: invElem.matrix,
        forwardSymbol: `E_${stepCounter}`,
        forwardOpLabel: fwdElem.opLabel,
        forwardPlainOp: fwdElem.plainOp,
        forwardOpMeta: fwdElem.opMeta,
        forwardMatrix: fwdElem.matrix
      }));
    }

    const isIdentity = stepCounter === 0;
    const inverseProductFactors = Object.freeze(forwardFactors.slice().reverse());
    const message = isIdentity
      ? `Matrix is already the identity matrix I_${n} -> 0 elementary row operations required.`
      : `Factored A into ${stepCounter} elementary ${stepCounter === 1 ? "matrix" : "matrices"}: ${factors.map((f) => f.opLabel).join(" * ")}.`;

    return Object.freeze({
      invertible: true,
      isInvertible: true,
      isSingular: false,
      isIdentity,
      status: "nonsingular",
      badge: "Nonsingular",
      n,
      rank: n,
      operationCount: stepCounter,
      factors: Object.freeze(factors),
      forwardFactors: Object.freeze(forwardFactors),
      inverseProductFactors,
      matrix: invRes.matrix,
      inverse: invRes.inverse,
      culpritRows: Object.freeze([]),
      culpritCols: Object.freeze([]),
      hasZeroRowOrCol: false,
      errorCode: null,
      error: null,
      message,
      steps: invRes.steps
    });
  }

  const api = Object.freeze({
    inspectZeroRowOrCol,
    solveHomogeneous,
    invertOpMeta,
    buildElementaryFromMeta,
    invertMatrix,
    solveByInverse,
    factorElementary
  });

  if (isNode) module.exports = api;
  else { root.LASS = root.LASS || {}; root.LASS.inversion = api; }
})(typeof globalThis !== "undefined" ? globalThis : window);
