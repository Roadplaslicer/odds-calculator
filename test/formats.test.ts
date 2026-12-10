import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseOdds, detectFormat, fromAmerican, fromFractional, fromProbability,
  toAmerican, toFractional, impliedProbability, convert, OddsError,
} from "../src/index.js";

const close = (a: number, b: number, tol = 1e-12) =>
  assert.ok(Math.abs(a - b) <= tol, `${a} != ${b} (tol ${tol})`);

test("the same price in three formats gives the same decimal odds", () => {
  close(parseOdds("2.50"), 2.5);
  close(parseOdds("+150"), 2.5);
  close(parseOdds("3/2"), 2.5);
  close(parseOdds(2.5), 2.5);
});

test("American minus prices", () => {
  close(fromAmerican(-110), 1 + 100 / 110);
  close(fromAmerican(-400), 1.25);
  close(fromAmerican(-100), 2);
  close(fromAmerican(100), 2);
});

test("format detection", () => {
  assert.equal(detectFormat("+150"), "american");
  assert.equal(detectFormat("-110"), "american");
  assert.equal(detectFormat("−110"), "american");
  assert.equal(detectFormat("5/2"), "fractional");
  assert.equal(detectFormat("evens"), "fractional");
  assert.equal(detectFormat("1.91"), "decimal");
  assert.equal(detectFormat("150"), "decimal");
});

test("an explicit format overrides detection", () => {
  close(parseOdds("150", "american"), 2.5);
  close(parseOdds(150, "american"), 2.5);
  close(parseOdds("evens"), 2);
  close(parseOdds("EVS", "fractional"), 2);
  close(parseOdds(" 11/10 "), 2.1);
});

test("bad input throws OddsError", () => {
  for (const bad of ["", "abc", "1", "0.95", "+50", "-99", "0/1", "5/0", "2,5,0"]) {
    assert.throws(() => parseOdds(bad), OddsError, bad);
  }
  assert.throws(() => fromFractional(-1, 2), OddsError);
  assert.throws(() => fromProbability(0), OddsError);
  assert.throws(() => fromProbability(1.2), OddsError);
});

test("decimal to American", () => {
  close(toAmerican(2.5), 150);
  close(toAmerican(2), 100);
  close(toAmerican(1.25), -400);
  close(toAmerican(fromAmerican(-110)), -110, 1e-9);
  close(toAmerican(fromAmerican(+237)), 237, 1e-9);
});

test("decimal to fractional", () => {
  assert.deepEqual(toFractional(2.5), { num: 3, den: 2, exact: true });
  assert.deepEqual(toFractional(3.5), { num: 5, den: 2, exact: true });
  assert.deepEqual(toFractional(2), { num: 1, den: 1, exact: true });
  assert.deepEqual(toFractional(1.25), { num: 1, den: 4, exact: true });
  assert.deepEqual(toFractional(fromAmerican(-110)), { num: 10, den: 11, exact: true });
  assert.deepEqual(toFractional(1.0909090909090908), { num: 1, den: 11, exact: true });
  // 1.91 is 91/100 exactly; with a smaller cap the closest fraction is 10/11
  assert.deepEqual(toFractional(1.91), { num: 91, den: 100, exact: true });
  assert.deepEqual(toFractional(1.91, 20), { num: 10, den: 11, exact: false });
  // pi - 1 with denominator up to 100 -> 2.14159 ~ 15/7 (semiconvergent check)
  const f = toFractional(Math.PI + 1, 100);
  assert.equal(f.exact, false);
  assert.ok(f.den <= 100);
  close(f.num / f.den, Math.PI, 1e-3);
});

test("fractional round trip for every a/b up to 20/20", () => {
  for (let a = 1; a <= 20; a++) {
    for (let b = 1; b <= 20; b++) {
      const f = toFractional(fromFractional(a, b), 20);
      assert.ok(f.exact, `${a}/${b}`);
      close(f.num / f.den, a / b, 1e-12);
    }
  }
});

test("implied probability", () => {
  close(impliedProbability("2.50"), 0.4);
  close(impliedProbability("-110"), 110 / 210);
  close(impliedProbability("+150"), 0.4);
  close(impliedProbability("1/4"), 0.8);
  close(fromProbability(0.25), 4);
});

test("convert returns every format", () => {
  const c = convert("-400");
  close(c.decimal, 1.25);
  close(c.american, -400);
  assert.deepEqual(c.fractional, { num: 1, den: 4, exact: true });
  close(c.impliedProbability, 0.8);
});
