import { parseOdds, OddsError, type OddsFormat } from "./formats.js";

export interface Payout {
  stake: number;
  decimal: number;
  /** Winnings without the stake. */
  profit: number;
  /** Profit plus the stake. */
  totalReturn: number;
  /** Win rate at which the bet breaks even: 1 / decimal. */
  breakEven: number;
}

/** What a winning bet pays. payout(20, "+150") -> profit 30, total return 50. */
export function payout(stake: number, odds: string | number, format?: OddsFormat): Payout {
  if (!Number.isFinite(stake) || stake < 0) throw new OddsError(`Stake must be 0 or more, got ${stake}`);
  const d = parseOdds(odds, format);
  return { stake, decimal: d, profit: stake * (d - 1), totalReturn: stake * d, breakEven: 1 / d };
}

/**
 * Expected value of a bet per unit staked, given your own probability of the win.
 * p * (d - 1) - (1 - p). Positive only if p is above the implied probability.
 */
export function expectedValue(probability: number, odds: string | number, format?: OddsFormat): number {
  if (!(probability >= 0 && probability <= 1)) throw new OddsError(`Probability must be in [0, 1], got ${probability}`);
  const d = parseOdds(odds, format);
  return probability * (d - 1) - (1 - probability);
}

/** Decimal odds of an accumulator (parlay): the product of the legs. */
export function parlay(legs: Array<string | number>, format?: OddsFormat): number {
  if (legs.length === 0) throw new OddsError("A parlay needs at least one leg");
  return legs.reduce<number>((acc, leg) => acc * parseOdds(leg, format), 1);
}
