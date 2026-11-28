import { describe, expect, test } from "vitest";
import { effectiveness } from "../src/lib/typechart";
import { bestProduct, calcCP, CPM, ivRatio, statsUnderCap } from "../src/lib/stats";

describe("type chart", () => {
  test("GO multipliers", () => {
    expect(effectiveness("fighting", ["normal"])).toBe(1.6);
    expect(effectiveness("normal", ["ghost"])).toBe(0.390625);
    expect(effectiveness("ground", ["flying"])).toBe(0.390625);
    expect(effectiveness("ice", ["dragon", "flying"])).toBeCloseTo(2.56);
    expect(effectiveness("water", ["water", "grass"])).toBeCloseTo(0.390625);
  });
});

describe("stats", () => {
  const azumarill: [number, number, number] = [112, 152, 225];
  test("CP formula", () => {
    // Azumarill 15/15/15 at level 40 (CPM 0.7903) is 1,588 CP (its known level-40 max).
    expect(calcCP(azumarill, [15, 15, 15], 0.790300011634826)).toBe(1588);
  });
  test("stays under the cap", () => {
    expect(statsUnderCap(azumarill, [0, 15, 15], 1500).cp).toBeLessThanOrEqual(1500);
  });
  test("low attack beats hundo for Great League stat product", () => {
    expect(ivRatio(azumarill, [0, 15, 15], 1500)).toBeGreaterThan(ivRatio(azumarill, [15, 15, 15], 1500));
    expect(ivRatio(azumarill, [0, 15, 15], 1500)).toBeLessThanOrEqual(1);
  });
  test("Master League best is 15/15/15", () => {
    expect(ivRatio(azumarill, [15, 15, 15], 10000)).toBe(1);
    expect(bestProduct(azumarill, 10000)).toBeGreaterThan(bestProduct(azumarill, 1500));
  });
});

describe("level search", () => {
  // Reference: walk down from level 50 one half-level at a time.
  function linear(base: [number, number, number], ivs: [number, number, number], cap: number) {
    for (let i = 98; i >= 0; i--) {
      const cp = calcCP(base, ivs, CPM[i]);
      if (cp <= cap || i === 0) return { level: i / 2 + 1, cp };
    }
    throw new Error("unreachable");
  }
  test("binary search matches a linear scan", () => {
    const species: [number, number, number][] = [
      [112, 152, 225], [121, 152, 155], [226, 190, 225], [118, 111, 128], [92, 108, 270], [300, 250, 300],
    ];
    for (const base of species)
      for (const cap of [500, 1500, 2500])
        for (let a = 0; a <= 15; a += 5)
          for (let d = 0; d <= 15; d += 3)
            for (let h = 0; h <= 15; h += 7) {
              const ivs: [number, number, number] = [a, d, h];
              const got = statsUnderCap(base, ivs, cap);
              const want = linear(base, ivs, cap);
              expect([got.level, got.cp]).toEqual([want.level, want.cp]);
            }
  });
});
