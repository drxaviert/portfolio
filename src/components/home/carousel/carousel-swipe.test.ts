import { afterEach, describe, expect, it, vi } from "vitest";
import {
  SWIPE,
  bindSwipe,
  lockAxis,
  releaseVelocity,
  swipeStep,
} from "./carousel-swipe";
import type { Sample } from "./carousel-swipe";

describe("swipe thresholds", () => {
  it("locks the axis at 8px, to the larger of the two", () => {
    expect(lockAxis(7, 7)).toBeNull();
    expect(lockAxis(0, -7.9)).toBeNull();
    expect(lockAxis(8, 3)).toBe("x");
    expect(lockAxis(2, -9)).toBe("y");
    expect(lockAxis(-8, 8)).toBe("x");
  });

  it("commits at 40px of travel, not before", () => {
    expect(swipeStep(39, 0)).toBe(0);
    expect(swipeStep(40, 0)).toBe(1);
    expect(swipeStep(-40, 0)).toBe(-1);
    expect(swipeStep(-39.9, 0.1)).toBe(0);
  });

  it("commits a flick of 0.5px/ms whatever the travel, in the flick's direction", () => {
    expect(swipeStep(10, 0.49)).toBe(0);
    expect(swipeStep(10, 0.5)).toBe(1);
    expect(swipeStep(-10, -0.5)).toBe(-1);
    // A finger that reverses at the end goes the way it was last moving.
    expect(swipeStep(60, -0.8)).toBe(-1);
  });

  it("reads the release speed over the last 100ms of event timestamps", () => {
    const samples: Sample[] = [
      { x: 0, y: 0, t: 0 },
      { x: 0, y: 5, t: 50 },
      // Everything before t=100 is more than 100ms before the last move.
      { x: 0, y: 25, t: 220 },
      { x: 0, y: 45, t: 270 },
      { x: 0, y: 65, t: 320 },
    ];
    // Window: 220..320 -> 40px in 100ms.
    expect(releaseVelocity(samples, "y")).toBeCloseTo(0.4, 6);
    expect(releaseVelocity(samples, "x")).toBe(0);
    expect(releaseVelocity([], "x")).toBe(0);
    expect(releaseVelocity([{ x: 1, y: 1, t: 5 }], "x")).toBe(0);
  });
});

/** A pointer event jsdom can dispatch: it carries what the gesture reads. */
function pointer(
  type: "pointerdown" | "pointermove" | "pointerup" | "pointercancel",
  target: Element | Window,
  at: { x: number; y: number; t: number; id?: number; primary?: boolean },
) {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: at.x,
    clientY: at.y,
    button: 0,
  });
  Object.defineProperties(event, {
    pointerId: { value: at.id ?? 1 },
    isPrimary: { value: at.primary ?? true },
    pointerType: { value: "touch" },
    timeStamp: { value: at.t },
  });
  target.dispatchEvent(event);
}

describe("swipe gesture", () => {
  let dispose: (() => void) | undefined;
  afterEach(() => dispose?.());

  function setup(claimsVertical = true) {
    const row = document.createElement("div");
    const card = document.createElement("a");
    row.append(card);
    document.body.append(row);
    const step = vi.fn();
    const log = vi.fn();
    const bound = bindSwipe(row, {
      step,
      claimsVertical: () => claimsVertical,
      log,
    });
    dispose = () => {
      bound.dispose();
      row.remove();
    };
    return { row, card, step, log, bound };
  }

  function drag(
    card: Element,
    from: [number, number],
    to: [number, number],
    ms: number,
  ) {
    pointer("pointerdown", card, { x: from[0], y: from[1], t: 0 });
    for (let i = 1; i <= 10; i++) {
      pointer("pointermove", card, {
        x: from[0] + ((to[0] - from[0]) * i) / 10,
        y: from[1] + ((to[1] - from[1]) * i) / 10,
        t: (ms * i) / 10,
      });
    }
    pointer("pointerup", card, { x: to[0], y: to[1], t: ms });
  }

  it("steps forward on a finger moving down, back on up", () => {
    const { card, step } = setup();
    drag(card, [100, 100], [100, 160], 600);
    expect(step).toHaveBeenLastCalledWith(1);
    drag(card, [100, 160], [100, 100], 600);
    expect(step).toHaveBeenLastCalledWith(-1);
    expect(step).toHaveBeenCalledTimes(2);
  });

  it("steps forward on a finger moving right, back on left, from anywhere", () => {
    const { card, step } = setup(false);
    drag(card, [100, 100], [160, 100], 600);
    expect(step).toHaveBeenLastCalledWith(1);
    drag(card, [160, 100], [100, 100], 600);
    expect(step).toHaveBeenLastCalledWith(-1);
  });

  it("does not step on a short slow drag", () => {
    const { card, step } = setup();
    drag(card, [100, 100], [100, 130], 900);
    expect(step).not.toHaveBeenCalled();
  });

  it("steps on a short fast flick", () => {
    const { card, step } = setup();
    drag(card, [100, 100], [100, 120], 30);
    expect(step).toHaveBeenCalledWith(1);
  });

  it("leaves a vertical drag that started on the main card to the page", () => {
    const { card, step, log } = setup(false);
    drag(card, [100, 100], [100, 200], 300);
    expect(step).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining("left to the page"),
    );
  });

  it("steps once per gesture", () => {
    const { card, step } = setup();
    drag(card, [100, 100], [100, 200], 300);
    pointer("pointermove", card, { x: 100, y: 300, t: 400 });
    expect(step).toHaveBeenCalledTimes(1);
  });

  it("drops a gesture on pointercancel", () => {
    const { card, step } = setup();
    pointer("pointerdown", card, { x: 100, y: 100, t: 0 });
    pointer("pointermove", card, { x: 100, y: 160, t: 20 });
    pointer("pointercancel", card, { x: 100, y: 160, t: 30 });
    pointer("pointerup", card, { x: 100, y: 160, t: 40 });
    expect(step).not.toHaveBeenCalled();
  });

  it("drops a gesture when a second finger lands", () => {
    const { card, step } = setup();
    pointer("pointerdown", card, { x: 100, y: 100, t: 0 });
    pointer("pointermove", card, { x: 100, y: 160, t: 20 });
    pointer("pointerdown", card, {
      x: 150,
      y: 100,
      t: 25,
      id: 2,
      primary: false,
    });
    pointer("pointerup", card, { x: 100, y: 160, t: 40 });
    expect(step).not.toHaveBeenCalled();
  });

  it("drops a gesture when the row is hidden mid-drag", () => {
    const { card, step, bound } = setup();
    pointer("pointerdown", card, { x: 100, y: 100, t: 0 });
    pointer("pointermove", card, { x: 100, y: 160, t: 20 });
    bound.cancel();
    pointer("pointerup", card, { x: 100, y: 160, t: 40 });
    expect(step).not.toHaveBeenCalled();
  });

  it("ignores a second pointer's moves and releases", () => {
    const { card, step } = setup();
    pointer("pointerdown", card, { x: 100, y: 100, t: 0 });
    pointer("pointermove", card, { x: 100, y: 200, t: 20, id: 9 });
    pointer("pointerup", card, { x: 100, y: 200, t: 30, id: 9 });
    expect(step).not.toHaveBeenCalled();
    pointer("pointerup", card, { x: 100, y: 101, t: 40 });
    expect(step).not.toHaveBeenCalled();
  });

  describe("click suppression", () => {
    function clicks(card: Element) {
      const event = new MouseEvent("click", {
        bubbles: true,
        cancelable: true,
      });
      const reached = vi.fn();
      card.addEventListener("click", reached);
      card.dispatchEvent(event);
      return {
        prevented: event.defaultPrevented,
        reached: reached.mock.calls.length,
      };
    }

    it("swallows the click that follows a drag of more than 6px", () => {
      const { card } = setup();
      drag(card, [100, 100], [100, 108], 500);
      expect(clicks(card)).toEqual({ prevented: true, reached: 0 });
      // Once: the next tap is a tap again.
      expect(clicks(card)).toEqual({ prevented: false, reached: 1 });
    });

    it("swallows it after a committed swipe too", () => {
      const { card } = setup();
      drag(card, [100, 100], [100, 170], 300);
      expect(clicks(card).prevented).toBe(true);
    });

    it("lets a tap through, wobble up to 6px included", () => {
      const { card, step } = setup();
      drag(card, [100, 100], [100, 100 + SWIPE.CLICK_PX], 200);
      expect(step).not.toHaveBeenCalled();
      expect(clicks(card)).toEqual({ prevented: false, reached: 1 });
    });

    it("forgets a swallowed click that never came, on the next touch", () => {
      const { card } = setup();
      drag(card, [100, 100], [100, 108], 500);
      pointer("pointerdown", card, { x: 100, y: 100, t: 1000 });
      pointer("pointerup", card, { x: 100, y: 100, t: 1010 });
      expect(clicks(card).prevented).toBe(false);
    });
  });
});
