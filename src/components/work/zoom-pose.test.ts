import { describe, expect, it } from "vitest";
import { coverBox, picturePose } from "./zoom-pose";

const box = (left: number, top: number, width: number, height: number) => ({
  left,
  top,
  width,
  height,
});

describe("coverBox", () => {
  it("is the box itself when the picture has its shape", () => {
    expect(
      coverBox(box(10, 20, 160, 90), { width: 1600, height: 900 }),
    ).toEqual(box(10, 20, 160, 90));
  });

  it("reaches past a taller box on both sides, or on the side away from the focal point", () => {
    const layer = box(0, 0, 160, 99);

    expect(coverBox(layer, { width: 1600, height: 900 })).toEqual(
      box(-8, 0, 176, 99),
    );
    expect(
      coverBox(layer, { width: 1600, height: 900, focal: { x: 0, y: 50 } }),
    ).toEqual(box(0, 0, 176, 99));
  });
});

describe("picturePose", () => {
  const frame = box(100, 200, 160, 90);

  it("has nothing to undo when the picture fills its frame", () => {
    expect(picturePose(frame, box(100, 200.04, 160.05, 90))).toBeNull();
    expect(picturePose(box(0, 0, 0, 0), frame)).toBeNull();
  });

  it("lays the picture where the drifting layer has it, in shares of the frame", () => {
    expect(picturePose(frame, box(92, 195.5, 176, 99))).toBe(
      "translate(-5%, -5%) scale(1.1, 1.1)",
    );
  });
});
