// @ts-check
/**
 * LASS Studio — Immutable Cycling Presets Registry (js/core/presets.js)
 * Curated core, L1.1 vectors, L1.2 innerProduct, L1.3 matrices, L2.1 gaussJordan, L2.2 inversion,
 * L2.3/2.4 determinants, and Applications presets with recursive deepFreeze/deepClone (zero JSON.stringify).
 */
(function (root) {
  "use strict";

  const isNode = typeof module !== "undefined" && module.exports;
  const {
    Fraction, ERROR_CODES, createError
  } = isNode ? require("./fraction.js") : root.LASS.fraction;

  /**
   * Recursively freeze an object/array tree in place so source definitions cannot be mutated.
   * @template T
   * @param {T} value
   * @param {WeakSet<object>} [seen]
   * @returns {T}
   */
  function deepFreeze(value, seen = new WeakSet()) {
    if (value === null || typeof value !== "object") return value;
    if (value instanceof Fraction) return value;
    if (seen.has(value)) return value;
    seen.add(value);
    if (Array.isArray(value)) {
      for (let i = 0; i < value.length; i++) deepFreeze(value[i], seen);
    } else {
      const keys = Object.keys(value);
      for (let i = 0; i < keys.length; i++) {
        deepFreeze(/** @type {any} */ (value)[keys[i]], seen);
      }
    }
    return Object.freeze(value);
  }

  /**
   * Recursively clone primitives, BigInts, Fractions, arrays, and plain objects without JSON helpers.
   * @template T
   * @param {T} value
   * @returns {T}
   */
  function deepClone(value) {
    if (value === null || typeof value !== "object") return value;
    if (value instanceof Fraction) {
      return /** @type {any} */ (new Fraction(value.num, value.den));
    }
    if (Array.isArray(value)) {
      return /** @type {any} */ (value.map((item) => deepClone(item)));
    }
    /** @type {Record<string, any>} */
    const copy = {};
    const keys = Object.keys(value);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      copy[k] = deepClone(/** @type {any} */ (value)[k]);
    }
    return /** @type {T} */ (copy);
  }

  /**
   * Deep-frozen preset definitions. Lesson-specific groups are populated in their respective passes.
   */
  const PRESETS = deepFreeze({
    core: [
      { id: "core-1", title: "2x2 Identity", matrix: [["1", "0"], ["0", "1"]] },
      { id: "core-2", title: "2x3 Dependent", matrix: [["1", "2", "3"], ["2", "4", "6"]] },
      { id: "core-3", title: "3x3 Upper", matrix: [["2", "1", "-1"], ["0", "3", "6"], ["0", "0", "4"]] },
      { id: "core-4", title: "3x3 Singular", matrix: [["1", "-2", "3"], ["2", "-4", "6"], ["-1", "2", "-3"]] },
      { id: "core-5", title: "3x4 System", matrix: [["1", "1", "1", "6"], ["0", "2", "5", "-4"], ["2", "5", "-1", "27"]] }
    ],
    vectors: [
      {
        id: "vec-1",
        title: "Planar Span",
        dim: 2,
        c: "2",
        d: "1",
        u: ["2", "1"],
        v: ["-1", "2"],
        generators: [["2", "1"], ["-1", "2"]],
        target: ["3", "4"]
      },
      {
        id: "vec-2",
        title: "Three-Term Sum",
        dim: 3,
        c: "3",
        d: "2",
        u: ["3", "1", "2"],
        v: ["1", "4", "5"],
        generators: [["3", "1", "2"], ["1", "4", "5"], ["4", "3", "2"]],
        target: ["7", "8", "14"]
      },
      {
        id: "vec-3",
        title: "Outside Span",
        dim: 3,
        c: "1",
        d: "-1",
        u: ["1", "3", "-2"],
        v: ["2", "0", "4"],
        generators: [["1", "3", "-2"], ["2", "0", "4"]],
        target: ["5", "9", "0"]
      },
      {
        id: "vec-4",
        title: "Opposite Parallel",
        dim: 2,
        c: "2",
        d: "1/2",
        u: ["3/2", "-1"],
        v: ["-3", "2"],
        generators: [["3/2", "-1"], ["-3", "2"]],
        target: ["6", "-4"]
      },
      {
        id: "vec-5",
        title: "Zero Target",
        dim: 4,
        c: "1",
        d: "-2",
        u: ["0", "0", "0", "0"],
        v: ["2", "-1/2", "3", "-4"],
        generators: [["1", "2", "-1", "3"], ["2", "4", "-2", "6"], ["-1", "0", "3", "1"]],
        target: ["0", "0", "0", "0"]
      }
    ],
    innerProduct: [
      {
        id: "ip-1",
        title: "Orthogonal Planar Pair",
        dim: 2,
        u: ["3", "4"],
        v: ["-4", "3"],
        w: ["1", "0"],
        z: ["0", "1"],
        targetLength: "1",
        expression: "(u.v)w + ||u||z"
      },
      {
        id: "ip-2",
        title: "Rational Norm Scaling",
        dim: 3,
        u: ["2", "-1", "2"],
        v: ["1", "2", "2"],
        w: ["0", "3", "-4"],
        z: ["1", "0", "-1"],
        targetLength: "5",
        expression: "(5 / ||u||)u"
      },
      {
        id: "ip-3",
        title: "Radical Norm Scaling",
        dim: 3,
        u: ["2", "0", "4"],
        v: ["1", "3", "-2"],
        w: ["0", "1", "0"],
        z: ["-1", "2", "1"],
        targetLength: "3",
        expression: "(3 / ||u||)u"
      },
      {
        id: "ip-4",
        title: "Collinear Equality",
        dim: 3,
        u: ["1", "-2", "3"],
        v: ["2", "-4", "6"],
        w: ["-1", "2", "-3"],
        z: ["0", "0", "0"],
        targetLength: "7",
        expression: "||u + v|| - ||u|| - ||v||"
      },
      {
        id: "ip-5",
        title: "Cross-Space Fallback",
        dim: 3,
        u: ["1", "3", "-2"],
        v: ["2", "-1", "1"],
        w: ["-1", "2", "3", "-2"],
        z: ["3", "0", "-1", "5"],
        targetLength: "2",
        expression: "||u||w + z"
      }
    ],
    matrices: [
      {
        id: "mat-1",
        title: "Non-Commutative Pair",
        mode: "multiply",
        c: "1",
        d: "1",
        k: 2,
        A: [["1", "2"], ["4", "2"]],
        B: [["2", "-1"], ["-1", "8"]]
      },
      {
        id: "mat-2",
        title: "Store X Revenue",
        mode: "multiply",
        c: "1",
        d: "1",
        k: 2,
        A: [["40", "70", "60"], ["36", "63", "54"]],
        B: [["34", "45"], ["52", "67"], ["93", "78"]]
      },
      {
        id: "mat-3",
        title: "Symmetric Diagonal",
        mode: "classify",
        c: "2",
        d: "1",
        k: 3,
        A: [["3", "0", "0"], ["0", "-2", "0"], ["0", "0", "5"]],
        B: [["1", "2", "-1"], ["2", "4", "3"], ["-1", "3", "0"]]
      },
      {
        id: "mat-4",
        title: "Upper Triangular Power",
        mode: "power",
        c: "1",
        d: "-1",
        k: 4,
        A: [["1", "2", "0"], ["0", "1", "3"], ["0", "0", "1"]],
        B: [["1", "0", "0"], ["0", "1", "0"], ["0", "0", "1"]]
      },
      {
        id: "mat-5",
        title: "Rectangular Combination",
        mode: "combination",
        c: "2",
        d: "-3",
        k: 2,
        A: [["2", "-1", "3/2"], ["4", "0", "-2"]],
        B: [["-1", "3", "1/2"], ["2", "-5", "4"]]
      }
    ],
    gaussJordan: [
      {
        id: "gj-1",
        title: "Unique 3x3 System",
        mode: "solve",
        A: [["0", "2", "5"], ["1", "1", "1"], ["2", "5", "-1"]],
        b: ["-4", "6", "27"],
        augmented: [["0", "2", "5", "-4"], ["1", "1", "1", "6"], ["2", "5", "-1", "27"]],
        matrix: [["0", "2", "5", "-4"], ["1", "1", "1", "6"], ["2", "5", "-1", "27"]]
      },
      {
        id: "gj-2",
        title: "Inconsistent Planes",
        mode: "solve",
        A: [["1", "2", "-1"], ["2", "5", "1"], ["3", "7", "0"]],
        b: ["3", "7", "14"],
        augmented: [["1", "2", "-1", "3"], ["2", "5", "1", "7"], ["3", "7", "0", "14"]],
        matrix: [["1", "2", "-1", "3"], ["2", "5", "1", "7"], ["3", "7", "0", "14"]]
      },
      {
        id: "gj-3",
        title: "Two-Parameter Plane",
        mode: "solve",
        A: [["1", "2", "0", "-1"], ["0", "0", "1", "3"], ["2", "4", "1", "1"]],
        b: ["4", "-2", "6"],
        augmented: [["1", "2", "0", "-1", "4"], ["0", "0", "1", "3", "-2"], ["2", "4", "1", "1", "6"]],
        matrix: [["1", "2", "0", "-1", "4"], ["0", "0", "1", "3", "-2"], ["2", "4", "1", "1", "6"]]
      },
      {
        id: "gj-4",
        title: "Zero-Column Rectangular",
        mode: "solve",
        A: [["1", "0", "2", "-1"], ["2", "0", "5", "1"]],
        b: ["3", "8"],
        augmented: [["1", "0", "2", "-1", "3"], ["2", "0", "5", "1", "8"]],
        matrix: [["1", "0", "2", "-1", "3"], ["2", "0", "5", "1", "8"]]
      },
      {
        id: "gj-5",
        title: "Permutation R3 Audit",
        mode: "audit",
        A: [["1", "0", "0"], ["0", "0", "1"], ["0", "1", "0"]],
        b: ["1", "2", "3"],
        augmented: [["1", "0", "0", "1"], ["0", "0", "1", "2"], ["0", "1", "0", "3"]],
        matrix: [["1", "0", "0"], ["0", "0", "1"], ["0", "1", "0"]]
      }
    ],
    inversion: [
      {
        id: "inv-1",
        title: "Invertible 3x3",
        mode: "inverse",
        method: "gaussJordan",
        A: [["1", "-4", "2"], ["-1", "3", "-3"], ["3", "-10", "9"]],
        b: ["1", "0", "0"]
      },
      {
        id: "inv-2",
        title: "Singular 3x3",
        mode: "inverse",
        method: "gaussJordan",
        A: [["1", "-4", "3"], ["-1", "1", "0"], ["0", "-3", "3"]],
        b: ["2", "-1", "3"]
      },
      {
        id: "inv-3",
        title: "Midterm 2x2 System",
        mode: "solveByInverse",
        method: "shortcut2x2",
        A: [["2", "3"], ["3", "2"]],
        b: ["4", "7"]
      },
      {
        id: "inv-4",
        title: "Midterm 5x5",
        mode: "solveByInverse",
        method: "gaussJordan",
        A: [
          ["2", "1", "3", "1", "0"],
          ["1", "1", "0", "1", "1"],
          ["1", "0", "1", "1", "1"],
          ["1", "1", "1", "2", "1"],
          ["0", "1", "1", "1", "2"]
        ],
        b: ["3", "-1", "4", "2", "1"]
      },
      {
        id: "inv-5",
        title: "Homogeneous Kernel",
        mode: "homogeneous",
        method: "gaussJordan",
        A: [["1", "2", "-1", "3"], ["2", "4", "1", "0"], ["3", "6", "0", "3"]],
        b: ["0", "0", "0"]
      }
    ],
    determinants: [
      {
        id: "det-1",
        title: "3x3 Diagonal Rule",
        method: "diagonal3x3",
        A: [["2", "-2", "1"], ["1", "0", "1"], ["3", "1", "1"]],
        matrix: [["2", "-2", "1"], ["1", "0", "1"], ["3", "1", "1"]]
      },
      {
        id: "det-2",
        title: "Midterm Sparse 5x5",
        method: "permutation",
        A: [
          ["0", "2", "0", "0", "4"],
          ["2", "0", "3", "0", "1"],
          ["0", "4", "0", "0", "0"],
          ["0", "1", "0", "3", "0"],
          ["0", "0", "2", "0", "0"]
        ],
        matrix: [
          ["0", "2", "0", "0", "4"],
          ["2", "0", "3", "0", "1"],
          ["0", "4", "0", "0", "0"],
          ["0", "1", "0", "3", "0"],
          ["0", "0", "2", "0", "0"]
        ]
      },
      {
        id: "det-3",
        title: "4x4 Row-Col Reduction",
        method: "reduction",
        A: [
          ["5", "4", "2", "1"],
          ["2", "3", "1", "-2"],
          ["-5", "-7", "-3", "9"],
          ["1", "-2", "-1", "4"]
        ],
        matrix: [
          ["5", "4", "2", "1"],
          ["2", "3", "1", "-2"],
          ["-5", "-7", "-3", "9"],
          ["1", "-2", "-1", "4"]
        ]
      },
      {
        id: "det-4",
        title: "Midterm Dense 5x5",
        method: "reduction",
        A: [
          ["1", "2", "4", "1", "2"],
          ["3", "1", "-2", "4", "2"],
          ["1", "-2", "-1", "2", "1"],
          ["1", "1", "-2", "1", "-2"],
          ["2", "-4", "1", "0", "1"]
        ],
        matrix: [
          ["1", "2", "4", "1", "2"],
          ["3", "1", "-2", "4", "2"],
          ["1", "-2", "-1", "2", "1"],
          ["1", "1", "-2", "1", "-2"],
          ["2", "-4", "1", "0", "1"]
        ]
      },
      {
        id: "det-5",
        title: "Singular Zero Pivot",
        method: "reduction",
        A: [
          ["1", "2", "3"],
          ["0", "0", "4"],
          ["0", "0", "5"]
        ],
        matrix: [
          ["1", "2", "3"],
          ["0", "0", "4"],
          ["0", "0", "5"]
        ]
      }
    ],
    applications: [
      {
        id: "app-1",
        title: "Steady Saver",
        P_0: "5000",
        rPct: "6",
        D: "1200",
        Delta: "0",
        N: "10",
        overrides: {},
        compareSimple: true
      },
      {
        id: "app-2",
        title: "Step-Up Saver",
        P_0: "2000",
        rPct: "7.5",
        D: "1000",
        Delta: "250",
        N: "15",
        overrides: {},
        compareSimple: true
      },
      {
        id: "app-3",
        title: "Gap-Year Plateau",
        P_0: "8000",
        rPct: "5",
        D: "1500",
        Delta: "200",
        N: "12",
        overrides: { "5": "0", "6": "0" },
        compareSimple: false
      },
      {
        id: "app-4",
        title: "Milestone Spike",
        P_0: "10000",
        rPct: "8",
        D: "2000",
        Delta: "500",
        N: "20",
        overrides: { "5": "10000", "10": "18000", "15": "25000" },
        compareSimple: true
      },
      {
        id: "app-5",
        title: "Long Horizon",
        P_0: "15000",
        rPct: "7",
        D: "3000",
        Delta: "300",
        N: "40",
        overrides: { "10": "12000", "25": "0" },
        compareSimple: true
      }
    ]
  });

  /**
   * Return a mutable deep clone of the cycling preset at index % 5 for a registered group.
   * @param {string} group
   * @param {number} [index=0]
   */
  function getPreset(group, index = 0) {
    if (typeof group !== "string" || !Object.prototype.hasOwnProperty.call(PRESETS, group)) {
      throw createError(ERROR_CODES.INVALID_INPUT, `Unknown preset group: "${group}"`);
    }
    if (typeof index !== "number" || !Number.isInteger(index) || index < 0) {
      throw createError(ERROR_CODES.INVALID_INPUT, "Preset index must be a non-negative integer.");
    }
    const list = /** @type {Record<string, any[]>} */ (PRESETS)[group];
    if (!Array.isArray(list) || list.length === 0) {
      throw createError(ERROR_CODES.INVALID_INPUT, `Preset group "${group}" is empty.`);
    }
    return deepClone(list[index % list.length]);
  }

  /** @returns {string[]} */
  function listGroups() {
    return Object.keys(PRESETS);
  }

  /** @param {string} group @returns {number} */
  function getPresetCount(group) {
    if (typeof group !== "string" || !Object.prototype.hasOwnProperty.call(PRESETS, group)) return 0;
    return /** @type {Record<string, any[]>} */ (PRESETS)[group].length;
  }

  const api = Object.freeze({ PRESETS, deepFreeze, deepClone, getPreset, listGroups, getPresetCount });

  if (isNode) module.exports = api;
  else { root.LASS = root.LASS || {}; root.LASS.presets = api; }
})(typeof globalThis !== "undefined" ? globalThis : window);
