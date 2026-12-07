// @ts-check
/**
 * LASS Studio — Immutable Cycling Presets Registry (js/core/presets.js)
 * Pass 0 stub with recursive deepFreeze() and deepClone() (strictly zero JSON serializing).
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
