// @ts-check
/**
 * LASS Studio — Gauss-Jordan Elimination & RREF Kernel (js/math/gaussJordan.js)
 * Pass 0 minimal exact rref() over Q using BigInt Fraction. Zero DOM access.
 */
(function (root) {
  "use strict";

  const isNode = typeof module !== "undefined" && module.exports;
  const {
    Fraction, cloneMatrix
  } = isNode ? require("../core/fraction.js") : root.LASS.fraction;

  /**
   * Build a frozen TimelineStep record matching the Section 3.C contract.
   * @param {Partial<TimelineStep> & { opLabel: string, plainOp: string, opType: TimelineOpType, matrix: Fraction[][] }} fields
   * @returns {TimelineStep}
   */
  function createStep(fields) {
    return Object.freeze({
      opLabel: fields.opLabel,
      plainOp: fields.plainOp,
      opType: fields.opType,
      opMeta: fields.opMeta || null,
      matrix: cloneMatrix(fields.matrix),
      splitCol: fields.splitCol === undefined ? null : fields.splitCol,
      factor: fields.factor === undefined ? Fraction.ONE : fields.factor,
      changedRows: Object.freeze((fields.changedRows || []).slice()),
      changedCols: Object.freeze((fields.changedCols || []).slice()),
      culpritRows: Object.freeze((fields.culpritRows || []).slice()),
      culpritCols: Object.freeze((fields.culpritCols || []).slice()),
      note: fields.note || ""
    });
  }

  /**
   * Compute canonical Reduced Row Echelon Form R = E_k ... E_1 A over Q with pivot metadata & timeline steps.
   * Elementary row ops: (1) R_i <-> R_j, (2) R_i <- (1/p) R_i, (3) R_r <- R_r - m R_i.
   * @param {Array<Array<Fraction | bigint | number>>} matrix
   * @param {{ splitCol?: number | null }} [options]
   */
  function rrefDetailed(matrix, options) {
    const M = cloneMatrix(matrix);
    const rows = M.length;
    const cols = M[0].length;
    const splitCol = options && options.splitCol !== undefined ? options.splitCol : null;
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

    let pivotRow = 0;
    for (let col = 0; col < cols && pivotRow < rows; col++) {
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
        steps.push(createStep({
          opLabel: `R${pivotRow + 1} <-> R${sel + 1}`,
          plainOp: `Swap row ${pivotRow + 1} and row ${sel + 1}`,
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
        steps.push(createStep({
          opLabel: `R${pivotRow + 1} <- (${alpha.toString()}) R${pivotRow + 1}`,
          plainOp: `Multiply row ${pivotRow + 1} by ${alpha.toString()}`,
          opType: "SCALE",
          opMeta: { kind: "SCALE", i: pivotRow, alpha },
          matrix: M,
          splitCol,
          changedRows: [pivotRow],
          note: `Normalize leading entry at (${pivotRow + 1}, ${col + 1}) to 1.`
        }));
      }

      for (let r = 0; r < rows; r++) {
        if (r === pivotRow) continue;
        const factor = M[r][col];
        if (!factor.isZero()) {
          const alpha = factor.neg();
          for (let c = col; c < cols; c++) {
            M[r][c] = M[r][c].add(alpha.mul(M[pivotRow][c]));
          }
          const signStr = alpha.isNegative() ? `- ${alpha.abs().toString()}` : `+ ${alpha.toString()}`;
          steps.push(createStep({
            opLabel: `R${r + 1} <- R${r + 1} ${signStr} R${pivotRow + 1}`,
            plainOp: `Add ${alpha.toString()} times row ${pivotRow + 1} to row ${r + 1}`,
            opType: "ADD_MULTIPLE",
            opMeta: { kind: "ADD_MULTIPLE", i: r, j: pivotRow, alpha },
            matrix: M,
            splitCol,
            changedRows: [r],
            note: `Eliminate entry at (${r + 1}, ${col + 1}).`
          }));
        }
      }

      pivotCols.push(col);
      pivotRow++;
    }

    const pivotSet = new Set(pivotCols);
    /** @type {number[]} */
    const freeCols = [];
    const varLimit = splitCol === null ? cols : Math.min(splitCol, cols);
    for (let c = 0; c < varLimit; c++) {
      if (!pivotSet.has(c)) freeCols.push(c);
    }

    steps.push(createStep({
      opLabel: "RREF",
      plainOp: "Reduced row echelon form reached",
      opType: "RESULT",
      opMeta: { kind: "RESULT", i: 0 },
      matrix: M,
      splitCol,
      note: `Rank = ${pivotCols.length}.`
    }));

    return {
      matrix: M,
      pivotCols,
      freeCols,
      rank: pivotCols.length,
      steps
    };
  }

  /**
   * Minimal Pass 0 RREF function: A -> rref(A) as a fresh Fraction[][] matrix.
   * @param {Array<Array<Fraction | bigint | number>>} matrix
   * @returns {Fraction[][]}
   */
  function rref(matrix) {
    return rrefDetailed(matrix).matrix;
  }

  const api = Object.freeze({ createStep, rref, rrefDetailed });

  if (isNode) module.exports = api;
  else { root.LASS = root.LASS || {}; root.LASS.gaussJordan = api; }
})(typeof globalThis !== "undefined" ? globalThis : window);
