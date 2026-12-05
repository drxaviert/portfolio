import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  SCROLL_EASE,
  cubicBezier,
  parseCubicBezier,
  scrollDuration,
  tweenScrollTop,
} from "./scroll-tween";

let queue: FrameRequestCallback[] = [];
let el: HTMLElement;

function frame(now: number) {
  const run = queue;
  queue = [];
  run.forEach((cb) => cb(now));
}

beforeEach(() => {
  queue = [];
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    queue.push(cb);
    return queue.length;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {
    queue = [];
  });
  el = document.createElement("div");
  el.scrollTop = 1000;
});

afterEach(() => vi.unstubAllGlobals());

describe("cubicBezier", () => {
  const ease = cubicBezier(...SCROLL_EASE);
  it("pins the ends, starts gently and has a long soft tail", () => {
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
    expect(ease(0.1)).toBeLessThan(0.05);
    expect(ease(0.5)).toBeGreaterThan(0.75);
    expect(ease(0.85)).toBeLessThan(0.995);
  });
  it("parses a computed cubic-bezier string", () => {
    expect(
      parseCubicBezier("cubic-bezier(0.55, 0, 0.1, 1)")?.(0.3),
    ).toBeCloseTo(ease(0.3), 5);
    expect(parseCubicBezier("ease")).toBeNull();
  });
});

describe("scrollDuration", () => {
  it("clamps 1100..1500ms and is 1200ms at 1000px", () => {
    expect(scrollDuration(0)).toBe(1100);
    expect(scrollDuration(1000)).toBe(1200);
    expect(scrollDuration(99999)).toBe(1500);
  });
});

describe("tweenScrollTop", () => {
  it("eases to the target and lands exactly on it", () => {
    tweenScrollTop(el, 0);
    frame(0);
    frame(40);
    expect(el.scrollTop).toBeGreaterThan(950);
    frame(350);
    expect(el.scrollTop).toBeGreaterThan(0);
    expect(el.scrollTop).toBeLessThan(950);
    frame(1300);
    expect(el.scrollTop).toBe(0);
  });

  it("cancels on wheel and leaves the scroll where it is", () => {
    const onEnd = vi.fn();
    tweenScrollTop(el, 0, { onEnd });
    frame(0);
    frame(350);
    const at = el.scrollTop;
    window.dispatchEvent(new Event("wheel"));
    frame(500);
    expect(el.scrollTop).toBe(at);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it("restarts from the current position without stacking", () => {
    const first = vi.fn();
    tweenScrollTop(el, 0, { onEnd: first });
    frame(0);
    frame(350);
    tweenScrollTop(el, 0);
    expect(first).toHaveBeenCalledTimes(1);
    frame(1300);
    frame(2600);
    expect(el.scrollTop).toBe(0);
  });

  it("jumps at once under reduced motion", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    tweenScrollTop(el, 0);
    expect(el.scrollTop).toBe(0);
    expect(queue).toHaveLength(0);
  });
});
