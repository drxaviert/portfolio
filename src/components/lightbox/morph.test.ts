import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MediaManifest } from "@/lib/media-types";
import { createMorph, type Clock, type Piece } from "./morph";
import type { Box } from "./pose";

type Run = {
  on: HTMLElement;
  /** Null for a clock, which moves nothing itself. */
  frames: Keyframe[] | null;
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
let draws: Map<number, FrameRequestCallback>;

/** The browser's next frame, with every running animation this far on. */
function frameAt(share: number) {
  for (const run of runs) if (!run.cancelled) run.share = share;
  const due = [...draws.values()];
  draws.clear();
  for (const drawDue of due) drawDue(0);
}

beforeEach(() => {
  runs = [];
  draws = new Map();
  let id = 0;
  vi.stubGlobal("requestAnimationFrame", (draw: FrameRequestCallback) => {
    draws.set(++id, draw);
    return id;
  });
  vi.stubGlobal("cancelAnimationFrame", (due: number) => draws.delete(due));
  animate = Element.prototype.animate;
  Element.prototype.animate = function (
    this: HTMLElement,
    frames: Keyframe[] | null,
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
  vi.unstubAllGlobals();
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
  live(on).frames!.map(({ opacity }) => opacity);
/** The clocks that still run. */
const clocks = () => runs.filter((run) => !run.frames && !run.cancelled);
const go = { still: false };

/** The frame a piece draws right now. */
function shown(rest: Box, { style }: HTMLElement): Box {
  if (!style.transform) return rest;
  const { transform, clipPath } = style;
  const numbers = (text: unknown) =>
    [...String(text).matchAll(/-?[\d.]+/g)].map(Number);
  const [move, size] = transform.split("scale");
  const [x, y = 0] = numbers(move);
  const [scale] = numbers(size);
  // jsdom writes both short: translate(0px), inset(0px 10px round 12px).
  const [top, right = top, bottom = top, left = right] = numbers(
    clipPath.split("round")[0],
  );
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

    // One clock: the two cannot drift apart.
    expect(clocks()).toHaveLength(1);
    expect(clocks()[0].timing).toMatchObject({
      duration: 300,
      easing: "ease-out",
    });
    for (const [share, frame] of [
      [0, WIDE],
      [0.5, { left: 125, top: 50, width: 550, height: 500 }],
      [1, TALL],
    ] as const) {
      frameAt(share);
      expect(shown(WIDE, from.frame)).toEqual(frame);
      expect(shown(TALL, to.frame)).toEqual(frame);
      // One scale for both axes.
      expect(to.frame.style.transform).toMatch(/scale\([\d.]+\)$/);
      expect(to.frame.style.borderRadius).toBe("0px");
    }
  });

  it("draws scale and clip together, never as keyframes", () => {
    // Chrome plays an animated clip-path apart from the transform, and late.
    const [a, b, c] = [piece(WIDE), piece(TALL), piece(SMALL)];
    const morph = createMorph();
    void morph.turn({ from: a, to: b, top: b }, CLOCK, go);
    frameAt(0.3);
    morph.hold(a, CLOCK);
    frameAt(0.3);
    void morph.turn({ from: a, to: c, top: c }, CLOCK, go);
    morph.home(
      c,
      { frame: SMALL, picture: SMALL, radius: 2 },
      { duration: 300, fill: "forwards" },
    );

    for (const { frames } of runs) {
      for (const key of frames ?? [])
        expect(Object.keys(key)).toEqual(["opacity"]);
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
      expect(from.frame.style.clipPath).toContain(corner);
      frameAt(1);
      expect(to.frame.style.clipPath).toContain(corner);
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
    frameAt(0.5);
    const now = morph.viewOf(b.frame)!.frame;
    expect(now).toEqual({ left: 125, top: 50, width: 550, height: 500 });

    // The third is not ready: the second goes on to its own size, alone.
    const [clock] = clocks();
    morph.hold(b, CLOCK);
    expect(runs.filter((run) => !run.cancelled)).toEqual([clock]);
    expect(shown(TALL, b.frame)).toEqual(now);
    expect(a.frame.style.transform).toBe("");

    void morph.turn({ from: b, to: c, top: c }, CLOCK, go);
    expect(shown(TALL, b.frame)).toEqual(now);
    expect(shown(SMALL, c.frame)).toEqual(now);
    frameAt(1);
    expect(shown(SMALL, c.frame)).toEqual(SMALL);
  });

  it("sends a piece it holds back to its own size", () => {
    const [a, b] = [piece(WIDE), piece(TALL)];
    const morph = createMorph();
    void morph.turn({ from: a, to: b, top: b }, CLOCK, go);
    frameAt(0.1);
    const now = morph.viewOf(a.frame)!.frame;

    morph.hold(a, CLOCK);
    expect(shown(WIDE, a.frame)).toEqual(now);
    expect(b.frame.style.transform).toBe("");
    frameAt(1);
    expect(shown(WIDE, a.frame)).toEqual(WIDE);
  });

  it("turns round from where it is, with the one on top fading back", () => {
    const [a, b] = [piece(WIDE), piece(TALL)];
    const morph = createMorph();
    void morph.turn({ from: a, to: b, top: b }, CLOCK, go);
    frameAt(0.25);
    const now = morph.viewOf(b.frame)!.frame;
    b.page.style.opacity = "0.4"; // as its fade has it

    void morph.turn({ from: b, to: a, top: b }, CLOCK, go);
    expect(strengths(b.page)).toEqual([0.4, 0]);
    // The one below is whole: no fade of its own.
    expect(live(a.page)).toBeUndefined();
    expect(shown(WIDE, a.frame)).toEqual(now);
    expect(shown(TALL, b.frame)).toEqual(now);
    frameAt(1);
    expect(shown(WIDE, a.frame)).toEqual(WIDE);
  });

  it("starts from a flight's frame when it is given one", () => {
    const [from, to] = [piece(WIDE), piece(TALL)];
    const frame = { left: 40, top: 60, width: 200, height: 100 };
    const seen = { frame, picture: frame, radius: 3 };
    void createMorph().turn({ from, to, top: to }, CLOCK, { ...go, seen });

    expect(shown(WIDE, from.frame)).toEqual(frame);
    expect(shown(TALL, to.frame)).toEqual(frame);
  });

  it("goes home as one frame, from the middle of a change", () => {
    const [a, b] = [piece(WIDE), piece(TALL)];
    const morph = createMorph();
    void morph.turn({ from: a, to: b, top: b }, CLOCK, go);
    frameAt(0.5);
    const now = morph.viewOf(b.frame)!.frame;

    const thumb = { left: 10, top: 20, width: 60, height: 120 };
    const flight = morph.home(
      b,
      { frame: thumb, picture: thumb, radius: 2 },
      { duration: 300, fill: "forwards" },
    );
    expect(flight).not.toBeNull();
    for (const [share, frame] of [
      [0, now],
      [1, thumb],
    ] as const) {
      frameAt(share);
      expect(shown(WIDE, a.frame)).toEqual(frame);
      expect(shown(TALL, b.frame)).toEqual(frame);
    }
  });

  it("has no flight home for a piece that has already arrived", async () => {
    const [a, b] = [piece(WIDE), piece(TALL)];
    const morph = createMorph();
    void morph.turn({ from: a, to: b, top: b }, CLOCK, go);
    clocks()[0].finish();
    await vi.waitFor(() => expect(b.frame.style.transform).toBe(""));

    const target = { frame: SMALL, picture: SMALL, radius: 2 };
    expect(morph.home(b, target, { duration: 300 })).toBeNull();
  });

  it("writes layout px where the page is zoomed", () => {
    // The drawer is fitted with css `zoom`: rects are screen px, styles are not.
    const half = ({ left, top, width, height }: Box) => ({
      left: left / 2,
      top: top / 2,
      width: width / 2,
      height: height / 2,
    });
    const [from, to] = [piece(half(WIDE)), piece(half(TALL))];
    for (const { page } of [from, to]) {
      Object.defineProperty(page, "offsetWidth", { value: 800 });
      page.getBoundingClientRect = () =>
        ({ left: 0, top: 0, width: 400, height: 300 }) as DOMRect;
    }
    void createMorph().turn({ from, to, top: to }, CLOCK, go);
    frameAt(0.5);
    const frame = { left: 125, top: 50, width: 550, height: 500 };
    expect(shown(WIDE, from.frame)).toEqual(frame);
    expect(shown(TALL, to.frame)).toEqual(frame);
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
    const [clock] = clocks();
    for (const run of runs) if (run !== clock) run.finish();
    await Promise.resolve();
    expect(over).toBe(false);
    clock.finish();
    await done;

    // The new one is at rest; the old one keeps the shared frame until it goes.
    expect(to.frame.getAttribute("style")).toBeFalsy();
    expect(shown(WIDE, from.frame)).toEqual(TALL);
    frameAt(1);
    expect(draws.size).toBe(0);

    morph.release(to);
    expect(from.frame.getAttribute("style")).toBeFalsy();
    expect(morph.active()).toBe(false);
    expect(morph.viewOf(to.frame)).toBeNull();
  });
});
