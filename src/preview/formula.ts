/**
 * Safe mini formula evaluator for tool inputs — mirrors the subset of the
 * Rust `formula` grammar that makes sense at a prompt: numbers, + - * / ^ %,
 * parentheses, unary minus, measurement keys (`waist`), increment keys
 * (`#name`), context names like `CurrentLength`, and a few functions.
 * Returns null when the expression can't be parsed or evaluated.
 */
export function evaluateExpression(
  source: string,
  values: ReadonlyMap<string, number>,
): number | null {
  const text = source.trim();
  if (text === "") return null;
  const parser = new Parser(text, values);
  const result = parser.expr();
  if (result === null || !parser.atEnd()) return null;
  return Number.isFinite(result) ? result : null;
}

/** Convenience: evaluate or fall back to a plain number parse. */
export function formulaOrNumber(
  source: string,
  values: ReadonlyMap<string, number>,
): number | null {
  const plain = Number(source.trim().replace(",", "."));
  if (Number.isFinite(plain)) return plain;
  return evaluateExpression(source, values);
}

const FUNCTIONS: Record<string, (...args: number[]) => number> = {
  sqrt: Math.sqrt,
  abs: Math.abs,
  min: Math.min,
  max: Math.max,
  sin: (v) => Math.sin((v * Math.PI) / 180),
  cos: (v) => Math.cos((v * Math.PI) / 180),
  tan: (v) => Math.tan((v * Math.PI) / 180),
};

class Parser {
  private pos = 0;

  constructor(
    private readonly text: string,
    private readonly values: ReadonlyMap<string, number>,
  ) {}

  atEnd(): boolean {
    this.skipWs();
    return this.pos >= this.text.length;
  }

  expr(): number | null {
    let left = this.term();
    if (left === null) return null;
    for (;;) {
      this.skipWs();
      const op = this.text[this.pos];
      if (op !== "+" && op !== "-") return left;
      this.pos += 1;
      const right = this.term();
      if (right === null) return null;
      left = op === "+" ? left + right : left - right;
    }
  }

  private term(): number | null {
    let left = this.power();
    if (left === null) return null;
    for (;;) {
      this.skipWs();
      const op = this.text[this.pos];
      if (op !== "*" && op !== "/" && op !== "%") return left;
      this.pos += 1;
      const right = this.power();
      if (right === null) return null;
      if ((op === "/" || op === "%") && right === 0) return null;
      left = op === "*" ? left * right : op === "/" ? left / right : left % right;
    }
  }

  private power(): number | null {
    const base = this.unary();
    if (base === null) return null;
    this.skipWs();
    if (this.text[this.pos] !== "^") return base;
    this.pos += 1;
    const exponent = this.unary();
    if (exponent === null) return null;
    return Math.pow(base, exponent);
  }

  private unary(): number | null {
    this.skipWs();
    if (this.text[this.pos] === "-") {
      this.pos += 1;
      const inner = this.unary();
      return inner === null ? null : -inner;
    }
    if (this.text[this.pos] === "+") {
      this.pos += 1;
      return this.unary();
    }
    return this.atom();
  }

  private atom(): number | null {
    this.skipWs();
    const ch = this.text[this.pos];
    if (ch === "(") {
      this.pos += 1;
      const inner = this.expr();
      if (inner === null) return null;
      this.skipWs();
      if (this.text[this.pos] !== ")") return null;
      this.pos += 1;
      return inner;
    }
    if (ch === "#") {
      this.pos += 1;
      const name = this.ident();
      if (name === null) return null;
      return this.values.get(`#${name}`) ?? this.values.get(name) ?? null;
    }
    if (ch !== undefined && (ch >= "0" && ch <= "9" || ch === ".")) {
      return this.number();
    }
    const name = this.ident();
    if (name === null) return null;
    this.skipWs();
    if (this.text[this.pos] === "(") {
      const fn = FUNCTIONS[name.toLowerCase()];
      if (!fn) return null;
      this.pos += 1;
      const args: number[] = [];
      for (;;) {
        const arg = this.expr();
        if (arg === null) return null;
        args.push(arg);
        this.skipWs();
        if (this.text[this.pos] === ",") {
          this.pos += 1;
          continue;
        }
        if (this.text[this.pos] !== ")") return null;
        this.pos += 1;
        break;
      }
      const result = fn(...args);
      return Number.isFinite(result) ? result : null;
    }
    return this.values.get(name) ?? this.values.get(name.toLowerCase()) ?? null;
  }

  private ident(): string | null {
    this.skipWs();
    const start = this.pos;
    while (
      this.pos < this.text.length &&
      /[A-Za-z0-9_]/.test(this.text[this.pos]!)
    ) {
      this.pos += 1;
    }
    return this.pos > start ? this.text.slice(start, this.pos) : null;
  }

  private number(): number | null {
    const start = this.pos;
    while (
      this.pos < this.text.length &&
      /[0-9.]/.test(this.text[this.pos]!)
    ) {
      this.pos += 1;
    }
    const value = Number(this.text.slice(start, this.pos));
    return Number.isFinite(value) ? value : null;
  }

  private skipWs(): void {
    while (this.pos < this.text.length && this.text[this.pos] === " ") this.pos += 1;
  }
}
