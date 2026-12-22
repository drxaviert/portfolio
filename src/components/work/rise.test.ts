import { describe, expect, it } from "vitest";
import {
  RISE_SCALE,
  carryFromStart,
  growKeyframes,
  matrixOffsetY,
  parseSeconds,
  riseStartOffset,
  panelOpenSeconds,
  riseTiming,
  startScaleFor,
} from "./rise";

describe("rise start pose", () => {
  it("starts below the viewport, whatever the zoom", () => {
    // 900px tall, unzoomed: the panel's top sits under the bottom edge.
    expect(riseStartOffset(900, 1, 40)).toBeGreaterThanOrEqual(900);
    // Zoomed layer (--fit 0.8): the panel's own px are larger than the screen's.
    const y = riseStartOffset(900, 0.8, 40)!;
    expect(y * 0.8).toBeGreaterThanOrEqual(900);
  });

  it("is never shorter than the nav's span, so the carry has room", () => {
    expect(riseStartOffset(300, 1, 500)).toBe(501);
  });

  it("has no start when the nav has no distance to travel", () => {
    expect(riseStartOffset(900, 1, 0)).toBeNull();
    expect(riseStartOffset(900, 1, 1)).toBeNull();
  });
});

describe("riseStartScale per width", () => {
  it("is the base scale where the panel is much wider than the nav", () => {
    expect(startScaleFor(400, 1500)).toBe(RISE_SCALE);
    expect(startScaleFor(400, 3000)).toBe(RISE_SCALE);
  });

  it("is raised where the panel barely clears the nav (narrow widths)", () => {
    // 768: nav 700 wide in a ~730 panel.
    const narrow = startScaleFor(700, 730);
    expect(narrow).toBeGreaterThan(RISE_SCALE);
    expect(narrow).toBeLessThanOrEqual(0.98);
  });

  it("never reaches 1, so the panel always grows, and never goes below the base", () => {
    expect(startScaleFor(5000, 600)).toBeLessThan(1);
    expect(startScaleFor(10, 2000)).toBe(RISE_SCALE);
  });

  it("falls back to the base with no measurable panel", () => {
    expect(startScaleFor(400, 0)).toBe(RISE_SCALE);
  });
});

describe("carry trigger", () => {
  const base = { span: 120, k: 1, zoom: 1 };

  it("carries when the nav starts exactly where the rule puts it", () => {
    // Panel far below: the nav is still at the full span.
    expect(carryFromStart({ ...base, edge: 900, delta: 120 })).toBe(true);
    // Reopen mid-close: panel edge 40 below the row, nav 40 below too.
    expect(carryFromStart({ ...base, edge: 40, delta: 40 })).toBe(true);
  });

  it("tolerates sub-pixel measurement error only", () => {
    expect(carryFromStart({ ...base, edge: 900, delta: 121 })).toBe(true);
    expect(carryFromStart({ ...base, edge: 900, delta: 124 })).toBe(false);
  });

  it("does not carry a nav that is somewhere else, or with no span", () => {
    expect(carryFromStart({ ...base, edge: 40, delta: 120 })).toBe(false);
    expect(carryFromStart({ ...base, span: 0, edge: 0, delta: 0 })).toBe(false);
  });

  it("scales the rule by the layer's zoom", () => {
    expect(
      carryFromStart({ span: 100, edge: 900, k: 1, zoom: 0.8, delta: 80 }),
    ).toBe(true);
  });
});

describe("grow frames and reversal", () => {
  const ease: [number, number, number, number] = [0.23, 1, 0.32, 1];
  const scale = (k: Keyframe) => Number(k.scale);

  it("runs from the start scale to rest with the corner radius constant on screen", () => {
    const frames = growKeyframes(0.97, 1, ease, 12, { from: 900, to: 0 });
    expect(scale(frames[0])).toBeCloseTo(0.97);
    expect(scale(frames[frames.length - 1])).toBeCloseTo(1);
    for (const k of frames) {
      // painted radius = css radius * scale = the rest radius
      expect(parseFloat(String(k.borderRadius)) * scale(k)).toBeCloseTo(12);
    }
  });

  it("reverses from a mid pose: the first frame is the live pose, the last the target", () => {
    const live = { s: 0.992, y: 300 };
    const frames = growKeyframes(live.s, 0.97, ease, 12, {
      from: live.y,
      to: 900,
    });
    expect(scale(frames[0])).toBeCloseTo(live.s);
    expect(String(frames[0].translate)).toBe(`0px ${live.y * (1 - live.s)}px`);
    expect(scale(frames[frames.length - 1])).toBeCloseTo(0.97);
    expect(frames[frames.length - 1].translate).toBe(
      `0px ${900 * (1 - 0.97)}px`,
    );
  });

  it("reads a live offset out of a computed matrix", () => {
    expect(matrixOffsetY("none")).toBe(0);
    expect(matrixOffsetY("")).toBe(0);
    expect(matrixOffsetY("matrix(1, 0, 0, 1, 0, 312.5)")).toBe(312.5);
    expect(
      matrixOffsetY("matrix3d(1,0,0,0, 0,1,0,0, 0,0,1,0, 0,-48,0,1)"),
    ).toBe(-48);
  });
});

describe("timing tokens (B)", () => {
  it("parses ms and s durations", () => {
    expect(parseSeconds("1000ms")).toBe(1);
    expect(parseSeconds("0.5s")).toBe(0.5);
    expect(parseSeconds("")).toBeNull();
    expect(parseSeconds("0ms")).toBeNull();
  });

  it("reads --duration-long-4 and --ease-emphasized-decelerate", () => {
    const root = document.documentElement;
    root.style.setProperty("--duration-long-4", "1000ms");
    root.style.setProperty(
      "--ease-emphasized-decelerate",
      "cubic-bezier(0.23, 1, 0.32, 1)",
    );
    expect(riseTiming()).toEqual({ seconds: 1, ease: [0.23, 1, 0.32, 1] });
    root.style.setProperty("--duration-long-4", "2000ms");
    expect(riseTiming().seconds).toBe(2);
    root.style.removeProperty("--duration-long-4");
    root.style.removeProperty("--ease-emphasized-decelerate");
  });

  it("takes the panel's own length when the stylesheet sets one (phones)", () => {
    const panel = document.createElement("div");
    document.body.append(panel);
    expect(panelOpenSeconds(panel)).toBeNull();
    expect(riseTiming(panel).seconds).toBe(1);
    panel.style.setProperty("--wd-open-duration", "360ms");
    expect(panelOpenSeconds(panel)).toBe(0.36);
    expect(riseTiming(panel).seconds).toBe(0.36);
    panel.remove();
  });

  it("falls back to B's values when the tokens are missing", () => {
    expect(riseTiming()).toEqual({ seconds: 1, ease: [0.23, 1, 0.32, 1] });
  });
});
