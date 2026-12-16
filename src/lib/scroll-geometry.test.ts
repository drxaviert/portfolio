import { afterEach, describe, expect, it, vi } from "vitest";
import { createScrollGeometry } from "./scroll-geometry";

describe("createScrollGeometry", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("measures a match that mounts after the first measure", async () => {
    const frames: FrameRequestCallback[] = [];

    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      frames.push(cb);

      return frames.length;
    });
    vi.stubGlobal("cancelAnimationFrame", () => {});

    const root = document.createElement("div");
    const host = document.createElement("div");

    root.append(host);
    document.body.append(root);

    const geometry = createScrollGeometry(root, ".late");

    geometry.measure();
    expect(geometry.boxes).toHaveLength(0);

    // Mounted inside a wrapper, like a disclosure's divider after first open.
    const late = document.createElement("div");

    late.className = "late";
    host.append(late);
    await Promise.resolve();
    frames.splice(0).forEach((cb) => cb(0));

    expect(geometry.boxes.map((box) => box.el)).toEqual([late]);

    geometry.destroy();
    root.remove();
  });
});
