import { describe, expect, it } from "vitest";
import {
  EDGE_PULL,
  EDGE_PULL_REST,
  feedPull,
  isPullAtRest,
  pullOffset,
  stepPull,
  wheelPull,
} from "./edge-pull";
import type { EdgePull } from "./edge-pull";

type Trace = [ms: number, px: number][];

/** Plays a trace at `fps` and returns where the surface is drawn, per frame. */
function play(trace: Trace, { fps = 120, seconds = 3 } = {}) {
  const frames: { ms: number; y: number; rest: boolean }[] = [];
  let pull: EdgePull = EDGE_PULL_REST;
  let next = 0;

  for (let i = 0; i < seconds * fps; i++) {
    const ms = (i * 1000) / fps;
    while (next < trace.length && trace[next][0] <= ms) {
      pull = feedPull(pull, trace[next][1], trace[next][0]);
      next++;
    }
    pull = stepPull(pull, 1 / fps);
    frames.push({ ms, y: pullOffset(pull), rest: isPullAtRest(pull) });
  }

  return frames;
}

const every = (ms: number, count: number, px: number): Trace =>
  Array.from({ length: count }, (_, i) => [i * ms, px]);

/** Eight events of fingers speeding up, then a macOS-like inertia tail. */
function flick(peak: number, fadeMs = 325): Trace {
  const trace: Trace = [];
  for (let i = 1; i <= 8; i++) trace.push([i * 16, (peak * i) / 8]);
  for (let ms = 16; ; ms += 16) {
    const px = Math.round(peak * Math.exp(-ms / fadeMs));
    if (px < 1) return trace;
    trace.push([128 + ms, px]);
  }
}

const peakOf = (frames: { ms: number; y: number }[]) =>
  frames.reduce((a, b) => (Math.abs(b.y) > Math.abs(a.y) ? b : a));

/** How many times the movement changes direction. */
function turns(frames: { y: number }[]) {
  let last = 0;
  let count = 0;
  for (let i = 1; i < frames.length; i++) {
    const d = frames[i].y - frames[i - 1].y;
    if (Math.abs(d) < 0.02) continue;
    if (last !== 0 && Math.sign(d) !== last) count++;
    last = Math.sign(d);
  }
  return count;
}

describe("edge pull", () => {
  it("gives for one wheel notch and is back in about half a second", () => {
    const frames = play([[0, 100]]);
    const peak = peakOf(frames);

    expect(peak.y).toBeGreaterThan(25);
    expect(peak.y).toBeLessThan(32);
    expect(peak.ms).toBeLessThan(160);
    for (const f of frames.filter(({ ms }) => ms > 520)) {
      expect(Math.abs(f.y)).toBeLessThan(peak.y * 0.03);
    }
    // The runner stops at the first frame that is at rest.
    expect(frames.find((f) => f.rest)!.ms).toBeLessThan(750);
    // Springs, but never swings the page visibly past its place.
    expect(Math.min(...frames.map((f) => f.y))).toBeGreaterThan(-0.5);
  });

  it("starts without a jolt", () => {
    const [first] = play([[0, 100]], { fps: 60 });

    expect(first.y).toBeGreaterThan(0);
    expect(first.y).toBeLessThan(6);
  });

  it("resists more the further out it is and never reaches the maximum", () => {
    const one = Math.abs(peakOf(play([[0, 100]])).y);
    const five = Math.abs(peakOf(play(every(40, 5, 100))).y);
    const wild = Math.abs(peakOf(play(every(8, 200, 5000))).y);

    expect(five).toBeGreaterThan(one);
    expect(five).toBeLessThan(one * 3);
    expect(wild).toBeLessThan(EDGE_PULL.maxPx);
  });

  it("holds while the fingers keep pushing", () => {
    const frames = play(every(16, 90, 20));
    const held = frames.filter((f) => f.ms > 400 && f.ms < 1400);
    const values = held.map((f) => f.y);

    expect(Math.min(...values)).toBeGreaterThan(30);
    expect(Math.max(...values) - Math.min(...values)).toBeLessThan(2);
  });

  it.each([
    ["a macOS-like tail", 60, 325],
    ["a hard flick", 120, 325],
    ["a long tail", 60, 550],
  ])("is not held open or shaken by inertia: %s", (_, peakPx, fadeMs) => {
    const trace = flick(peakPx, fadeMs);
    const frames = play(trace);
    const peak = peakOf(frames);
    const lastEvent = trace[trace.length - 1][0];
    const nearRest = frames.find(
      (f) => f.ms > peak.ms && Math.abs(f.y) < 3,
    )?.ms;

    expect(nearRest).toBeDefined();
    // Home while the inertia is still arriving, in one movement out and back.
    expect(nearRest!).toBeLessThan(lastEvent * 0.7);
    expect(turns(frames)).toBeLessThanOrEqual(2);
  });

  it("answers a new flick on top of dying inertia", () => {
    const first = flick(60).filter(([ms]) => ms < 700);
    const second = flick(60).map(([ms, px]): [number, number] => [
      ms + 700,
      px,
    ]);
    const frames = play([...first, ...second]);
    const before = frames.find((f) => f.ms >= 690)!;
    const again = peakOf(frames.filter((f) => f.ms > 700));

    expect(Math.abs(before.y)).toBeLessThan(20);
    expect(again.y).toBeGreaterThan(before.y + 25);
  });

  it("turns round from where it is, at the speed it has", () => {
    let pull = feedPull(EDGE_PULL_REST, 100, 0);
    for (let i = 0; i < 6; i++) pull = stepPull(pull, 1 / 120);
    const before = pullOffset(pull);
    const velocity = pull.edge.velocity;

    pull = feedPull(pull, -100, 50);
    // The event itself moves nothing and brakes nothing.
    expect(pullOffset(pull)).toBe(before);
    expect(pull.edge.velocity).toBe(velocity);

    const next = stepPull(pull, 1 / 120);
    expect(Math.abs(pullOffset(next) - before)).toBeLessThan(5);

    const frames = play([
      [0, 100],
      [50, -100],
      [130, -100],
    ]);
    expect(Math.max(...frames.map((f) => f.y))).toBeGreaterThan(3);
    expect(Math.min(...frames.map((f) => f.y))).toBeLessThan(-5);
  });

  it("moves the same at any frame rate", () => {
    const at = (fps: number) =>
      play(flick(60), { fps }).find((f) => f.ms >= 400)!.y;

    // An event waits for its frame, so a slower screen is a frame behind.
    expect(Math.abs(at(60) / at(120) - 1)).toBeLessThan(0.04);
    expect(Math.abs(at(30) / at(120) - 1)).toBeLessThan(0.1);
    // One long frame lands where the short ones do.
    const start = stepPull(feedPull(EDGE_PULL_REST, 100, 0), 1 / 120);
    let short = start;
    for (let i = 0; i < 12; i++) short = stepPull(short, 1 / 120);
    expect(pullOffset(stepPull(start, 0.1))).toBeCloseTo(pullOffset(short), 6);
  });
});

describe("wheelPull", () => {
  const wheel = (init: Partial<Parameters<typeof wheelPull>[0]>) =>
    wheelPull({
      buttons: 0,
      ctrlKey: false,
      defaultPrevented: false,
      deltaMode: 0,
      deltaX: 0,
      deltaY: 0,
      shiftKey: false,
      ...init,
    });

  it("reads vertical scrolls, in px whatever the unit", () => {
    expect(wheel({ deltaY: 100 })).toBe(100);
    expect(wheel({ deltaY: -3, deltaMode: 1 })).toBeCloseTo(-100);
    expect(wheel({ deltaY: 1, deltaMode: 2 })).toBe(EDGE_PULL.eventCapPx);
  });

  it.each([
    ["ctrl+wheel and pinch zoom", { ctrlKey: true }],
    ["shift+wheel", { shiftKey: true }],
    ["a sideways scroll", { deltaX: 120 }],
    ["a wheel turned while a button is down", { buttons: 1 }],
    ["an event something else handled", { defaultPrevented: true }],
  ])("leaves %s alone", (_, init) => {
    expect(wheel({ deltaY: 100, ...init })).toBe(0);
  });
});
