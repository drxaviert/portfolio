import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  EASE_IN,
  EASE_OUT,
  ENTER_FROM,
  EXIT_TO,
  OUT_HOLD,
  REST,
  RowMotionEngine,
  fullRange,
  plan,
  remaining,
  scaledMs,
} from "./work-filter-motion";
import { FILTER_TIMING } from "./work-filter";

const { outMs, outStepMs, inMs, inStepMs, cap, blurPx } = FILTER_TIMING;
const FRESH = { ...ENTER_FROM, blur: blurPx };
const GONE = { ...EXIT_TO, blur: blurPx };

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("filter motion values", () => {
  it("match the curve tokens they stand in for", () => {
    const globals = read("src/app/globals.css");
    expect(globals).toContain(`--ease-exit-in: ${EASE_OUT}`);
    expect(globals).toContain(`--ease-calm: ${EASE_IN}`);
    expect(ENTER_FROM).toEqual({ opacity: 0, y: 7 });
    expect(EXIT_TO).toEqual({ opacity: 0, y: -10 });
    expect(REST).toEqual({ opacity: 1, y: 0, blur: 0 });
  });
});

describe("RowMotionEngine", () => {
  afterEach(() => document.body.replaceChildren());

  /** The delay the engine gives a leaving row that opened with the page. */
  function delayOf(style: Partial<CSSStyleDeclaration>): number {
    const row = document.body.appendChild(document.createElement("li"));
    row.dataset.workEnter = "";
    Object.assign(row.style, style);
    const animate = vi.fn(() => ({ cancel() {}, onfinish: null }));
    Object.assign(row, { animate });
    const engine = new RowMotionEngine(vi.fn(), () => false);
    engine.sync({ a: { kind: "out", i: 3 } }, new Map([["a", row]]));

    return (
      animate.mock.calls as unknown as [unknown, { delay: number }][]
    )[0][1].delay;
  }

  it("staggers the first change too: a landed entrance is a row at rest", () => {
    expect(delayOf({ opacity: "1" })).toBe(3 * outStepMs);
  });

  it("takes a row still entering at once, from where it is", () => {
    expect(delayOf({ opacity: "0.5" })).toBe(0);
  });
});

describe("plan", () => {
  it("holds a leaving row at rest, then it rises, fades and blurs", () => {
    const p = plan(REST, "gone", 3, false, false)!;
    expect(p.duration).toBe(outMs);
    expect(p.delay).toBe(3 * outStepMs);
    expect(p.keyframes).toHaveLength(3);
    expect(p.keyframes[1]).toMatchObject({ offset: OUT_HOLD, opacity: 1 });
    expect(p.keyframes[2]).toMatchObject({
      opacity: 0,
      transform: "translateY(-10px)",
      filter: "blur(8px)",
    });
  });

  it("rises a fresh arrival out of the blur", () => {
    const p = plan(FRESH, "rest", 2, false, false)!;
    expect(p.duration).toBe(inMs);
    expect(p.delay).toBe(2 * inStepMs);
    expect(p.keyframes[0]).toMatchObject({
      opacity: 0,
      transform: "translateY(7px)",
      filter: "blur(8px)",
    });
    expect(p.keyframes[1]).toMatchObject({ opacity: 1, filter: "none" });
  });

  it("shares the last beat between the rows past the cap", () => {
    expect(plan(FRESH, "rest", 19, false, false)!.delay).toBe(cap * inStepMs);
    expect(plan(REST, "gone", 19, false, false)!.delay).toBe(cap * outStepMs);
  });

  it("plays the caller's timing, with no filter where the panel has no blur", () => {
    const touch = { ...FILTER_TIMING, inMs: 220, blurPx: 0 };
    const p = plan({ ...ENTER_FROM, blur: 0 }, "rest", 1, false, false, touch)!;
    expect(p.duration).toBe(220);
    p.keyframes.forEach((k) => expect(k.filter).toBe("none"));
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
      scaledMs(outMs, remaining(mid, GONE, fullRange(blurPx), false)),
    );
    expect(p.duration).toBeLessThan(outMs);
  });

  it("makes a nearly finished fade that reverses short", () => {
    const nearly = { opacity: 0.05, y: -9.5, blur: 7.6 };
    const p = plan(nearly, "rest", 0, true, false)!;
    expect(p.duration).toBeGreaterThan(0.85 * inMs); // it has the whole way back to go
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
