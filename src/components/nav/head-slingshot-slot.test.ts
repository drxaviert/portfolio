import { describe, expect, it, vi } from "vitest";
import { createSlotTracker, slotCenter } from "./head-slingshot-slot";

function fakeFrames() {
  let cb: FrameRequestCallback | null = null;

  return {
    frames: {
      request: (fn: FrameRequestCallback) => {
        cb = fn;

        return 1;
      },
      cancel: () => {
        cb = null;
      },
    },
    tick: () => {
      const fn = cb;

      cb = null;
      fn?.(0);
    },
  };
}

function slotEl(x: number, y: number) {
  const el = document.createElement("div");

  el.className = "orb-shell";
  el.getBoundingClientRect = () =>
    ({ left: x - 18, top: y - 18, width: 36, height: 36 }) as DOMRect;

  return el;
}

describe("slot tracker", () => {
  it("re-binds when the slot element is replaced and when it moves", () => {
    const host = document.createElement("div");
    const first = slotEl(192, 80);

    host.append(first);

    const { frames, tick } = fakeFrames();
    const seen: Array<{ x: number; y: number } | null> = [];
    const tracker = createSlotTracker(host, (c) => seen.push(c), frames);

    tracker.start();
    expect(seen).toEqual([{ x: 192, y: 80 }]);

    // Unchanged slot: no callback.
    tick();
    expect(seen).toHaveLength(1);

    // The route swaps the nav: a new element in a new place is picked up.
    first.remove();
    host.append(slotEl(192, 804));
    tick();
    expect(seen.at(-1)).toEqual({ x: 192, y: 804 });

    // The same element moving (layout change, no DOM swap) is picked up too.
    const live = host.querySelector<HTMLElement>(".orb-shell") as HTMLElement;

    live.getBoundingClientRect = () =>
      ({ left: 100, top: 20, width: 36, height: 36 }) as DOMRect;
    tick();
    expect(seen.at(-1)).toEqual({ x: 118, y: 38 });

    // A page without a slot reports null.
    live.remove();
    tick();
    expect(seen.at(-1)).toBeNull();
    expect(slotCenter(host)).toBeNull();
  });

  it("stops reading after stop", () => {
    const host = document.createElement("div");
    const onChange = vi.fn();
    const { frames, tick } = fakeFrames();
    const tracker = createSlotTracker(host, onChange, frames);

    tracker.start();
    tracker.stop();
    host.append(slotEl(10, 10));
    tick();
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});
