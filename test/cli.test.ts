import { test } from "node:test";
import assert from "node:assert/strict";
import { run } from "../src/cli.js";

test("one price", () => {
  const r = run(["+150", "--stake", "20"]);
  assert.equal(r.code, 0);
  assert.match(r.out, /decimal\s+2\.5\n/);
  assert.match(r.out, /fractional\s+3\/2\n/);
  assert.match(r.out, /implied\s+40\.00%/);
  assert.match(r.out, /profit 30\.00\s+total return 50\.00/);
});

test("a market with every method", () => {
  const r = run(["-150", "+130", "--method", "all"]);
  assert.equal(r.code, 0);
  assert.match(r.out, /overround\s+3\.48%/);
  assert.match(r.out, /hold\s+3\.36%/);
  assert.match(r.out, /multiplicative\s+57\.98%\s+42\.02%\s+1\.725 \/ 2\.380\s+-138 \/ \+138/);
  assert.match(r.out, /shin\s+58\.26%/);
});

test("JSON output", () => {
  const r = run(["4.20", "3.70", "1.95", "--method", "shin", "--json"]);
  const j = JSON.parse(r.out);
  assert.ok(Math.abs(j.fair[0].parameter - 0.010608058) < 1e-8);
  assert.ok(Math.abs(j.overround - 0.02118602) < 1e-8);
});

test("errors", () => {
  assert.equal(run(["+50"]).code, 1);
  assert.equal(run(["2", "2", "--method", "magic"]).code, 2);
  assert.equal(run(["--nope"]).code, 2);
  assert.equal(run([]).code, 2);
  assert.equal(run(["--help"]).code, 0);
});
