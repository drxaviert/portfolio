import { parseEase, readToken } from "@/lib/motion-tokens";

/**
 * The site's one programmatic scroll: a rAF tween of an element's scrollTop on
 * an asymmetric ease-in-out: a quick start and a long, soft settle. Native
 * `scrollTo({ behavior: "smooth" })` is a fixed, near-linear browser curve the
 * site cannot shape, and it reads as robotic.
 *
 * Two callers: "↑ Top" (reader-rail.tsx) on the defaults below, and the About
 * "Show less" (read-more.tsx), which hands in its panel's own duration and curve
 * so the scroll and the closing panel are one motion.
 */

/**
 * cubic-bezier(0.55, 0, 0.1, 1): short ease-in, then an expo-like tail. The
 * old symmetric quart (0.77, 0, 0.175, 1) carried ~340px/frame to within 20px
 * of the top in 100ms, so the stop read as abrupt; this one starts braking
 * earlier and spends its last quarter-second on the final few dozen px.
 */
export const SCROLL_EASE = [0.55, 0, 0.1, 1] as const;

/**
 * The curve's one source is the `--ease-scroll-settle` token in globals.css;
 * SCROLL_EASE is only the fallback (SSR, tests, a missing token). Keep the two
 * in step.
 */
export const SCROLL_EASE_TOKEN = "--ease-scroll-settle";

/** The tween curve: the CSS token when it resolves, else SCROLL_EASE. */
export function resolveScrollEase(): (x: number) => number {
  return (
    parseTiming(readToken(SCROLL_EASE_TOKEN)) ?? cubicBezier(...SCROLL_EASE)
  );
}

/**
 * The length of a jump, by distance: SCROLL_DURATION_MIN for a nudge, up to
 * SCROLL_DURATION_MAX from SCROLL_FULL_PX on, so a long page is not a blur.
 * They live here, not in the token scale, because the length between them is
 * worked out per jump and no stylesheet plays it.
 * docs/design-system/motion.md, "Shared scroll tween".
 */
export const SCROLL_DURATION_MIN = 600;
export const SCROLL_DURATION_MAX = 900;
export const SCROLL_FULL_PX = 4000;

/** 600ms at 0, 675ms at 1000px, 900ms from 4000px up. */
export function scrollDuration(distance: number) {
  const share = Math.min(1, Math.abs(distance) / SCROLL_FULL_PX);

  return (
    SCROLL_DURATION_MIN + (SCROLL_DURATION_MAX - SCROLL_DURATION_MIN) * share
  );
}

/** A CSS cubic-bezier(x1, y1, x2, y2) as a function of time fraction. */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number) {
  const bez = (a: number, b: number, t: number) =>
    3 * a * (1 - t) * (1 - t) * t + 3 * b * (1 - t) * t * t + t * t * t;
  const slope = (a: number, b: number, t: number) =>
    3 * a * (1 - t) * (1 - t) + 6 * (b - a) * (1 - t) * t + 3 * (1 - b) * t * t;
  return (x: number) => {
    if (x <= 0 || x >= 1) return Math.min(1, Math.max(0, x));
    let t = x;
    for (let i = 0; i < 8; i++) {
      const err = bez(x1, x2, t) - x;
      const d = slope(x1, x2, t);
      if (Math.abs(err) < 1e-6 || Math.abs(d) < 1e-6) break;
      t -= err / d;
    }
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 20 && Math.abs(bez(x1, x2, t) - x) > 1e-6; i++) {
      if (bez(x1, x2, t) < x) lo = t;
      else hi = t;
      t = (lo + hi) / 2;
    }
    return bez(y1, y2, t);
  };
}

/** The curve from a computed timing function (a keyword too), or null. */
export function parseTiming(value: string) {
  const points = parseEase(value);

  return points && cubicBezier(...points);
}

const INPUTS = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
const active = new WeakMap<Element, () => void>();

export type ScrollTween = {
  /** Called once when the tween ends for any reason (done or cancelled). */
  onEnd?: () => void;
  /** Ms; read lazily on the first frame. Default: scrollDuration(distance). */
  duration?: () => number | null;
  /** Read lazily on the first frame. Default: the --ease-scroll-settle token. */
  ease?: () => ((x: number) => number) | null;
  /** After the time is up, keep the tween until this is true (max 400ms more). */
  settle?: () => boolean;
  /**
   * With this, input takes the scroll over instead of ending the tween: it no
   * longer writes scrollTop, and hands each frame's position here to the end.
   */
  onYield?: (top: number) => void;
};

/**
 * Tweens `el.scrollTop` to `to`, or to what it returns on each frame when the
 * target can move (a resize). One tween per element: a new call cancels the
 * running one and starts from the current position. Wheel, touch, key or pointer
 * input cancels it too, leaving the scroll wherever it is (or see `onYield`).
 * Reduced motion jumps at once. Returns a cancel function.
 */
export function tweenScrollTop(
  el: HTMLElement,
  to: number | (() => number),
  options: ScrollTween = {},
) {
  active.get(el)?.();

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const start = el.scrollTop;
  const target = typeof to === "function" ? to : () => to;
  const first = target();
  if (reduce || start === first) {
    el.scrollTop = first;
    options.onEnd?.();
    return () => {};
  }

  let raf = 0;
  let ended = false;
  let yielded = false;
  const finish = () => {
    if (ended) return;
    ended = true;
    cancelAnimationFrame(raf);
    for (const type of INPUTS) window.removeEventListener(type, onInput, true);
    if (active.get(el) === finish) active.delete(el);
    el.style.scrollBehavior = prevBehavior;
    options.onEnd?.();
  };
  const onInput = () => {
    if (options.onYield) yielded = true;
    else finish();
  };
  for (const type of INPUTS)
    window.addEventListener(type, onInput, { capture: true, passive: true });
  active.set(el, finish);
  // A CSS scroll-behavior: smooth would animate every rAF write and lag behind
  // the tween. None exists today; this keeps it that way for the tween's length.
  const prevBehavior = el.style.scrollBehavior;
  el.style.scrollBehavior = "auto";

  let t0 = -1;
  let duration = scrollDuration(first - start);
  let ease = resolveScrollEase();
  const tick = (now: number) => {
    if (t0 < 0) {
      t0 = now;
      duration = options.duration?.() ?? duration;
      ease = options.ease?.() ?? ease;
    }
    const elapsed = now - t0;
    const x = Math.min(1, elapsed / duration);
    const end = target();
    const top = x < 1 ? start + (end - start) * ease(x) : end;
    if (yielded) options.onYield?.(top);
    else el.scrollTop = top;
    if (
      x >= 1 &&
      (!options.settle || options.settle() || elapsed > duration + 400)
    ) {
      finish();
      return;
    }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  return finish;
}
