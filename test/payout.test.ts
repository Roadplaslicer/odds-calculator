import { test } from "node:test";
import assert from "node:assert/strict";
import { payout, expectedValue, parlay, OddsError } from "../src/index.js";

const close = (a: number, b: number, tol = 1e-9) =>
  assert.ok(Math.abs(a - b) <= tol, `${a} != ${b}`);

test("payout of a plus price", () => {
  const p = payout(20, "+150");
  close(p.profit, 30);
  close(p.totalReturn, 50);
  close(p.breakEven, 0.4);
});

test("payout of a minus price", () => {
  const p = payout(110, "-110");
  close(p.profit, 100);
  close(p.totalReturn, 210);
});

test("payout of a short fractional price", () => {
  const p = payout(40, "1/4");
  close(p.profit, 10);
  close(p.totalReturn, 50);
});

test("zero stake and bad stake", () => {
  close(payout(0, 3).totalReturn, 0);
  assert.throws(() => payout(-1, 2), OddsError);
  assert.throws(() => payout(Number.NaN, 2), OddsError);
});

test("expected value is zero at the implied probability", () => {
  close(expectedValue(0.4, "+150"), 0);
  close(expectedValue(110 / 210, "-110"), 0);
  // a coin flip at -110 loses 1/22 of the stake
  close(expectedValue(0.5, "-110"), -1 / 22);
  close(expectedValue(0.5, "+120"), 0.1);
  assert.throws(() => expectedValue(1.5, 2), OddsError);
});

test("parlay multiplies the legs", () => {
  close(parlay(["-110", "-110"]), (21 / 11) ** 2);
  close(parlay([2, "+150", "1/4"]), 2 * 2.5 * 1.25);
  assert.throws(() => parlay([]), OddsError);
});
