/**
 * Debug-only time warp for the carousel speed prototype.
 *
 * One scale slows everything together: a virtual clock behind `performance.now`,
 * `Date.now`, `requestAnimationFrame` timestamps and `setTimeout`/`setInterval`,
 * plus `playbackRate` on every Web Animation (WAAPI slots, CSS transitions,
 * the `clock` animations) and, optionally, on `<video>`. The shipped carousel
 * code is untouched: it reads the same clock and timers it always did, they just
 * run slower, so HOLD_MS, HELD_MS, SETTLE_MS and every progress-vs-duration
 * check stay in step with the animations. Installed only by this route.
 */

const MIN_VIDEO_RATE = 0.0625; // Chrome clamps below this
const MAX_VIDEO_RATE = 16;
const FIRST_ID = 1_000_000_000;

type Timer = {
  fn: (...a: unknown[]) => void;
  args: unknown[];
  due: number; // virtual ms
  every: number | null;
  handle: number | null;
};

type WarpState = {
  scale: number;
  scaleVideo: boolean;
};

type Real = {
  perfNow: () => number;
  dateNow: () => number;
  setTimeout: (fn: () => void, ms: number) => number;
  clearTimeout: (id?: number) => void;
  setInterval: (fn: () => void, ms: number) => number;
  clearInterval: (id?: number) => void;
  raf: typeof requestAnimationFrame;
  animate: Element["animate"];
};
// Captured in installTimeWarp (the module is also evaluated during SSR).
let real!: Real;

const state: WarpState = { scale: 1, scaleVideo: true };
let vBase = 0;
let rBase = 0;
let dateAtStart = 0;
let perfAtStart = 0;
let installed = false;
let nextId = FIRST_ID;
const timers = new Map<number, Timer>();
const touchedVideos = new WeakSet<HTMLVideoElement>();

function vnow(): number {
  return vBase + (real.perfNow() - rBase) * state.scale;
}

function arm(id: number, t: Timer) {
  if (t.handle !== null) real.clearTimeout(t.handle);
  t.handle = null;
  if (state.scale <= 0) return; // paused: the virtual clock is frozen
  const wait = Math.max(0, (t.due - vnow()) / state.scale);
  t.handle = real.setTimeout(() => {
    t.handle = null;
    if (!timers.has(id)) return;
    if (t.every !== null) {
      t.due += Math.max(t.every, 1);
      arm(id, t);
    } else {
      timers.delete(id);
    }
    t.fn(...t.args);
  }, wait);
}

function schedule(
  fn: unknown,
  delay: number | undefined,
  args: unknown[],
  every: boolean,
): number {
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
  if (id !== undefined && timers.has(id)) {
    const t = timers.get(id)!;
    if (t.handle !== null) real.clearTimeout(t.handle);
    timers.delete(id);
    return;
  }
  native(id);
}

function applyToAnimation(a: Animation) {
  if (a.playbackRate !== state.scale) {
    try {
      a.playbackRate = state.scale;
    } catch {
      /* a finished or detached animation can refuse */
    }
  }
}

function applyToVideo(v: HTMLVideoElement) {
  if (!state.scaleVideo) {
    if (touchedVideos.has(v)) {
      v.playbackRate = 1;
      touchedVideos.delete(v);
    }
    return;
  }
  const rate =
    state.scale <= 0
      ? 0
      : Math.min(MAX_VIDEO_RATE, Math.max(MIN_VIDEO_RATE, state.scale));
  if (v.playbackRate !== rate) {
    try {
      v.playbackRate = rate;
      v.defaultPlaybackRate = rate;
      touchedVideos.add(v);
    } catch {
      /* some engines refuse 0 */
    }
  }
}

function sweep() {
  for (const a of document.getAnimations()) applyToAnimation(a);
  for (const v of document.querySelectorAll("video")) applyToVideo(v);
}

export function installTimeWarp() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  real = {
    perfNow: performance.now.bind(performance),
    dateNow: Date.now.bind(Date),
    setTimeout: window.setTimeout.bind(window),
    clearTimeout: window.clearTimeout.bind(window),
    setInterval: window.setInterval.bind(window),
    clearInterval: window.clearInterval.bind(window),
    raf: window.requestAnimationFrame.bind(window),
    animate: Element.prototype.animate,
  };
  vBase = rBase = perfAtStart = real.perfNow();
  dateAtStart = real.dateNow();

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

  Element.prototype.animate = function (
    this: Element,
    ...args: Parameters<Element["animate"]>
  ) {
    const a = (real.animate as (...a: unknown[]) => Animation).apply(
      this,
      args,
    );
    applyToAnimation(a);
    return a;
  };

  const loop = () => {
    sweep();
    real.raf(loop);
  };
  real.raf(loop);
}

export function getScale(): number {
  return state.scale;
}

/** 0 pauses. Re-arms every pending timer against the new rate. */
export function setScale(next: number) {
  if (!installed) return;
  const s = Math.max(0, next);
  vBase = vnow();
  rBase = real.perfNow();
  state.scale = s;
  for (const [id, t] of timers) arm(id, t);
  sweep();
}

export function setScaleVideo(on: boolean) {
  state.scaleVideo = on;
  sweep();
}
