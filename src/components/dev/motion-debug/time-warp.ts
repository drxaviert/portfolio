/**
 * Dev-only time warp (docs/motion-debugging.md).
 *
 * `bootTimeWarp` is serialized with `.toString()` into an inline <head> script
 * (root layout, development only) so the virtual clock exists before React
 * hydrates and before any carousel timer or animation is created. It must stay
 * self-contained: no imports, no references outside its own body.
 *
 * It does nothing unless the overlay is on (`?speed` in the URL, or the
 * localStorage flag the hotkey sets). One scale then slows everything together:
 * `performance.now`, `Date.now`, rAF timestamps, `setTimeout`/`setInterval`, the
 * `playbackRate` of every Web Animation (WAAPI slots, CSS transitions) and,
 * optionally, `<video>`. At 1x the clock runs 1:1.
 */
export function bootTimeWarp(): void {
  const ON_KEY = "motion-debug:on";
  const SCALE_KEY = "motion-debug:scale";
  try {
    if (/[?&]speed(=|&|$)/.test(window.location.search)) {
      window.localStorage.setItem(ON_KEY, "1");
    }
    // A frame of the index-entrance compare page asks through its name, so
    // the shared flag (and every other tab) stays off (pf-3x9.161).
    const compareFrame = /^index-entrance=.*:frame$/.test(window.name);
    if (!compareFrame && window.localStorage.getItem(ON_KEY) !== "1") return;
  } catch {
    return;
  }
  const w = window as unknown as Record<string, unknown>;
  if (w.__timeWarp) return;

  type Timer = {
    fn: (...a: unknown[]) => void;
    args: unknown[];
    due: number;
    every: number | null;
    handle: number | null;
  };
  const real = {
    perfNow: performance.now.bind(performance),
    dateNow: Date.now.bind(Date),
    setTimeout: window.setTimeout.bind(window) as unknown as (
      fn: () => void,
      ms: number,
    ) => number,
    clearTimeout: window.clearTimeout.bind(window) as (id?: number) => void,
    clearInterval: window.clearInterval.bind(window) as (id?: number) => void,
    raf: window.requestAnimationFrame.bind(window),
    animate: Element.prototype.animate as (...a: unknown[]) => Animation,
  };
  let scale = 1;
  let scaleVideo = true;
  let vBase = real.perfNow();
  let rBase = vBase;
  const perfAtStart = vBase;
  const dateAtStart = real.dateNow();
  let nextId = 1_000_000_000;
  const timers = new Map<number, Timer>();
  const touched = new WeakSet<HTMLVideoElement>();

  const vnow = () => vBase + (real.perfNow() - rBase) * scale;

  function arm(id: number, t: Timer) {
    if (t.handle !== null) real.clearTimeout(t.handle);
    t.handle = null;
    if (scale <= 0) return;
    t.handle = real.setTimeout(
      () => {
        t.handle = null;
        if (!timers.has(id)) return;
        if (t.every !== null) {
          t.due += Math.max(t.every, 1);
          arm(id, t);
        } else timers.delete(id);
        t.fn(...t.args);
      },
      Math.max(0, (t.due - vnow()) / scale),
    );
  }
  function schedule(
    fn: unknown,
    delay: number | undefined,
    args: unknown[],
    every: boolean,
  ) {
    const ms = Math.max(Number(delay) || 0, 0);
    const id = nextId++;
    const t: Timer = {
      fn: fn as Timer["fn"],
      args,
      due: vnow() + ms,
      every: every ? ms : null,
      handle: null,
    };
    timers.set(id, t);
    arm(id, t);
    return id;
  }
  function cancel(id: number | undefined, native: (id?: number) => void) {
    const t = id === undefined ? undefined : timers.get(id);
    if (t) {
      if (t.handle !== null) real.clearTimeout(t.handle);
      timers.delete(id as number);
    } else native(id);
  }
  function applyAnim(a: Animation) {
    if (a.playbackRate !== scale) {
      try {
        a.playbackRate = scale;
      } catch {
        /* finished or detached */
      }
    }
  }
  function applyVideo(v: HTMLVideoElement) {
    if (!scaleVideo) {
      if (touched.has(v)) {
        v.playbackRate = 1;
        touched.delete(v);
      }
      return;
    }
    const rate = scale <= 0 ? 0 : Math.min(16, Math.max(0.0625, scale));
    if (v.playbackRate !== rate) {
      try {
        v.playbackRate = rate;
        v.defaultPlaybackRate = rate;
        touched.add(v);
      } catch {
        /* some engines refuse 0 */
      }
    }
  }
  function sweep() {
    for (const a of document.getAnimations()) applyAnim(a);
    for (const v of document.querySelectorAll("video")) applyVideo(v);
  }

  performance.now = () => vnow();
  Date.now = () => dateAtStart + (vnow() - perfAtStart);
  window.setTimeout = ((fn: unknown, d?: number, ...a: unknown[]) =>
    schedule(fn, d, a, false)) as unknown as typeof setTimeout;
  window.setInterval = ((fn: unknown, d?: number, ...a: unknown[]) =>
    schedule(fn, d, a, true)) as unknown as typeof setInterval;
  window.clearTimeout = ((id?: number) =>
    cancel(id, real.clearTimeout)) as typeof clearTimeout;
  window.clearInterval = ((id?: number) =>
    cancel(id, real.clearInterval)) as typeof clearInterval;
  window.requestAnimationFrame = (cb) => real.raf(() => cb(vnow()));
  Element.prototype.animate = function (this: Element, ...args: unknown[]) {
    const a = real.animate.apply(this, args);
    applyAnim(a);
    return a;
  } as Element["animate"];

  // Motion starts its WAAPI flights with `animation.startTime = performance.now()`
  // (and reads it back the same way). WAAPI measures startTime on the document
  // timeline, which is real time, so a virtual clock that lags real time would
  // make that flight look seconds old and finish at once. Translate between the
  // two clocks at the accessor so callers keep seeing virtual time. Both ways
  // use the global scale, not the animation's current rate, so a read and a
  // later write-back of the same value cannot drift when the rate changes in
  // between.
  const startDesc = Object.getOwnPropertyDescriptor(
    Animation.prototype,
    "startTime",
  );
  if (startDesc && startDesc.get && startDesc.set) {
    const getStart = startDesc.get;
    const setStart = startDesc.set;
    const timelineNow = () => Number(document.timeline.currentTime);
    Object.defineProperty(Animation.prototype, "startTime", {
      configurable: true,
      enumerable: startDesc.enumerable,
      get(this: Animation) {
        const raw = getStart.call(this) as unknown;
        if (typeof raw !== "number" || scale <= 0) return raw;
        return vnow() - (timelineNow() - raw) * scale;
      },
      set(this: Animation, value: unknown) {
        if (typeof value !== "number" || scale <= 0) {
          setStart.call(this, value);
          return;
        }
        // The animation's rate is the global scale, whatever it reads now: a
        // fresh animation (made with `new Animation`) has not been swept yet,
        // and reading its rate here would map the start with the wrong one.
        applyAnim(this);
        setStart.call(this, timelineNow() - (vnow() - value) / scale);
      },
    });
  }

  const setScale = (next: number) => {
    vBase = vnow();
    rBase = real.perfNow();
    scale = Math.max(0, next);
    for (const [id, t] of timers) arm(id, t);
    sweep();
  };
  w.__timeWarp = {
    setScale,
    getScale: () => scale,
    setScaleVideo: (on: boolean) => {
      scaleVideo = on;
      sweep();
    },
  };

  try {
    const saved = Number(window.localStorage.getItem(SCALE_KEY));
    if (saved >= 0.05 && saved <= 2) setScale(saved);
  } catch {
    /* storage blocked */
  }
  const loop = () => {
    sweep();
    real.raf(loop);
  };
  real.raf(loop);
}

/** The inline script text: run the boot function on load. */
export const TIME_WARP_SCRIPT = `(${bootTimeWarp.toString()})()`;

export type TimeWarpApi = {
  setScale(next: number): void;
  getScale(): number;
  setScaleVideo(on: boolean): void;
};
