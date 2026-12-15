// @ts-check
/**
 * LASS Studio — Exact Numeric/Fraction Parser & L1.2 Vector AST Evaluator (js/core/parser.js)
 * String-based BigInt rational parser + 6-level precedence AST with ExactRadical & 4-decimal fallback.
 */
(function (root) {
  "use strict";

  const isNode = typeof module !== "undefined" && module.exports;
  const { Fraction, ExactRadical, gcdBigInt, ERROR_CODES, createError } =
    isNode ? require("./fraction.js") : root.LASS.fraction;
  const VECTOR_IDENTS = Object.freeze(new Set(["u", "v", "w", "z"]));

  /** Normalize Unicode minus (\u2212) to ASCII '-'. @param {string} raw @returns {string} */
  function normalizeMinus(raw) {
    if (typeof raw !== "string") throw createError(ERROR_CODES.INVALID_INPUT, "Expected a string input.");
    return raw.replace(/\u2212/g, "-");
  }

  /** Parse integer, decimal (sign * BigInt(int+frac) / 10^k), or signed fraction a/b -> Fraction. @param {string} raw */
  function parse(raw) {
    const s = normalizeMinus(raw).trim();
    if (s.length === 0) throw createError(ERROR_CODES.INVALID_INPUT, "Input cannot be empty.");
    if (s.includes("/")) {
      const parts = s.split("/");
      const lhs = parts[0] ? parts[0].trim() : "";
      const rhs = parts.length === 2 ? parts[1].trim() : "";
      if (parts.length !== 2 || !/^[+-]?\d+$/.test(lhs) || !/^[+-]?\d+$/.test(rhs)) throw createError(ERROR_CODES.INVALID_INPUT, `Invalid fraction: "${raw}"`);
      const den = BigInt(rhs);
      if (den === 0n) throw createError(ERROR_CODES.DIVIDE_BY_ZERO, "Division by zero in fraction.");
      return new Fraction(BigInt(lhs), den);
    }
    const sign = s[0] === "-" ? -1n : 1n;
    const body = (s[0] === "+" || s[0] === "-") ? s.slice(1) : s;
    if (body.length === 0) throw createError(ERROR_CODES.INVALID_INPUT, `Invalid numeric literal: "${raw}"`);
    if (body.includes(".")) {
      const parts = body.split(".");
      if (parts.length !== 2 || !/^\d*$/.test(parts[0]) || !/^\d+$/.test(parts[1])) throw createError(ERROR_CODES.INVALID_INPUT, `Invalid decimal: "${raw}"`);
      return new Fraction(sign * BigInt(parts[0] + parts[1]), 10n ** BigInt(parts[1].length));
    }
    if (!/^\d+$/.test(body)) throw createError(ERROR_CODES.INVALID_INPUT, `Invalid integer: "${raw}"`);
    return new Fraction(sign * BigInt(body), 1n);
  }

  /** Tokenize L1.2 expression, separating leading decimals (.5) from dot product (2u.3v). @param {string} raw */
  function tokenize(raw) {
    const src = normalizeMinus(raw);
    if (src.trim().length === 0) throw createError(ERROR_CODES.INVALID_INPUT, "Expression cannot be empty.");
    /** @type {Array<{ type: string, value: string, pos: number }>} */
    const tokens = [];
    /** @type {Record<string, string>} */
    const singleOps = { "+": "PLUS", "-": "MINUS", "*": "STAR", "/": "SLASH", "^": "CARET", "(": "LPAREN", ")": "RPAREN" };
    let i = 0;
    const scanDigits = () => { while (i < src.length && /\d/.test(src[i])) i++; };
    while (i < src.length) {
      const ch = src[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (Object.prototype.hasOwnProperty.call(singleOps, ch)) {
        tokens.push({ type: singleOps[ch], value: ch, pos: i++ });
      } else if (ch === "|") {
        if (src[i + 1] !== "|") throw createError(ERROR_CODES.INVALID_INPUT, "Single '|' is invalid; use '||...||'.");
        tokens.push({ type: "PIPE2", value: "||", pos: i });
        i += 2;
      } else if (/\d/.test(ch)) {
        const start = i;
        scanDigits();
        if (src[i] === ".") {
          i++;
          if (i >= src.length || !/\d/.test(src[i])) throw createError(ERROR_CODES.INVALID_INPUT, "Trailing decimal point.");
          scanDigits();
          if (src[i] === ".") throw createError(ERROR_CODES.INVALID_INPUT, "Malformed decimal literal.");
        }
        tokens.push({ type: "NUMBER", value: src.slice(start, i), pos: start });
      } else if (ch === "\u00B7" || ch === "\u22C5") {
        tokens.push({ type: "DOT", value: ".", pos: i++ });
      } else if (ch === ".") {
        const prev = tokens[tokens.length - 1];
        if ((!prev || (prev.type !== "IDENT" && prev.type !== "RPAREN")) && i + 1 < src.length && /\d/.test(src[i + 1])) {
          const start = i++;
          scanDigits();
          if (src[i] === ".") throw createError(ERROR_CODES.INVALID_INPUT, "Malformed decimal literal.");
          tokens.push({ type: "NUMBER", value: src.slice(start, i), pos: start });
        } else {
          tokens.push({ type: "DOT", value: ".", pos: i++ });
        }
      } else if (/[a-zA-Z_]/.test(ch)) {
        const start = i;
        while (i < src.length && /[a-zA-Z0-9_]/.test(src[i])) i++;
        const word = src.slice(start, i);
        if (!VECTOR_IDENTS.has(word)) throw createError(ERROR_CODES.INVALID_INPUT, `Invalid identifier: "${word}"`);
        tokens.push({ type: "IDENT", value: word, pos: start });
      } else {
        throw createError(ERROR_CODES.INVALID_INPUT, `Unexpected character: "${ch}"`);
      }
    }
    tokens.push({ type: "EOF", value: "", pos: src.length });
    return tokens;
  }

  /** 6-level AST parser: (1)+,- < (2). (non-assoc) < (3)*,/,implicit < (4)unary < (5)^ < (6)primary. @param {string} raw */
  function parseExpression(raw) {
    const tokens = tokenize(raw);
    let pos = 0;
    let normDepth = 0;
    const peek = () => tokens[pos];
    const consume = (/** @type {string | undefined} */ expected) => {
      const tok = tokens[pos];
      if (expected && tok.type !== expected) throw createError(ERROR_CODES.INVALID_INPUT, `Expected ${expected}.`);
      pos++;
      return tok;
    };
    function parseAddSub() {
      let node = parseDot();
      while (peek().type === "PLUS" || peek().type === "MINUS") node = { type: "AddSub", op: consume().value, left: node, right: parseDot() };
      return node;
    }
    function parseDot() {
      let node = parseMul();
      if (peek().type === "DOT") {
        consume("DOT");
        const right = parseMul();
        if (peek().type === "DOT") throw createError(ERROR_CODES.INVALID_INPUT, "Dot product is non-associative.");
        node = { type: "Dot", left: node, right };
      }
      return node;
    }
    function parseMul() {
      let node = parseUnary();
      while (true) {
        const next = peek();
        if (next.type === "STAR" || next.type === "SLASH") {
          node = { type: consume().value === "*" ? "ExplicitMul" : "Div", left: node, right: parseUnary() };
        } else if (next.type === "IDENT" || next.type === "LPAREN" || next.type === "NUMBER" || (next.type === "PIPE2" && normDepth === 0)) {
          if (tokens[pos - 1].type === "NUMBER" && next.type === "NUMBER") throw createError(ERROR_CODES.INVALID_INPUT, "Adjacent number literals are invalid.");
          const prevPos = pos;
          const right = parsePower();
          if (pos <= prevPos) throw createError(ERROR_CODES.INVALID_INPUT, "Parser failed to advance.");
          node = { type: "ImplicitMul", left: node, right };
        } else break;
      }
      return node;
    }
    function parseUnary() {
      return (peek().type === "PLUS" || peek().type === "MINUS") ? { type: "Unary", op: consume().value, expr: parseUnary() } : parsePower();
    }
    function parsePower() {
      let base = parsePrimary();
      if (peek().type === "CARET") { consume("CARET"); base = { type: "Pow", base, exp: parseUnary() }; }
      return base;
    }
    function parsePrimary() {
      const tok = peek();
      if (tok.type === "NUMBER") return { type: "NumberLit", value: parse(consume("NUMBER").value) };
      if (tok.type === "IDENT") return { type: "Ident", name: consume("IDENT").value };
      if (tok.type === "LPAREN") {
        consume("LPAREN");
        if (peek().type === "RPAREN") throw createError(ERROR_CODES.INVALID_INPUT, "Empty '()'.");
        const expr = parseAddSub();
        consume("RPAREN");
        return { type: "Paren", expr };
      }
      if (tok.type === "PIPE2") {
        consume("PIPE2");
        normDepth++;
        const expr = parseAddSub();
        normDepth--;
        if (peek().type !== "PIPE2") throw createError(ERROR_CODES.INVALID_INPUT, "Unclosed norm '||'.");
        consume("PIPE2");
        return { type: "Norm", expr };
      }
      throw createError(ERROR_CODES.INVALID_INPUT, `Unexpected token: "${tok.value || tok.type}"`);
    }
    const ast = parseAddSub();
    if (peek().type !== "EOF") throw createError(ERROR_CODES.INVALID_INPUT, `Unexpected token: "${peek().value}"`);
    return ast;
  }

  /** @param {Fraction} coef @param {bigint} [radical=1n] */
  function exactScalar(coef, radical = 1n) {
    const r = ExactRadical.fromTerms(coef, coef.isZero() ? 1n : radical);
    return Object.freeze({ kind: "scalar", isExact: true, isRational: r.isRational, isFallback: false, coef: r.coef, radical: r.radical, fraction: r.isRational ? r.coef : null, radicalObj: r, approx: r.approx, text: r.text });
  }
  /** @param {number} val */
  function fallbackScalar(val) {
    if (!Number.isFinite(val)) throw createError(ERROR_CODES.DIVIDE_BY_ZERO, "Non-finite numeric result.");
    const clean = val === 0 ? 0 : val;
    const textVal = Number(clean.toFixed(4)) === 0 ? 0 : clean;
    return Object.freeze({ kind: "scalar", isExact: false, isRational: false, isFallback: true, coef: Fraction.ZERO, radical: 1n, fraction: null, radicalObj: null, approx: clean, text: textVal.toFixed(4) });
  }
  /** @param {any[]} comps */
  function makeVector(comps) {
    const isExact = comps.every((c) => c.isExact);
    const isRational = isExact && comps.every((c) => c.isRational);
    const out = isExact ? comps.slice() : comps.map((c) => (c.isExact ? fallbackScalar(c.approx) : c));
    return Object.freeze({ kind: "vector", dim: out.length, isExact, isRational, isFallback: !isExact, fractions: isRational ? Object.freeze(out.map((c) => c.coef)) : null, components: Object.freeze(out), approx: Object.freeze(out.map((c) => c.approx)), text: `[${out.map((c) => c.text).join(", ")}]` });
  }
  /** Combine matching radicals c1*sqrt(r) +/- c2*sqrt(r) exactly; else 4-decimal fallback. */
  function scalarAddSub(a, b, isAdd) {
    if (!a.isExact || !b.isExact) return fallbackScalar(isAdd ? a.approx + b.approx : a.approx - b.approx);
    if (a.coef.isZero()) return isAdd ? b : exactScalar(b.coef.neg(), b.radical);
    if (b.coef.isZero()) return a;
    if (a.radical === b.radical) {
      const c = isAdd ? a.coef.add(b.coef) : a.coef.sub(b.coef);
      return exactScalar(c, c.isZero() ? 1n : a.radical);
    }
    return fallbackScalar(isAdd ? a.approx + b.approx : a.approx - b.approx);
  }
  /** (c1*sqrt(r1))*(c2*sqrt(r2)) = (c1*c2*g)*sqrt((r1/g)*(r2/g)), g = gcd(r1, r2). */
  function scalarMul(a, b) {
    if (!a.isExact || !b.isExact) return fallbackScalar(a.approx * b.approx);
    if (a.coef.isZero() || b.coef.isZero()) return exactScalar(Fraction.ZERO, 1n);
    const g = gcdBigInt(a.radical, b.radical);
    return exactScalar(a.coef.mul(b.coef).mul(new Fraction(g, 1n)), (a.radical / g) * (b.radical / g));
  }
  /** Rationalized division a / (c2*sqrt(r2)) = a * (1/(c2*r2))*sqrt(r2). */
  function scalarDiv(a, b) {
    if ((b.isExact && b.coef.isZero()) || (!b.isExact && b.approx === 0)) throw createError(ERROR_CODES.DIVIDE_BY_ZERO, "Division by zero.");
    if (!a.isExact || !b.isExact) return fallbackScalar(a.approx / b.approx);
    return scalarMul(a, exactScalar(b.coef.mul(new Fraction(b.radical, 1n)).inv(), b.radical));
  }

  /** Evaluate L1.2 expression against vector bindings { u?, v?, w?, z? }. @param {string} raw @param {Record<string, any[]>} [env={}] */
  function evaluateExpression(raw, env = {}) {
    /** @param {any} n @returns {any} */
    function ev(n) {
      if (n.type === "NumberLit") return exactScalar(n.value, 1n);
      if (n.type === "Paren") return ev(n.expr);
      if (n.type === "Ident") {
        const v = env && env[n.name];
        if (!Array.isArray(v) || v.length === 0) throw createError(ERROR_CODES.INVALID_INPUT, `Undefined vector "${n.name}".`);
        return makeVector(v.map((x) => exactScalar(typeof x === "string" ? parse(x) : Fraction.from(x), 1n)));
      }
      if (n.type === "Unary") {
        const val = ev(n.expr);
        if (n.op === "+") return val;
        if (val.kind === "scalar") return val.isExact ? exactScalar(val.coef.neg(), val.radical) : fallbackScalar(-val.approx);
        return makeVector(val.components.map((/** @type {any} */ c) => (c.isExact ? exactScalar(c.coef.neg(), c.radical) : fallbackScalar(-c.approx))));
      }
      if (n.type === "Norm") {
        const inner = ev(n.expr);
        if (inner.kind !== "vector") throw createError(ERROR_CODES.INVALID_INPUT, "Norm requires a vector operand.");
        let sq = exactScalar(Fraction.ZERO, 1n);
        for (const c of inner.components) sq = scalarAddSub(sq, scalarMul(c, c), true);
        if (!sq.isExact || !sq.isRational) return fallbackScalar(Math.sqrt(Math.max(0, sq.approx)));
        const r = ExactRadical.fromFraction(sq.coef);
        return exactScalar(r.coef, r.radical);
      }
      if (n.type === "Pow") {
        const base = ev(n.base);
        const exp = ev(n.exp);
        if (base.kind !== "scalar" || exp.kind !== "scalar") throw createError(ERROR_CODES.INVALID_INPUT, "Scalar power required.");
        if (!exp.isExact || !exp.isRational || !exp.coef.isInteger() || exp.coef.num < 0n || exp.coef.num > 12n) {
          throw createError(ERROR_CODES.INVALID_EXPONENT, "Exponent must be an integer in 0..12.");
        }
        const k = Number(exp.coef.num);
        if ((base.isExact ? base.coef.isZero() : base.approx === 0) && k === 0) throw createError(ERROR_CODES.INVALID_EXPONENT, "0^0 is undefined.");
        if (!base.isExact) return fallbackScalar(Math.pow(base.approx, k));
        if (k === 0) return exactScalar(Fraction.ONE, 1n);
        if (base.coef.isZero()) return exactScalar(Fraction.ZERO, 1n);
        const m = BigInt(Math.floor(k / 2));
        return exactScalar(base.coef.pow(k).mul(new Fraction(base.radical ** m, 1n)), k % 2 === 0 ? 1n : base.radical);
      }
      if (n.type === "ImplicitMul" || n.type === "ExplicitMul") {
        const L = ev(n.left);
        if (n.type === "ImplicitMul" && L.kind === "vector") throw createError(ERROR_CODES.INVALID_INPUT, "Vector LHS implicit mult banned.");
        const R = ev(n.right);
        if (L.kind === "vector" && R.kind === "vector") throw createError(ERROR_CODES.INVALID_INPUT, "Vector * vector banned.");
        if (L.kind === "scalar" && R.kind === "scalar") return scalarMul(L, R);
        const s = L.kind === "scalar" ? L : R;
        return makeVector((L.kind === "vector" ? L : R).components.map((/** @type {any} */ c) => scalarMul(s, c)));
      }
      if (n.type === "Div") {
        const L = ev(n.left), R = ev(n.right);
        if (R.kind !== "scalar") throw createError(ERROR_CODES.INVALID_INPUT, "Cannot divide by vector.");
        return L.kind === "scalar" ? scalarDiv(L, R) : makeVector(L.components.map((/** @type {any} */ c) => scalarDiv(c, R)));
      }
      if (n.type === "Dot") {
        const L = ev(n.left), R = ev(n.right);
        if (L.kind !== "vector" || R.kind !== "vector") throw createError(ERROR_CODES.INVALID_INPUT, "Dot requires two vectors.");
        if (L.dim !== R.dim) throw createError(ERROR_CODES.DIMENSION_MISMATCH, "Dot dimension mismatch.");
        let acc = exactScalar(Fraction.ZERO, 1n);
        for (let idx = 0; idx < L.dim; idx++) acc = scalarAddSub(acc, scalarMul(L.components[idx], R.components[idx]), true);
        return acc;
      }
      if (n.type === "AddSub") {
        const L = ev(n.left), R = ev(n.right);
        if (L.kind !== R.kind) throw createError(ERROR_CODES.SCALAR_VECTOR_ADD, "Cannot add/subtract scalar and vector.");
        if (L.kind === "scalar") return scalarAddSub(L, R, n.op === "+");
        if (L.dim !== R.dim) throw createError(ERROR_CODES.DIMENSION_MISMATCH, "Vector dimension mismatch.");
        return makeVector(L.components.map((/** @type {any} */ c, /** @type {number} */ idx) => scalarAddSub(c, R.components[idx], n.op === "+")));
      }
      throw createError(ERROR_CODES.INVALID_INPUT, "Unknown AST node.");
    }
    return ev(parseExpression(raw));
  }

  const api = Object.freeze({ normalizeMinus, parse, parseFraction: parse, tokenize, parseExpression, evaluateExpression });
  if (isNode) module.exports = api;
  else { root.LASS = root.LASS || {}; root.LASS.parser = api; }
})(typeof globalThis !== "undefined" ? globalThis : window);
