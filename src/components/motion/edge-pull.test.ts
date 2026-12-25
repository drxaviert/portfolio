import { describe, expect, it } from "vitest";
import { createEdgePull, EDGE_PULL, wheelPull } from "./edge-pull";

type Trace = [ms: number, px: number][];

/** Plays a trace at `fps` and returns where the surface is drawn, per frame. */
function play(trace: Trace, { fps = 120, seconds = 3.2 } = {}) {
  const frames: { ms: number; y: number; rest: boolean }[] = [];
  const pull = createEdgePull();
  let next = 0;

  for (let i = 0; i < seconds * fps; i++) {
    const ms = (i * 1000) / fps;
    while (next < trace.length && trace[next][0] <= ms) {
      pull.feed(trace[next][1], trace[next][0]);
      next++;
    }
    pull.step(1 / fps);
    frames.push({ ms, y: pull.offset(), rest: pull.atRest() });
  }

  return frames;
}

const every = (ms: number, count: number, px: number): Trace =>
  Array.from({ length: count }, (_, i) => [i * ms, px]);

/** Repeatable noise in 0..1. */
function noise(seed: number) {
  let value = seed;
  return () => {
    value = (value * 16807) % 2147483647;
    return value / 2147483647;
  };
}

/**
 * A trackpad sending 120 events a second, merged per 60Hz frame as Chrome does,
 * so neighbouring events carry one, two or three of them. `speed` is in px/ms.
 */
function trackpad(speed: (s: number) => number, seconds: number, uneven = 0) {
  const random = noise(7);
  const raw: Trace = [];
  let owed = 0;
  for (let k = 0; k < seconds * 120; k++) {
    owed +=
      ((speed(k / 120) * 1000) / 120) * (1 + 2 * uneven * (random() - 0.5));
    const px = Math.round(owed);
    owed -= px;
    if (px > 0) raw.push([((k + 0.4 * (random() - 0.5)) * 1000) / 120, px]);
  }

  const merged: Trace = [];
  let next = 0;
  for (let frame = 0; frame < (seconds + 0.1) * 60; frame++) {
    let sum = 0;
    let at = 0;
    while (next < raw.length && raw[next][0] <= (frame * 1000) / 60) {
      [at] = raw[next];
      sum += raw[next][1];
      next++;
    }
    if (sum) merged.push([at, sum]);
  }

  return merged;
}

const LIFT_MS = 130;

/** Fingers speeding up to `top` px/ms, then inertia that fades by `fadeS`. */
const flick = (top: number, fadeS: number) =>
  trackpad((s) => {
    const lift = LIFT_MS / 1000;
    if (s < lift) return (top * s) / lift;
    const speed = top * Math.exp((lift - s) / fadeS);
    return speed > 0.02 ? speed : 0;
  }, 3);

const peakOf = (frames: { ms: number; y: number }[]) =>
  frames.reduce((a, b) => (Math.abs(b.y) > Math.abs(a.y) ? b : a));

/** How long after its peak the pull is down to `share` of it. */
function fallsTo(frames: { ms: number; y: number }[], share: number) {
  const peak = peakOf(frames);
  return (
    frames.find((f) => f.ms > peak.ms && f.y < peak.y * share)!.ms - peak.ms
  );
}

/** The most the surface goes back out after it has started home. */
function secondBump(frames: { ms: number; y: number }[]) {
  const peak = peakOf(frames);
  let low = Infinity;
  let bump = 0;
  for (const { y } of frames.filter((f) => f.ms > peak.ms)) {
    low = Math.min(low, y);
    bump = Math.max(bump, y - low);
  }
  return bump;
}

/** The most the surface falls back while the input is still coming. */
function dip(trace: Trace) {
  const last = trace[trace.length - 1][0];
  let out = 0;
  let worst = 0;
  for (const { y } of play(trace).filter((f) => f.ms <= last)) {
    out = Math.max(out, y);
    worst = Math.max(worst, out - y);
  }
  return worst;
}

describe("edge pull", () => {
  it("answers one wheel notch at once and snaps home", () => {
    const frames = play([[0, 100]]);
    const peak = peakOf(frames);

    expect(peak.y).toBeGreaterThan(27);
    expect(peak.y).toBeLessThan(32);
    expect(peak.ms).toBeLessThan(100);
    expect(fallsTo(frames, 0.5)).toBeLessThan(130);
    expect(fallsTo(frames, 0.1)).toBeLessThan(270);
    expect(frames.find((f) => f.ms > 0 && f.rest)!.ms).toBeLessThan(620);
  });

  it("is smooth, not a jerk: no frame carries a notch far at once", () => {
    const frames = play([[0, 100]], { fps: 60 });
    const steps = frames.map((f, i) => Math.abs(f.y - (frames[i - 1]?.y ?? 0)));

    expect(steps[0]).toBeLessThan(7);
    expect(Math.max(...steps)).toBeLessThan(10);
  });

  it("falls fastest first and lands softly", () => {
    const frames = play([[0, 100]]);

    // Half in the first stretch, and most of the time on the last few px.
    expect(fallsTo(frames, 0.5) * 1.8).toBeLessThan(fallsTo(frames, 0.1));
    expect(fallsTo(frames, 0.1) * 1.6).toBeLessThan(fallsTo(frames, 0.01));
  });

  it.each([
    ["a notch", [[0, 100]] as Trace],
    ["a flick", flick(3.6, 0.325)],
    ["a hard flick", flick(7.2, 0.5)],
    ["notches in a row", every(83, 12, 100)],
  ])("never passes home: %s", (_, trace) => {
    expect(Math.min(...play(trace).map((f) => f.y))).toBeGreaterThanOrEqual(0);
  });

  it("resists more the further out it is and never reaches the maximum", () => {
    const one = peakOf(play([[0, 100]])).y;
    const five = peakOf(play(every(40, 5, 100))).y;
    const wild = peakOf(play(every(8, 200, 5000))).y;

    expect(five).toBeGreaterThan(one * 1.5);
    expect(five).toBeLessThan(one * 3);
    expect(wild).toBeLessThan(EDGE_PULL.maxPx);
  });

  it("follows the distance of a slow drag, not its speed", () => {
    const slow = play(trackpad(() => 0.25, 1.2, 0.2));
    const at = (ms: number) => slow.find((f) => f.ms >= ms)!.y;

    expect(at(600)).toBeGreaterThan(at(300) + 8);
    expect(at(1100)).toBeGreaterThan(at(600) + 5);
  });

  it("does not shake or sink while uneven fingers keep pushing", () => {
    expect(dip(trackpad(() => 0.25, 1.2, 0.2))).toBeLessThan(2);
    expect(dip(trackpad(() => 0.7, 1.2, 0.2))).toBeLessThan(2);
  });

  it.each([
    ["short", 3.6, 0.325, 240],
    ["hard", 7.2, 0.325, 240],
    ["long", 3.6, 0.5, 280],
    // The slower it fades, the longer it looks like fingers.
    ["very long", 3.6, 0.75, 460],
  ])("lets go of inertia, in one movement: %s", (_, top, fadeS, within) => {
    const frames = play(flick(top, fadeS));
    const peak = peakOf(frames);

    // Turned round soon after the fingers left, and no second bump.
    expect(peak.ms).toBeLessThan(LIFT_MS + within);
    expect(secondBump(frames)).toBeLessThan(0.5);
  });

  it("answers a new flick on top of dying inertia", () => {
    const first = flick(3.6, 0.5).filter(([ms]) => ms < 700);
    const second = flick(3.6, 0.5).map(([ms, px]): [number, number] => [
      ms + 716,
      px,
    ]);
    const frames = play([...first, ...second]);
    const before = frames.find((f) => f.ms >= 700)!.y;

    expect(before).toBeLessThan(12);
    expect(peakOf(frames.filter((f) => f.ms > 716)).y).toBeGreaterThan(50);
  });

  it("lets go of inertia that a busy machine delivers in lumps", () => {
    const [head, tail] = [130, Infinity].map((until, i) =>
      flick(3.6, 0.5).filter(([ms]) => (i === 0 ? ms <= until : ms > 130)),
    );
    // Every 100ms, one event with all that came in between.
    const lumps: Trace = [];
    for (let from = 130; from < 1500; from += 100) {
      const px = tail
        .filter(([ms]) => ms > from && ms <= from + 100)
        .reduce((sum, [, one]) => sum + one, 0);
      if (px) lumps.push([from + 100, px]);
    }
    const frames = play([...head, ...lumps]);

    expect(peakOf(frames).ms).toBeLessThan(LIFT_MS + 260);
    expect(secondBump(frames)).toBeLessThan(0.5);
  });

  it("answers every notch of a steadily turned wheel", () => {
    for (const gap of [50, 83, 250]) {
      const frames = play(every(gap, 6, 100));
      const last = (6 - 1) * gap;

      expect(
        peakOf(frames.filter((f) => f.ms > last && f.ms < last + 150)).y,
      ).toBeGreaterThan(27);
    }
  });

  it("is not caught on its way home by a stray px the other way", () => {
    const clean = fallsTo(play([[0, 100]]), 0.1);
    const stray = fallsTo(
      play([
        [0, 100],
        [150, -1],
        [166, -1],
      ]),
      0.1,
    );

    expect(Math.abs(stray - clean)).toBeLessThan(35);
  });

  it("turns round from where it is, at the speed it has", () => {
    const pull = createEdgePull();
    pull.feed(100, 0);
    for (let i = 0; i < 6; i++) pull.step(1 / 120);
    const a = pull.offset();
    pull.step(1 / 120);
    const b = pull.offset();

    pull.feed(-100, 58);
    // The event itself moves nothing...
    expect(pull.offset()).toBe(b);
    // ...and the next frames bend the movement instead of cutting it.
    pull.step(1 / 480);
    expect((pull.offset() - b) * 480).toBeGreaterThan((b - a) * 120 * 0.5);

    const frames = play([
      [0, 100],
      [50, -100],
      [130, -100],
    ]);
    expect(Math.max(...frames.map((f) => f.y))).toBeGreaterThan(10);
    expect(Math.min(...frames.map((f) => f.y))).toBeLessThan(-20);
  });

  it("moves the same at any frame rate", () => {
    const at = (fps: number, ms: number) =>
      play(flick(3.6, 0.5), { fps }).find((f) => f.ms >= ms)!.y;

    for (const ms of [200, 500]) {
      expect(Math.abs(at(60, ms) - at(120, ms))).toBeLessThan(6);
      expect(Math.abs(at(240, ms) - at(120, ms))).toBeLessThan(6);
    }

    // One long frame lands where the short ones do.
    const long = createEdgePull();
    const short = createEdgePull();
    for (const pull of [long, short]) {
      pull.feed(100, 0);
      pull.step(1 / 60);
    }
    long.step(0.1);
    for (let i = 0; i < 12; i++) short.step(1 / 120);
    expect(long.offset()).toBeCloseTo(short.offset(), 4);
  });

  it("settles at once when told to", () => {
    const pull = createEdgePull();
    pull.feed(100, 0);
    pull.step(0.05);
    pull.settle();

    expect(pull.offset()).toBe(0);
    expect(pull.atRest()).toBe(true);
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
