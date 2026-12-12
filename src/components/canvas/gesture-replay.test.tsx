import { act, renderHook } from "@testing-library/react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { describe, expect, it } from "vitest";
import { TRACES } from "./gesture-traces.fixture";
import type { Step } from "./gesture-traces.fixture";
import { PAN_TUNING, usePan } from "./use-pan";

function ev(step: Step): ReactPointerEvent<HTMLDivElement> {
  return {
    pointerId: 1,
    pointerType: "mouse",
    button: 0,
    isPrimary: true,
    buttons: step[4],
    clientX: step[2],
    clientY: step[3],
    timeStamp: 1000 + step[1],
    currentTarget: { setPointerCapture: () => {} },
  } as unknown as ReactPointerEvent<HTMLDivElement>;
}

/** Replays a recorded drag, then runs 60fps frames; returns the glide in px. */
function replay(steps: Step[], extraHoldMs = 0): number {
  const { result } = renderHook(() => usePan({}));
  result.current.containerRef.current = document.createElement("div");
  const pan = result.current;
  let release = 0;

  act(() => {
    for (const step of steps) {
      const e = ev(step);
      if (step[0] === "d") pan.handlers.onPointerDown(e);
      else if (step[0] === "m") pan.handlers.onPointerMove(e);
      else if (step[0] === "l") pan.handlers.onLostPointerCapture(e);
      else pan.handlers.onPointerUp(e);
      release = step[1];
    }
  });

  void extraHoldMs;
  void release;
  const start = pan.scrollRef.current.x;
  let now = 5000;
  pan.tick(now);
  for (let i = 0; i < 600; i += 1) {
    now += PAN_TUNING.frameMs;
    pan.tick(now);
  }
  return Math.abs(pan.scrollRef.current.x - start);
}

describe("replay of Dat's recorded Mac trackpad drags", () => {
  const names = ["lostFirstFlick", "lostFirstFast", "lostFirstSlowDown"];

  it.each(names)("%s: the shared release glides", (name) => {
    expect(replay(TRACES[name])).toBeGreaterThan(150);
  });

  it("pointerup-first order glides", () => {
    expect(replay(TRACES.upFirst)).toBeGreaterThan(150);
  });

  it("the release runs once whichever of lostpointercapture and pointerup comes first", () => {
    const base = TRACES.lostFirstFlick;
    const lostOnly = replay(base.filter((s) => s[0] !== "u"));
    const upOnly = replay(base.filter((s) => s[0] !== "l"));
    const lostThenUp = replay(base);
    const l = base.find((s) => s[0] === "l") as Step;
    const upThenLost = replay(
      base.flatMap((s): Step[] =>
        s[0] === "l" ? [] : s[0] === "u" ? [s, l] : [s],
      ),
    );
    expect(lostThenUp).toBeCloseTo(lostOnly, 5);
    expect(upThenLost).toBeCloseTo(upOnly, 5);
  });

  it("a pointercancel halts", () => {
    const { result } = renderHook(() => usePan({}));
    result.current.containerRef.current = document.createElement("div");
    const pan = result.current;
    act(() => {
      for (const step of TRACES.lostFirstFlick.filter(
        (s) => s[0] === "d" || s[0] === "m",
      )) {
        const e = ev(step);
        if (step[0] === "d") pan.handlers.onPointerDown(e);
        else pan.handlers.onPointerMove(e);
      }
      pan.handlers.onPointerCancel(ev(["c", 330, 694, 442, 0]));
    });
    const start = pan.scrollRef.current.x;
    let now = 5000;
    pan.tick(now);
    for (let i = 0; i < 100; i += 1) pan.tick((now += PAN_TUNING.frameMs));
    expect(Math.abs(pan.scrollRef.current.x - start)).toBeLessThan(10);
  });

  it("a faster hand glides further", () => {
    expect(replay(TRACES.lostFirstFast)).toBeGreaterThan(
      replay(TRACES.lostFirstFlick),
    );
  });

  it("a capture lost while the button is still down halts", () => {
    const steps = TRACES.lostFirstFlick.map((s): Step =>
      s[0] === "l" ? ["l", s[1], s[2], s[3], 1] : s,
    );
    expect(replay(steps.filter((s) => s[0] !== "u"))).toBeLessThan(10);
  });

  it("a deliberate hold before the lost capture does not glide", () => {
    const held = TRACES.lostFirstFlick.map((s): Step =>
      s[0] === "l" || s[0] === "u" ? [s[0], s[1] + 400, s[2], s[3], s[4]] : s,
    );
    expect(replay(held)).toBeLessThan(10);
  });
});
