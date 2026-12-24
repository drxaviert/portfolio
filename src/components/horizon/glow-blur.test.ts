import { describe, expect, it } from "vitest";
import { BP } from "@/lib/breakpoints";
import {
  GLOW_BLUR_FILTER,
  GLOW_BLUR_KNOTS,
  glowBlurFactor,
  glowBlurFactorCss,
} from "./glow-blur";

/** Evaluate the fallback's calc() at a viewport width (no browser needed). */
function evalCss(width: number): number {
  const js = glowBlurFactorCss()
    .replace(/^calc\(/, "(")
    .split("tan(atan2(100vw, 1px))")
    .join(String(width));
  const clamp = (lo: number, v: number, hi: number) =>
    Math.min(Math.max(v, lo), hi);

  return new Function("clamp", `return ${js}`)(clamp) as number;
}

describe("glowBlurFactor", () => {
  it("is 1 from the desktop breakpoint up (1440 and wider unchanged)", () => {
    for (const w of [BP.xl, 1440, 1920, 3840])
      expect(glowBlurFactor(w)).toBe(1);
  });

  it("keeps the old step values in the middle of each lower tier", () => {
    expect(glowBlurFactor(896)).toBeCloseTo(0.5333, 4);
    expect(glowBlurFactor(1152)).toBeCloseTo(0.7111, 4);
    expect(glowBlurFactor(640)).toBeCloseTo(0.45, 4);
  });

  it("has no step at 768, 1024 or 1280", () => {
    for (const edge of [BP.md, BP.lg, BP.xl]) {
      expect(
        Math.abs(glowBlurFactor(edge) - glowBlurFactor(edge - 0.01)),
      ).toBeLessThan(0.001);
    }
  });

  it("never decreases as the window grows, and moves < 0.3%/px", () => {
    let prev = glowBlurFactor(300);

    for (let w = 301; w <= 3000; w += 1) {
      const f = glowBlurFactor(w);

      expect(f).toBeGreaterThanOrEqual(prev);
      expect(f - prev).toBeLessThan(0.003);
      prev = f;
    }
  });

  it("the CSS fallback is written from the same knots", () => {
    for (const [x, y] of GLOW_BLUR_KNOTS) {
      expect(glowBlurFactor(x)).toBeCloseTo(y, 6);
    }

    expect(GLOW_BLUR_FILTER).toContain("var(--horizon-blob-blur)");
    expect(GLOW_BLUR_FILTER).toContain("100vw");
  });

  it("the CSS fallback's calc evaluates to glowBlurFactor at every width", () => {
    for (const w of [
      320, 640, 700, 768, 896, 1023, 1024, 1152, 1200, 1280, 1440, 3440, 7680,
    ]) {
      expect(evalCss(w)).toBeCloseTo(glowBlurFactor(w), 9);
    }
  });
});
