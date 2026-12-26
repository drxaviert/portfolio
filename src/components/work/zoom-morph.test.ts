import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { MediaManifest } from "@/lib/media-types";
import { createMorph, type Clock, type Piece } from "./zoom-morph";
import type { Box } from "./zoom-pose";

type Run = {
  on: HTMLElement;
  frames: Keyframe[];
  timing: KeyframeAnimationOptions;
  /** How far it has got, after its easing. Null once it is over. */
  share: number | null;
  cancelled: boolean;
  finish: () => void;
};

const CLOCK: Clock = {
  ms: 300,
  ease: "ease-out",
  fadeMs: 180,
  fadeEase: "linear",
};
const WIDE: Box = { left: 0, top: 100, width: 800, height: 400 };
const TALL: Box = { left: 250, top: 0, width: 300, height: 600 };
const SMALL: Box = { left: 300, top: 200, width: 200, height: 200 };

let runs: Run[];
let animate: typeof Element.prototype.animate;

beforeEach(() => {
  runs = [];
  animate = Element.prototype.animate;
  Element.prototype.animate = function (
    this: HTMLElement,
    frames: Keyframe[],
    timing: KeyframeAnimationOptions,
  ) {
    let finish!: () => void;
    const finished = new Promise<void>((resolve) => (finish = resolve));
    const run: Run = {
      on: this,
      frames,
      timing,
      share: 0,
      cancelled: false,
      finish: () => {
        run.share = null;
        finish();
      },
    };
    runs.push(run);
    return {
      finished,
      effect: { getComputedTiming: () => ({ progress: run.share }) },
      cancel: () => {
        run.cancelled = true;
      },
    } as unknown as Animation;
  } as typeof animate;
});
afterEach(() => {
  Element.prototype.animate = animate;
  document.body.replaceChildren();
});

function piece(rest: Box): Piece {
  const page = document.createElement("div");
  const frame = document.createElement("div");
  page.append(frame);
  document.body.append(page);
  frame.getBoundingClientRect = () => rest as DOMRect;
  return {
    page,
    frame,
    media: { width: rest.width, height: rest.height } as MediaManifest,
  };
}

const live = (on: HTMLElement) =>
  runs.filter((run) => run.on === on && !run.cancelled).at(-1)!;
const strengths = (on: HTMLElement) =>
  live(on).frames.map(({ opacity }) => opacity);
const go = { still: false };

/** The frame a layer's first or last keyframe shows. */
function shown(rest: Box, { transform, clipPath }: Keyframe): Box {
  const numbers = (text: unknown) =>
    [...String(text).matchAll(/-?[\d.]+/g)].map(Number);
  const [x, y, scale] = numbers(transform);
  const [top, right, bottom, left] = numbers(clipPath);
  const round = (value: number) => Math.round(value * 100) / 100;
  return {
    left: round(rest.left + x + left * scale),
    top: round(rest.top + y + top * scale),
    width: round((rest.width - left - right) * scale),
    height: round((rest.height - top - bottom) * scale),
  };
}

describe("a frame that changes size", () => {
  it("is one frame for both pictures, from the old size to the new", () => {
    const [from, to] = [piece(WIDE), piece(TALL)];
    void createMorph().turn({ from, to, top: to }, CLOCK, go);

    for (const [{ frame }, rest] of [
      [from, WIDE],
      [to, TALL],
    ] as const) {
      const { frames, timing } = live(frame);
      expect(shown(rest, frames[0])).toEqual(WIDE);
      expect(shown(rest, frames.at(-1)!)).toEqual(TALL);
      expect(timing).toMatchObject({ duration: 300, easing: "ease-out" });
      // Nothing that lays out or paints: the radius is one value throughout.
      for (const key of frames) {
        expect(Object.keys(key).sort()).toEqual([
          "borderRadius",
          "clipPath",
          "offset",
          "transform",
        ]);
        expect(key.borderRadius).toBe("0px");
        // One scale for both axes.
        expect(key.transform).toMatch(/scale\([\d.]+\)$/);
      }
    }
  });

  it("starts and ends on the corner the picture rests on, at any font size", () => {
    const { style } = document.documentElement;
    style.setProperty("--radius-lg", "0.75rem");

    for (const [fontSize, corner] of [
      ["16px", "round 12px"],
      ["24px", "round 18px"],
    ]) {
      style.fontSize = fontSize;
      const [from, to] = [piece(WIDE), piece(TALL)];
      void createMorph().turn({ from, to, top: to }, CLOCK, go);

      // At rest each is at its own size, so its corner is as written.
      expect(live(from.frame).frames[0].clipPath).toContain(corner);
      expect(live(to.frame).frames.at(-1)!.clipPath).toContain(corner);
    }
    document.documentElement.removeAttribute("style");
  });

  it("changes the pictures first, the old one full until the new one covers it", () => {
    const [from, to] = [piece(WIDE), piece(TALL)];
    void createMorph().turn({ from, to, top: to }, CLOCK, go);

    expect(strengths(to.page)).toEqual([0, 1]);
    expect(live(to.page).timing).toMatchObject({ duration: 180 });
    expect(strengths(from.page)).toEqual([1, 0]);
    expect(live(from.page).timing).toMatchObject({
      delay: 180,
      duration: 120,
      fill: "both",
    });
  });

  it("goes on from the frame on screen when the next step comes", () => {
    const [a, b, c] = [piece(WIDE), piece(TALL), piece(SMALL)];
    const morph = createMorph();
    void morph.turn({ from: a, to: b, top: b }, CLOCK, go);
    for (const run of runs) run.share = 0.5;
    const now = morph.viewOf(b.frame)!.frame;
    expect(now).toEqual({ left: 125, top: 50, width: 550, height: 500 });

    // The third is not ready: the second goes on to its own size, alone.
    const moving = live(b.frame);
    morph.hold(b, CLOCK);
    expect(moving.cancelled).toBe(false);
    expect(runs.filter((run) => !run.cancelled)).toEqual([moving]);

    void morph.turn({ from: b, to: c, top: c }, CLOCK, go);
    expect(shown(TALL, live(b.frame).frames[0])).toEqual(now);
    expect(shown(SMALL, live(c.frame).frames[0])).toEqual(now);
    expect(shown(SMALL, live(c.frame).frames.at(-1)!)).toEqual(SMALL);
  });

  it("sends a piece it holds back to its own size", () => {
    const [a, b] = [piece(WIDE), piece(TALL)];
    const morph = createMorph();
    void morph.turn({ from: a, to: b, top: b }, CLOCK, go);
    for (const run of runs) run.share = 0.1;
    const now = morph.viewOf(a.frame)!.frame;

    morph.hold(a, CLOCK);
    expect(shown(WIDE, live(a.frame).frames[0])).toEqual(now);
    expect(shown(WIDE, live(a.frame).frames.at(-1)!)).toEqual(WIDE);
    expect(live(b.frame)).toBeUndefined();
  });

  it("turns round from where it is, with the one on top fading back", () => {
    const [a, b] = [piece(WIDE), piece(TALL)];
    const morph = createMorph();
    void morph.turn({ from: a, to: b, top: b }, CLOCK, go);
    for (const run of runs) run.share = 0.25;
    const now = morph.viewOf(b.frame)!.frame;
    b.page.style.opacity = "0.4"; // as its fade has it

    void morph.turn({ from: b, to: a, top: b }, CLOCK, go);
    expect(strengths(b.page)).toEqual([0.4, 0]);
    // The one below is whole: no fade of its own.
    expect(live(a.page)).toBeUndefined();
    expect(shown(WIDE, live(a.frame).frames[0])).toEqual(now);
    expect(shown(WIDE, live(a.frame).frames.at(-1)!)).toEqual(WIDE);
  });

  it("starts from a flight's frame when it is given one", () => {
    const [from, to] = [piece(WIDE), piece(TALL)];
    const frame = { left: 40, top: 60, width: 200, height: 100 };
    const seen = { frame, picture: frame, radius: 3 };
    void createMorph().turn({ from, to, top: to }, CLOCK, { ...go, seen });

    expect(shown(WIDE, live(from.frame).frames[0])).toEqual(frame);
    expect(shown(TALL, live(to.frame).frames[0])).toEqual(frame);
  });

  it("goes home as one frame, from the middle of a change", () => {
    const [a, b] = [piece(WIDE), piece(TALL)];
    const morph = createMorph();
    void morph.turn({ from: a, to: b, top: b }, CLOCK, go);
    for (const run of runs) run.share = 0.5;
    const now = morph.viewOf(b.frame)!.frame;

    const thumb = { left: 10, top: 20, width: 60, height: 120 };
    const flight = morph.home(
      b,
      { frame: thumb, picture: thumb, radius: 2 },
      { duration: 300, fill: "forwards" },
    );
    expect(flight).not.toBeNull();
    for (const [{ frame }, rest] of [
      [a, WIDE],
      [b, TALL],
    ] as const) {
      expect(shown(rest, live(frame).frames[0])).toEqual(now);
      expect(shown(rest, live(frame).frames.at(-1)!)).toEqual(thumb);
    }
  });

  it("only fades under reduced motion", () => {
    const [from, to] = [piece(WIDE), piece(TALL)];
    void createMorph().turn({ from, to, top: to }, CLOCK, { still: true });

    expect(runs.map((run) => run.on)).toEqual([to.page, from.page]);
    expect(strengths(to.page)).toEqual([0, 1]);
    expect(strengths(from.page)).toEqual([1, 0]);
  });

  it("is over when everything has arrived, and leaves nothing behind", async () => {
    const [from, to] = [piece(WIDE), piece(TALL)];
    const morph = createMorph();
    let over = false;
    const done = morph.turn({ from, to, top: to }, CLOCK, go).then(() => {
      over = true;
    });
    const last = runs.pop()!;
    for (const run of runs) run.finish();
    await Promise.resolve();
    expect(over).toBe(false);
    last.finish();
    await done;

    morph.release(to);
    expect(morph.active()).toBe(false);
    expect(morph.viewOf(to.frame)).toBeNull();
  });
});
