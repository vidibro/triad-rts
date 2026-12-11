import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dist, isqrt } from "../src/sim/fixed.js";
import { Rng } from "../src/sim/rng.js";

describe("fixed-point maths", () => {
  it("isqrt is the exact floor square root", () => {
    const rng = new Rng(7);
    for (let i = 0; i < 5000; i++) {
      const n = rng.nextU32() * 1000 + rng.int(1000);
      const r = isqrt(n);
      assert.ok(r * r <= n && (r + 1) * (r + 1) > n, `isqrt(${n}) = ${r}`);
    }
    assert.equal(isqrt(0), 0);
    assert.equal(isqrt(-5), 0);
    assert.equal(isqrt(1), 1);
    assert.equal(isqrt(99), 9);
  });

  it("dist returns integers", () => {
    assert.equal(dist(0, 0, 3, 4), 5);
    assert.ok(Number.isInteger(dist(10, 17, 1003, -455)));
  });
});

describe("Rng", () => {
  it("is reproducible for a seed", () => {
    const a = new Rng(42);
    const b = new Rng(42);
    for (let i = 0; i < 1000; i++) assert.equal(a.nextU32(), b.nextU32());
  });

  it("differs between seeds", () => {
    const a = new Rng(1);
    const b = new Rng(2);
    const sa = Array.from({ length: 16 }, () => a.nextU32());
    const sb = Array.from({ length: 16 }, () => b.nextU32());
    assert.notDeepEqual(sa, sb);
  });

  it("range stays within bounds and covers them", () => {
    const r = new Rng(3);
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) {
      const v = r.range(-2, 2);
      assert.ok(v >= -2 && v <= 2);
      seen.add(v);
    }
    assert.equal(seen.size, 5);
  });
});
