import { afterEach, describe, expect, it } from "vitest";
import type { ThumbVideo } from "./media";
import {
  clipForFps,
  lowFpsNow,
  markDowngraded,
  preferLowFps,
  resetDowngrade,
  shouldDowngrade,
} from "./thumb-fps";

const clip = (name: string, fallback?: ThumbVideo): ThumbVideo => ({
  src: `/${name}/canvas.mp4`,
  poster: `/${name}/poster.jpg`,
  width: 960,
  height: 720,
  ...(fallback ? { fallback } : {}),
});

afterEach(resetDowngrade);

describe("preferLowFps", () => {
  const strong = { hardwareConcurrency: 8, effectiveType: "4g" };

  it("keeps 60 fps on a capable device and connection", () => {
    expect(preferLowFps(strong)).toBe(false);
    expect(preferLowFps({})).toBe(false);
  });

  it("drops to 30 fps for data-saver", () => {
    expect(preferLowFps({ ...strong, saveData: true })).toBe(true);
  });

  it("drops to 30 fps on 2g and 3g", () => {
    expect(preferLowFps({ ...strong, effectiveType: "2g" })).toBe(true);
    expect(preferLowFps({ ...strong, effectiveType: "slow-2g" })).toBe(false);
    expect(preferLowFps({ ...strong, effectiveType: "3g" })).toBe(true);
  });

  it("drops to 30 fps for prefers-reduced-data", () => {
    expect(preferLowFps({ ...strong, reducedData: true })).toBe(true);
  });

  it("drops to 30 fps at 4 cores or fewer", () => {
    expect(preferLowFps({ hardwareConcurrency: 4 })).toBe(true);
    expect(preferLowFps({ hardwareConcurrency: 2 })).toBe(true);
    expect(preferLowFps({ hardwareConcurrency: 5 })).toBe(false);
  });
});

describe("shouldDowngrade", () => {
  it("downgrades above a 10% dropped-frame ratio", () => {
    expect(
      shouldDowngrade({ droppedVideoFrames: 12, totalVideoFrames: 90 }),
    ).toBe(true);
  });

  it("keeps 60 fps at or below 10%", () => {
    expect(
      shouldDowngrade({ droppedVideoFrames: 9, totalVideoFrames: 90 }),
    ).toBe(false);
    expect(
      shouldDowngrade({ droppedVideoFrames: 0, totalVideoFrames: 90 }),
    ).toBe(false);
  });

  it("does not judge a stalled start with too few frames", () => {
    expect(
      shouldDowngrade({ droppedVideoFrames: 10, totalVideoFrames: 10 }),
    ).toBe(false);
  });
});

describe("session memory and clip pick", () => {
  it("remembers a downgrade for the session", () => {
    expect(lowFpsNow()).toBe(
      preferLowFps({ hardwareConcurrency: navigator.hardwareConcurrency }),
    );
    markDowngraded();
    expect(lowFpsNow()).toBe(true);
  });

  it("plays the fallback only when asked for and one exists", () => {
    const low = clip("low");
    const full = clip("full", low);

    expect(clipForFps(full, false)).toBe(full);
    expect(clipForFps(full, true)).toBe(low);
    expect(clipForFps(clip("single"), true).src).toBe("/single/canvas.mp4");
  });
});
