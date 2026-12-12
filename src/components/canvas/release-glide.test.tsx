import { act, renderHook } from "@testing-library/react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { describe, expect, it, vi } from "vitest";
import { releaseHandVelocity } from "./pan-physics";
import type { PointSample } from "./pan-physics";
import { PAN_TUNING, usePan } from "./use-pan";

const T = PAN_TUNING.release;

/** n moves, one every stepMs, stepPx apart, starting at the press. */
function trace(n: number, stepMs: number, stepPx: number): PointSample[] {
  return Array.from({ length: n + 1 }, (_, i) => ({
    t: i * stepMs,
    x: i * stepPx,
    y: 0,
  }));
}

describe("releaseHandVelocity traces", () => {
  const flick = trace(4, 20, 15); // 80ms, 60px, 0.75 px/ms
  const lastT = flick[flick.length - 1].t;

  it.each([
    [0, 1],
    [30, 1 - 30 / T.holdMs],
    [60, 1 - 60 / T.holdMs],
    [100, 1 - 100 / T.holdMs],
  ])("a brief flick released after a %ims gap fades smoothly", (gap, fade) => {
    const v = releaseHandVelocity(flick, lastT + gap, T);
    expect(v.x).toBeCloseTo(0.75 * fade, 3);
  });

  it("reads a brief flick with only 2 samples", () => {
    const v = releaseHandVelocity(trace(1, 40, 30), 40, T);
    expect(v.x).toBeCloseTo(0.75, 3);
  });

  it("measures coalesced bursts, not the last frame gap", () => {
    // One 100ms-late frame carrying five 20ms inputs.
    const v = releaseHandVelocity(trace(5, 20, 10), 100, T);
    expect(v.x).toBeCloseTo(0.5, 3);
  });

  it("reads a slow drag as slow", () => {
    const v = releaseHandVelocity(trace(20, 40, 3), 800, T);
    expect(v.x).toBeCloseTo(3 / 40, 3);
  });

  it("a deliberate hold before release is zero", () => {
    expect(releaseHandVelocity(flick, lastT + 200, T)).toEqual({ x: 0, y: 0 });
    expect(releaseHandVelocity(flick, lastT + T.holdMs, T)).toEqual({
      x: 0,
      y: 0,
    });
  });

  it("ignores a press dwell before the first move", () => {
    const dwell: PointSample[] = [
      { t: 0, x: 0, y: 0 },
      { t: 400, x: 20, y: 0 },
    ];
    expect(releaseHandVelocity(dwell, 400, T)).toEqual({ x: 0, y: 0 });
  });

  it("clamps an absurd speed", () => {
    const v = releaseHandVelocity(trace(2, 1, 500), 2, T);
    expect(Math.hypot(v.x, v.y)).toBeLessThanOrEqual(T.maxSpeed + 1e-9);
  });
});

function ev(
  type: "down" | "move" | "up",
  x: number,
  t: number,
  pointerType = "mouse",
) {
  return {
    pointerId: 1,
    pointerType,
    button: 0,
    isPrimary: true,
    clientX: x,
    clientY: 0,
    timeStamp: t,
    currentTarget: { setPointerCapture: () => {} },
    nativeEvent: undefined,
  } as unknown as ReactPointerEvent<HTMLDivElement>;
}

function setup() {
  const onTap = vi.fn();
  const hook = renderHook(() => usePan({ onTap }));
  hook.result.current.containerRef.current = document.createElement("div");
  return { hook, onTap, pan: hook.result.current };
}

function drag(pan: ReturnType<typeof setup>["pan"], gap: number) {
  act(() => {
    pan.handlers.onPointerDown(ev("down", 0, 1000));
    for (let i = 1; i <= 4; i += 1) {
      pan.handlers.onPointerMove(ev("move", i * 15, 1000 + i * 20));
    }
    pan.handlers.onPointerUp(ev("up", 60, 1080 + gap));
  });
}

describe("usePan release glide", () => {
  it("a brief flick glides at hand speed; a hold does not", () => {
    const flick = setup();
    drag(flick.pan, 0);
    // 0.75 px/ms = 12.5 px per 60fps frame.
    expect(flick.pan.speed()).toBeCloseTo(12.5, 1);

    const hold = setup();
    drag(hold.pan, 300);
    expect(hold.pan.speed()).toBe(0);
  });

  it("never lowers a velocity the integrator already built", () => {
    const { pan } = setup();
    act(() => {
      pan.handlers.onPointerDown(ev("down", 0, 1000));
      for (let i = 1; i <= 60; i += 1) {
        pan.handlers.onPointerMove(ev("move", i * 2, 1000 + i * 16));
      }
    });
    const before = pan.speed();
    act(() => pan.handlers.onPointerUp(ev("up", 120, 1000 + 60 * 16)));
    expect(pan.speed()).toBeGreaterThanOrEqual(before - 1e-6);
  });

  it("a flick does not open a tile; a plain click does", () => {
    const flick = setup();
    drag(flick.pan, 0);
    expect(flick.onTap).not.toHaveBeenCalled();

    const click = setup();
    act(() => {
      click.pan.handlers.onPointerDown(ev("down", 5, 1000));
      click.pan.handlers.onPointerUp(ev("up", 5, 1060));
    });
    expect(click.onTap).toHaveBeenCalledTimes(1);
  });

  it("pressing on a glide grabs it and does not click through", () => {
    const { pan, onTap } = setup();
    drag(pan, 0);
    expect(pan.speed()).toBeGreaterThan(1);

    act(() => {
      pan.handlers.onPointerDown(ev("down", 5, 1300));
    });
    expect(pan.speed()).toBe(0);
    act(() => pan.handlers.onPointerUp(ev("up", 5, 1340)));
    expect(onTap).not.toHaveBeenCalled();
  });

  it("touch is never handed less than the hand speed", () => {
    const mouse = setup();
    drag(mouse.pan, 0);
    const touch = setup();
    act(() => {
      touch.pan.handlers.onPointerDown(ev("down", 0, 1000, "touch"));
      for (let i = 1; i <= 4; i += 1) {
        touch.pan.handlers.onPointerMove(
          ev("move", i * 15, 1000 + i * 20, "touch"),
        );
      }
      touch.pan.handlers.onPointerUp(ev("up", 60, 1080, "touch"));
    });
    // Touch keeps its stronger drag gain; the hand-off only ever raises.
    expect(touch.pan.speed()).toBeGreaterThanOrEqual(mouse.pan.speed() - 1e-6);
  });

  it("reduced motion never glides", () => {
    const hook = renderHook(() => usePan({ reduceMotion: true }));
    hook.result.current.containerRef.current = document.createElement("div");
    act(() => {
      hook.result.current.handlers.onPointerDown(ev("down", 0, 1000));
      hook.result.current.handlers.onPointerMove(ev("move", 40, 1020));
      hook.result.current.handlers.onPointerUp(ev("up", 40, 1020));
    });
    expect(hook.result.current.speed()).toBe(0);
  });
});
