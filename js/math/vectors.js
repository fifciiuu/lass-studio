// @ts-check
/**
 * LASS Studio — Vector Operations, Inner Products & Inequalities Kernel (js/math/vectors.js)
 * L1.1 Q^n vector space arithmetic, RREF linear combinations, and symmetric parallelism;
 * L1.2 dot product, ExactRadical norms/scaling, angles, exact inequalities, and AST delegation.
 * Pure math only: zero DOM access, zero window.*, zero JSON.stringify.
 */
(function (root) {
  "use strict";

  const isNode = typeof module !== "undefined" && module.exports;
  const { Fraction, ExactRadical, ERROR_CODES, createError } =
    isNode ? require("../core/fraction.js") : root.LASS.fraction;
  const parser = isNode ? require("../core/parser.js") : root.LASS.parser;
  const gaussJordan = isNode ? require("./gaussJordan.js") : root.LASS.gaussJordan;

  /**
   * @typedef {Fraction | bigint | number} ScalarInput
   * @typedef {Array<ScalarInput>} VectorInput
   */

  /** Normalize v = [v_1, ..., v_n] into a fresh exact Fraction[] in Q^n (n >= 1). @param {VectorInput} v @returns {Fraction[]} */
  function toVector(v) {
    if (!Array.isArray(v) || v.length === 0) throw createError(ERROR_CODES.INVALID_INPUT, "Vector must be a non-empty 1D array.");
    return v.map((entry) => {
      if (Array.isArray(entry)) throw createError(ERROR_CODES.INVALID_INPUT, "Vector entries must be scalar values.");
      return entry instanceof Fraction ? entry : Fraction.from(entry);
    });
  }

  /** Assert dim(u) === dim(v) in Q^n. @param {Fraction[]} u @param {Fraction[]} v */
  function assertSameDimension(u, v) {
    if (u.length !== v.length) throw createError(ERROR_CODES.DIMENSION_MISMATCH, `Vector dimensions must match (got ${u.length} and ${v.length}).`);
  }

  /** Zero vector: 0_n = [0, ..., 0] in Q^n for integer n >= 1. @param {number} n @returns {Fraction[]} */
  function zeroVector(n) {
    if (typeof n !== "number" || !Number.isInteger(n) || n < 1) throw createError(ERROR_CODES.INVALID_INPUT, "Vector dimension n must be a positive integer.");
    return Array.from({ length: n }, () => Fraction.ZERO);
  }

  /** Standard unit vector e_i in Q^n (1 <= i <= n): (e_i)_k = delta_{ik}. @param {number} n @param {number} i @returns {Fraction[]} */
  function standardUnitVector(n, i) {
    if (typeof n !== "number" || !Number.isInteger(n) || n < 1) throw createError(ERROR_CODES.INVALID_INPUT, "Vector dimension n must be a positive integer.");
    if (typeof i !== "number" || !Number.isInteger(i) || i < 1 || i > n) throw createError(ERROR_CODES.INVALID_INPUT, `Unit vector index i must satisfy 1 <= i <= ${n}.`);
    return Array.from({ length: n }, (_, idx) => (idx === i - 1 ? Fraction.ONE : Fraction.ZERO));
  }

  /** Zero-vector predicate: v = 0_n iff v_k = 0 for all 1 <= k <= n. @param {VectorInput} v @returns {boolean} */
  function isZeroVector(v) { return toVector(v).every((c) => c.isZero()); }

  /** Additive inverse: -v = [-v_1, ..., -v_n]. @param {VectorInput} v @returns {Fraction[]} */
  function negate(v) { return toVector(v).map((c) => c.neg()); }

  /** Component-wise addition: u + v = [u_1 + v_1, ..., u_n + v_n]. @param {VectorInput} u @param {VectorInput} v @returns {Fraction[]} */
  function add(u, v) {
    const vecU = toVector(u), vecV = toVector(v);
    assertSameDimension(vecU, vecV);
    return vecU.map((c, idx) => c.add(vecV[idx]));
  }

  /** Component-wise subtraction: u - v = [u_1 - v_1, ..., u_n - v_n]. @param {VectorInput} u @param {VectorInput} v @returns {Fraction[]} */
  function subtract(u, v) {
    const vecU = toVector(u), vecV = toVector(v);
    assertSameDimension(vecU, vecV);
    return vecU.map((c, idx) => c.sub(vecV[idx]));
  }

  /** Scalar multiplication: c * v = [c * v_1, ..., c * v_n]. @param {ScalarInput} c @param {VectorInput} v @returns {Fraction[]} */
  function scalarMultiply(c, v) {
    const scalar = Fraction.from(c);
    return toVector(v).map((x) => scalar.mul(x));
  }

  /** Explicit linear combination: sum_{j=1}^k c_j v_j. @param {Array<[ScalarInput, VectorInput] | { scalar: ScalarInput, vector: VectorInput }>} terms @returns {Fraction[]} */
  function combine(terms) {
    if (!Array.isArray(terms) || terms.length === 0) throw createError(ERROR_CODES.INVALID_INPUT, "Linear combination requires at least one term.");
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

  /** Order-sensitive equality: u = v iff dim(u) = dim(v) and u_k = v_k for all k. @param {VectorInput} u @param {VectorInput} v @returns {boolean} */
  function equals(u, v) {
    const vecU = toVector(u), vecV = toVector(v);
    return vecU.length === vecV.length && vecU.every((c, idx) => c.equals(vecV[idx]));
  }

  /** Linear combination solver via RREF on [v_1 | ... | v_k | b] (V c = b), setting free c_f = 0. @param {VectorInput[]} vectors @param {VectorInput} target */
  function checkLinearCombination(vectors, target) {
    if (!Array.isArray(vectors) || vectors.length === 0) throw createError(ERROR_CODES.INVALID_INPUT, "At least one generator vector is required.");
    const vecB = toVector(target);
    const dim = vecB.length;
    const colsVecs = vectors.map((v) => {
      const parsed = toVector(v);
      if (parsed.length !== dim) throw createError(ERROR_CODES.DIMENSION_MISMATCH, `All generator vectors and target must have dimension ${dim}.`);
      return parsed;
    });
    const k = colsVecs.length;
    const augmentedMatrix = Array.from({ length: dim }, (_, r) => [...colsVecs.map((col) => col[r]), vecB[r]]);
    const rrefMatrix = gaussJordan.rref(augmentedMatrix);
    /** @type {number[]} */
    const pivotRowByCol = new Array(k).fill(-1);
    let rank = 0;
    let inconsistent = false;
    for (let r = 0; r < dim; r++) {
      let lead = -1;
      for (let c = 0; c <= k; c++) { if (!rrefMatrix[r][c].isZero()) { lead = c; break; } }
      if (lead === k) { inconsistent = true; break; }
      if (lead !== -1) { pivotRowByCol[lead] = r; rank++; }
    }
    /** @type {number[]} */
    const freeIndices = [];
    for (let c = 0; c < k; c++) { if (pivotRowByCol[c] === -1) freeIndices.push(c); }
    if (inconsistent) {
      return Object.freeze({ isLinearCombination: false, coefficients: null, isUnique: false, freeIndices: Object.freeze(freeIndices), rank, augmentedMatrix, rrefMatrix });
    }
    const coefficients = Array.from({ length: k }, (_, c) => (pivotRowByCol[c] === -1 ? Fraction.ZERO : rrefMatrix[pivotRowByCol[c]][k]));
    return Object.freeze({ isLinearCombination: true, coefficients: Object.freeze(coefficients), isUnique: freeIndices.length === 0, freeIndices: Object.freeze(freeIndices), rank, augmentedMatrix, rrefMatrix });
  }

  /** Symmetric parallelism: u || v iff u = 0, v = 0, or u_k * v_p - v_k * u_p = 0 at pivot u_p != 0. @param {VectorInput} u @param {VectorInput} v */
  function isParallel(u, v) {
    const vecU = toVector(u), vecV = toVector(v);
    assertSameDimension(vecU, vecV);
    let pivot = -1;
    for (let i = 0; i < vecU.length; i++) { if (!vecU[i].isZero()) { pivot = i; break; } }
    if (pivot === -1 || vecV.every((c) => c.isZero())) {
      return Object.freeze({ isParallel: true, direction: "zero", scale: null, label: "Parallel — Zero Vector" });
    }
    if (vecV[pivot].isZero()) return Object.freeze({ isParallel: false, direction: "none", scale: null, label: "Not Parallel" });
    for (let k = 0; k < vecU.length; k++) {
      if (!vecU[k].mul(vecV[pivot]).equals(vecV[k].mul(vecU[pivot]))) {
        return Object.freeze({ isParallel: false, direction: "none", scale: null, label: "Not Parallel" });
      }
    }
    const sameDir = vecU[pivot].mul(vecV[pivot]).isPositive();
    return Object.freeze({ isParallel: true, direction: sameDir ? "same" : "opposite", scale: vecV[pivot].div(vecU[pivot]), label: sameDir ? "Parallel — Same Direction" : "Parallel — Opposite Direction" });
  }

  /** Euclidean dot product: u . v = sum_{i=1}^n u_i * v_i in Q. @param {VectorInput} u @param {VectorInput} v @returns {Fraction} */
  function dotProduct(u, v) {
    const vecU = toVector(u), vecV = toVector(v);
    assertSameDimension(vecU, vecV);
    let acc = Fraction.ZERO;
    for (let i = 0; i < vecU.length; i++) acc = acc.add(vecU[i].mul(vecV[i]));
    return acc;
  }

  /** Squared Euclidean norm: ||u||^2 = u . u = sum_{i=1}^n u_i^2 in Q. @param {VectorInput} u @returns {Fraction} */
  function normSquared(u) {
    const vecU = toVector(u);
    return dotProduct(vecU, vecU);
  }

  /** Exact Euclidean norm: ||u|| = sqrt(u . u) = c * sqrt(r). @param {VectorInput} u */
  function norm(u) {
    return ExactRadical.fromFraction(normSquared(u));
  }

  /**
   * Scale nonzero vector u to length k >= 0: (k / ||u||) u = (k / (c * r)) * sqrt(r) * u where ||u|| = c * sqrt(r).
   * @param {VectorInput} u @param {ScalarInput} k
   */
  function scaleToLength(u, k) {
    const vecU = toVector(u);
    const len = Fraction.from(k);
    if (len.isNegative()) throw createError(ERROR_CODES.INVALID_INPUT, "Target length k must be non-negative.");
    const uSq = dotProduct(vecU, vecU);
    if (uSq.isZero()) throw createError(ERROR_CODES.ZERO_VECTOR, "Cannot normalize or scale the zero vector.");
    const normU = ExactRadical.fromFraction(uSq);
    const scaleCoef = len.div(normU.coef.mul(new Fraction(normU.radical, 1n)));
    const scaleRad = len.isZero() ? 1n : normU.radical;
    const comps = vecU.map((entry) => ExactRadical.fromTerms(entry.mul(scaleCoef), scaleRad));
    const isRational = comps.every((c) => c.isRational);
    return Object.freeze({
      kind: "vector", dim: comps.length, isExact: true, isRational, isFallback: false,
      fractions: isRational ? Object.freeze(comps.map((c) => c.coef)) : null,
      components: Object.freeze(comps), approx: Object.freeze(comps.map((c) => c.approx)),
      text: `[${comps.map((c) => c.text).join(", ")}]`,
      scaleFactor: ExactRadical.fromTerms(scaleCoef, scaleRad), originalNorm: normU, targetLength: len
    });
  }

  /** Unit vector in direction of nonzero u: u / ||u|| (length k = 1). @param {VectorInput} u */
  function normalize(u) { return scaleToLength(u, Fraction.ONE); }

  /** Orthogonality predicate: u _|_ v iff u . v = 0. @param {VectorInput} u @param {VectorInput} v @returns {boolean} */
  function isOrthogonal(u, v) { return dotProduct(u, v).isZero(); }

  /**
   * Angle theta = arccos((u . v) / (||u|| ||v||)) in [0, pi] for nonzero u, v.
   * Uses exact Fraction short-circuits for 0 deg, 90 deg, and 180 deg, and clamps cosTheta to [-1, 1].
   * @param {VectorInput} u @param {VectorInput} v
   */
  function angleBetween(u, v) {
    const vecU = toVector(u), vecV = toVector(v);
    assertSameDimension(vecU, vecV);
    const uSq = dotProduct(vecU, vecU), vSq = dotProduct(vecV, vecV);
    if (uSq.isZero() || vSq.isZero()) throw createError(ERROR_CODES.ZERO_VECTOR, "Angle is undefined for the zero vector.");
    const dot = dotProduct(vecU, vecV);
    const dotSq = dot.mul(dot), prodSq = uSq.mul(vSq);
    const cosMag = ExactRadical.fromFraction(dotSq.div(prodSq));
    const cosExact = dot.isNegative() ? ExactRadical.fromTerms(cosMag.coef.neg(), cosMag.radical, cosMag.radicandSq) : cosMag;
    const isCollinear = dotSq.equals(prodSq);
    let cosTheta, radians, degrees;
    if (dot.isZero()) {
      cosTheta = 0; radians = Math.PI / 2; degrees = 90;
    } else if (isCollinear && dot.isPositive()) {
      cosTheta = 1; radians = 0; degrees = 0;
    } else if (isCollinear) {
      cosTheta = -1; radians = Math.PI; degrees = 180;
    } else {
      const rawCos = (dot.isNegative() ? -1 : 1) * Math.sqrt(Math.max(0, dotSq.div(prodSq).toNumber()));
      cosTheta = Math.max(-1, Math.min(1, rawCos));
      radians = Math.acos(cosTheta);
      degrees = (radians * 180) / Math.PI;
    }
    const classification = dot.isZero() ? "right" : (dot.isPositive() ? "acute" : "obtuse");
    return Object.freeze({ dot, cosExact, cosTheta, radians, angle: radians, degrees, classification, isOrthogonal: dot.isZero(), isCollinear });
  }

  /** Cauchy-Schwarz via exact Fraction squaring: (u . v)^2 <= ||u||^2 * ||v||^2 (equality iff ===). @param {VectorInput} u @param {VectorInput} v */
  function verifyCauchySchwarz(u, v) {
    const vecU = toVector(u), vecV = toVector(v);
    assertSameDimension(vecU, vecV);
    const dot = dotProduct(vecU, vecV);
    const lhsSq = dot.mul(dot), rhsSq = dotProduct(vecU, vecU).mul(dotProduct(vecV, vecV));
    const cmp = lhsSq.cmp(rhsSq);
    return Object.freeze({
      holds: cmp <= 0, isEquality: cmp === 0, dot, lhsSq, rhsSq,
      lhs: ExactRadical.fromFraction(lhsSq), rhs: ExactRadical.fromFraction(rhsSq)
    });
  }

  /**
   * Triangle Inequality via exact Fraction squaring: let d = ||u + v||^2 - ||u||^2 - ||v||^2.
   * If d < 0 -> holds: true, isEquality: false; if d >= 0 -> d^2 <= 4 * ||u||^2 * ||v||^2 (equality iff ===).
   * @param {VectorInput} u @param {VectorInput} v
   */
  function verifyTriangleInequality(u, v) {
    const vecU = toVector(u), vecV = toVector(v);
    assertSameDimension(vecU, vecV);
    const sumVec = add(vecU, vecV);
    const sumNormSq = dotProduct(sumVec, sumVec), uNormSq = dotProduct(vecU, vecU), vNormSq = dotProduct(vecV, vecV);
    const d = sumNormSq.sub(uNormSq).sub(vNormSq);
    const dSq = d.mul(d), rhsSq = new Fraction(4n, 1n).mul(uNormSq).mul(vNormSq);
    const holds = d.isNegative() ? true : dSq.cmp(rhsSq) <= 0;
    const isEquality = !d.isNegative() && dSq.equals(rhsSq);
    return Object.freeze({
      holds, isEquality, d, dSq, rhsSq,
      sumNorm: ExactRadical.fromFraction(sumNormSq), uNorm: ExactRadical.fromFraction(uNormSq), vNorm: ExactRadical.fromFraction(vNormSq)
    });
  }

  /** Pythagorean check: u . v = 0 <=> ||u + v||^2 = ||u||^2 + ||v||^2. @param {VectorInput} u @param {VectorInput} v */
  function verifyPythagorean(u, v) {
    const vecU = toVector(u), vecV = toVector(v);
    assertSameDimension(vecU, vecV);
    const dot = dotProduct(vecU, vecV);
    const sumVec = add(vecU, vecV);
    const lhsSq = dotProduct(sumVec, sumVec), uNormSq = dotProduct(vecU, vecU), vNormSq = dotProduct(vecV, vecV);
    const rhsSq = uNormSq.add(vNormSq);
    const orth = dot.isZero(), holds = lhsSq.equals(rhsSq);
    return Object.freeze({ holds, isOrthogonal: orth, equivalenceHolds: orth === holds, dot, lhsSq, rhsSq, uNormSq, vNormSq });
  }

  /** Evaluate L1.2 algebraic vector/norm expression via parser.js AST evaluator. @param {string} expr @param {Record<string, any[]>} [namedVectors={}] */
  function evaluateExpression(expr, namedVectors = {}) {
    if (namedVectors === null || typeof namedVectors !== "object" || Array.isArray(namedVectors)) {
      throw createError(ERROR_CODES.INVALID_INPUT, "namedVectors must be a plain object mapping u, v, w, z to vectors.");
    }
    return parser.evaluateExpression(expr, namedVectors);
  }

  const api = Object.freeze({
    toVector, zeroVector, standardUnitVector, isZeroVector,
    negate, add, subtract, sub: subtract, scalarMultiply, combine,
    equals, checkLinearCombination, isParallel,
    dotProduct, dot: dotProduct, normSquared, norm, scaleToLength, normalize,
    isOrthogonal, angleBetween, verifyCauchySchwarz, verifyTriangleInequality,
    verifyPythagorean, evaluateExpression
  });

  if (isNode) module.exports = api;
  else { root.LASS = root.LASS || {}; root.LASS.vectors = api; }
})(typeof globalThis !== "undefined" ? globalThis : window);
