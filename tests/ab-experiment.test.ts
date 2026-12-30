import { describe, expect, it } from "vitest";
import { analyzeExperiment } from "../src/ab/experiment.js";

describe("aggregate A/B outcome analysis", () => {
  it("calculates rates, absolute and relative lift and difference interval", () => {
    const report = analyzeExperiment({recipients:1000,events:50},{recipients:1000,events:65});
    expect(report.a.rate).toBeCloseTo(.05);
    expect(report.b.rate).toBeCloseTo(.065);
    expect(report.difference).toBeCloseTo(.015);
    expect(report.relativeLift).toBeCloseTo(.3);
    expect(report.a.lower).toBeCloseTo(.03813, 4);
    expect(report.a.upper).toBeCloseTo(.06531, 4);
    expect(report.lower).toBeLessThan(0);
    expect(report.upper).toBeGreaterThan(0);
    expect(report.direction).toBe("uncertain");
  });

  it("returns symmetric direction under variant reversal", () => {
    const a = {recipients:10000,events:500};
    const b = {recipients:10000,events:800};
    const forward = analyzeExperiment(a,b);
    const reverse = analyzeExperiment(b,a);
    expect(forward.direction).toBe("higher");
    expect(reverse.direction).toBe("lower");
    expect(forward.lower).toBeCloseTo(-reverse.upper, 12);
    expect(forward.upper).toBeCloseTo(-reverse.lower, 12);
  });

  it("handles zero baselines, complete outcomes and sparse samples without NaN", () => {
    const zero = analyzeExperiment({recipients:20,events:0},{recipients:20,events:0});
    expect(zero.relativeLift).toBeNull();
    expect(zero.a.lower).toBe(0);
    expect(zero.lower).toBeLessThan(0);
    expect(zero.upper).toBeGreaterThan(0);
    expect(zero.sparse).toBe(true);
    const all = analyzeExperiment({recipients:1,events:0},{recipients:1,events:1});
    expect(all.a.lower).toBe(0);
    expect(all.b.upper).toBe(1);
    expect(all.upper).toBe(1);
    expect(all.direction).toBe("uncertain");
  });

  it("rejects invalid counts", () => {
    for (const a of [{recipients:0,events:0},{recipients:10,events:11},{recipients:10,events:-1},{recipients:10.5,events:1},{recipients:10,events:1.5},{recipients:Infinity,events:1},{recipients:1000000001,events:1}]) {
      expect(() => analyzeExperiment(a,{recipients:100,events:1})).toThrow("whole-number counts");
    }
  });
});
