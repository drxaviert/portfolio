import { afterEach, describe, expect, it, vi } from "vitest";
import {
  SWIPE,
  claimsAxis,
  bindSwipe,
  dragEase,
  dragProgress,
  dragTravel,
  lockAxis,
  releaseDrag,
  releaseVelocity,
  swipeStep,
} from "./carousel-swipe";
import type { DragHandlers, Sample } from "./carousel-swipe";
import type { Entity } from "./carousel-math";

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

  it("commits a flick of 0.3px/ms whatever the travel, in the flick's direction", () => {
    expect(swipeStep(10, 0.29)).toBe(0);
    expect(swipeStep(10, 0.3)).toBe(1);
    expect(swipeStep(-10, -0.3)).toBe(-1);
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

  it("has no speed once the finger has rested, since a resting finger sends no moves", () => {
    const samples: Sample[] = [
      { x: 0, y: 0, t: 0 },
      { x: 0, y: 40, t: 50 },
    ];
    expect(releaseVelocity(samples, "y", 60)).toBeCloseTo(0.8, 6);
    expect(releaseVelocity(samples, "y", 50 + SWIPE.STILL_MS + 1)).toBe(0);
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

  function setup(
    claimsVertical = true,
    axis: { stepAxis?: "x" | "y"; leftIsForward?: boolean } = { stepAxis: "y" },
  ) {
    const row = document.createElement("div");
    const card = document.createElement("a");
    row.append(card);
    document.body.append(row);
    const step = vi.fn();
    const log = vi.fn();
    const bound = bindSwipe(row, {
      step,
      claimsVertical: () => claimsVertical,
      ...axis,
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

  // Decision (Dat, 2026-12-21, pf-h2p.32): the stack is vertical only.
  it("ignores a sideways drag on the stack and leaves it to the browser", () => {
    const { card, step, log } = setup();
    drag(card, [100, 100], [160, 100], 600);
    drag(card, [160, 100], [100, 100], 100);
    expect(step).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(
      "x drag: off the step axis, left to the browser",
    );
  });

  it("steps the landscape row on a sideways swipe: left forward, right back", () => {
    const { card, step } = setup(false, {
      stepAxis: "x",
      leftIsForward: true,
    });
    drag(card, [160, 100], [100, 100], 600);
    expect(step).toHaveBeenLastCalledWith(1);
    drag(card, [100, 100], [160, 100], 600);
    expect(step).toHaveBeenLastCalledWith(-1);
    // A vertical drag on the row is the page's scroll.
    drag(card, [100, 100], [100, 170], 300);
    expect(step).toHaveBeenCalledTimes(2);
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

  it("claims the vertical axis everywhere unless the page scrolls", () => {
    expect(claimsAxis(0, false)).toBe(true);
    expect(claimsAxis(1, false)).toBe(true);
    expect(claimsAxis(null, false)).toBe(true);
    // Short viewport: the main card and the gaps belong to the page.
    expect(claimsAxis(0, true)).toBe(false);
    expect(claimsAxis(null, true)).toBe(false);
    expect(claimsAxis(2, true)).toBe(true);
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

describe("slide maths", () => {
  it("maps finger distance to progress linearly, held at one slot", () => {
    expect(dragProgress(0, 100)).toBe(0);
    expect(dragProgress(25, 100)).toBe(0.25);
    expect(dragProgress(50, 100)).toBe(0.5);
    expect(dragProgress(100, 100)).toBe(1);
    // Past one slot it holds; back of the start it is 0.
    expect(dragProgress(400, 100)).toBe(1);
    expect(dragProgress(-30, 100)).toBe(0);
    expect(dragProgress(10, 0)).toBe(0);
  });

  it("commits past 0.28 of a slot or on a flick in the drag direction, else cancels", () => {
    expect(releaseDrag(0.27, 0)).toBe("cancel");
    expect(releaseDrag(0.28, 0)).toBe("commit");
    expect(releaseDrag(0.1, 0.3)).toBe("commit");
    expect(releaseDrag(0.1, 0.29)).toBe("cancel");
    // A finger drifting back still commits past the point; a flick back cancels.
    expect(releaseDrag(0.6, -0.1)).toBe("commit");
    expect(releaseDrag(0.1, -0.9)).toBe("cancel");
    expect(releaseDrag(0.7, -0.9)).toBe("cancel");
  });

  const entity = (
    item: number,
    from: [number, number],
    to: [number, number],
    ghost = false,
  ): Entity =>
    ({
      item,
      ghost,
      from: { x: from[0], w: from[1] },
      to: { x: to[0], w: to[1] },
    }) as Entity;

  it("takes the travel from the card edge that goes furthest, visible cards only", () => {
    const planned = [
      entity(0, [0, 300], [-312, 300]),
      entity(1, [312, 90], [0, 300]),
      // Off the row at both ends: does not count.
      entity(2, [900, 90], [1200, 90]),
    ];
    // Card 1: top edge 312, far edge 312 + 90 -> 300: max(312, 102) = 312.
    expect(dragTravel(planned, 600)).toBe(312);
    expect(dragTravel([], 600)).toBe(0);
  });

  // Swipes back caught twice, then dragged forward: the cards with somewhere to
  // go are both seam copies, and the finger's scale came from the one 32px card.
  it("counts a seam copy, so a caught wrap does not outrun the finger", () => {
    const planned = [
      entity(0, [710, 79], [742, 64]),
      entity(1, [300, 220], [0, 580], true),
    ];
    expect(dragTravel(planned, 803)).toBe(300);
  });

  it("finishes on the spring: from the drawn progress to the target, from a standstill", () => {
    const commit = dragEase(0.3, 1, 0);
    expect(commit.start).toBeCloseTo(0.3, 6);
    expect(commit.fn(0.3)).toBeCloseTo(0.3, 6);
    expect(commit.fn(0)).toBe(0.3);
    expect(commit.fn(1)).toBe(1);
    expect(commit.fn(0.65)).toBeGreaterThan(0.3);
    expect(commit.css.startsWith("linear(0.3 0%, 0.3 30%")).toBe(true);

    // A cancel runs the last p of the clock, back to 0.
    const cancel = dragEase(0.3, 0, 0);
    expect(cancel.start).toBeCloseTo(0.7, 6);
    expect(cancel.fn(0.7)).toBeCloseTo(0.3, 6);
    expect(cancel.fn(1)).toBe(0);
  });

  it("enters at the release speed: a faster finger leaves the start faster", () => {
    const slow = dragEase(0.3, 1, 0);
    const fast = dragEase(0.3, 1, 3);
    const at = (e: ReturnType<typeof dragEase>) => e.fn(0.3 + 0.02);
    expect(at(fast)).toBeGreaterThan(at(slow));
  });
});

describe("slide gesture", () => {
  let dispose: (() => void) | undefined;
  let frames: (() => void)[] = [];
  afterEach(() => {
    dispose?.();
    vi.unstubAllGlobals();
    frames = [];
  });

  function setup(travel: number | null = 100) {
    vi.stubGlobal("requestAnimationFrame", (cb: () => void) => {
      frames.push(cb);
      return frames.length;
    });
    vi.stubGlobal("cancelAnimationFrame", (id: number) => {
      frames[id - 1] = () => {};
    });
    const row = document.createElement("div");
    const card = document.createElement("a");
    row.append(card);
    document.body.append(row);
    const step = vi.fn();
    const drag = {
      begin: vi.fn(() => travel),
      scrub: vi.fn(),
      end: vi.fn(),
    } satisfies DragHandlers;
    const bound = bindSwipe(row, { step, drag, claimsVertical: () => true });
    dispose = () => {
      bound.dispose();
      row.remove();
    };
    const flush = () => {
      const run = frames;
      frames = [];
      run.forEach((cb) => cb());
    };
    return { card, step, drag, bound, flush };
  }

  const down = (card: Element, y = 100) =>
    pointer("pointerdown", card, { x: 100, y, t: 0 });
  const move = (card: Element, y: number, t: number) =>
    pointer("pointermove", card, { x: 100, y, t });

  it("plans at the lock and scrubs by distance from the lock point, once a frame", () => {
    const { card, drag, flush } = setup();
    down(card);
    move(card, 104, 10);
    expect(drag.begin).not.toHaveBeenCalled();
    move(card, 110, 20);
    expect(drag.begin).toHaveBeenCalledWith(1);
    move(card, 135, 30);
    move(card, 160, 40);
    // Two moves, one frame: the last place the finger was.
    flush();
    expect(drag.scrub).toHaveBeenCalledTimes(1);
    expect(drag.scrub).toHaveBeenLastCalledWith(0.5);
    move(card, 260, 50);
    flush();
    expect(drag.scrub).toHaveBeenLastCalledWith(1);
  });

  it("goes back for a finger moving up", () => {
    const { card, drag } = setup();
    down(card);
    move(card, 90, 10);
    expect(drag.begin).toHaveBeenCalledWith(-1);
  });

  it("commits at p 0.7 and continues at the release speed", () => {
    const { card, drag, step } = setup();
    down(card);
    move(card, 110, 100);
    move(card, 150, 400);
    move(card, 180, 700);
    pointer("pointerup", card, { x: 100, y: 180, t: 700 });
    expect(drag.end).toHaveBeenCalledTimes(1);
    const [outcome, p] = drag.end.mock.calls[0] as unknown as [string, number];
    expect(outcome).toBe("commit");
    expect(p).toBeCloseTo(0.7, 6);
    // The slide owns the release: no second, threshold step.
    expect(step).not.toHaveBeenCalled();
  });

  it("cancels a slow release at p 0.2", () => {
    const { card, drag } = setup();
    down(card);
    move(card, 110, 100);
    move(card, 130, 700);
    pointer("pointerup", card, { x: 100, y: 130, t: 1500 });
    expect(drag.end).toHaveBeenCalledWith("cancel", expect.any(Number), 0);
  });

  it("commits a fast flick of 20px in 40ms from p 0.2", () => {
    const { card, drag } = setup();
    down(card);
    move(card, 110, 100);
    move(card, 120, 120);
    move(card, 130, 140);
    pointer("pointerup", card, { x: 100, y: 130, t: 140 });
    const [outcome, p, along] = drag.end.mock.calls[0] as unknown as [
      string,
      number,
      number,
    ];
    expect(outcome).toBe("commit");
    expect(p).toBeCloseTo(0.2, 6);
    expect(along).toBeCloseTo(0.5, 6);
  });

  it("re-plans the other way when the drag turns back past the lock point", () => {
    const { card, drag, flush } = setup();
    down(card);
    move(card, 110, 10);
    move(card, 150, 20);
    flush();
    expect(drag.scrub).toHaveBeenLastCalledWith(0.4);
    move(card, 108, 30);
    flush();
    // 2px of slack either side of the lock point, then the other step.
    expect(drag.begin).toHaveBeenCalledTimes(1);
    move(card, 100, 40);
    flush();
    expect(drag.begin).toHaveBeenCalledTimes(2);
    expect(drag.begin).toHaveBeenLastCalledWith(-1);
    move(card, 60, 50);
    flush();
    expect(drag.scrub).toHaveBeenLastCalledWith(0.5);
  });

  it("falls back to the threshold step when the slide declines", () => {
    const { card, drag, step } = setup(null);
    drag.begin.mockReturnValue(null);
    down(card);
    move(card, 110, 100);
    move(card, 170, 300);
    pointer("pointerup", card, { x: 100, y: 170, t: 600 });
    expect(drag.scrub).not.toHaveBeenCalled();
    expect(drag.end).not.toHaveBeenCalled();
    expect(step).toHaveBeenCalledWith(1);
  });

  it("does not follow a step shorter than the minimum travel", () => {
    const { card, drag } = setup(SWIPE.MIN_TRAVEL_PX - 1);
    down(card);
    move(card, 110, 100);
    // Whatever was planned is let go.
    expect(drag.end).toHaveBeenCalledWith("cancel", 0, 0);
  });

  it("springs back on pointercancel, a second finger, hide and window blur", () => {
    for (const drop of [
      (card: Element) =>
        pointer("pointercancel", card, { x: 100, y: 140, t: 90 }),
      (card: Element) =>
        pointer("pointerdown", card, {
          x: 150,
          y: 100,
          t: 90,
          id: 2,
          primary: false,
        }),
      (_: Element, bound?: { cancel: () => void }) => bound?.cancel(),
      () => window.dispatchEvent(new Event("blur")),
    ]) {
      const { card, drag, bound, step, flush } = setup();
      down(card);
      move(card, 110, 20);
      move(card, 140, 40);
      flush();
      drop(card, bound);
      expect(drag.end).toHaveBeenCalledTimes(1);
      expect(drag.end).toHaveBeenCalledWith("cancel", 0.3, 0);
      // The release that never comes does nothing more.
      pointer("pointerup", card, { x: 100, y: 140, t: 100 });
      expect(drag.end).toHaveBeenCalledTimes(1);
      expect(step).not.toHaveBeenCalled();
      dispose?.();
    }
  });

  it("releases outside the element (the window carries the pointer)", () => {
    const { card, drag } = setup();
    down(card);
    move(card, 110, 100);
    move(card, 190, 300);
    pointer("pointerup", window, { x: 100, y: 190, t: 300 });
    expect(drag.end).toHaveBeenCalledWith("commit", 0.8, expect.any(Number));
  });

  it("still swallows the click after a slide", () => {
    const { card } = setup();
    down(card);
    move(card, 110, 100);
    move(card, 150, 300);
    pointer("pointerup", card, { x: 100, y: 150, t: 300 });
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    card.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
  });

  it("a tap never plans anything", () => {
    const { card, drag } = setup();
    down(card);
    pointer("pointerup", card, { x: 100, y: 100, t: 40 });
    expect(drag.begin).not.toHaveBeenCalled();
    expect(drag.end).not.toHaveBeenCalled();
  });
});

// pf-3x9.147: the landscape row follows the finger, and reads LEFT as forward.
describe("slide on the row (finger left is forward)", () => {
  let dispose: (() => void) | undefined;
  afterEach(() => {
    dispose?.();
    vi.unstubAllGlobals();
  });

  function run(toX: number) {
    vi.stubGlobal("requestAnimationFrame", (cb: () => void) => {
      cb();
      return 1;
    });
    const row = document.createElement("div");
    const card = document.createElement("a");
    row.append(card);
    document.body.append(row);
    const drag = {
      begin: vi.fn(() => 200),
      scrub: vi.fn(),
      end: vi.fn(),
    } satisfies DragHandlers;
    const bound = bindSwipe(row, {
      step: vi.fn(),
      drag,
      claimsVertical: () => true,
      stepAxis: "x",
      leftIsForward: true,
      touchOnly: true,
    });
    dispose = () => {
      bound.dispose();
      row.remove();
    };
    const at = (type: Parameters<typeof pointer>[0], x: number, t: number) =>
      pointer(type, card, { x, y: 50, t });
    const sign = Math.sign(toX - 300);
    at("pointerdown", 300, 0);
    at("pointermove", 300 + sign * 10, 100);
    at("pointermove", toX, 400);
    at("pointerup", toX, 600);
    return drag;
  }

  it.each([
    ["left", 190, 1],
    ["right", 410, -1],
  ])("a drag %s (to x=%s) plans that step and commits it", (_, toX, by) => {
    const drag = run(toX as number);
    expect(drag.begin).toHaveBeenCalledWith(by);
    expect(drag.scrub).toHaveBeenLastCalledWith(0.5);
    expect(drag.end).toHaveBeenCalledWith("commit", 0.5, expect.closeTo(0));
  });
});
