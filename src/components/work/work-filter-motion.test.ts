import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  EASE_IN,
  EASE_OUT,
  ENTER_FROM,
  EXIT_TO,
  FULL_RANGE,
  OUT_HOLD,
  REST,
  plan,
  remaining,
  scaledMs,
} from "./work-filter-motion";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("filter motion values", () => {
  it("match the tokens and the entrance keyframes they stand in for", () => {
    const globals = read("src/app/globals.css");
    expect(globals).toContain("--ease-exit-in: cubic-bezier(0.4, 0, 1, 1)");
    expect(globals).toContain("--ease-calm: cubic-bezier(0.4, 0, 0.2, 1)");
    expect(globals).toContain("--duration-medium-7: 360ms");
    expect(globals).toContain("--duration-medium-8: 700ms");
    expect(EASE_OUT).toBe("cubic-bezier(0.4, 0, 1, 1)");
    expect(EASE_IN).toBe("cubic-bezier(0.4, 0, 0.2, 1)");

    const css = read("src/components/work/work-list.css");
    expect(css).toMatch(
      /@keyframes wd-work-soft\s*\{\s*from\s*\{\s*opacity: 0;\s*transform: translateY\(7px\);\s*filter: blur\(8px\)/,
    );
    expect(ENTER_FROM).toEqual({ opacity: 0, y: 7, blur: 8 });
    expect(EXIT_TO).toEqual({ opacity: 0, y: -10, blur: 8 });
    expect(REST).toEqual({ opacity: 1, y: 0, blur: 0 });
  });
});

describe("plan", () => {
  it("plays wd-work-filter-out unchanged from rest: hold, then rise, fade, blur", () => {
    const p = plan(REST, "gone", 3, false, false)!;
    expect(p.duration).toBe(360);
    expect(p.delay).toBe(72);
    expect(p.keyframes).toHaveLength(3);
    expect(p.keyframes[1]).toMatchObject({ offset: OUT_HOLD, opacity: 1 });
    expect(p.keyframes[2]).toMatchObject({
      opacity: 0,
      transform: "translateY(-10px)",
      filter: "blur(8px)",
    });
  });

  it("plays wd-work-soft unchanged for a fresh arrival", () => {
    const p = plan(ENTER_FROM, "rest", 2, false, false)!;
    expect(p.duration).toBe(700);
    expect(p.delay).toBe(80);
    expect(p.keyframes[0]).toMatchObject({
      opacity: 0,
      transform: "translateY(7px)",
      filter: "blur(8px)",
    });
    expect(p.keyframes[1]).toMatchObject({ opacity: 1, filter: "none" });
  });

  it("starts an interrupt from the painted state, at once, over the share left", () => {
    // Half way through an entrance, then a click sends the row out.
    const mid = { opacity: 0.5, y: 3.5, blur: 4 };
    const p = plan(mid, "gone", 4, true, false)!;
    expect(p.delay).toBe(0);
    expect(p.keyframes[0]).toMatchObject({
      opacity: 0.5,
      transform: "translateY(3.5px)",
      filter: "blur(4px)",
    });
    expect(p.duration).toBe(
      scaledMs(360, remaining(mid, EXIT_TO, FULL_RANGE, false)),
    );
    expect(p.duration).toBeLessThan(360);
  });

  it("makes a nearly finished fade that reverses short", () => {
    const nearly = { opacity: 0.05, y: -9.5, blur: 7.6 };
    const p = plan(nearly, "rest", 0, true, false)!;
    expect(p.duration).toBeGreaterThan(600); // it has the whole way back to go
    const almostBack = { opacity: 0.95, y: -0.5, blur: 0.4 };
    expect(plan(almostBack, "rest", 0, true, false)!.duration).toBeLessThan(80);
  });

  it("has nothing to play for a row already at its target", () => {
    expect(plan(REST, "rest", 0, true, false)).toBeNull();
  });

  it("is opacity only under reduced motion, and hands off the same way", () => {
    const fresh = plan(REST, "gone", 5, false, true)!;
    expect(fresh.duration).toBe(150);
    expect(fresh.delay).toBe(0);
    fresh.keyframes.forEach((k) => {
      expect(k.transform).toBeUndefined();
      expect(k.filter).toBeUndefined();
    });
    const mid = plan({ opacity: 0.25, y: 0, blur: 0 }, "rest", 0, true, true)!;
    expect(mid.keyframes[0]).toMatchObject({ opacity: 0.25 });
    expect(mid.duration).toBe(113);
  });
});
