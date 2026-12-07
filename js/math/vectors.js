// @ts-check
/**
 * LASS Studio — Vector Operations & Linear Combinations Kernel (js/math/vectors.js)
 * Lesson 1.1 exact Q^n vector arithmetic, RREF linear combinations, and symmetric parallelism.
 * Pure math only: zero DOM access, zero JSON.stringify, zero L1.2 inner-product features.
 */
(function (root) {
  "use strict";

  const isNode = typeof module !== "undefined" && module.exports;
  const { Fraction, ERROR_CODES, createError } = isNode ? require("../core/fraction.js") : root.LASS.fraction;
  const gaussJordan = isNode ? require("./gaussJordan.js") : root.LASS.gaussJordan;

  /**
   * @typedef {Fraction | bigint | number} ScalarInput
   * @typedef {Array<ScalarInput>} VectorInput
   */

  /** Normalize v = [v_1, ..., v_n] into a fresh exact Fraction[] vector in Q^n (n >= 1). @param {VectorInput} v @returns {Fraction[]} */
  function toVector(v) {
    if (!Array.isArray(v) || v.length === 0) {
      throw createError(ERROR_CODES.INVALID_INPUT, "Vector must be a non-empty 1D array.");
    }
    return v.map((entry) => {
      if (Array.isArray(entry)) throw createError(ERROR_CODES.INVALID_INPUT, "Vector entries must be scalar values.");
      return entry instanceof Fraction ? entry : Fraction.from(entry);
    });
  }

  /** Assert dim(u) === dim(v) in Q^n. @param {Fraction[]} u @param {Fraction[]} v */
  function assertSameDimension(u, v) {
    if (u.length !== v.length) {
      throw createError(ERROR_CODES.DIMENSION_MISMATCH, `Vector dimensions must match (got ${u.length} and ${v.length}).`);
    }
  }

  /** Zero vector: 0_n = [0, 0, ..., 0] in Q^n for integer n >= 1. @param {number} n @returns {Fraction[]} */
  function zeroVector(n) {
    if (typeof n !== "number" || !Number.isInteger(n) || n < 1) {
      throw createError(ERROR_CODES.INVALID_INPUT, "Vector dimension n must be a positive integer.");
    }
    return Array.from({ length: n }, () => Fraction.ZERO);
  }

  /** Standard unit vector e_i in Q^n (1-based 1 <= i <= n): (e_i)_k = delta_{ik}. @param {number} n @param {number} i @returns {Fraction[]} */
  function standardUnitVector(n, i) {
    if (typeof n !== "number" || !Number.isInteger(n) || n < 1) {
      throw createError(ERROR_CODES.INVALID_INPUT, "Vector dimension n must be a positive integer.");
    }
    if (typeof i !== "number" || !Number.isInteger(i) || i < 1 || i > n) {
      throw createError(ERROR_CODES.INVALID_INPUT, `Unit vector index i must satisfy 1 <= i <= ${n}.`);
    }
    return Array.from({ length: n }, (_, idx) => (idx === i - 1 ? Fraction.ONE : Fraction.ZERO));
  }

  /** Zero-vector predicate: v = 0_n iff v_k = 0 for all 1 <= k <= n. @param {VectorInput} v @returns {boolean} */
  function isZeroVector(v) {
    return toVector(v).every((c) => c.isZero());
  }

  /** Additive inverse (negative vector): -v = [-v_1, -v_2, ..., -v_n]. @param {VectorInput} v @returns {Fraction[]} */
  function negate(v) {
    return toVector(v).map((c) => c.neg());
  }

  /** Component-wise addition: u + v = [u_1 + v_1, ..., u_n + v_n]. @param {VectorInput} u @param {VectorInput} v @returns {Fraction[]} */
  function add(u, v) {
    const vecU = toVector(u);
    const vecV = toVector(v);
    assertSameDimension(vecU, vecV);
    return vecU.map((c, idx) => c.add(vecV[idx]));
  }

  /** Component-wise subtraction: u - v = u + (-v) = [u_1 - v_1, ..., u_n - v_n]. @param {VectorInput} u @param {VectorInput} v @returns {Fraction[]} */
  function subtract(u, v) {
    const vecU = toVector(u);
    const vecV = toVector(v);
    assertSameDimension(vecU, vecV);
    return vecU.map((c, idx) => c.sub(vecV[idx]));
  }

  /** Scalar multiplication: c * v = [c * v_1, ..., c * v_n]. @param {ScalarInput} c @param {VectorInput} v @returns {Fraction[]} */
  function scalarMultiply(c, v) {
    const scalar = Fraction.from(c);
    return toVector(v).map((x) => scalar.mul(x));
  }

  /**
   * Explicit linear combination: sum_{j=1}^k c_j v_j = c_1 v_1 + ... + c_k v_k.
   * @param {Array<[ScalarInput, VectorInput] | { scalar: ScalarInput, vector: VectorInput }>} terms
   * @returns {Fraction[]}
   */
  function combine(terms) {
    if (!Array.isArray(terms) || terms.length === 0) {
      throw createError(ERROR_CODES.INVALID_INPUT, "Linear combination requires at least one term.");
    }
    /** @type {Fraction[] | null} */
    let acc = null;
    for (let j = 0; j < terms.length; j++) {
      const item = terms[j];
      if (!item || typeof item !== "object") throw createError(ERROR_CODES.INVALID_INPUT, "Invalid linear combination term.");
      const scaled = Array.isArray(item) ? scalarMultiply(item[0], item[1]) : scalarMultiply(item.scalar, item.vector);
      acc = acc === null ? scaled : add(acc, scaled);
    }
    return /** @type {Fraction[]} */ (acc);
  }

  /** Order-sensitive equality: u = v iff dim(u) = dim(v) = n and u_k = v_k for all 1 <= k <= n. @param {VectorInput} u @param {VectorInput} v @returns {boolean} */
  function equals(u, v) {
    const vecU = toVector(u);
    const vecV = toVector(v);
    return vecU.length === vecV.length && vecU.every((c, idx) => c.equals(vecV[idx]));
  }

  /**
   * Linear combination check via gaussJordan.rref() on [v_1 | ... | v_k | b] (V c = b).
   * Setting free variables c_f = 0 guarantees trivial c_i = 0 whenever b = 0_n.
   * @param {VectorInput[]} vectors
   * @param {VectorInput} target
   */
  function checkLinearCombination(vectors, target) {
    if (!Array.isArray(vectors) || vectors.length === 0) {
      throw createError(ERROR_CODES.INVALID_INPUT, "At least one generator vector is required.");
    }
    const vecB = toVector(target);
    const dim = vecB.length;
    const colsVecs = vectors.map((v) => {
      const parsed = toVector(v);
      if (parsed.length !== dim) {
        throw createError(ERROR_CODES.DIMENSION_MISMATCH, `All generator vectors and target must have dimension ${dim}.`);
      }
      return parsed;
    });

    const k = colsVecs.length;
    const augmentedMatrix = Array.from({ length: dim }, (_, r) => {
      const row = colsVecs.map((colVec) => colVec[r]);
      row.push(vecB[r]);
      return row;
    });

    const rrefMatrix = gaussJordan.rref(augmentedMatrix);
    /** @type {number[]} */
    const pivotRowByCol = new Array(k).fill(-1);
    let rank = 0;
    let inconsistent = false;

    for (let r = 0; r < dim; r++) {
      let lead = -1;
      for (let c = 0; c <= k; c++) {
        if (!rrefMatrix[r][c].isZero()) { lead = c; break; }
      }
      if (lead === k) { inconsistent = true; break; }
      if (lead !== -1) { pivotRowByCol[lead] = r; rank++; }
    }

    /** @type {number[]} */
    const freeIndices = [];
    for (let c = 0; c < k; c++) {
      if (pivotRowByCol[c] === -1) freeIndices.push(c);
    }

    if (inconsistent) {
      return Object.freeze({
        isLinearCombination: false, coefficients: null, isUnique: false,
        freeIndices: Object.freeze(freeIndices), rank, augmentedMatrix, rrefMatrix
      });
    }

    const coefficients = Array.from({ length: k }, (_, c) => (
      pivotRowByCol[c] === -1 ? Fraction.ZERO : rrefMatrix[pivotRowByCol[c]][k]
    ));
    return Object.freeze({
      isLinearCombination: true, coefficients: Object.freeze(coefficients), isUnique: freeIndices.length === 0,
      freeIndices: Object.freeze(freeIndices), rank, augmentedMatrix, rrefMatrix
    });
  }

  /**
   * Symmetric parallelism check without naive division:
   * u || v iff u = 0, v = 0, or u_k * v_p - v_k * u_p = 0 for all 1 <= k <= n at pivot u_p != 0.
   * Zero-vector matches return isParallel: true and label "Parallel — Zero Vector".
   * @param {VectorInput} u
   * @param {VectorInput} v
   */
  function isParallel(u, v) {
    const vecU = toVector(u);
    const vecV = toVector(v);
    assertSameDimension(vecU, vecV);

    let pivot = -1;
    for (let i = 0; i < vecU.length; i++) {
      if (!vecU[i].isZero()) { pivot = i; break; }
    }
    if (pivot === -1 || vecV.every((c) => c.isZero())) {
      return Object.freeze({ isParallel: true, direction: "zero", scale: null, label: "Parallel — Zero Vector" });
    }
    if (vecV[pivot].isZero()) {
      return Object.freeze({ isParallel: false, direction: "none", scale: null, label: "Not Parallel" });
    }
    for (let k = 0; k < vecU.length; k++) {
      if (!vecU[k].mul(vecV[pivot]).equals(vecV[k].mul(vecU[pivot]))) {
        return Object.freeze({ isParallel: false, direction: "none", scale: null, label: "Not Parallel" });
      }
    }
    const sameDir = vecU[pivot].mul(vecV[pivot]).isPositive();
    return Object.freeze({
      isParallel: true,
      direction: sameDir ? "same" : "opposite",
      scale: vecV[pivot].div(vecU[pivot]),
      label: sameDir ? "Parallel — Same Direction" : "Parallel — Opposite Direction"
    });
  }

  const api = Object.freeze({
    toVector, zeroVector, standardUnitVector, isZeroVector,
    negate, add, subtract, sub: subtract, scalarMultiply, combine,
    equals, checkLinearCombination, isParallel
  });

  if (isNode) module.exports = api;
  else { root.LASS = root.LASS || {}; root.LASS.vectors = api; }
})(typeof globalThis !== "undefined" ? globalThis : window);
