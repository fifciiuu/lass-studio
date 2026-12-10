// @ts-check
/**
 * LASS Studio — Applications: Exact Interest Growth Simulator (js/math/applications.js)
 * Discrete 2x2 linear dynamical system in exact BigInt Fraction arithmetic:
 *   Compound recurrence: v_t = C * v_{t-1} + u_t,  C = [[1, 0], [r, 1 + r]],  det(C) = 1 + r
 *   Simple recurrence:   s_t = S * s_{t-1} + u_t,  S = [[1, 0], [r, 1]],      det(S) = 1
 * Pure math module: zero DOM access, zero window.* access, zero JSON.stringify.
 */
(function (root) {
  "use strict";

  const isNode = typeof module !== "undefined" && module.exports;
  const {
    Fraction, ERROR_CODES, createError, bitLen
  } = isNode ? require("../core/fraction.js") : root.LASS.fraction;
  const parserApi = isNode
    ? require("../core/parser.js")
    : (root.LASS && root.LASS.parser ? root.LASS.parser : null);

  const HUNDRED = new Fraction(100n, 1n);
  const MAX_EXACT_DISPLAY_LEN = 14;

  /** @readonly */
  const LIMITS = Object.freeze({
    MIN_N: 1,
    MAX_N: 50,
    MIN_RATE_PCT: 0,
    MAX_RATE_PCT: 50,
    MIN_PRINCIPAL: 0,
    MAX_PRINCIPAL: 100000000,
    MIN_DEPOSIT: 0,
    MAX_DEPOSIT: 10000000,
    MAX_EXACT_DISPLAY_LEN
  });

  const MIN_RATE_FRAC = new Fraction(BigInt(LIMITS.MIN_RATE_PCT), 1n);
  const MAX_RATE_FRAC = new Fraction(BigInt(LIMITS.MAX_RATE_PCT), 1n);
  const MIN_PRINCIPAL_FRAC = new Fraction(BigInt(LIMITS.MIN_PRINCIPAL), 1n);
  const MAX_PRINCIPAL_FRAC = new Fraction(BigInt(LIMITS.MAX_PRINCIPAL), 1n);
  const MIN_DEPOSIT_FRAC = new Fraction(BigInt(LIMITS.MIN_DEPOSIT), 1n);
  const MAX_DEPOSIT_FRAC = new Fraction(BigInt(LIMITS.MAX_DEPOSIT), 1n);

  /**
   * Convert a Fraction, BigInt, safe integer Number, or rational/decimal string to an exact Fraction.
   * Rejects raw IEEE-754 floats, booleans, null/undefined, and malformed strings with INVALID_INPUT.
   * @param {any} raw
   * @param {string} label
   * @returns {any}
   */
  function toExactFraction(raw, label) {
    if (raw instanceof Fraction) return raw;
    if (typeof raw === "bigint") return new Fraction(raw, 1n);
    if (typeof raw === "number") {
      if (!Number.isSafeInteger(raw)) {
        throw createError(
          ERROR_CODES.INVALID_INPUT,
          `${label} must be an exact safe integer, BigInt, Fraction, or numeric string.`
        );
      }
      return new Fraction(BigInt(raw), 1n);
    }
    if (typeof raw === "string") {
      if (!parserApi || typeof parserApi.parse !== "function") {
        throw createError(ERROR_CODES.INVALID_INPUT, `Numeric parser unavailable for string ${label}.`);
      }
      return parserApi.parse(raw);
    }
    throw createError(ERROR_CODES.INVALID_INPUT, `${label} must be a valid rational quantity.`);
  }

  /**
   * Parse and assert exact closed-interval bound minFrac <= x <= maxFrac in Q.
   * @param {any} raw
   * @param {string} label
   * @param {any} minFrac
   * @param {any} maxFrac
   * @returns {any}
   */
  function validateBoundedFraction(raw, label, minFrac, maxFrac) {
    const val = toExactFraction(raw, label);
    if (val.cmp(minFrac) < 0 || val.cmp(maxFrac) > 0) {
      throw createError(
        ERROR_CODES.INVALID_INPUT,
        `${label} must satisfy ${minFrac.toString()} <= ${label} <= ${maxFrac.toString()}.`
      );
    }
    return val;
  }

  /**
   * Parse and assert exact integer year/horizon k in Z with minInt <= k <= maxInt (den === 1n).
   * @param {any} raw
   * @param {string} label
   * @param {number} minInt
   * @param {number} maxInt
   * @returns {number}
   */
  function validateExactIntegerBound(raw, label, minInt, maxInt) {
    const val = toExactFraction(raw, label);
    if (!val.isInteger()) {
      throw createError(ERROR_CODES.INVALID_INPUT, `${label} must be an exact integer (den === 1n).`);
    }
    if (val.num < BigInt(minInt) || val.num > BigInt(maxInt)) {
      throw createError(
        ERROR_CODES.INVALID_INPUT,
        `${label} must be an integer satisfying ${minInt} <= ${label} <= ${maxInt}.`
      );
    }
    return Number(val.num);
  }

  /**
   * Exact 2x2 determinant: det([[a, b], [c, d]]) = a*d - b*c.
   * @param {ReadonlyArray<ReadonlyArray<any>>} M
   * @returns {any}
   */
  function det2x2(M) {
    return M[0][0].mul(M[1][1]).sub(M[0][1].mul(M[1][0]));
  }

  /**
   * Deeply freeze a 2x2 Fraction matrix [[m00, m01], [m10, m11]].
   * @param {any} m00
   * @param {any} m01
   * @param {any} m10
   * @param {any} m11
   * @returns {ReadonlyArray<ReadonlyArray<any>>}
   */
  function freeze2x2(m00, m01, m10, m11) {
    return Object.freeze([
      Object.freeze([m00, m01]),
      Object.freeze([m10, m11])
    ]);
  }

  /**
   * Build frozen 2x2 compound and simple transition matrices for annual percentage rate rPct:
   *   r = rPct / 100
   *   C = [[1, 0], [r, 1 + r]],  det(C) = 1 * (1 + r) - 0 * r = 1 + r
   *   S = [[1, 0], [r, 1]],      det(S) = 1 * 1 - 0 * r = 1
   * @param {any} rawRPct
   */
  function buildTransitionMatrices(rawRPct) {
    const rPct = validateBoundedFraction(rawRPct, "rPct", MIN_RATE_FRAC, MAX_RATE_FRAC);
    const r = rPct.div(HUNDRED);
    const onePlusR = Fraction.ONE.add(r);
    const C = freeze2x2(Fraction.ONE, Fraction.ZERO, r, onePlusR);
    const S = freeze2x2(Fraction.ONE, Fraction.ZERO, r, Fraction.ONE);
    const detC = det2x2(C);
    const detS = det2x2(S);
    return Object.freeze({ rPct, r, C, S, detC, detS });
  }

  /**
   * Base scheduled end-of-year deposit for Year t (1 <= t <= 50):
   *   d_base(t) = D + (t - 1) * Delta
   * @param {any} rawD
   * @param {any} rawDelta
   * @param {any} rawYear
   * @returns {any}
   */
  function baseDepositForYear(rawD, rawDelta, rawYear) {
    const D = validateBoundedFraction(rawD, "D", MIN_DEPOSIT_FRAC, MAX_DEPOSIT_FRAC);
    const Delta = validateBoundedFraction(rawDelta, "Delta", MIN_DEPOSIT_FRAC, MAX_DEPOSIT_FRAC);
    const t = validateExactIntegerBound(rawYear, "year", LIMITS.MIN_N, LIMITS.MAX_N);
    const stepIndex = new Fraction(BigInt(t - 1), 1n);
    return D.add(stepIndex.mul(Delta));
  }

  /**
   * Validate and normalize sparse non-cascading overrides map for years 1 <= t <= N.
   * Forbids overrides[0], non-positive/non-integer keys, t > N, and out-of-range amounts with INVALID_INPUT.
   * @param {any} rawOverrides
   * @param {number} N
   */
  function normalizeOverrides(rawOverrides, N) {
    if (rawOverrides === undefined) {
      return {
        overrides: Object.freeze({}),
        overrideYears: Object.freeze(/** @type {number[]} */ ([]))
      };
    }
    if (
      rawOverrides === null ||
      typeof rawOverrides !== "object" ||
      Array.isArray(rawOverrides) ||
      rawOverrides instanceof Fraction
    ) {
      throw createError(
        ERROR_CODES.INVALID_INPUT,
        "overrides must be a plain sparse object mapping year (1..N) to deposit."
      );
    }

    /** @type {Record<number, any>} */
    const map = {};
    /** @type {number[]} */
    const years = [];
    const keys = Object.keys(rawOverrides);

    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      if (!/^[1-9]\d*$/.test(key)) {
        throw createError(
          ERROR_CODES.INVALID_INPUT,
          `Invalid override key "${key}": overrides[0] and non-positive or non-integer years are forbidden.`
        );
      }
      const yr = Number(key);
      if (!Number.isSafeInteger(yr) || yr < LIMITS.MIN_N || yr > N) {
        throw createError(
          ERROR_CODES.INVALID_INPUT,
          `Override year ${key} must lie within 1..${N}.`
        );
      }
      map[yr] = validateBoundedFraction(
        rawOverrides[key],
        `overrides[${yr}]`,
        MIN_DEPOSIT_FRAC,
        MAX_DEPOSIT_FRAC
      );
      years.push(yr);
    }

    years.sort((a, b) => a - b);
    return {
      overrides: Object.freeze(map),
      overrideYears: Object.freeze(years)
    };
  }

  /**
   * Validate and normalize full simulator input parameters:
   *   1 <= N <= 50 (integer), 0 <= rPct <= 50, 0 <= P_0 <= 10^8, 0 <= D, Delta, overrides[t] <= 10^7.
   * @param {any} rawParams
   */
  function validateParams(rawParams) {
    if (rawParams === null || typeof rawParams !== "object" || Array.isArray(rawParams)) {
      throw createError(ERROR_CODES.INVALID_INPUT, "Simulation parameters must be a plain object.");
    }

    const hasP_0 = rawParams.P_0 !== undefined;
    const hasP0 = rawParams.P0 !== undefined;
    if (!hasP_0 && !hasP0) {
      throw createError(ERROR_CODES.INVALID_INPUT, "Initial principal P_0 is required.");
    }
    if (rawParams.rPct === undefined) {
      throw createError(ERROR_CODES.INVALID_INPUT, "Annual rate percentage rPct is required.");
    }
    if (rawParams.D === undefined) {
      throw createError(ERROR_CODES.INVALID_INPUT, "Base annual deposit D is required.");
    }
    if (rawParams.N === undefined) {
      throw createError(ERROR_CODES.INVALID_INPUT, "Horizon years N is required.");
    }

    const rawP = hasP_0 ? rawParams.P_0 : rawParams.P0;
    const rawDelta = rawParams.Delta !== undefined
      ? rawParams.Delta
      : (rawParams.delta !== undefined ? rawParams.delta : 0);

    const N = validateExactIntegerBound(rawParams.N, "N", LIMITS.MIN_N, LIMITS.MAX_N);
    const P_0 = validateBoundedFraction(rawP, "P_0", MIN_PRINCIPAL_FRAC, MAX_PRINCIPAL_FRAC);
    const rPct = validateBoundedFraction(rawParams.rPct, "rPct", MIN_RATE_FRAC, MAX_RATE_FRAC);
    const D = validateBoundedFraction(rawParams.D, "D", MIN_DEPOSIT_FRAC, MAX_DEPOSIT_FRAC);
    const Delta = validateBoundedFraction(rawDelta, "Delta", MIN_DEPOSIT_FRAC, MAX_DEPOSIT_FRAC);
    const { overrides, overrideYears } = normalizeOverrides(rawParams.overrides, N);
    const r = rPct.div(HUNDRED);

    return Object.freeze({
      P_0,
      P0: P_0,
      rPct,
      r,
      D,
      Delta,
      N,
      nFrac: new Fraction(BigInt(N), 1n),
      overrides,
      overrideYears
    });
  }

  /**
   * Resolve isolated non-cascading deposit schedule for years t = 1..N:
   *   d_base(t) = D + (t - 1) * Delta
   *   d_t = overrides[t] if t in overrides, else d_base(t)
   *   u_t = [d_t, 0]^T
   * @param {{ D: any, Delta?: any, delta?: any, N: any, overrides?: Record<string | number, any> }} scheduleParams
   */
  function resolveDepositSchedule(scheduleParams) {
    if (scheduleParams === null || typeof scheduleParams !== "object" || Array.isArray(scheduleParams)) {
      throw createError(ERROR_CODES.INVALID_INPUT, "Deposit schedule parameters must be an object.");
    }
    if (scheduleParams.D === undefined || scheduleParams.N === undefined) {
      throw createError(ERROR_CODES.INVALID_INPUT, "Deposit schedule requires D and N.");
    }
    const rawDelta = scheduleParams.Delta !== undefined
      ? scheduleParams.Delta
      : (scheduleParams.delta !== undefined ? scheduleParams.delta : 0);

    const N = validateExactIntegerBound(scheduleParams.N, "N", LIMITS.MIN_N, LIMITS.MAX_N);
    const D = validateBoundedFraction(scheduleParams.D, "D", MIN_DEPOSIT_FRAC, MAX_DEPOSIT_FRAC);
    const Delta = validateBoundedFraction(rawDelta, "Delta", MIN_DEPOSIT_FRAC, MAX_DEPOSIT_FRAC);
    const { overrides, overrideYears } = normalizeOverrides(scheduleParams.overrides, N);

    const entries = new Array(N);
    for (let t = 1; t <= N; t++) {
      const baseDeposit = D.add(new Fraction(BigInt(t - 1), 1n).mul(Delta));
      const isOverridden = Object.prototype.hasOwnProperty.call(overrides, t);
      const deposit = isOverridden ? overrides[t] : baseDeposit;
      entries[t - 1] = Object.freeze({
        year: t,
        baseDeposit,
        deposit,
        isOverridden,
        differsFromBase: !deposit.equals(baseDeposit),
        u: Object.freeze([deposit, Fraction.ZERO])
      });
    }

    return Object.freeze({
      D,
      Delta,
      N,
      overrides,
      overrideYears,
      entries: Object.freeze(entries)
    });
  }

  /**
   * Advance one discrete year of the 2D linear dynamical system:
   *   x_t = M * x_{t-1} + u_t,  where x = [P, I]^T and u_t = [d_t, 0]^T
   *   (M * x + u)_0 = M_{00} * P + M_{01} * I + d_t
   *   (M * x + u)_1 = M_{10} * P + M_{11} * I + 0
   * @param {ReadonlyArray<ReadonlyArray<any>>} M
   * @param {ReadonlyArray<any>} stateVec
   * @param {any} rawDeposit
   * @returns {ReadonlyArray<any>}
   */
  function stepRecurrence(M, stateVec, rawDeposit) {
    if (
      !Array.isArray(M) || M.length !== 2 ||
      !Array.isArray(M[0]) || M[0].length !== 2 ||
      !Array.isArray(M[1]) || M[1].length !== 2
    ) {
      throw createError(ERROR_CODES.INVALID_INPUT, "Transition matrix M must be 2x2.");
    }
    if (!Array.isArray(stateVec) || stateVec.length !== 2) {
      throw createError(ERROR_CODES.INVALID_INPUT, "State vector must have length 2: [P, I].");
    }
    const m00 = toExactFraction(M[0][0], "M[0][0]");
    const m01 = toExactFraction(M[0][1], "M[0][1]");
    const m10 = toExactFraction(M[1][0], "M[1][0]");
    const m11 = toExactFraction(M[1][1], "M[1][1]");
    const pPrev = toExactFraction(stateVec[0], "stateVec[0]");
    const iPrev = toExactFraction(stateVec[1], "stateVec[1]");
    const deposit = toExactFraction(rawDeposit, "deposit");

    const nextP = m00.mul(pPrev).add(m01.mul(iPrev)).add(deposit);
    const nextI = m10.mul(pPrev).add(m11.mul(iPrev));
    return Object.freeze([nextP, nextI]);
  }

  /**
   * Exact BigInt Display Guard:
   * Converts exact rational f = p/q via overflow-safe Fraction.toNumber() to 2 decimal places,
   * and returns the exact "p/q" (or integer "p") string ONLY when its formatted length <= maxExactLen
   * (default 14 chars), returning null when > maxExactLen to prevent 150-digit strings at N = 50.
   * @param {any} rawValue
   * @param {number} [maxExactLen=14]
   */
  function formatExactDisplay(rawValue, maxExactLen = MAX_EXACT_DISPLAY_LEN) {
    if (typeof maxExactLen !== "number" || !Number.isInteger(maxExactLen) || maxExactLen < 1) {
      throw createError(ERROR_CODES.INVALID_INPUT, "maxExactLen must be a positive integer.");
    }
    const value = toExactFraction(rawValue, "value");
    const rawApprox = value.toNumber();
    const approx = rawApprox === 0 ? 0 : rawApprox;

    let decimal;
    if (Number.isFinite(approx)) {
      const fixed = approx.toFixed(2);
      decimal = fixed === "-0.00" ? "0.00" : fixed;
    } else {
      decimal = approx > 0 ? "Infinity" : "-Infinity";
    }

    // Fast bit-length pre-filter: since log2(10) > 3.32, any integer with bitLen > 4 * L
    // has strictly more than L decimal digits, avoiding large BigInt base-10 string allocation.
    const bitThreshold = maxExactLen * 4;
    /** @type {string | null} */
    let exact = null;
    if (bitLen(value.num) <= bitThreshold && bitLen(value.den) <= bitThreshold) {
      const rawExact = value.toString();
      if (rawExact.length <= maxExactLen) {
        exact = rawExact;
      }
    }

    return Object.freeze({
      value,
      approx,
      decimal,
      fixed2: decimal,
      exact,
      showExact: exact !== null,
      exactOmitted: exact === null,
      isInteger: value.isInteger()
    });
  }

  /**
   * Simulate the discrete Interest Growth linear dynamical system for years t = 0..N in exact Fraction arithmetic:
   *   Initial state: v_0 = [P_0, 0]^T, s_0 = [P_0, 0]^T, B_0 = P_0
   *   For t = 1..N:
   *     d_base(t) = D + (t - 1) * Delta
   *     d_t       = overrides[t] (isolated to Year t only) or d_base(t)
   *     u_t       = [d_t, 0]^T
   *     v_t       = C * v_{t-1} + u_t,  C = [[1, 0], [r, 1 + r]],  det(C) = 1 + r
   *     s_t       = S * s_{t-1} + u_t,  S = [[1, 0], [r, 1]],      det(S) = 1
   *     B_t       = P_t + I_t,          B_t^(S) = P_t^(S) + I_t^(S)
   * @param {{
   *   P_0?: any,
   *   P0?: any,
   *   rPct: any,
   *   D: any,
   *   Delta?: any,
   *   delta?: any,
   *   N: any,
   *   overrides?: Record<string | number, any>
   * }} rawParams
   */
  function simulateInterestGrowth(rawParams) {
    const params = validateParams(rawParams);
    const { P_0, rPct, D, Delta, N, overrides, overrideYears } = params;
    const { r, C, S, detC, detS } = buildTransitionMatrices(rPct);

    const years = new Array(N + 1);
    const compoundStates = new Array(N + 1);
    const simpleStates = new Array(N + 1);
    const compoundBalances = new Array(N + 1);
    const simpleBalances = new Array(N + 1);
    const deposits = new Array(N + 1);

    // Year 0 initial state: v_0 = [P_0, 0]^T, s_0 = [P_0, 0]^T
    let vCur = Object.freeze([P_0, Fraction.ZERO]);
    let sCur = Object.freeze([P_0, Fraction.ZERO]);
    const zeroControl = Object.freeze([Fraction.ZERO, Fraction.ZERO]);
    const zeroDisplay = formatExactDisplay(Fraction.ZERO);
    const p0Display = formatExactDisplay(P_0);

    compoundStates[0] = vCur;
    simpleStates[0] = sCur;
    compoundBalances[0] = P_0;
    simpleBalances[0] = P_0;
    deposits[0] = Fraction.ZERO;

    years[0] = Object.freeze({
      year: 0,
      t: 0,
      baseDeposit: Fraction.ZERO,
      deposit: Fraction.ZERO,
      isOverridden: false,
      differsFromBase: false,
      u: zeroControl,
      v: vCur,
      s: sCur,
      P: P_0,
      I: Fraction.ZERO,
      B: P_0,
      principal: P_0,
      compoundInterest: Fraction.ZERO,
      compoundBalance: P_0,
      simplePrincipal: P_0,
      simpleInterest: Fraction.ZERO,
      simpleBalance: P_0,
      compoundingAdvantage: Fraction.ZERO,
      display: Object.freeze({
        baseDeposit: zeroDisplay,
        deposit: zeroDisplay,
        principal: p0Display,
        compoundInterest: zeroDisplay,
        compoundBalance: p0Display,
        simpleInterest: zeroDisplay,
        simpleBalance: p0Display,
        compoundingAdvantage: zeroDisplay
      })
    });

    let maxCompoundBalance = P_0;
    let maxSimpleBalance = P_0;

    for (let t = 1; t <= N; t++) {
      const baseDeposit = D.add(new Fraction(BigInt(t - 1), 1n).mul(Delta));
      const isOverridden = Object.prototype.hasOwnProperty.call(overrides, t);
      const deposit = isOverridden ? overrides[t] : baseDeposit;
      const uVec = Object.freeze([deposit, Fraction.ZERO]);

      vCur = stepRecurrence(C, vCur, deposit);
      sCur = stepRecurrence(S, sCur, deposit);

      const principal = vCur[0];
      const compoundInterest = vCur[1];
      const compoundBalance = principal.add(compoundInterest);
      const simplePrincipal = sCur[0];
      const simpleInterest = sCur[1];
      const simpleBalance = simplePrincipal.add(simpleInterest);
      const compoundingAdvantage = compoundBalance.sub(simpleBalance);

      if (compoundBalance.cmp(maxCompoundBalance) > 0) maxCompoundBalance = compoundBalance;
      if (simpleBalance.cmp(maxSimpleBalance) > 0) maxSimpleBalance = simpleBalance;

      compoundStates[t] = vCur;
      simpleStates[t] = sCur;
      compoundBalances[t] = compoundBalance;
      simpleBalances[t] = simpleBalance;
      deposits[t] = deposit;

      const baseDepDisplay = formatExactDisplay(baseDeposit);
      const depDisplay = isOverridden ? formatExactDisplay(deposit) : baseDepDisplay;

      years[t] = Object.freeze({
        year: t,
        t,
        baseDeposit,
        deposit,
        isOverridden,
        differsFromBase: !deposit.equals(baseDeposit),
        u: uVec,
        v: vCur,
        s: sCur,
        P: principal,
        I: compoundInterest,
        B: compoundBalance,
        principal,
        compoundInterest,
        compoundBalance,
        simplePrincipal,
        simpleInterest,
        simpleBalance,
        compoundingAdvantage,
        display: Object.freeze({
          baseDeposit: baseDepDisplay,
          deposit: depDisplay,
          principal: formatExactDisplay(principal),
          compoundInterest: formatExactDisplay(compoundInterest),
          compoundBalance: formatExactDisplay(compoundBalance),
          simpleInterest: formatExactDisplay(simpleInterest),
          simpleBalance: formatExactDisplay(simpleBalance),
          compoundingAdvantage: formatExactDisplay(compoundingAdvantage)
        })
      });
    }

    const finalYear = years[N];
    const totalDeposits = finalYear.principal.sub(P_0);

    const summary = Object.freeze({
      horizonYears: N,
      initialPrincipal: P_0,
      totalDeposits,
      totalPrincipal: finalYear.principal,
      finalCompoundState: finalYear.v,
      finalSimpleState: finalYear.s,
      totalCompoundInterest: finalYear.compoundInterest,
      finalCompoundBalance: finalYear.compoundBalance,
      totalSimpleInterest: finalYear.simpleInterest,
      finalSimpleBalance: finalYear.simpleBalance,
      compoundingAdvantage: finalYear.compoundingAdvantage,
      maxCompoundBalance,
      maxSimpleBalance,
      overrideCount: overrideYears.length,
      overrideYears,
      display: Object.freeze({
        initialPrincipal: p0Display,
        totalDeposits: formatExactDisplay(totalDeposits),
        totalPrincipal: finalYear.display.principal,
        totalCompoundInterest: finalYear.display.compoundInterest,
        finalCompoundBalance: finalYear.display.compoundBalance,
        totalSimpleInterest: finalYear.display.simpleInterest,
        finalSimpleBalance: finalYear.display.simpleBalance,
        compoundingAdvantage: finalYear.display.compoundingAdvantage,
        r: formatExactDisplay(r),
        detC: formatExactDisplay(detC),
        detS: formatExactDisplay(detS)
      })
    });

    return Object.freeze({
      params,
      r,
      C,
      S,
      detC,
      detS,
      years: Object.freeze(years),
      compoundStates: Object.freeze(compoundStates),
      simpleStates: Object.freeze(simpleStates),
      compoundBalances: Object.freeze(compoundBalances),
      simpleBalances: Object.freeze(simpleBalances),
      deposits: Object.freeze(deposits),
      summary
    });
  }

  const api = Object.freeze({
    LIMITS,
    MAX_EXACT_DISPLAY_LEN,
    buildTransitionMatrices,
    baseDepositForYear,
    resolveDepositSchedule,
    stepRecurrence,
    validateParams,
    formatExactDisplay,
    simulateInterestGrowth
  });

  if (isNode) module.exports = api;
  else { root.LASS = root.LASS || {}; root.LASS.applications = api; }
})(typeof globalThis !== "undefined" ? globalThis : window);
