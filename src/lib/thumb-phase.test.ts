import { describe, expect, it } from "vitest";
import type { ThumbVideo } from "./media";
import { pickThumbVideo, type ThumbVideoByPhase } from "./thumb-phase";

const clip = (name: string): ThumbVideo => ({
  src: `/${name}/canvas.mp4`,
  poster: `/${name}/poster.jpg`,
  width: 960,
  height: 720,
});

const byPhase: ThumbVideoByPhase = {
  dawn: clip("dawn"),
  day: clip("day"),
  dusk: clip("dusk"),
  night: clip("night"),
};

describe("pickThumbVideo", () => {
  it("returns the clip for each phase", () => {
    for (const phase of ["dawn", "day", "dusk", "night"] as const) {
      expect(pickThumbVideo({ thumbVideoByPhase: byPhase }, phase)).toBe(
        byPhase[phase],
      );
    }
  });

  it("keeps a single thumb at every phase", () => {
    const single = clip("single");

    expect(pickThumbVideo({ thumbVideo: single }, "night")).toBe(single);
  });

  it("prefers the phase set over the single thumb", () => {
    expect(
      pickThumbVideo(
        { thumbVideo: clip("single"), thumbVideoByPhase: byPhase },
        "dusk",
      ),
    ).toBe(byPhase.dusk);
  });

  it("returns nothing for a study without a video", () => {
    expect(pickThumbVideo({}, "day")).toBeUndefined();
  });
});
