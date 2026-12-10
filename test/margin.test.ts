import { test } from "node:test";
import assert from "node:assert/strict";
import { overround, removeMargin, type MarginMethod } from "../src/index.js";

const closeAll = (got: number[], want: number[], tol: number) =>
  got.forEach((g, i) => assert.ok(Math.abs(g - want[i]) <= tol, `[${i}] ${g} != ${want[i]}`));

// Three 1X2 football lines and their margin-free probabilities as printed in the
// introduction vignette of the R package `implied` (J. C. Lindstrøm, 2023-06-11).
// https://cran.r-project.org/web/packages/implied/vignettes/introduction.html
const LINES = [
  [4.2, 3.7, 1.95],
  [2.45, 3.7, 2.9],
  [2.05, 3.2, 3.8],
];
const MARGINS = [0.02118602, 0.02326112, 0.06346277];
// The R package stops its root finders at .Machine$double.eps^0.25 (about 1.2e-4), so the
// printed values of the fitted methods carry solver error. Tolerances per method below are
// set just above the largest difference seen; exactness is checked separately.
const TOL: Record<MarginMethod, { p: number; param: number }> = {
  multiplicative: { p: 6e-8, param: 0 },
  additive: { p: 6e-8, param: 0 },
  "odds-ratio": { p: 3e-7, param: 1e-5 },
  power: { p: 3e-6, param: 3e-5 },
  shin: { p: 2e-5, param: 1e-4 },
};
const REFERENCE: Record<MarginMethod, { p: number[][]; param?: number[] }> = {
  multiplicative: {
    p: [[0.2331556, 0.2646631, 0.5021813], [0.3988848, 0.2641264, 0.3369888], [0.4586948, 0.2938514, 0.2474538]],
  },
  additive: {
    p: [[0.2310332, 0.2632083, 0.5057585], [0.4004096, 0.2625166, 0.3370739], [0.4666506, 0.2913457, 0.2420036]],
  },
  "odds-ratio": {
    p: [[0.2320045, 0.2636413, 0.5043542], [0.3996913, 0.2633868, 0.3369219], [0.4634417, 0.2919028, 0.2446556]],
    param: [1.034456, 1.035814, 1.102631],
  },
  power: {
    p: [[0.2311414, 0.2630644, 0.5057941], [0.4003156, 0.2627189, 0.3369655], [0.4667137, 0.2908986, 0.2423877]],
    param: [0.9797666, 0.9788117, 0.9419759],
  },
  shin: {
    p: [[0.2315811, 0.2635808, 0.5048382], [0.4000160, 0.2629336, 0.3370505], [0.4645977, 0.2919757, 0.2434266]],
    param: [0.01054734, 0.01157314, 0.03187455],
  },
};

test("overround matches the reference margins", () => {
  LINES.forEach((line, i) => {
    const o = overround(line);
    assert.ok(Math.abs(o.overround - MARGINS[i]) < 5e-9);
    assert.ok(Math.abs(o.hold - (1 - 1 / o.bookSum)) < 1e-15);
  });
});

test("-110 / -110: overround 1/21, hold 1/22", () => {
  const o = overround(["-110", "-110"]);
  assert.ok(Math.abs(o.overround - 1 / 21) < 1e-12);
  assert.ok(Math.abs(o.hold - 1 / 22) < 1e-12);
});

for (const method of Object.keys(REFERENCE) as MarginMethod[]) {
  test(`${method} matches the implied package`, () => {
    LINES.forEach((line, i) => {
      const fair = removeMargin(line, method);
      closeAll(fair.probabilities, REFERENCE[method].p[i], TOL[method].p);
      const s = fair.probabilities.reduce((a, b) => a + b, 0);
      assert.ok(Math.abs(s - 1) < 1e-12, `sum ${s}`);
      closeAll(fair.fairOdds, fair.probabilities.map((p) => 1 / p), 1e-12);
      const param = REFERENCE[method].param;
      if (param) assert.ok(Math.abs(fair.parameter - param[i]) < TOL[method].param, `${fair.parameter} != ${param[i]}`);
    });
  });
}

test("Shin z is a fixed point of the Jullien-Salanie iteration", () => {
  for (const line of LINES) {
    const r = line.map((d) => 1 / d);
    const B = r.reduce((a, b) => a + b, 0);
    const z = removeMargin(line, "shin").parameter;
    const next = (r.reduce((s, x) => s + Math.sqrt(z * z + (4 * (1 - z) * x * x) / B), 0) - 2) / (r.length - 2);
    assert.ok(Math.abs(next - z) < 1e-12, `${next} != ${z}`);
  }
});

test("power and odds-ratio parameters reproduce the bookmaker probabilities", () => {
  for (const line of LINES) {
    const r = line.map((d) => 1 / d);
    const pw = removeMargin(line, "power");
    closeAll(pw.probabilities.map((p) => p ** pw.parameter), r, 1e-12);
    const or = removeMargin(line, "odds-ratio");
    // odds(r) = c * odds(p)
    closeAll(or.probabilities.map((p) => (or.parameter * p) / (1 - p)), r.map((x) => x / (1 - x)), 1e-12);
  }
});

test("on two outcomes additive and Shin agree", () => {
  for (const line of [["-150", "+130"], ["-110", "-110"], [1.3, 3.6]]) {
    const a = removeMargin(line, "additive").probabilities;
    const s = removeMargin(line, "shin").probabilities;
    closeAll(s, a, 1e-9);
  }
});

test("additive can go negative on long shots (Clarke et al. example)", () => {
  const odds = [0.87, 0.2, 0.1, 0.05, 0.02, 0.01].map((r) => 1 / r);
  const p = removeMargin(odds, "additive").probabilities;
  closeAll(p, [0.8283333, 0.1583333, 0.05833333, 0.008333333, -0.02166667, -0.03166667], 5e-8);
  for (const m of ["multiplicative", "power", "odds-ratio", "shin"] as MarginMethod[]) {
    assert.ok(removeMargin(odds, m).probabilities.every((x) => x > 0), m);
  }
});

test("a line with no margin is left alone", () => {
  for (const m of Object.keys(REFERENCE) as MarginMethod[]) {
    closeAll(removeMargin([2, 2], m).probabilities, [0.5, 0.5], 1e-12);
    closeAll(removeMargin(["+300", "3/1", 2], m).probabilities, [0.25, 0.25, 0.5], 1e-9);
  }
});

test("a market needs two outcomes", () => {
  assert.throws(() => overround([2]));
  assert.throws(() => removeMargin([2]));
});
