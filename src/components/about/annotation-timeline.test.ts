import { describe, expect, it } from "vitest";
import {
  advance,
  BOIL_EVERY_FRAMES,
  BOIL_VARIANTS,
  drawOffOffset,
  drawOnOffset,
  FRAME_MS,
  frameAt,
  IDLE,
  offFrames,
  onFrames,
  poseOf,
  resumeDrawFrame,
  STROKES,
  variantAt,
  type FaceState,
} from "./annotation-timeline";

const LETTERS = 2;

describe("12fps quantisation", () => {
  it("steps once per 1000/12 ms and holds between", () => {
    expect(FRAME_MS).toBeCloseTo(83.333, 2);
    expect(frameAt(0, 0)).toBe(0);
    expect(frameAt(83, 0)).toBe(0);
    expect(frameAt(84, 0)).toBe(1);
    expect(frameAt(1000, 0)).toBe(12);
    expect(frameAt(1500, 500)).toBe(12);
  });

  it("never goes negative before the start", () => {
    expect(frameAt(10, 50)).toBe(0);
  });
});

describe("boil variants", () => {
  it("swaps every BOIL_EVERY_FRAMES frames and cycles through all variants", () => {
    const seen = Array.from(
      { length: BOIL_EVERY_FRAMES * BOIL_VARIANTS * 2 },
      (_, f) => variantAt(f),
    );

    expect(seen.slice(0, BOIL_EVERY_FRAMES)).toEqual(
      Array(BOIL_EVERY_FRAMES).fill(0),
    );
    expect(new Set(seen)).toEqual(new Set([0, 1, 2]));
    expect(variantAt(BOIL_EVERY_FRAMES * BOIL_VARIANTS)).toBe(0);
  });
});

describe("draw-on offsets", () => {
  it("run from hidden (1) to drawn (0) in stroke order shaft, head, circle", () => {
    const shaft = [0, 1, 2, 3].map((f) => drawOnOffset("shaft", f));
    const head = [0, 1, 2, 3, 4].map((f) => drawOnOffset("head", f));
    const circle = [3, 4, 5, 6, 7].map((f) => drawOnOffset("circle", f));

    expect(shaft[0]).toBeCloseTo(2 / 3);
    expect(shaft[2]).toBe(0);
    expect(head.slice(0, 3)).toEqual([1, 1, 1]);
    expect(head[3]).toBe(0);
    expect(circle[0]).toBe(1);
    expect(circle[4]).toBe(0);
    for (const s of STROKES) {
      let prev = 1;

      for (let f = 0; f < 12; f++) {
        const v = drawOnOffset(s, f);

        expect(v).toBeLessThanOrEqual(prev);
        expect(v).toBeGreaterThanOrEqual(0);
        prev = v;
      }
    }
  });
});

describe("draw-off offsets", () => {
  it("run from 0 down to -1, never positive, in the same stroke order", () => {
    expect(drawOffOffset("shaft", 0)).toBe(-0.5);
    expect(drawOffOffset("shaft", 1)).toBe(-1);
    expect(drawOffOffset("head", 1)).toBe(0);
    expect(drawOffOffset("head", 2)).toBe(-1);
    expect(drawOffOffset("circle", 2)).toBe(0);
    expect(drawOffOffset("circle", 4)).toBe(-1);

    for (const s of STROKES) {
      let prev = 0;

      for (let f = 0; f < 12; f++) {
        const v = drawOffOffset(s, f);

        expect(v).toBeLessThanOrEqual(prev);
        expect(v).toBeGreaterThanOrEqual(-1);
        prev = v;
      }
    }
  });

  it("is not the draw-on reversed", () => {
    // Draw-on ends at +0; reversing it would climb back to +1.
    expect(drawOnOffset("shaft", 0)).toBeGreaterThan(0);
    expect(drawOffOffset("shaft", 0)).toBeLessThanOrEqual(0);
  });
});

describe("state machine", () => {
  const run = (state: FaceState, hovered: boolean, n: number) => {
    let s = state;

    for (let i = 0; i < n; i++) s = advance(s, hovered, LETTERS);

    return s;
  };

  it("draws, holds while hovered, erases, then idles", () => {
    let s = advance(IDLE, true, LETTERS);

    expect(s).toEqual({ phase: "drawing", frame: 0 });
    s = run(s, true, onFrames(LETTERS));
    expect(s.phase).toBe("holding");
    s = run(s, true, 30);
    expect(s.phase).toBe("holding");
    s = advance(s, false, LETTERS);
    expect(s).toEqual({ phase: "erasing", frame: 0 });
    s = run(s, false, offFrames(LETTERS));
    expect(s).toEqual(IDLE);
  });

  it("re-entry mid-erase resumes drawing from the ink that is left", () => {
    const erasing: FaceState = { phase: "erasing", frame: 1 };
    const back = advance(erasing, true, LETTERS);

    expect(back.phase).toBe("drawing");
    expect(back.frame).toBe(resumeDrawFrame(1, LETTERS));
    expect(back.frame).toBeGreaterThan(0);
    expect(back.frame).toBeLessThan(onFrames(LETTERS));
    // Early in the erase more ink remains, so it resumes further along.
    expect(resumeDrawFrame(0, LETTERS)).toBeGreaterThanOrEqual(
      resumeDrawFrame(3, LETTERS),
    );
  });

  it("leaving mid-draw starts an erase", () => {
    const s = advance({ phase: "drawing", frame: 2 }, false, LETTERS);

    expect(s.phase).toBe("erasing");
  });

  it("poses: idle hidden, holding full", () => {
    expect(poseOf(IDLE, 3).visible).toBe(false);
    expect(poseOf({ phase: "holding", frame: 4 }, 3)).toMatchObject({
      visible: true,
      letters: [0, 3],
      offsets: { shaft: 0, head: 0, circle: 0 },
    });
  });

  it("letters write in one per frame and drop out one per frame", () => {
    const on = [4, 5, 6].map(
      (f) => poseOf({ phase: "drawing", frame: f }, 3).letters,
    );
    const off = [0, 1, 2].map(
      (f) => poseOf({ phase: "erasing", frame: f }, 3).letters,
    );

    expect(on).toEqual([
      [0, 1],
      [0, 2],
      [0, 3],
    ]);
    expect(off).toEqual([
      [1, 3],
      [2, 3],
      [3, 3],
    ]);
  });
});
