/** Odds formats understood by the parser. */
export type OddsFormat = "decimal" | "american" | "fractional";

export class OddsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OddsError";
  }
}

/** A fraction a/b, the profit per b units staked. */
export interface Fraction {
  num: number;
  den: number;
  /** true when num/den equals decimal - 1 to within 1e-9. */
  exact: boolean;
}

function normalise(text: string): string {
  return text.trim().replace(/[−‒–]/g, "-").replace(/\s+/g, "");
}

/** Decimal odds from an American price: +150 -> 2.5, -110 -> 1.9090... */
export function fromAmerican(american: number): number {
  if (!Number.isFinite(american) || Math.abs(american) < 100) {
    throw new OddsError(`American odds must be +100 or more, or -100 or less, got ${american}`);
  }
  return american > 0 ? 1 + american / 100 : 1 + 100 / -american;
}

/** Decimal odds from fractional odds num/den: 5/2 -> 3.5. */
export function fromFractional(num: number, den: number): number {
  if (!(num > 0) || !(den > 0) || !Number.isFinite(num) || !Number.isFinite(den)) {
    throw new OddsError(`Fractional odds need two positive numbers, got ${num}/${den}`);
  }
  return 1 + num / den;
}

/** Decimal odds from a probability: 0.4 -> 2.5. */
export function fromProbability(p: number): number {
  if (!(p > 0 && p <= 1)) throw new OddsError(`Probability must be in (0, 1], got ${p}`);
  return 1 / p;
}

function checkDecimal(d: number): number {
  if (!Number.isFinite(d) || !(d > 1)) throw new OddsError(`Decimal odds must be above 1, got ${d}`);
  return d;
}

/** Guess the format of a price written as text. */
export function detectFormat(text: string): OddsFormat {
  const s = normalise(text);
  if (/^(evens?|evs)$/i.test(s) || s.includes("/")) return "fractional";
  if (/^[+-]/.test(s)) return "american";
  return "decimal";
}

/**
 * Parse a price into decimal odds.
 * Numbers are read as decimal odds. Strings are auto-detected unless a format is given:
 * "5/2" and "evens" are fractional, "+150" and "-110" American, anything else decimal.
 */
export function parseOdds(input: string | number, format?: OddsFormat): number {
  if (typeof input === "number") {
    return format === "american" ? fromAmerican(input) : checkDecimal(input);
  }
  const s = normalise(input);
  if (s === "") throw new OddsError("Empty odds");
  const f = format ?? detectFormat(s);
  if (f === "fractional") {
    if (/^(evens?|evs)$/i.test(s)) return 2;
    const m = s.match(/^(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/);
    if (!m) throw new OddsError(`Not fractional odds: "${input}"`);
    return fromFractional(Number(m[1]), Number(m[2]));
  }
  if (!/^[+-]?\d+(?:\.\d+)?$/.test(s)) throw new OddsError(`Not a number: "${input}"`);
  const x = Number(s);
  return f === "american" ? fromAmerican(x) : checkDecimal(x);
}

/** American price for decimal odds. 2.5 -> 150, 1.25 -> -400. Even money is +100. */
export function toAmerican(decimal: number): number {
  const d = checkDecimal(decimal);
  return d >= 2 ? (d - 1) * 100 : -100 / (d - 1);
}

/**
 * Fractional price for decimal odds, the closest fraction with a denominator up to maxDen,
 * found by continued fractions. 2.5 -> 3/2, 1.9090909 -> 10/11.
 */
export function toFractional(decimal: number, maxDen = 100): Fraction {
  const x = checkDecimal(decimal) - 1;
  // convergents h/k of the continued fraction of x
  let h0 = 0, h1 = 1, k0 = 1, k1 = 0, r = x;
  let best = { num: Math.round(x), den: 1 };
  for (let i = 0; i < 64; i++) {
    const a = Math.floor(r);
    const h2 = a * h1 + h0, k2 = a * k1 + k0;
    if (k2 > maxDen) {
      // best semiconvergent that still fits
      const t = Math.floor((maxDen - k0) / k1);
      const hs = t * h1 + h0, ks = t * k1 + k0;
      if (t > 0 && Math.abs(hs / ks - x) < Math.abs(best.num / best.den - x)) best = { num: hs, den: ks };
      break;
    }
    best = { num: h2, den: k2 };
    h0 = h1; h1 = h2; k0 = k1; k1 = k2;
    const frac = r - a;
    if (frac < 1e-12) break;
    r = 1 / frac;
  }
  if (best.num < 1) best = { num: 1, den: maxDen };
  return { ...best, exact: Math.abs(best.num / best.den - x) < 1e-9 };
}

/** Implied probability of one price: 1 / decimal odds. */
export function impliedProbability(odds: string | number, format?: OddsFormat): number {
  return 1 / parseOdds(odds, format);
}

/** All three formats of one price. */
export function convert(odds: string | number, format?: OddsFormat) {
  const decimal = parseOdds(odds, format);
  return {
    decimal,
    american: toAmerican(decimal),
    fractional: toFractional(decimal),
    impliedProbability: 1 / decimal,
  };
}
