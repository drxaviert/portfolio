import { describe, expect, it } from "vitest";
import { AUDIO_FADE, createFader } from "./audio-fade";
import type { FadeTarget } from "./audio-fade";

/**
 * A gain param that models the audio clock: one pinned value plus at most one
 * setTarget ramp, evaluated at `time`. Enough to sample gain over time.
 */
function rig(options: { running?: boolean; graph?: boolean } = {}) {
  let time = 0;
  let base = 1;
  let ramp: { target: number; from: number; tau: number; t0: number } | null =
    null;
  const timers: { at: number; fn: () => void; id: number }[] = [];
  let nextId = 1;
  let paused = false;
  let pauseCalls = 0;

  const read = () =>
    ramp
      ? ramp.target +
        (ramp.from - ramp.target) * Math.exp(-(time - ramp.t0) / ramp.tau)
      : base;

  const param = {
    get value() {
      return read();
    },
    set value(v: number) {
      base = v;
    },
    cancelScheduledValues: () => {
      base = read();
      ramp = null;
    },
    setValueAtTime: (v: number) => {
      base = v;
      ramp = null;
    },
    setTargetAtTime: (target: number, start: number, tau: number) => {
      ramp = { target, from: base, tau, t0: start };
    },
  };
  const target: FadeTarget = {
    param,
    currentTime: () => time,
    running: () => options.running ?? true,
  };
  const element = {
    get paused() {
      return paused;
    },
  } as HTMLMediaElement;
  const fader = createFader(
    element,
    () => (options.graph === false ? null : target),
    (fn, ms) => {
      const id = nextId++;
      timers.push({ at: time + ms / 1000, fn, id });
      return id;
    },
    (id) => {
      const i = timers.findIndex((t) => t.id === id);
      if (i >= 0) timers.splice(i, 1);
    },
  );
  const doPause = () => {
    paused = true;
    pauseCalls += 1;
  };

  return {
    fader,
    gain: () => read(),
    pauseCalls: () => pauseCalls,
    isPaused: () => paused,
    pause: () => fader.fadeOut(doPause),
    play: () => {
      fader.fadeIn();
      paused = false;
    },
    externalPause: () => {
      paused = true;
      fader.settle();
    },
    advance(ms: number) {
      const end = time + ms / 1000;
      while (true) {
        timers.sort((a, b) => a.at - b.at);
        const due = timers[0];
        if (!due || due.at > end) break;
        time = due.at;
        timers.shift();
        due.fn();
      }
      time = end;
    },
  };
}

describe("audio fade", () => {
  it("fades out to silence and pauses only after the fade", () => {
    const r = rig();

    r.pause();
    expect(r.pauseCalls()).toBe(0);

    r.advance(AUDIO_FADE.outMs / 2);
    expect(r.gain()).toBeGreaterThan(0.05);
    expect(r.gain()).toBeLessThan(0.5);
    expect(r.pauseCalls()).toBe(0);

    r.advance(AUDIO_FADE.outMs);
    expect(r.gain()).toBe(0);
    expect(r.pauseCalls()).toBe(1);
  });

  it("fades in from silence after a full pause", () => {
    const r = rig();

    r.pause();
    r.advance(AUDIO_FADE.outMs + 10);
    r.play();
    expect(r.gain()).toBe(0);

    r.advance(AUDIO_FADE.inMs);
    expect(r.gain()).toBeGreaterThan(0.99);
  });

  it("reverses a fade-out from the current gain with no jump", () => {
    const r = rig();

    r.pause();
    r.advance(150);
    const mid = r.gain();
    expect(mid).toBeGreaterThan(0.1);
    expect(mid).toBeLessThan(0.9);

    r.play();
    expect(r.gain()).toBeCloseTo(mid, 6);

    r.advance(AUDIO_FADE.inMs);
    expect(r.gain()).toBeGreaterThan(0.99);
    // The cancelled fade-out must never pause the element.
    r.advance(1000);
    expect(r.pauseCalls()).toBe(0);
  });

  it("pauses mid fade-in from the current gain", () => {
    const r = rig();

    r.pause();
    r.advance(AUDIO_FADE.outMs + 10);
    r.play();
    r.advance(40);
    const mid = r.gain();
    expect(mid).toBeGreaterThan(0.1);
    expect(mid).toBeLessThan(0.9);

    r.pause();
    expect(r.gain()).toBeCloseTo(mid, 6);
    r.advance(AUDIO_FADE.outMs + 10);
    expect(r.gain()).toBe(0);
    expect(r.isPaused()).toBe(true);
  });

  it("settles on the last request after five rapid toggles", () => {
    const r = rig();

    // playing -> pause, play, pause, play, pause (final: paused)
    for (const step of [r.pause, r.play, r.pause, r.play, r.pause]) {
      step();
      r.advance(60);
    }
    r.advance(AUDIO_FADE.outMs + 50);

    expect(r.isPaused()).toBe(true);
    expect(r.gain()).toBe(0);
    expect(r.pauseCalls()).toBe(1);

    // ...and the other parity ends audible.
    const s = rig();

    for (const step of [s.pause, s.play, s.pause, s.play]) {
      step();
      s.advance(60);
    }
    s.advance(AUDIO_FADE.outMs + 50);

    expect(s.isPaused()).toBe(false);
    expect(s.gain()).toBeGreaterThan(0.99);
    expect(s.pauseCalls()).toBe(0);
  });

  it("an external pause drops the pending fade and the next play is audible", () => {
    const r = rig();

    r.pause();
    r.advance(100);
    r.externalPause();
    // The stale timer must not fire a second pause.
    r.advance(1000);
    expect(r.pauseCalls()).toBe(0);

    r.play();
    expect(r.gain()).toBe(0);
    r.advance(AUDIO_FADE.inMs);
    expect(r.gain()).toBeGreaterThan(0.99);
  });

  it("cuts at once when the context is suspended", () => {
    const r = rig({ running: false });

    r.pause();
    expect(r.pauseCalls()).toBe(1);
    // Gain is reset so the next resume is not silent.
    expect(r.gain()).toBe(1);
  });

  it("cuts at once with no audio graph", () => {
    const r = rig({ graph: false });

    r.pause();
    expect(r.pauseCalls()).toBe(1);
    r.play();
    expect(r.isPaused()).toBe(false);
  });
});
