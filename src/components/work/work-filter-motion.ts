import {
  FILTER_TIMING,
  blurOf,
  type FilterTiming,
  type RowMotion,
} from "./work-filter";
import { clearPlace, type Place } from "./entrance-stagger";

type Start = Pick<Place, "i" | "x">;

/**
 * The filter's row motion, driven by the Web Animations API so that an
 * interrupt can retarget from exactly what is on screen (pf-3x9.75/.76).
 *
 * An uninterrupted pass: a leaving row holds, then rises 10px, fades and blurs,
 * on --ease-exit-in; an arriving row rises 7px out of the same blur, on
 * --ease-calm; reduced motion is one opacity pass on --ease-decelerate. How long
 * each takes, the steps between rows and the blur are the caller's
 * `FilterTiming`, which work-filter.ts reads from the stylesheet. A running CSS
 * keyframe cannot be retargeted, so the poses and curves live here
 * (work-filter-motion.test.ts pins the curves to their tokens).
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
/** Where an arriving row starts; its blur is the timing's. */
export const ENTER_FROM = { opacity: 0, y: 7 };
/** Where a leaving row ends; its blur is the timing's. */
export const EXIT_TO = { opacity: 0, y: -10 };

export const EASE_OUT = "cubic-bezier(0.4, 0, 1, 1)"; // --ease-exit-in
export const EASE_IN = "cubic-bezier(0.4, 0, 0.2, 1)"; // --ease-calm
export const EASE_REDUCED = "ease-out"; // --ease-decelerate
/** A leaving row holds its opacity and blur until here. */
export const OUT_HOLD = 0.3;
/**
 * The whole range a row can be moved across: from where an arrival starts
 * (7px down) to where a leaver ends (10px up), the full fade, the full blur.
 */
export function fullRange(blurPx: number): Vis {
  return { opacity: 1, y: ENTER_FROM.y - EXIT_TO.y, blur: blurPx };
}

/** Below this share of the range a retarget has nothing left to show. */
const DONE = 0.01;

export function readVis(el: HTMLElement): Vis {
  const cs = getComputedStyle(el);
  const matrix =
    cs.transform && cs.transform !== "none"
      ? new DOMMatrixReadOnly(cs.transform)
      : null;
  const opacity = Number.parseFloat(cs.opacity);

  return {
    opacity: Number.isFinite(opacity) ? opacity : 1,
    y: matrix ? matrix.m42 : 0,
    blur: blurOf(cs.filter || "") ?? 0,
  };
}

const atRest = (v: Vis) =>
  v.opacity > 0.99 && Math.abs(v.y) < 0.1 && v.blur < 0.1;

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
  timing: FilterTiming = FILTER_TIMING,
  x = 0,
): Plan | null {
  const { blurPx } = timing;
  const to = target === "rest" ? REST : { ...EXIT_TO, blur: blurPx };
  const left = remaining(from, to, fullRange(blurPx), reduce);
  if (left < DONE) return null;

  const [ms, step] =
    target === "rest"
      ? [timing.inMs, timing.inStepMs]
      : [timing.outMs, timing.outStepMs];
  const full = reduce ? timing.reducedMs : ms;
  const ease = reduce ? EASE_REDUCED : target === "rest" ? EASE_IN : EASE_OUT;
  const delay = moving || reduce ? 0 : (Math.min(i, timing.cap) + x) * step;
  const duration = scaledMs(full, left);

  // A leaving row from rest holds first, then goes.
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
    private timing: () => FilterTiming = () => FILTER_TIMING,
  ) {}

  /**
   * Make every row's motion match its phase. Call before paint. `places` are the
   * starts of the rows arriving in this commit (entrance-stagger.ts).
   */
  sync(
    rows: Readonly<Record<string, RowMotion | undefined>>,
    elements: ReadonlyMap<string, HTMLElement>,
    places?: ReadonlyMap<string, Place>,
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
      const at = places?.get(slug) ?? { i: motion.i, x: 0 };
      this.retarget(slug, el, target, at, fresh, reduce);
    }
  }

  private retarget(
    slug: string,
    el: HTMLElement,
    target: Target,
    at: Start,
    fresh: boolean,
    reduce: boolean,
  ) {
    const old = this.entries.get(slug);
    const timing = this.timing();
    const from = fresh ? { ...ENTER_FROM, blur: timing.blurPx } : readVis(el);
    // Judged by what is painted: the drawer's entrance leaves its attribute on a
    // row long after the row has landed, and such a row is at rest.
    const moving = !fresh && (old !== undefined || !atRest(from));
    if (reduce && fresh) from.opacity = 0;
    old?.stop();
    // The drawer's entrance is a CSS animation on the same row; its rule would
    // keep painting under ours and show when ours is dropped.
    clearPlace(el);

    const next = plan(from, target, at.i, moving, reduce, timing, at.x);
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

  /** Put every moving row at its target now, for a change nobody can see. */
  land() {
    const landing = [...this.entries];
    this.entries.clear();
    for (const [slug, { target, stop }] of landing) {
      stop();
      this.settle(slug, target);
    }
  }

  dispose() {
    for (const entry of this.entries.values()) entry.stop();
    this.entries.clear();
  }
}
