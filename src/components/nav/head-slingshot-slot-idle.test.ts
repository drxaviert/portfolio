import { describe, expect, it } from "vitest";
import { createSlotTracker } from "./head-slingshot-slot";

function slotEl(x: number, y: number) {
  const el = document.createElement("div");

  el.className = "orb-shell";
  el.getBoundingClientRect = () =>
    ({ left: x - 18, top: y - 18, width: 36, height: 36 }) as DOMRect;

  return el;
}

describe("slot tracker is event-driven", () => {
  it("schedules no rAF once the slot holds still, and wakes on a DOM swap", async () => {
    const host = document.createElement("div");

    host.append(slotEl(192, 80));
    document.body.append(host);

    let cb: FrameRequestCallback | null = null;
    const frames = {
      request: (fn: FrameRequestCallback) => {
        cb = fn;

        return 1;
      },
      cancel: () => {
        cb = null;
      },
    };
    const run = () => {
      const fn = cb;

      cb = null;
      fn?.(0);
    };
    const seen: unknown[] = [];
    const tracker = createSlotTracker(host, (c) => seen.push(c), frames);

    tracker.start();
    for (let i = 0; i < 60 && cb; i++) run();

    // Away at rest, layout still: nothing is scheduled.
    expect(cb).toBeNull();

    // A slot swapped in by a route change wakes it through the observer.
    host.firstElementChild?.remove();
    host.append(slotEl(192, 804));
    await new Promise((r) => setTimeout(r, 0));
    expect(seen.at(-1)).toEqual({ x: 192, y: 804 });
    for (let i = 0; i < 60 && cb; i++) run();
    expect(cb).toBeNull();

    // An outside signal (a route change) wakes it as well, then it sleeps again.
    tracker.poke();
    expect(cb).not.toBeNull();
    for (let i = 0; i < 60 && cb; i++) run();
    expect(cb).toBeNull();

    tracker.stop();
    host.remove();
  });
});
