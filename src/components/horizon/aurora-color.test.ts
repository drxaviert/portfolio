import { describe, expect, it } from "vitest";
import { enrich, fromLab, toLab, turnHue, type Rgb } from "./aurora-color";

const hue = (c: Rgb) => {
  const [, a, b] = toLab(c);

  return ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
};
const gap = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

describe("aurora colour", () => {
  const amber: Rgb = [247, 209, 156];
  const rose: Rgb = [245, 214, 226];

  it("round-trips through OKLab", () => {
    fromLab(toLab(amber)).forEach((v, i) => expect(v).toBeCloseTo(amber[i], 0));
  });

  it("turns the hue and keeps lightness and chroma", () => {
    const turned = turnHue(amber, rose, 0.75);
    const [l, a, b] = toLab(turned);
    const [l0, a0, b0] = toLab(amber);

    expect(gap(hue(turned), hue(rose))).toBeLessThan(
      gap(hue(amber), hue(rose)) * 0.5,
    );
    // Within what sRGB can show of that hue.
    expect(Math.abs(l - l0)).toBeLessThan(0.015);
    expect(Math.abs(Math.hypot(a, b) - Math.hypot(a0, b0))).toBeLessThan(0.015);
  });

  it("enriches a colour without darkening it, as far as sRGB goes", () => {
    for (const gain of [1, 1.2, 5]) {
      const rich = enrich(rose, gain);
      const [l, a, b] = toLab(rich);
      const [l0, a0, b0] = toLab(rose);

      expect(l).toBeCloseTo(l0, 2);
      expect(gap(hue(rich), hue(rose))).toBeLessThan(2);
      expect(Math.hypot(a, b)).toBeGreaterThanOrEqual(
        Math.hypot(a0, b0) - 1e-3,
      );
      if (gain === 1.2) {
        expect(Math.hypot(a, b) / Math.hypot(a0, b0)).toBeCloseTo(1.2, 1);
      }
    }
  });

  it("does nothing at 0, matches at 1, and leaves greys alone", () => {
    turnHue(amber, rose, 0).forEach((v, i) =>
      expect(v).toBeCloseTo(amber[i], 0),
    );
    expect(gap(hue(turnHue(amber, rose, 1)), hue(rose))).toBeLessThan(2);
    expect(turnHue([128, 128, 128], rose, 1)).toEqual([128, 128, 128]);
    expect(turnHue(amber, [128, 128, 128], 1)).toEqual(amber);
  });
});
