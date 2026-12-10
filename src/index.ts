export {
  OddsError,
  parseOdds,
  detectFormat,
  fromAmerican,
  fromFractional,
  fromProbability,
  toAmerican,
  toFractional,
  impliedProbability,
  convert,
} from "./formats.js";
export type { OddsFormat, Fraction } from "./formats.js";
export { payout, expectedValue, parlay } from "./payout.js";
export type { Payout } from "./payout.js";
export { overround, removeMargin } from "./margin.js";
export type { Overround, FairLine, MarginMethod } from "./margin.js";
