import { parseOdds, OddsError, type OddsFormat } from "./formats.js";

export interface Overround {
  /** Sum of 1/odds over every outcome of the market. */
  bookSum: number;
  /** bookSum - 1, the excess over 100%. */
  overround: number;
  /** 1 - 1/bookSum, what a book keeps from stakes spread in proportion to the prices. */
  hold: number;
}

export type MarginMethod = "multiplicative" | "additive" | "power" | "odds-ratio" | "shin";

export interface FairLine {
  method: MarginMethod;
  /** Margin-free probabilities, summing to 1. */
  probabilities: number[];
  /** 1 / probability for each outcome. */
  fairOdds: number[];
  /**
   * The fitted parameter: k for power (p = r^(1/k)), the odds ratio for odds-ratio,
   * z (share of insider money) for shin, the per-outcome deduction for additive,
   * bookSum for multiplicative.
   */
  parameter: number;
}

function toDecimals(odds: Array<string | number>, format?: OddsFormat): number[] {
  if (odds.length < 2) throw new OddsError("A market needs at least two outcomes");
  return odds.map((o) => parseOdds(o, format));
}

/** Overround and hold of a full market (every outcome, same event). */
export function overround(odds: Array<string | number>, format?: OddsFormat): Overround {
  const bookSum = toDecimals(odds, format).reduce((s, d) => s + 1 / d, 0);
  return { bookSum, overround: bookSum - 1, hold: 1 - 1 / bookSum };
}

/** Root of a decreasing or increasing f on [lo, hi] by bisection. */
function bisect(f: (x: number) => number, lo: number, hi: number): number {
  let flo = f(lo);
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    const fm = f(mid);
    if (fm === 0 || hi - lo < 1e-15) return mid;
    if (Math.sign(fm) === Math.sign(flo)) { lo = mid; flo = fm; } else { hi = mid; }
  }
  return (lo + hi) / 2;
}

const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

/**
 * Remove the bookmaker margin from a market. Formulas follow the R package `implied`
 * (Lindstrøm): r_i = 1/odds_i, B = sum(r).
 *  - multiplicative: p = r / B
 *  - additive:       p = r - (B - 1)/n          (can go negative on long shots)
 *  - power:          p = r^(1/k), k solved so sum(p) = 1
 *  - odds-ratio:     p = r / (c + r - c*r), c solved so sum(p) = 1 (Cheung)
 *  - shin:           p = (sqrt(z^2 + 4(1-z) r^2 / B) - z) / (2(1-z)), z solved so sum(p) = 1
 */
export function removeMargin(
  odds: Array<string | number>,
  method: MarginMethod = "multiplicative",
  format?: OddsFormat,
): FairLine {
  const r = toDecimals(odds, format).map((d) => 1 / d);
  const B = sum(r);
  const n = r.length;
  let p: number[];
  let parameter: number;

  if (Math.abs(B - 1) < 1e-15) {
    p = r.slice();
    parameter = method === "multiplicative" ? 1 : method === "power" || method === "odds-ratio" ? 1 : 0;
  } else if (method === "multiplicative") {
    p = r.map((x) => x / B);
    parameter = B;
  } else if (method === "additive") {
    parameter = (B - 1) / n;
    p = r.map((x) => x - parameter);
  } else if (method === "power") {
    // sum(r^e) is decreasing in e; find e with sum = 1, k = 1/e
    const e = bisect((e) => sum(r.map((x) => x ** e)) - 1, 1e-6, 100);
    parameter = 1 / e;
    p = r.map((x) => x ** e);
  } else if (method === "odds-ratio") {
    const f = (c: number) => sum(r.map((x) => x / (c + x - c * x))) - 1;
    parameter = bisect(f, 1e-6, 1e6);
    p = r.map((x) => x / (parameter + x - parameter * x));
  } else if (method === "shin") {
    const shin = (z: number) => r.map((x) => (Math.sqrt(z * z + (4 * (1 - z) * x * x) / B) - z) / (2 * (1 - z)));
    parameter = bisect((z) => sum(shin(z)) - 1, 0, 0.999999);
    p = shin(parameter);
  } else {
    throw new OddsError(`Unknown method: ${method as string}`);
  }
  return { method, probabilities: p, fairOdds: p.map((x) => 1 / x), parameter };
}
