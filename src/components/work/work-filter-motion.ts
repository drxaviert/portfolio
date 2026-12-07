import {
  FILTER_IN_MS,
  FILTER_IN_STEP_MS,
  FILTER_OUT_MS,
  FILTER_OUT_STEP_MS,
  FILTER_REDUCED_MS,
  type RowMotion,
} from "./work-filter";

/**
 * The filter's row motion, driven by the Web Animations API so that an
 * interrupt can retarget from exactly what is on screen (pf-3x9.75/.76).
 *
 * The look of an uninterrupted pass is main's: leaving is wd-work-filter-out
 * (rise 10px, then fade and blur, 360ms on --ease-exit-in, 24ms stagger),
 * arriving is wd-work-soft (7px rise out of an 8px blur, 700ms on --ease-calm,
 * 40ms stagger), reduced motion is one 150ms opacity pass on --ease-decelerate.
 * Those keyframes cannot be retargeted once running, so the same values live
 * here (work-filter-motion.test.ts pins them to the CSS tokens).
 *
 * Handoff rule, for every pair of states: the row's opacity, translateY and
 * blur are read as they are painted now, the running animation is cancelled in
 * the same task (no frame between), and a new one runs from there to the new
 * target. Its duration is the full duration scaled by the share of the full
 * range still to cover, so a nearly finished fade that reverses is short. A row
 * that is already moving continues at once; the stagger delay is only for rows
 * that start from rest.
 */
export type Vis = { opacity: number; y: number; blur: number };
export type Target = "rest" | "gone";

export const REST: Vis = { opacity: 1, y: 0, blur: 0 };
/** wd-work-soft's `from`. */
export const ENTER_FROM: Vis = { opacity: 0, y: 7, blur: 8 };
/** wd-work-filter-out's `to`. */
export const EXIT_TO: Vis = { opacity: 0, y: -10, blur: 8 };

const OUT_MS = FILTER_OUT_MS;
const OUT_STEP_MS = FILTER_OUT_STEP_MS;
const IN_MS = FILTER_IN_MS;
const IN_STEP_MS = FILTER_IN_STEP_MS;
export const EASE_OUT = "cubic-bezier(0.4, 0, 1, 1)"; // --ease-exit-in
export const EASE_IN = "cubic-bezier(0.4, 0, 0.2, 1)"; // --ease-calm
export const EASE_REDUCED = "ease-out"; // --ease-decelerate
/** wd-work-filter-out holds opacity and blur until here. */
export const OUT_HOLD = 0.3;
/**
 * The whole range a row can be moved across: from where an arrival starts
 * (7px down) to where a leaver ends (10px up), the full fade, the full blur.
 */
export const FULL_RANGE: Vis = { opacity: 1, y: 17, blur: 8 };
/** Below this share of the range a retarget has nothing left to show. */
const DONE = 0.01;

export function readVis(el: HTMLElement): Vis {
  const cs = getComputedStyle(el);
  const matrix =
    cs.transform && cs.transform !== "none"
      ? new DOMMatrixReadOnly(cs.transform)
      : null;
  const blur = /blur\(([\d.]+)px\)/.exec(cs.filter || "");

  const opacity = Number.parseFloat(cs.opacity);

  return {
    opacity: Number.isFinite(opacity) ? opacity : 1,
    y: matrix ? matrix.m42 : 0,
    blur: blur ? Number.parseFloat(blur[1]) : 0,
  };
}

/** Share of a move's full range left between two states, 0..1. */
export function remaining(
  from: Vis,
  to: Vis,
  full: Vis,
  reduce: boolean,
): number {
  const share = (a: number, b: number, range: number) =>
    range === 0 ? 0 : Math.abs(a - b) / Math.abs(range);
  const o = share(from.opacity, to.opacity, full.opacity);
  if (reduce) return Math.min(1, o);
  const y = share(from.y, to.y, full.y);
  const b = share(from.blur, to.blur, full.blur);
  return Math.min(1, Math.max(o, y, b));
}

/** Duration for a retarget: the full duration times what is left to cover. */
export function scaledMs(full: number, left: number): number {
  return Math.round(full * Math.min(1, Math.max(0, left)));
}

const frame = (v: Vis, reduce: boolean): Keyframe =>
  reduce
    ? { opacity: v.opacity }
    : {
        opacity: v.opacity,
        transform: `translateY(${v.y}px)`,
        filter: v.blur > 0.01 ? `blur(${v.blur}px)` : "none",
      };

type Plan = { keyframes: Keyframe[]; duration: number; delay: number };

/** The animation that takes a row from `from` to `target`. */
export function plan(
  from: Vis,
  target: Target,
  i: number,
  moving: boolean,
  reduce: boolean,
): Plan | null {
  const to = target === "rest" ? REST : EXIT_TO;
  const left = remaining(from, to, FULL_RANGE, reduce);
  if (left < DONE) return null;

  const full = reduce ? FILTER_REDUCED_MS : target === "rest" ? IN_MS : OUT_MS;
  const step = target === "rest" ? IN_STEP_MS : OUT_STEP_MS;
  const ease = reduce ? EASE_REDUCED : target === "rest" ? EASE_IN : EASE_OUT;
  const delay = moving || reduce ? 0 : i * step;
  const duration = scaledMs(full, left);

  // A leaving row from rest plays wd-work-filter-out exactly: hold, then go.
  const fromRest =
    target === "gone" && !reduce && left === 1 && from.opacity === 1;
  const keyframes: Keyframe[] = fromRest
    ? [
        { ...frame(from, false), offset: 0, easing: ease },
        { opacity: 1, filter: "none", offset: OUT_HOLD, easing: ease },
        { ...frame(to, false), offset: 1 },
      ]
    : [{ ...frame(from, reduce), easing: ease }, frame(to, reduce)];

  return { keyframes, duration, delay };
}

type Entry = { target: Target; stop: () => void };

/**
 * One animation per row, retargeted in place. `settle` is told when a row has
 * reached its target (rest: the animation is dropped, the row is at its natural
 * style; gone: the animation holds until the row is unmounted).
 */
export class RowMotionEngine {
  private entries = new Map<string, Entry>();
  private known = new WeakSet<HTMLElement>();
  private started = false;

  constructor(
    private settle: (slug: string, target: Target) => void,
    private reduced: () => boolean,
  ) {}

  /** Make every row's motion match its phase. Call before paint. */
  sync(
    rows: Readonly<Record<string, RowMotion | undefined>>,
    elements: ReadonlyMap<string, HTMLElement>,
  ) {
    const reduce = this.reduced();
    const first = !this.started;
    this.started = true;

    for (const [slug, entry] of this.entries) {
      if (!elements.has(slug)) {
        entry.stop();
        this.entries.delete(slug);
      }
    }

    for (const [slug, el] of elements) {
      const fresh = !first && !this.known.has(el);
      this.known.add(el);
      const motion = rows[slug];
      if (!motion) continue;
      const target: Target = motion.kind === "in" ? "rest" : "gone";
      const entry = this.entries.get(slug);
      if (entry?.target === target) continue;
      this.retarget(slug, el, target, motion.i, fresh, reduce);
    }
  }

  private retarget(
    slug: string,
    el: HTMLElement,
    target: Target,
    i: number,
    fresh: boolean,
    reduce: boolean,
  ) {
    const old = this.entries.get(slug);
    const moving =
      !fresh && (old !== undefined || el.hasAttribute("data-work-enter"));
    const from = fresh ? { ...ENTER_FROM } : readVis(el);
    if (reduce && fresh) from.opacity = 0;
    old?.stop();
    // The drawer's entrance is a CSS animation on the same row; its rule would
    // keep painting under ours and show when ours is dropped.
    el.removeAttribute("data-work-enter");
    el.style.removeProperty("--work-enter-i");

    const next = plan(from, target, i, moving, reduce);
    const done = () => {
      this.entries.delete(slug);
      this.settle(slug, target);
    };

    if (!next) {
      this.entries.set(slug, { target, stop: () => {} });
      queueMicrotask(() => {
        if (this.entries.get(slug)?.target === target) done();
      });
      return;
    }

    if (typeof el.animate !== "function") {
      const id = window.setTimeout(done, next.delay + next.duration);
      this.entries.set(slug, { target, stop: () => window.clearTimeout(id) });
      return;
    }

    const anim = el.animate(next.keyframes, {
      duration: next.duration,
      delay: next.delay,
      fill: "both",
    });
    anim.onfinish = () => {
      if (target === "rest") anim.cancel();
      done();
    };
    this.entries.set(slug, {
      target,
      stop: () => {
        anim.onfinish = null;
        anim.cancel();
      },
    });
  }

  dispose() {
    for (const entry of this.entries.values()) entry.stop();
    this.entries.clear();
  }
}
