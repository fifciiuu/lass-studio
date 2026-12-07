// @ts-check
/**
 * LASS Studio — Exact BigInt Rational & Radical Core (js/core/fraction.js)
 * Strictly BigInt numerator/denominator, frozen value objects, zero JSON.stringify.
 */
(function (root) {
  "use strict";

  const isNode = typeof module !== "undefined" && module.exports;

  /** @readonly */
  const ERROR_CODES = Object.freeze({
    INVALID_INPUT: "INVALID_INPUT",
    DIVIDE_BY_ZERO: "DIVIDE_BY_ZERO",
    DIMENSION_MISMATCH: "DIMENSION_MISMATCH",
    SCALAR_VECTOR_ADD: "SCALAR_VECTOR_ADD",
    ZERO_VECTOR: "ZERO_VECTOR",
    NOT_SQUARE: "NOT_SQUARE",
    INVALID_EXPONENT: "INVALID_EXPONENT",
    SINGULAR_MATRIX: "SINGULAR_MATRIX",
    DUPLICATE_X_VALUES: "DUPLICATE_X_VALUES",
    UNSUPPORTED_METHOD_SIZE: "UNSUPPORTED_METHOD_SIZE",
    SIZE_LIMIT_EXCEEDED: "SIZE_LIMIT_EXCEEDED"
  });

  class LassError extends Error {
    /** @param {LassErrorCode} code @param {string} message */
    constructor(code, message) {
      super(message);
      this.name = "LassError";
      /** @type {LassErrorCode} */
      this.code = code;
    }
  }

  /** @param {LassErrorCode} code @param {string} message @returns {LassError} */
  function createError(code, message) {
    return new LassError(code, message);
  }

  /** Exact absolute value: |n| = n if n >= 0, else -n. @param {bigint} n @returns {bigint} */
  function absBigInt(n) {
    if (typeof n !== "bigint") throw createError(ERROR_CODES.INVALID_INPUT, "absBigInt expects a BigInt.");
    return n < 0n ? -n : n;
  }

  /** Unsigned Euclidean GCD: gcd(|a|, |b|), with gcd(0n, 0n) = 1n. @param {bigint} a @param {bigint} b @returns {bigint} */
  function gcdBigInt(a, b) {
    if (typeof a !== "bigint" || typeof b !== "bigint") {
      throw createError(ERROR_CODES.INVALID_INPUT, "gcdBigInt expects BigInt arguments.");
    }
    let x = absBigInt(a);
    let y = absBigInt(b);
    if (x === 0n && y === 0n) return 1n;
    while (y !== 0n) {
      const r = x % y;
      x = y;
      y = r;
    }
    return x;
  }

  /** Bit-length: floor(log2(|n|)) + 1 for n != 0, and 0 for 0n. @param {bigint} n @returns {number} */
  function bitLen(n) {
    const a = absBigInt(n);
    return a === 0n ? 0 : a.toString(2).length;
  }

  /** Newton integer square root: floor(sqrt(n)) via x_{k+1} = floor((x_k + floor(n/x_k))/2). @param {bigint} n @returns {bigint} */
  function isqrt(n) {
    if (typeof n !== "bigint" || n < 0n) {
      throw createError(ERROR_CODES.INVALID_INPUT, "isqrt requires a non-negative BigInt.");
    }
    if (n < 2n) return n;
    let x0 = 1n << ((BigInt(bitLen(n)) + 1n) >> 1n);
    let x1 = (x0 + n / x0) >> 1n;
    while (x1 < x0) {
      x0 = x1;
      x1 = (x0 + n / x0) >> 1n;
    }
    return x0;
  }

  /** Convert BigInt or safe integer Number to BigInt, rejecting floats. @param {bigint | number} val @returns {bigint} */
  function toBigIntStrict(val) {
    if (typeof val === "bigint") return val;
    if (typeof val === "number" && Number.isSafeInteger(val)) return BigInt(val);
    throw createError(ERROR_CODES.INVALID_INPUT, "Expected BigInt or safe integer.");
  }

  /** Immutable exact rational p/q in lowest terms with num, den in BigInt and den > 0n. */
  class Fraction {
    /** @param {bigint | number} num @param {bigint | number} [den=1n] */
    constructor(num, den = 1n) {
      let n = toBigIntStrict(num);
      let d = toBigIntStrict(den);
      if (d === 0n) throw createError(ERROR_CODES.DIVIDE_BY_ZERO, "Fraction denominator cannot be zero.");
      if (d < 0n) { n = -n; d = -d; }
      if (n === 0n) {
        /** @type {bigint} */ this.num = 0n;
        /** @type {bigint} */ this.den = 1n;
      } else {
        const g = gcdBigInt(n, d);
        this.num = n / g;
        this.den = d / g;
      }
      Object.freeze(this);
    }

    /** @param {Fraction | bigint | number} x @param {bigint | number} [den] @returns {Fraction} */
    static from(x, den) {
      if (x instanceof Fraction) return den === undefined ? x : x.div(new Fraction(den, 1n));
      return new Fraction(x, den === undefined ? 1n : den);
    }

    isZero() { return this.num === 0n; }
    isOne() { return this.num === 1n && this.den === 1n; }
    isNegOne() { return this.num === -1n && this.den === 1n; }
    isInteger() { return this.den === 1n; }
    isNegative() { return this.num < 0n; }
    isPositive() { return this.num > 0n; }
    /** @returns {-1 | 0 | 1} */
    sign() { return this.num === 0n ? 0 : (this.num < 0n ? -1 : 1); }
    /** -(p/q) = (-p)/q */
    neg() { return new Fraction(-this.num, this.den); }
    /** |p/q| = |p|/q */
    abs() { return this.num < 0n ? new Fraction(-this.num, this.den) : this; }
    /** (p/q)^-1 = q/p */
    inv() {
      if (this.num === 0n) throw createError(ERROR_CODES.DIVIDE_BY_ZERO, "Cannot invert zero.");
      return new Fraction(this.den, this.num);
    }
    /** (a/b) + (c/d) = (ad + bc)/(bd) @param {Fraction | bigint | number} other */
    add(other) {
      const b = Fraction.from(other);
      return new Fraction(this.num * b.den + b.num * this.den, this.den * b.den);
    }
    /** (a/b) - (c/d) = (ad - bc)/(bd) @param {Fraction | bigint | number} other */
    sub(other) {
      const b = Fraction.from(other);
      return new Fraction(this.num * b.den - b.num * this.den, this.den * b.den);
    }
    /** (a/b) * (c/d) = (ac)/(bd) @param {Fraction | bigint | number} other */
    mul(other) {
      const b = Fraction.from(other);
      return new Fraction(this.num * b.num, this.den * b.den);
    }
    /** (a/b) / (c/d) = (ad)/(bc) @param {Fraction | bigint | number} other */
    div(other) {
      const b = Fraction.from(other);
      if (b.num === 0n) throw createError(ERROR_CODES.DIVIDE_BY_ZERO, "Division by zero.");
      return new Fraction(this.num * b.den, this.den * b.num);
    }
    /** (a/b)^k for integer k @param {bigint | number} exp */
    pow(exp) {
      const e = toBigIntStrict(exp);
      if (this.num === 0n && e === 0n) throw createError(ERROR_CODES.INVALID_EXPONENT, "0^0 is undefined.");
      if (e === 0n) return Fraction.ONE;
      if (e < 0n) {
        if (this.num === 0n) throw createError(ERROR_CODES.DIVIDE_BY_ZERO, "Zero to negative power.");
        return new Fraction(this.den ** (-e), this.num ** (-e));
      }
      return new Fraction(this.num ** e, this.den ** e);
    }
    /** @param {Fraction | bigint | number} other */
    equals(other) {
      const b = Fraction.from(other);
      return this.num === b.num && this.den === b.den;
    }
    /** Sign of (ad - bc) @param {Fraction | bigint | number} other @returns {-1 | 0 | 1} */
    cmp(other) {
      const b = Fraction.from(other);
      const lhs = this.num * b.den;
      const rhs = b.num * this.den;
      return lhs < rhs ? -1 : (lhs > rhs ? 1 : 0);
    }
    toString() {
      return this.den === 1n ? this.num.toString() : `${this.num.toString()}/${this.den.toString()}`;
    }
    /** 4-quadrant overflow-safe conversion p/q -> IEEE-754 double via ~56-bit shifted quotient. */
    toNumber() {
      if (this.num === 0n) return 0;
      const sign = this.num < 0n ? -1 : 1;
      const absNum = absBigInt(this.num);
      const absDen = absBigInt(this.den);
      const diff = bitLen(absNum) - bitLen(absDen);
      if (diff > 1024) return sign * Infinity;
      if (diff < -1076) return 0;
      const k = 56 - diff;
      const q = k >= 0 ? (absNum << BigInt(k)) / absDen : absNum / (absDen << BigInt(-k));
      const scaled = k > 1000
        ? Number(q) * Math.pow(2, -500) * Math.pow(2, 500 - k)
        : Number(q) * Math.pow(2, -k);
      const res = sign * scaled;
      return res === 0 ? 0 : res;
    }
  }

  Fraction.ZERO = new Fraction(0n, 1n);
  Fraction.ONE = new Fraction(1n, 1n);
  Fraction.NEG_ONE = new Fraction(-1n, 1n);

  /** Factor n = sq^2 * rem via exact isqrt, powers of 4, and odd d <= 100000n. @param {bigint} n */
  function extractSquare(n) {
    const r0 = isqrt(n);
    if (r0 * r0 === n) return { sq: r0, rem: 1n };
    let sq = 1n;
    let rem = n;
    while (rem % 4n === 0n) { sq *= 2n; rem /= 4n; }
    for (let d = 3n; d <= 100000n && d * d <= rem; d += 2n) {
      const d2 = d * d;
      if (rem % d2 === 0n) {
        do { sq *= d; rem /= d2; } while (rem % d2 === 0n);
        const rk = isqrt(rem);
        if (rk * rk === rem) { sq *= rk; rem = 1n; break; }
      }
    }
    return { sq, rem };
  }

  const ExactRadical = Object.freeze({
    /** Build frozen c * sqrt(r) for rational c and square-free r >= 1n. @param {Fraction} coef @param {bigint} radical @param {Fraction} [radicandSqOpt] @returns {ExactRadical} */
    fromTerms(coef, radical, radicandSqOpt) {
      if (!(coef instanceof Fraction) || typeof radical !== "bigint" || radical < 1n) {
        throw createError(ERROR_CODES.INVALID_INPUT, "Invalid ExactRadical terms.");
      }
      if (coef.isZero()) {
        return Object.freeze({ radicandSq: Fraction.ZERO, coef: Fraction.ZERO, radical: 1n, isRational: true, approx: 0, text: "0" });
      }
      if (radical === 1n) {
        return Object.freeze({ radicandSq: radicandSqOpt || coef.mul(coef), coef, radical: 1n, isRational: true, approx: coef.toNumber(), text: coef.toString() });
      }
      const radicandSq = radicandSqOpt || coef.mul(coef).mul(new Fraction(radical, 1n));
      const sqNum = radicandSq.toNumber();
      const approx = Number.isFinite(sqNum) && sqNum > 0
        ? coef.sign() * Math.sqrt(sqNum)
        : coef.toNumber() * Math.sqrt(new Fraction(radical, 1n).toNumber());
      const p = coef.num;
      const prefix = p === 1n ? "" : (p === -1n ? "-" : p.toString());
      const suffix = coef.den === 1n ? "" : `/${coef.den.toString()}`;
      return Object.freeze({
        radicandSq, coef, radical, isRational: false,
        approx: approx === 0 ? 0 : approx,
        text: `${prefix}sqrt(${radical.toString()})${suffix}`
      });
    },

    /** Simplify sqrt(a/b) with a = s_a^2*r_a, b = s_b^2*r_b -> (s_a/(s_b*r_b))*sqrt(r_a*r_b). @param {Fraction | bigint | number} f @returns {ExactRadical} */
    fromFraction(f) {
      const frac = Fraction.from(f);
      if (frac.num < 0n) throw createError(ERROR_CODES.INVALID_INPUT, "Square root of negative number is not real.");
      if (frac.num === 0n) return ExactRadical.fromTerms(Fraction.ZERO, 1n, Fraction.ZERO);
      const fa = extractSquare(frac.num);
      const fb = extractSquare(frac.den);
      return ExactRadical.fromTerms(new Fraction(fa.sq, fb.sq * fb.rem), fa.rem * fb.rem, frac);
    }
  });

  /** Deep snapshot of a 2D matrix into a fresh rectangular Fraction[][]. @param {Array<Array<Fraction | bigint | number>>} M */
  function cloneMatrix(M) {
    if (!Array.isArray(M) || M.length === 0 || !Array.isArray(M[0]) || M[0].length === 0) {
      throw createError(ERROR_CODES.INVALID_INPUT, "Matrix must be a non-empty 2D array.");
    }
    const cols = M[0].length;
    return M.map((row) => {
      if (!Array.isArray(row) || row.length !== cols) {
        throw createError(ERROR_CODES.INVALID_INPUT, "Matrix rows must have equal length.");
      }
      return row.map((cell) => (cell instanceof Fraction ? cell : Fraction.from(cell)));
    });
  }

  const api = Object.freeze({
    ERROR_CODES, LassError, createError, absBigInt, gcdBigInt, bitLen, isqrt, Fraction, ExactRadical, cloneMatrix
  });

  if (isNode) module.exports = api;
  else { root.LASS = root.LASS || {}; root.LASS.fraction = api; }
})(typeof globalThis !== "undefined" ? globalThis : window);
