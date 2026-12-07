// @ts-check
/**
 * LASS Studio — Lesson 2.1 Gauss-Jordan Elimination, REF/RREF Auditor & Parametric Solver (js/math/gaussJordan.js)
 * Exact BigInt Fraction elimination over Q with 1-based ERO labels, frozen TimelineStep records,
 * independent R1-R4 echelon auditing, and uniform parametric linear system solving. Zero DOM access.
 */
(function (root) {
  "use strict";

  const isNode = typeof module !== "undefined" && module.exports;
  const {
    Fraction, cloneMatrix, ERROR_CODES, createError
  } = isNode ? require("../core/fraction.js") : root.LASS.fraction;

  const SHORT_FREE_PARAMS = Object.freeze(["r", "s", "t"]);

  /**
   * Deeply freeze a freshly cloned 2D Fraction matrix snapshot for TimelineStep immutability.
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
   * Build a deeply frozen TimelineStep record matching the Section 3.C contract.
   * @param {Partial<TimelineStep> & { opLabel: string, plainOp: string, opType: TimelineOpType, matrix: Fraction[][] }} fields
   * @returns {TimelineStep}
   */
  function createStep(fields) {
    const frozenMeta = fields.opMeta
      ? Object.freeze(Object.assign({}, fields.opMeta))
      : null;
    return Object.freeze({
      opLabel: fields.opLabel,
      plainOp: fields.plainOp,
      opType: fields.opType,
      opMeta: frozenMeta,
      matrix: freezeMatrixSnapshot(fields.matrix),
      splitCol: fields.splitCol === undefined ? null : fields.splitCol,
      factor: fields.factor === undefined ? Fraction.ONE : Fraction.from(fields.factor),
      changedRows: Object.freeze((fields.changedRows || []).slice()),
      changedCols: Object.freeze((fields.changedCols || []).slice()),
      culpritRows: Object.freeze((fields.culpritRows || []).slice()),
      culpritCols: Object.freeze((fields.culpritCols || []).slice()),
      note: fields.note || ""
    });
  }

  /**
   * Format 1-based Type I ERO label: E_{ij} (row interchange between rows I and J).
   * @param {number} i0 0-based row index
   * @param {number} j0 0-based row index
   * @returns {{ opLabel: string, plainOp: string }}
   */
  function formatSwapLabels(i0, j0) {
    const I = i0 + 1;
    const J = j0 + 1;
    const sub = I < 10 && J < 10 ? `${I}${J}` : `${I},${J}`;
    return {
      opLabel: `E_{${sub}}`,
      plainOp: `Swap R${I} and R${J}`
    };
  }

  /**
   * Format 1-based Type II ERO label: E_i(alpha) with R_I <- alpha*R_I (alpha != 0).
   * @param {number} i0 0-based row index
   * @param {Fraction} alpha nonzero exact scalar multiplier
   * @returns {{ opLabel: string, plainOp: string }}
   */
  function formatScaleLabels(i0, alpha) {
    const I = i0 + 1;
    const sub = I < 10 ? `${I}` : `{${I}}`;
    const coefText = alpha.isInteger() ? alpha.toString() : `(${alpha.toString()})`;
    return {
      opLabel: `E_${sub}(${alpha.toString()})`,
      plainOp: `R${I} <- ${coefText}*R${I}`
    };
  }

  /**
   * Format 1-based Type III ERO label: E_{ij}(alpha) with R_I <- R_I + alpha*R_J.
   * Elementary matrix E = I + alpha * e_{I,J} satisfies (E * M)_I = R_I + alpha * R_J.
   * @param {number} targetRow0 0-based target row index i
   * @param {number} sourceRow0 0-based source row index j
   * @param {Fraction} alpha nonzero exact scalar multiplier
   * @returns {{ opLabel: string, plainOp: string }}
   */
  function formatAddMultipleLabels(targetRow0, sourceRow0, alpha) {
    const I = targetRow0 + 1;
    const J = sourceRow0 + 1;
    const sub = I < 10 && J < 10 ? `${I}${J}` : `${I},${J}`;
    const signOp = alpha.isNegative() ? "-" : "+";
    const mag = alpha.abs();
    let termText;
    if (mag.isOne()) {
      termText = `R${J}`;
    } else if (mag.isInteger()) {
      termText = `${mag.toString()}*R${J}`;
    } else {
      termText = `(${mag.toString()})*R${J}`;
    }
    return {
      opLabel: `E_{${sub}}(${alpha.toString()})`,
      plainOp: `R${I} <- R${I} ${signOp} ${termText}`
    };
  }

  /**
   * Detect all 0-based row indices r in [M_L | M_R] where M[r][0..splitCol-1] are all 0
   * while at least one RHS entry in M[r][splitCol..cols-1] is nonzero.
   * Formula: (\forall c < splitCol: M_{r,c} = 0) \land (\exists c >= splitCol: M_{r,c} != 0).
   * @param {Fraction[][]} M
   * @param {number} splitCol
   * @returns {number[]}
   */
  function findContradictionRows(M, splitCol) {
    const rows = M.length;
    const cols = M[0].length;
    /** @type {number[]} */
    const culprits = [];
    for (let r = 0; r < rows; r++) {
      let lhsAllZero = true;
      for (let c = 0; c < splitCol; c++) {
        if (!M[r][c].isZero()) {
          lhsAllZero = false;
          break;
        }
      }
      if (!lhsAllZero) continue;
      let rhsHasNonZero = false;
      for (let c = splitCol; c < cols; c++) {
        if (!M[r][c].isZero()) {
          rhsHasNonZero = true;
          break;
        }
      }
      if (rhsHasNonZero) culprits.push(r);
    }
    return culprits;
  }

  /**
   * Build a frozen CONTRADICTION TimelineStep for the detected culprit row(s).
   * @param {Fraction[][]} M
   * @param {number} splitCol
   * @param {number[]} culpritRows
   * @returns {TimelineStep}
   */
  function buildContradictionStep(M, splitCol, culpritRows) {
    const first = culpritRows[0];
    const R = first + 1;
    const cols = M[0].length;
    let rhsVal = Fraction.ONE;
    for (let c = splitCol; c < cols; c++) {
      if (!M[first][c].isZero()) {
        rhsVal = M[first][c];
        break;
      }
    }
    return createStep({
      opLabel: "Contradiction",
      plainOp: `Contradiction in R${R} -> [0 ... 0 | ${rhsVal.toString()}]`,
      opType: "CONTRADICTION",
      opMeta: { kind: "CONTRADICTION", i: first },
      matrix: M,
      splitCol,
      culpritRows,
      note: `Row ${R} reduces to zero coefficients with nonzero constant ${rhsVal.toString()} -> no solution.`
    });
  }

  /**
   * Validate optional splitCol parameter against matrix column count.
   * @param {number | null | undefined} splitColOpt
   * @param {number} cols
   * @returns {number | null}
   */
  function normalizeSplitCol(splitColOpt, cols) {
    if (splitColOpt === undefined || splitColOpt === null) return null;
    if (typeof splitColOpt !== "number" || !Number.isInteger(splitColOpt) || splitColOpt < 0 || splitColOpt > cols) {
      throw createError(ERROR_CODES.INVALID_INPUT, "splitCol must be an integer between 0 and matrix column count.");
    }
    return splitColOpt;
  }

  /**
   * Shared exact elimination engine for Gaussian (REF) and Gauss-Jordan (RREF) reduction over Q.
   * Elementary row ops:
   *   (1) E_{ij}:         R_i -> R_j, R_j -> R_i
   *   (2) E_i(alpha):     R_i <- alpha * R_i, where alpha = p^{-1}
   *   (3) E_{ij}(alpha):  R_i <- R_i + alpha * R_j, where alpha = -M_{i,col}
   * @param {Array<Array<Fraction | bigint | number>>} matrix
   * @param {{ mode: "REF" | "RREF", splitCol?: number | null, stopOnContradiction?: boolean, pivotLimit?: number }} cfg
   */
  function eliminateInternal(matrix, cfg) {
    const M = cloneMatrix(matrix);
    const rows = M.length;
    const cols = M[0].length;
    const splitCol = normalizeSplitCol(cfg.splitCol, cols);
    const stopOnContradiction = Boolean(cfg.stopOnContradiction && splitCol !== null && splitCol > 0 && splitCol < cols);
    const maxPivotCol = cfg.pivotLimit !== undefined
      ? Math.min(cfg.pivotLimit, cols)
      : (stopOnContradiction && splitCol !== null ? splitCol : cols);

    /** @type {number[]} */
    const pivotCols = [];
    /** @type {TimelineStep[]} */
    const steps = [
      createStep({
        opLabel: "Initial Matrix",
        plainOp: "Initial matrix",
        opType: "INIT",
        opMeta: { kind: "INIT", i: 0 },
        matrix: M,
        splitCol,
        note: "Starting matrix."
      })
    ];

    if (stopOnContradiction && splitCol !== null) {
      const initCulprits = findContradictionRows(M, splitCol);
      if (initCulprits.length > 0) {
        steps.push(buildContradictionStep(M, splitCol, initCulprits));
        return {
          matrix: M,
          pivotCols,
          freeCols: [],
          rank: 0,
          consistent: false,
          culpritRows: initCulprits,
          steps
        };
      }
    }

    let pivotRow = 0;
    for (let col = 0; col < maxPivotCol && pivotRow < rows; col++) {
      // Deterministic pivot selection: first nonzero entry at or below pivotRow
      let sel = -1;
      for (let r = pivotRow; r < rows; r++) {
        if (!M[r][col].isZero()) {
          sel = r;
          break;
        }
      }
      if (sel === -1) continue;

      if (sel !== pivotRow) {
        const tmp = M[pivotRow];
        M[pivotRow] = M[sel];
        M[sel] = tmp;
        const swapText = formatSwapLabels(pivotRow, sel);
        steps.push(createStep({
          opLabel: swapText.opLabel,
          plainOp: swapText.plainOp,
          opType: "SWAP",
          opMeta: { kind: "SWAP", i: pivotRow, j: sel },
          matrix: M,
          splitCol,
          changedRows: [pivotRow, sel],
          note: `Move nonzero pivot into row ${pivotRow + 1}, column ${col + 1}.`
        }));
      }

      const pivotVal = M[pivotRow][col];
      if (!pivotVal.isOne()) {
        const alpha = pivotVal.inv();
        for (let c = col; c < cols; c++) {
          M[pivotRow][c] = M[pivotRow][c].mul(alpha);
        }
        const scaleText = formatScaleLabels(pivotRow, alpha);
        steps.push(createStep({
          opLabel: scaleText.opLabel,
          plainOp: scaleText.plainOp,
          opType: "SCALE",
          opMeta: { kind: "SCALE", i: pivotRow, alpha },
          matrix: M,
          splitCol,
          changedRows: [pivotRow],
          note: `Scale row ${pivotRow + 1} by ${alpha.toString()} -> leading 1 at (${pivotRow + 1}, ${col + 1}).`
        }));
      }

      // Eliminate entries below pivotRow first so inconsistent rows halt immediately
      for (let r = pivotRow + 1; r < rows; r++) {
        const entry = M[r][col];
        if (!entry.isZero()) {
          const alpha = entry.neg();
          for (let c = col; c < cols; c++) {
            M[r][c] = M[r][c].add(alpha.mul(M[pivotRow][c]));
          }
          const addText = formatAddMultipleLabels(r, pivotRow, alpha);
          steps.push(createStep({
            opLabel: addText.opLabel,
            plainOp: addText.plainOp,
            opType: "ADD_MULTIPLE",
            opMeta: { kind: "ADD_MULTIPLE", i: r, j: pivotRow, alpha },
            matrix: M,
            splitCol,
            changedRows: [r],
            note: `Eliminate entry at (${r + 1}, ${col + 1}) -> 0.`
          }));

          if (stopOnContradiction && splitCol !== null) {
            const culprits = findContradictionRows(M, splitCol);
            if (culprits.length > 0) {
              steps.push(buildContradictionStep(M, splitCol, culprits));
              pivotCols.push(col);
              return {
                matrix: M,
                pivotCols,
                freeCols: [],
                rank: pivotCols.length,
                consistent: false,
                culpritRows: culprits,
                steps
              };
            }
          }
        }
      }

      // In RREF mode, also eliminate entries above pivotRow in the current pivot column
      if (cfg.mode === "RREF") {
        for (let r = 0; r < pivotRow; r++) {
          const entry = M[r][col];
          if (!entry.isZero()) {
            const alpha = entry.neg();
            for (let c = col; c < cols; c++) {
              M[r][c] = M[r][c].add(alpha.mul(M[pivotRow][c]));
            }
            const addText = formatAddMultipleLabels(r, pivotRow, alpha);
            steps.push(createStep({
              opLabel: addText.opLabel,
              plainOp: addText.plainOp,
              opType: "ADD_MULTIPLE",
              opMeta: { kind: "ADD_MULTIPLE", i: r, j: pivotRow, alpha },
              matrix: M,
              splitCol,
              changedRows: [r],
              note: `Eliminate entry above pivot at (${r + 1}, ${col + 1}) -> 0.`
            }));
          }
        }
      }

      pivotCols.push(col);
      pivotRow++;
    }

    if (stopOnContradiction && splitCol !== null) {
      const endCulprits = findContradictionRows(M, splitCol);
      if (endCulprits.length > 0) {
        steps.push(buildContradictionStep(M, splitCol, endCulprits));
        return {
          matrix: M,
          pivotCols,
          freeCols: [],
          rank: pivotCols.length,
          consistent: false,
          culpritRows: endCulprits,
          steps
        };
      }
    }

    const pivotSet = new Set(pivotCols);
    /** @type {number[]} */
    const freeCols = [];
    const varLimit = splitCol === null ? cols : Math.min(splitCol, cols);
    for (let c = 0; c < varLimit; c++) {
      if (!pivotSet.has(c)) freeCols.push(c);
    }

    const isRrefMode = cfg.mode === "RREF";
    steps.push(createStep({
      opLabel: isRrefMode ? "RREF" : "REF",
      plainOp: isRrefMode ? "Reduced row echelon form reached" : "Row echelon form reached",
      opType: "RESULT",
      opMeta: { kind: "RESULT", i: 0 },
      matrix: M,
      splitCol,
      note: `${isRrefMode ? "Reduced row echelon form" : "Row echelon form"} reached (rank ${pivotCols.length}).`
    }));

    return {
      matrix: M,
      pivotCols,
      freeCols,
      rank: pivotCols.length,
      consistent: true,
      culpritRows: [],
      steps
    };
  }

  /**
   * Compute Row Echelon Form U = E_k ... E_1 A over Q with pivot metadata & timeline steps.
   * Satisfies echelon axioms R1, R2, and R3.
   * @param {Array<Array<Fraction | bigint | number>>} matrix
   * @param {{ splitCol?: number | null, stopOnContradiction?: boolean, pivotLimit?: number }} [options]
   */
  function refDetailed(matrix, options) {
    const res = eliminateInternal(matrix, {
      mode: "REF",
      splitCol: options && options.splitCol !== undefined ? options.splitCol : null,
      stopOnContradiction: Boolean(options && options.stopOnContradiction),
      pivotLimit: options ? options.pivotLimit : undefined
    });
    return {
      matrix: res.matrix,
      pivotCols: res.pivotCols,
      freeCols: res.freeCols,
      rank: res.rank,
      consistent: res.consistent,
      culpritRows: res.culpritRows,
      steps: res.steps
    };
  }

  /**
   * Compute Row Echelon Form A -> ref(A) as a fresh Fraction[][] matrix.
   * @param {Array<Array<Fraction | bigint | number>>} matrix
   * @returns {Fraction[][]}
   */
  function ref(matrix) {
    return refDetailed(matrix).matrix;
  }

  /**
   * Compute canonical Reduced Row Echelon Form R = E_k ... E_1 A over Q with pivot metadata & timeline steps.
   * Preserves Pass 0 signature & return contract while supporting optional contradiction halting.
   * @param {Array<Array<Fraction | bigint | number>>} matrix
   * @param {{ splitCol?: number | null, stopOnContradiction?: boolean, pivotLimit?: number }} [options]
   */
  function rrefDetailed(matrix, options) {
    const res = eliminateInternal(matrix, {
      mode: "RREF",
      splitCol: options && options.splitCol !== undefined ? options.splitCol : null,
      stopOnContradiction: Boolean(options && options.stopOnContradiction),
      pivotLimit: options ? options.pivotLimit : undefined
    });
    return {
      matrix: res.matrix,
      pivotCols: res.pivotCols,
      freeCols: res.freeCols,
      rank: res.rank,
      consistent: res.consistent,
      culpritRows: res.culpritRows,
      steps: res.steps
    };
  }

  /**
   * Compute canonical Reduced Row Echelon Form A -> rref(A) as a fresh Fraction[][] matrix.
   * @param {Array<Array<Fraction | bigint | number>>} matrix
   * @returns {Fraction[][]}
   */
  function rref(matrix) {
    return rrefDetailed(matrix).matrix;
  }

  /**
   * Audit echelon axioms R1, R2, R3, and R4 independently on an m x n matrix M:
   *   R1: All zero rows appear below all nonzero rows.
   *   R2: The first nonzero entry (leading entry) in every nonzero row is 1.
   *   R3: Across nonzero rows r_1 < r_2, leading column indices strictly increase: lead(r_1) < lead(r_2).
   *   R4: Every column containing a row's leading entry has 0 in all other rows.
   * Invariant: isREF = R1 && R2 && R3; isRREF = isREF && R4 (passing R4 alone never yields isRREF: true).
   * @param {Array<Array<Fraction | bigint | number>>} matrix
   */
  function auditREF_RREF(matrix) {
    const M = cloneMatrix(matrix);
    const rows = M.length;
    const cols = M[0].length;

    /** @type {number[]} */
    const leadingCols = [];
    for (let r = 0; r < rows; r++) {
      let lead = -1;
      for (let c = 0; c < cols; c++) {
        if (!M[r][c].isZero()) {
          lead = c;
          break;
        }
      }
      leadingCols.push(lead);
    }

    // R1: Zero rows grouped strictly at the bottom
    let r1 = true;
    let r1Reason = "All zero rows (if any) are at the bottom.";
    let firstZeroRow = -1;
    for (let r = 0; r < rows; r++) {
      if (leadingCols[r] === -1) {
        if (firstZeroRow === -1) firstZeroRow = r;
      } else if (firstZeroRow !== -1) {
        r1 = false;
        r1Reason = `Nonzero row R${r + 1} appears below zero row R${firstZeroRow + 1}.`;
        break;
      }
    }

    // R2: Leading entry in each nonzero row is 1
    let r2 = true;
    let r2Reason = "Every nonzero row has leading entry 1.";
    for (let r = 0; r < rows; r++) {
      const c = leadingCols[r];
      if (c !== -1 && !M[r][c].isOne()) {
        r2 = false;
        r2Reason = `Row R${r + 1} has leading entry ${M[r][c].toString()} at column ${c + 1} instead of 1.`;
        break;
      }
    }

    // R3: Staircase order — leading columns strictly increase top-to-bottom across nonzero rows
    let r3 = true;
    let r3Reason = "Leading entries move strictly to the right down nonzero rows.";
    let prevNonzeroRow = -1;
    let prevLeadCol = -1;
    for (let r = 0; r < rows; r++) {
      const c = leadingCols[r];
      if (c === -1) continue;
      if (prevNonzeroRow !== -1 && c <= prevLeadCol) {
        r3 = false;
        r3Reason = `Leading entry of R${r + 1} (column ${c + 1}) is not strictly right of R${prevNonzeroRow + 1} (column ${prevLeadCol + 1}).`;
        break;
      }
      prevNonzeroRow = r;
      prevLeadCol = c;
    }

    // R4: Each column containing a row's leading entry has zeros in all other rows
    let r4 = true;
    let r4Reason = "Each leading column contains zeros in all non-pivot positions.";
    for (let r = 0; r < rows && r4; r++) {
      const c = leadingCols[r];
      if (c === -1) continue;
      for (let rr = 0; rr < rows; rr++) {
        if (rr !== r && !M[rr][c].isZero()) {
          r4 = false;
          r4Reason = `Column ${c + 1} (leading in R${r + 1}) has nonzero entry ${M[rr][c].toString()} in R${rr + 1}.`;
          break;
        }
      }
    }

    const isREF = r1 && r2 && r3;
    const isRREF = isREF && r4;
    /** @type {string[]} */
    const failedRules = [];
    if (!r1) failedRules.push("R1");
    if (!r2) failedRules.push("R2");
    if (!r3) failedRules.push("R3");
    if (!r4) failedRules.push("R4");

    /** @type {number[]} */
    const pivotCols = [];
    for (let r = 0; r < rows; r++) {
      if (leadingCols[r] !== -1) pivotCols.push(leadingCols[r]);
    }

    return Object.freeze({
      isREF,
      isRREF,
      classification: isRREF ? "RREF" : (isREF ? "REF" : "Neither"),
      rules: Object.freeze({ R1: r1, R2: r2, R3: r3, R4: r4 }),
      r1,
      r2,
      r3,
      r4,
      failedRules: Object.freeze(failedRules),
      reasons: Object.freeze({ R1: r1Reason, R2: r2Reason, R3: r3Reason, R4: r4Reason }),
      leadingCols: Object.freeze(leadingCols),
      pivotCols: Object.freeze(pivotCols)
    });
  }

  /**
   * Build the augmented matrix [A | b] of size m x (n + 1) from m x n matrix A and m-vector b.
   * @param {Array<Array<Fraction | bigint | number>>} A
   * @param {Array<Fraction | bigint | number>} b
   * @returns {Fraction[][]}
   */
  function augmentMatrix(A, b) {
    const cleanA = cloneMatrix(A);
    const m = cleanA.length;
    if (!Array.isArray(b) || b.length === 0) {
      throw createError(ERROR_CODES.INVALID_INPUT, "Right-hand side vector b must be a non-empty 1D array.");
    }
    for (let r = 0; r < b.length; r++) {
      if (Array.isArray(b[r])) {
        throw createError(ERROR_CODES.INVALID_INPUT, "Right-hand side vector b must be a 1D array of scalars.");
      }
    }
    if (b.length !== m) {
      throw createError(
        ERROR_CODES.DIMENSION_MISMATCH,
        `Row count of A (${m}) must match length of b (${b.length}).`
      );
    }
    return cleanA.map((row, r) => row.concat([Fraction.from(b[r])]));
  }

  /**
   * Assign free variable parameter names: r, s, t for k <= 3; t1, t2, ... for k > 3.
   * @param {number} count
   * @returns {string[]}
   */
  function buildFreeParamNames(count) {
    if (count <= 3) {
      return SHORT_FREE_PARAMS.slice(0, count);
    }
    /** @type {string[]} */
    const names = [];
    for (let k = 0; k < count; k++) {
      names.push(`t${k + 1}`);
    }
    return names;
  }

  /**
   * Solve an augmented linear system [A | b] (m x (n + 1), splitCol = n) via Gauss-Jordan elimination.
   * Parametric decomposition for consistent systems:
   *   x = x_p + \sum_{k=1}^{n - rank} param_k * v_k,
   * where x_p[c_p] = R_{p,n}, x_p[f] = 0, and v_k[f_k] = 1, v_k[c_p] = -R_{p,f_k}, v_k[f_{j != k}] = 0.
   * Inconsistent systems stop at the exact culprit step and emit opType: "CONTRADICTION" with culpritRows.
   * @param {Array<Array<Fraction | bigint | number>>} augmented
   * @param {number} [splitCol]
   */
  function solveAugmented(augmented, splitCol) {
    const cleanAug = cloneMatrix(augmented);
    const m = cleanAug.length;
    const cols = cleanAug[0].length;
    if (cols < 2) {
      throw createError(ERROR_CODES.INVALID_INPUT, "Augmented system matrix [A | b] must have at least 2 columns.");
    }
    const n = splitCol === undefined ? cols - 1 : splitCol;
    if (typeof n !== "number" || !Number.isInteger(n) || n !== cols - 1) {
      throw createError(ERROR_CODES.INVALID_INPUT, "Linear system [A | b] requires splitCol === cols - 1.");
    }

    const elim = eliminateInternal(cleanAug, {
      mode: "RREF",
      splitCol: n,
      stopOnContradiction: true,
      pivotLimit: n
    });

    if (!elim.consistent) {
      return Object.freeze({
        consistent: false,
        isConsistent: false,
        isUnique: false,
        status: "inconsistent",
        numEquations: m,
        numVars: n,
        rank: elim.rank,
        nullity: null,
        pivotCols: Object.freeze(elim.pivotCols.slice()),
        freeCols: Object.freeze([]),
        culpritRows: Object.freeze(elim.culpritRows.slice()),
        matrix: freezeMatrixSnapshot(elim.matrix),
        particular: null,
        freeVectors: Object.freeze([]),
        parametric: null,
        steps: Object.freeze(elim.steps.slice())
      });
    }

    const R = elim.matrix;
    const pivotCols = elim.pivotCols;
    const freeCols = elim.freeCols;
    const rank = pivotCols.length;

    // Particular solution x_p in Q^n (setting all free variables to 0)
    /** @type {Fraction[]} */
    const particular = Array.from({ length: n }, () => Fraction.ZERO);
    for (let p = 0; p < rank; p++) {
      particular[pivotCols[p]] = R[p][n];
    }
    Object.freeze(particular);

    // Direction vectors v_k in ker(A) for each free column f_k (including all-zero columns)
    const paramNames = buildFreeParamNames(freeCols.length);
    /** @type {Array<{ param: string, vector: readonly Fraction[] }>} */
    const freeVectors = freeCols.map((fCol, idx) => {
      /** @type {Fraction[]} */
      const vec = Array.from({ length: n }, () => Fraction.ZERO);
      vec[fCol] = Fraction.ONE;
      for (let p = 0; p < rank; p++) {
        // Move R[p][fCol] * x_{fCol} to RHS: x_{c_p} = R[p][n] - R[p][fCol] * param
        vec[pivotCols[p]] = R[p][fCol].neg();
      }
      return Object.freeze({
        param: paramNames[idx],
        vector: Object.freeze(vec)
      });
    });
    Object.freeze(freeVectors);

    const isUnique = freeCols.length === 0;
    const parametric = Object.freeze({
      particular,
      freeVectors
    });

    return Object.freeze({
      consistent: true,
      isConsistent: true,
      isUnique,
      status: isUnique ? "unique" : "infinite",
      numEquations: m,
      numVars: n,
      rank,
      nullity: freeCols.length,
      pivotCols: Object.freeze(pivotCols.slice()),
      freeCols: Object.freeze(freeCols.slice()),
      culpritRows: Object.freeze([]),
      matrix: freezeMatrixSnapshot(R),
      particular,
      freeVectors,
      parametric,
      steps: Object.freeze(elim.steps.slice())
    });
  }

  /**
   * Solve A * x = b over Q for m x n coefficient matrix A and length-m RHS vector b.
   * Always returns uniform { particular: Fraction[], freeVectors: { param, vector }[] } when consistent,
   * or halts cleanly with opType: "CONTRADICTION" and culpritRows when inconsistent.
   * @param {Array<Array<Fraction | bigint | number>>} A
   * @param {Array<Fraction | bigint | number>} b
   */
  function solveLinearSystem(A, b) {
    const aug = augmentMatrix(A, b);
    return solveAugmented(aug, aug[0].length - 1);
  }

  const api = Object.freeze({
    createStep,
    ref,
    refDetailed,
    rref,
    rrefDetailed,
    auditREF_RREF,
    augmentMatrix,
    solveAugmented,
    solveLinearSystem
  });

  if (isNode) module.exports = api;
  else { root.LASS = root.LASS || {}; root.LASS.gaussJordan = api; }
})(typeof globalThis !== "undefined" ? globalThis : window);
