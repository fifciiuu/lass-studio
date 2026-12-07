// @ts-check
/**
 * LASS Studio — Lesson 1.3 Exact Matrix Operations, Powers & Classification (js/math/matrices.js)
 * Pure BigInt Fraction matrix algebra: zero DOM access, zero JSON.stringify.
 */
(function (root) {
  "use strict";

  const isNode = typeof module !== "undefined" && module.exports;
  const {
    Fraction, ERROR_CODES, createError
  } = isNode ? require("../core/fraction.js") : root.LASS.fraction;

  const MAX_MATRIX_DIM = 64;
  const MAX_MATRIX_EXPONENT = 12;

  /** @readonly */
  const MATRIX_CLASS_TAGS = Object.freeze([
    "Zero", "Square", "Upper Triangular", "Lower Triangular", "Diagonal", "Symmetric", "Identity"
  ]);

  /** Validate A in Q^{m x n} (1 <= m <= maxRows, 1 <= n <= maxCols) and clone to exact Fraction[][]. @param {Array<Array<any>>} A @param {{ maxRows?: number, maxCols?: number }} [options] @returns {any[][]} */
  function validateMatrix(A, options) {
    if (!Array.isArray(A) || A.length === 0 || !Array.isArray(A[0]) || A[0].length === 0) {
      throw createError(ERROR_CODES.INVALID_INPUT, "Matrix must be a non-empty 2D rectangular array.");
    }
    const maxRows = options && options.maxRows !== undefined ? options.maxRows : MAX_MATRIX_DIM;
    const maxCols = options && options.maxCols !== undefined ? options.maxCols : MAX_MATRIX_DIM;
    if (!Number.isInteger(maxRows) || maxRows < 1 || !Number.isInteger(maxCols) || maxCols < 1) {
      throw createError(ERROR_CODES.INVALID_INPUT, "Matrix dimension bounds must be positive integers.");
    }
    const rows = A.length;
    const cols = A[0].length;
    for (let r = 0; r < rows; r++) {
      if (!Array.isArray(A[r]) || A[r].length !== cols) {
        throw createError(ERROR_CODES.INVALID_INPUT, "All matrix rows must have identical length.");
      }
    }
    if (rows > maxRows || cols > maxCols) {
      throw createError(ERROR_CODES.SIZE_LIMIT_EXCEEDED, `Matrix size ${rows}x${cols} exceeds limit ${maxRows}x${maxCols}.`);
    }
    /** @type {any[][]} */
    const out = new Array(rows);
    for (let r = 0; r < rows; r++) {
      const row = new Array(cols);
      for (let c = 0; c < cols; c++) {
        const cell = A[r][c];
        row[c] = cell instanceof Fraction ? cell : Fraction.from(cell);
      }
      out[r] = row;
    }
    return out;
  }

  /** Shape descriptor (m, n) for A in Q^{m x n}. @param {Array<Array<any>>} A */
  function dimensions(A) {
    const M = validateMatrix(A);
    return { rows: M.length, cols: M[0].length, isSquare: M.length === M[0].length };
  }

  /** Exact equality: A = B iff A, B in Q^{m x n} and a_{ij} = b_{ij} for all i, j. @param {Array<Array<any>>} A @param {Array<Array<any>>} B @returns {boolean} */
  function equals(A, B) {
    const M1 = validateMatrix(A);
    const M2 = validateMatrix(B);
    if (M1.length !== M2.length || M1[0].length !== M2[0].length) return false;
    for (let r = 0; r < M1.length; r++) {
      for (let c = 0; c < M1[0].length; c++) {
        if (!M1[r][c].equals(M2[r][c])) return false;
      }
    }
    return true;
  }

  /** Zero matrix O_{m x n} in Q^{m x n} with (O)_{ij} = 0. @param {number} rows @param {number} cols @returns {any[][]} */
  function zeroMatrix(rows, cols) {
    if (typeof rows !== "number" || !Number.isInteger(rows) || rows < 1 ||
        typeof cols !== "number" || !Number.isInteger(cols) || cols < 1) {
      throw createError(ERROR_CODES.INVALID_INPUT, "Matrix dimensions must be positive integers.");
    }
    if (rows > MAX_MATRIX_DIM || cols > MAX_MATRIX_DIM) {
      throw createError(ERROR_CODES.SIZE_LIMIT_EXCEEDED, `Zero matrix ${rows}x${cols} exceeds limit ${MAX_MATRIX_DIM}.`);
    }
    return Array.from({ length: rows }, () => Array.from({ length: cols }, () => Fraction.ZERO));
  }

  /** Identity matrix I_n in Q^{n x n} with (I_n)_{ij} = delta_{ij} (1 if i = j, 0 if i != j). @param {number} n @returns {any[][]} */
  function identity(n) {
    if (typeof n !== "number" || !Number.isInteger(n) || n < 1) {
      throw createError(ERROR_CODES.INVALID_INPUT, "Identity dimension n must be a positive integer.");
    }
    if (n > MAX_MATRIX_DIM) {
      throw createError(ERROR_CODES.SIZE_LIMIT_EXCEEDED, `Identity size ${n}x${n} exceeds limit ${MAX_MATRIX_DIM}.`);
    }
    return Array.from({ length: n }, (_, r) =>
      Array.from({ length: n }, (__, c) => (r === c ? Fraction.ONE : Fraction.ZERO))
    );
  }

  /** Matrix transpose A^T in Q^{n x m} with (A^T)_{ij} = a_{ji} for A in Q^{m x n}. @param {Array<Array<any>>} A @returns {any[][]} */
  function transpose(A) {
    const M = validateMatrix(A);
    return Array.from({ length: M[0].length }, (_, c) =>
      Array.from({ length: M.length }, (__, r) => M[r][c])
    );
  }

  /** Additive inverse -A in Q^{m x n} with (-A)_{ij} = -a_{ij}. @param {Array<Array<any>>} A @returns {any[][]} */
  function negate(A) {
    return validateMatrix(A).map((row) => row.map((cell) => cell.neg()));
  }

  /** Scalar product cA in Q^{m x n} with (cA)_{ij} = c * a_{ij}. @param {any} c @param {Array<Array<any>>} A @returns {any[][]} */
  function scalarMultiply(c, A) {
    const scalar = Fraction.from(c);
    return validateMatrix(A).map((row) => row.map((cell) => scalar.mul(cell)));
  }

  /** Entrywise sum A + B in Q^{m x n} with (A + B)_{ij} = a_{ij} + b_{ij}. @param {Array<Array<any>>} A @param {Array<Array<any>>} B @returns {any[][]} */
  function add(A, B) {
    const M1 = validateMatrix(A);
    const M2 = validateMatrix(B);
    if (M1.length !== M2.length || M1[0].length !== M2[0].length) {
      throw createError(ERROR_CODES.DIMENSION_MISMATCH, "Matrix addition requires identical dimensions.");
    }
    return M1.map((row, r) => row.map((cell, c) => cell.add(M2[r][c])));
  }

  /** Entrywise difference A - B in Q^{m x n} with (A - B)_{ij} = a_{ij} - b_{ij}. @param {Array<Array<any>>} A @param {Array<Array<any>>} B @returns {any[][]} */
  function subtract(A, B) {
    const M1 = validateMatrix(A);
    const M2 = validateMatrix(B);
    if (M1.length !== M2.length || M1[0].length !== M2[0].length) {
      throw createError(ERROR_CODES.DIMENSION_MISMATCH, "Matrix subtraction requires identical dimensions.");
    }
    return M1.map((row, r) => row.map((cell, c) => cell.sub(M2[r][c])));
  }

  /** Linear combination (cA +/- dB)_{ij} = c*a_{ij} +/- d*b_{ij} (or sum_k c_k A_k for 1-arg term list). @param {any} cOrTerms @param {Array<Array<any>>} [A] @param {any} [d] @param {Array<Array<any>>} [B] @param {"+" | "-" | "\u2212" | boolean} [op="+"] @returns {any[][]} */
  function linearCombination(cOrTerms, A, d, B, op = "+") {
    if (A === undefined) {
      if (!Array.isArray(cOrTerms) || cOrTerms.length === 0) {
        throw createError(ERROR_CODES.INVALID_INPUT, "Linear combination requires at least one [scalar, matrix] term.");
      }
      let acc = null;
      for (let k = 0; k < cOrTerms.length; k++) {
        const pair = cOrTerms[k];
        if (!Array.isArray(pair) || pair.length !== 2) {
          throw createError(ERROR_CODES.INVALID_INPUT, "Each linear combination term must be [scalar, matrix].");
        }
        const scaled = scalarMultiply(pair[0], pair[1]);
        acc = acc === null ? scaled : add(acc, scaled);
      }
      return /** @type {any[][]} */ (acc);
    }
    if (B === undefined || d === undefined) {
      throw createError(ERROR_CODES.INVALID_INPUT, "linearCombination expects (c, A, d, B[, op]).");
    }
    const sc = Fraction.from(cOrTerms);
    const sd = Fraction.from(d);
    const M1 = validateMatrix(/** @type {Array<Array<any>>} */ (A));
    const M2 = validateMatrix(/** @type {Array<Array<any>>} */ (B));
    if (M1.length !== M2.length || M1[0].length !== M2[0].length) {
      throw createError(ERROR_CODES.DIMENSION_MISMATCH, "Linear combination cA +/- dB requires identical matrix dimensions.");
    }
    if (op !== "+" && op !== "-" && op !== "\u2212" && typeof op !== "boolean") {
      throw createError(ERROR_CODES.INVALID_INPUT, "Linear combination operator must be '+' or '-'.");
    }
    const effD = (op === "-" || op === "\u2212" || op === true) ? sd.neg() : sd;
    return M1.map((row, r) => row.map((cell, c) => sc.mul(cell).add(effD.mul(M2[r][c]))));
  }

  /** Matrix product AB in Q^{m x n} with (AB)_{ij} = sum_{k=1}^{p} a_{ik}*b_{kj} for A in Q^{m x p}, B in Q^{p x n}. @param {Array<Array<any>>} A @param {Array<Array<any>>} B @returns {any[][]} */
  function multiply(A, B) {
    const M1 = validateMatrix(A);
    const M2 = validateMatrix(B);
    const m = M1.length;
    const p = M1[0].length;
    if (p !== M2.length) {
      throw createError(ERROR_CODES.DIMENSION_MISMATCH, `Cannot multiply ${m}x${p} matrix by ${M2.length}x${M2[0].length} matrix.`);
    }
    const n = M2[0].length;
    return Array.from({ length: m }, (_, i) =>
      Array.from({ length: n }, (__, j) => {
        let sum = Fraction.ZERO;
        for (let k = 0; k < p; k++) sum = sum.add(M1[i][k].mul(M2[k][j]));
        return sum;
      })
    );
  }

  /** Side-by-side product comparison AB vs BA with compatibility flags and equality check (AB = BA). @param {Array<Array<any>>} A @param {Array<Array<any>>} B */
  function compareProducts(A, B) {
    const M1 = validateMatrix(A);
    const M2 = validateMatrix(B);
    const m = M1.length, n = M1[0].length, p = M2.length, q = M2[0].length;
    const abCompatible = n === p;
    const baCompatible = q === m;
    const AB = abCompatible ? multiply(M1, M2) : null;
    const BA = baCompatible ? multiply(M2, M1) : null;
    const sameProductDimensions = AB !== null && BA !== null && AB.length === BA.length && AB[0].length === BA[0].length;
    const areEqual = sameProductDimensions && equals(/** @type {any[][]} */ (AB), /** @type {any[][]} */ (BA));
    return {
      dimA: { rows: m, cols: n }, dimB: { rows: p, cols: q },
      abCompatible, baCompatible, bothCompatible: abCompatible && baCompatible,
      AB, BA, sameProductDimensions, areEqual, commutes: areEqual
    };
  }

  /** Matrix power A^k = A*A*...*A (k factors) for square A in Q^{n x n}, exact integer 1 <= k <= 12 (A^0 undefined). @param {Array<Array<any>>} A @param {number | bigint | any} k @returns {any[][]} */
  function power(A, k) {
    const M = validateMatrix(A);
    if (M.length !== M[0].length) {
      throw createError(ERROR_CODES.NOT_SQUARE, "Matrix power A^k is defined only for square matrices.");
    }
    let exp = -1;
    if (typeof k === "number" && Number.isInteger(k)) exp = k;
    else if (typeof k === "bigint" && k >= 1n && k <= BigInt(MAX_MATRIX_EXPONENT)) exp = Number(k);
    else if (k instanceof Fraction && k.isInteger() && k.num >= 1n && k.num <= BigInt(MAX_MATRIX_EXPONENT)) exp = Number(k.num);
    if (exp < 1 || exp > MAX_MATRIX_EXPONENT) {
      throw createError(ERROR_CODES.INVALID_EXPONENT, `Matrix exponent k must be an integer 1 <= k <= ${MAX_MATRIX_EXPONENT} (A^0 is undefined).`);
    }
    /** @type {any[][] | null} */
    let result = null;
    let base = M;
    let e = exp;
    while (e > 0) {
      if ((e & 1) === 1) result = result === null ? base : multiply(result, base);
      e >>= 1;
      if (e > 0) base = multiply(base, base);
    }
    return /** @type {any[][]} */ (result);
  }

  /** Non-exclusive matrix classification (zero else-if chains): Zero (any m x n); Square, Upper/Lower Triangular, Diagonal, Symmetric, Identity (m = n). @param {Array<Array<any>>} A @returns {string[]} */
  function classifyMatrix(A) {
    const M = validateMatrix(A);
    const m = M.length, n = M[0].length;
    const isSquare = m === n;
    let isZero = true, isUpper = isSquare, isLower = isSquare, isDiag = isSquare, isSym = isSquare, isId = isSquare;
    for (let i = 0; i < m; i++) {
      for (let j = 0; j < n; j++) {
        const z = M[i][j].isZero();
        if (!z) isZero = false;
        if (isSquare && i > j && !z) isUpper = false;
        if (isSquare && i < j && !z) isLower = false;
        if (isSquare && i !== j && !z) isDiag = false;
        if (isSquare && i < j && !M[i][j].equals(M[j][i])) isSym = false;
        if (isSquare && ((i === j && !M[i][j].isOne()) || (i !== j && !z))) isId = false;
      }
    }
    /** @type {string[]} */
    const tags = [];
    if (isZero) tags.push("Zero");
    if (isSquare) tags.push("Square");
    if (isUpper) tags.push("Upper Triangular");
    if (isLower) tags.push("Lower Triangular");
    if (isDiag) tags.push("Diagonal");
    if (isSym) tags.push("Symmetric");
    if (isId) tags.push("Identity");
    return tags;
  }

  const api = Object.freeze({
    MAX_MATRIX_DIM, MAX_MATRIX_EXPONENT, MATRIX_CLASS_TAGS,
    validateMatrix, dimensions, equals, zeroMatrix, identity, transpose,
    negate, scalarMultiply, add, subtract, linearCombination,
    multiply, compareProducts, power, classifyMatrix
  });

  if (isNode) module.exports = api;
  else { root.LASS = root.LASS || {}; root.LASS.matrices = api; }
})(typeof globalThis !== "undefined" ? globalThis : window);