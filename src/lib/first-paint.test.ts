import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ENTRANCE_WAIT_ATTR } from "./entrance-clock-script";
import { afterFirstPaint } from "./first-paint";

let frames = new Map<number, () => void>();
let id = 0;
let painted = false;
let now = 0;

const frame = () => {
  const run = frames;
  frames = new Map();
  run.forEach((callback) => callback());
};

beforeEach(() => {
  frames = new Map();
  painted = false;
  now = 0;
  vi.stubGlobal("requestAnimationFrame", (callback: () => void) => {
    frames.set(++id, callback);
    return id;
  });
  vi.stubGlobal("cancelAnimationFrame", (key: number) => frames.delete(key));
  vi.spyOn(performance, "now").mockImplementation(() => now);
  // jsdom has no paint timing.
  Object.defineProperty(performance, "getEntriesByName", {
    configurable: true,
    value: () => (painted ? [{}] : []),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Reflect.deleteProperty(performance, "getEntriesByName");
  document.documentElement.removeAttribute(ENTRANCE_WAIT_ATTR);
});

describe("afterFirstPaint", () => {
  it("waits for the first paint and for the entrance to start", () => {
    const work = vi.fn();
    document.documentElement.setAttribute(ENTRANCE_WAIT_ATTR, "prime");
    afterFirstPaint(work);
    frame();
    painted = true;
    frame();
    expect(work).not.toHaveBeenCalled();
    document.documentElement.removeAttribute(ENTRANCE_WAIT_ATTR);
    frame();
    frame();
    expect(work).toHaveBeenCalledTimes(1);
  });

  it("does not wait for ever for a paint that is not reported", () => {
    const work = vi.fn();
    afterFirstPaint(work);
    now = 1999;
    frame();
    expect(work).not.toHaveBeenCalled();
    now = 2000;
    frame();
    expect(work).toHaveBeenCalledTimes(1);
  });

  it("does nothing once cancelled", () => {
    const work = vi.fn();
    const cancel = afterFirstPaint(work);
    cancel();
    painted = true;
    frame();
    expect(work).not.toHaveBeenCalled();
  });
});
