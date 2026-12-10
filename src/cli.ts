#!/usr/bin/env node
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { convert, payout, overround, removeMargin, toAmerican, toFractional, OddsError } from "./index.js";
import type { OddsFormat, MarginMethod } from "./index.js";

const METHODS: MarginMethod[] = ["multiplicative", "additive", "power", "odds-ratio", "shin"];
const FORMATS: OddsFormat[] = ["decimal", "american", "fractional"];

const HELP = `odds-calc: payout, implied probability and bookmaker margin

Usage
  odds-calc <odds> [--stake N]               one price
  odds-calc <odds> <odds> [...] [--method M] a full market, every outcome

Options
  --stake N      stake for the payout (default 100)
  --format F     decimal | american | fractional (default: detect from each price)
  --method M     ${METHODS.join(" | ")} | all (default multiplicative)
  --json         print JSON
  -h, --help     this text

Examples
  odds-calc +150 --stake 20
  odds-calc 5/2
  odds-calc -150 +130 --method all
  odds-calc 4.20 3.70 1.95 --method shin`;

const pct = (x: number, dp = 2) => `${(x * 100).toFixed(dp)}%`;
const us = (d: number) => {
  const a = toAmerican(d);
  const r = Math.round(a);
  return a > 0 ? `+${r}` : `${r}`;
};
const fr = (d: number) => {
  const f = toFractional(d);
  return `${f.num}/${f.den}${f.exact ? "" : " (approx.)"}`;
};

export function run(argv: string[]): { code: number; out: string } {
  const prices: string[] = [];
  let stake = 100, format: OddsFormat | undefined, method = "multiplicative", json = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "-h" || a === "--help") return { code: 0, out: HELP };
    else if (a === "--json") json = true;
    else if (a === "--stake") stake = Number(argv[++i]);
    else if (a === "--format") format = argv[++i] as OddsFormat;
    else if (a === "--method") method = argv[++i] ?? "";
    else if (/^[+\-−]?\d/.test(a) || /^(evens?|evs)$/i.test(a)) prices.push(a);
    else return { code: 2, out: `Unknown argument: ${a}\n\n${HELP}` };
  }
  if (prices.length === 0) return { code: 2, out: HELP };
  if (format && !FORMATS.includes(format)) return { code: 2, out: `Unknown format: ${format}` };
  if (method !== "all" && !METHODS.includes(method as MarginMethod)) return { code: 2, out: `Unknown method: ${method}` };

  try {
    if (prices.length === 1) {
      const c = convert(prices[0], format);
      const p = payout(stake, c.decimal);
      if (json) return { code: 0, out: JSON.stringify({ ...c, ...p }) };
      return {
        code: 0,
        out: [
          `decimal      ${+c.decimal.toFixed(4)}`,
          `american     ${us(c.decimal)}`,
          `fractional   ${fr(c.decimal)}`,
          `implied      ${pct(c.impliedProbability)}  (break-even win rate)`,
          `stake ${stake}    profit ${p.profit.toFixed(2)}    total return ${p.totalReturn.toFixed(2)}`,
        ].join("\n"),
      };
    }
    const o = overround(prices, format);
    const methods = method === "all" ? METHODS : [method as MarginMethod];
    const lines = methods.map((m) => removeMargin(prices, m, format));
    if (json) return { code: 0, out: JSON.stringify({ ...o, fair: lines }) };
    const decs = prices.map((p) => convert(p, format).decimal);
    const out = [
      `outcomes     ${decs.map((d) => +d.toFixed(4)).join(" / ")}`,
      `implied      ${decs.map((d) => pct(1 / d)).join(" / ")}`,
      `book sum     ${pct(o.bookSum)}`,
      `overround    ${pct(o.overround)}`,
      `hold         ${pct(o.hold)}`,
      "",
      "fair line without the margin",
    ];
    for (const l of lines) {
      out.push(
        `${l.method.padEnd(15)}${l.probabilities.map((p) => pct(p).padStart(8)).join("")}   ` +
          `${l.fairOdds.map((d) => d.toFixed(3)).join(" / ")}   ${l.fairOdds.map(us).join(" / ")}`,
      );
    }
    return { code: 0, out: out.join("\n") };
  } catch (e) {
    if (e instanceof OddsError) return { code: 1, out: `error: ${e.message}` };
    throw e;
  }
}

function isMain(): boolean {
  try {
    return !!process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
}

if (isMain()) {
  const r = run(process.argv.slice(2));
  (r.code === 0 ? console.log : console.error)(r.out);
  process.exitCode = r.code;
}
