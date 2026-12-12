import { afterEach, describe, expect, it, vi } from "vitest";
import { registerResizeStep } from "./resize-step";

const frames: FrameRequestCallback[] = [];

function runFrame() {
  frames.splice(0).forEach((cb) => cb(0));
}

describe("registerResizeStep", () => {
  afterEach(() => vi.unstubAllGlobals());

  function setup() {
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      frames.push(cb);
      return frames.length;
    });
    vi.stubGlobal("cancelAnimationFrame", () => {});
  }

  it("runs every read before any write, once per frame", () => {
    setup();
    const log: string[] = [];
    const a = registerResizeStep({
      read: () => (log.push("read a"), 1),
      write: () => log.push("write a"),
    });
    const b = registerResizeStep({
      read: () => (log.push("read b"), 2),
      write: () => log.push("write b"),
    });

    window.dispatchEvent(new Event("resize"));
    window.dispatchEvent(new Event("resize"));
    a.request();
    runFrame();

    expect(log).toEqual(["read a", "read b", "write a", "write b"]);
    a.destroy();
    b.destroy();
  });

  it("batches every mount's first measure: all reads, then all writes, in one microtask", async () => {
    setup();
    const log: string[] = [];
    const a = registerResizeStep({
      read: () => (log.push("read a"), 1),
      write: () => log.push("write a"),
    });
    const b = registerResizeStep({
      read: () => (log.push("read b"), 2),
      write: () => log.push("write b"),
    });
    const c = registerResizeStep({
      read: () => (log.push("read c"), 3),
      write: () => log.push("write c"),
    });

    a.runInitial();
    b.runInitial();
    c.runInitial();
    c.destroy();
    expect(log).toEqual([]);

    await Promise.resolve();

    expect(log).toEqual(["read a", "read b", "write a", "write b"]);
    a.destroy();
    b.destroy();
  });

  it("skips write when read returns undefined and ignores destroyed steps mid-frame", () => {
    setup();
    const write = vi.fn();
    const lateWrite = vi.fn();
    const a = registerResizeStep({
      read: () => 1,
      write: () => b.destroy(),
    });
    const b = registerResizeStep({ read: () => 1, write: lateWrite });
    const c = registerResizeStep({ read: () => undefined, write });

    window.dispatchEvent(new Event("resize"));
    runFrame();

    expect(write).not.toHaveBeenCalled();
    expect(lateWrite).not.toHaveBeenCalled();
    a.destroy();
    c.destroy();
  });

  it("never runs after destroy", () => {
    setup();
    const read = vi.fn(() => 1);
    const a = registerResizeStep({ read });

    a.request();
    a.destroy();
    runFrame();
    window.dispatchEvent(new Event("resize"));
    runFrame();

    expect(read).not.toHaveBeenCalled();
  });
});
