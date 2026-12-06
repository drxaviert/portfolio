/**
 * The site's one programmatic scroll: a rAF tween of an element's scrollTop on
 * an asymmetric ease-in-out: a quick start and a long, soft settle. Native `scrollTo({ behavior: "smooth" })` is a fixed,
 * near-linear browser curve the site cannot shape, and it reads as robotic;
 * this runs the same curve as the About "Show less" collapse.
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
  if (typeof document !== "undefined") {
    const raw = getComputedStyle(document.documentElement)
      .getPropertyValue(SCROLL_EASE_TOKEN)
      .trim();
    const parsed = parseCubicBezier(raw);
    if (parsed) return parsed;
  }
  return cubicBezier(...SCROLL_EASE);
}

/**
 * Duration for a short jump, and the cap, ms. Deliberately not tokens: they sit
 * past --duration-long-4 (1000ms), the top of the duration scale, and are
 * distance-scaled in JS. See docs/design-system/motion.md (pf-5lp.28).
 */
export const SCROLL_DURATION_MIN = 1100;
export const SCROLL_DURATION_MAX = 1500;
/** Extra ms per px travelled, so a long page is not a blur. */
export const SCROLL_DURATION_PER_PX = 0.1;

/**
 * clamp(1100 + 0.1 * distance, 1100, 1500) ms: 1200ms at 1000px, 1500ms from
 * 4000px up.
 */
export function scrollDuration(distance: number) {
  return Math.min(
    SCROLL_DURATION_MAX,
    Math.max(
      SCROLL_DURATION_MIN,
      SCROLL_DURATION_MIN + Math.abs(distance) * SCROLL_DURATION_PER_PX,
    ),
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

/** The curve from a computed `cubic-bezier(...)` string, or null. */
export function parseCubicBezier(value: string) {
  const m = /cubic-bezier\(([^)]+)\)/.exec(value);
  const p = m?.[1].split(",").map(Number);
  return p?.length === 4 && p.every(Number.isFinite)
    ? cubicBezier(p[0], p[1], p[2], p[3])
    : null;
}

const INPUTS = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
const active = new WeakMap<Element, () => void>();

export type ScrollTween = {
  /** Called once when the tween ends for any reason (done or cancelled). */
  onEnd?: () => void;
  /** Ms; read lazily on the first frame. Default: scrollDuration(distance). */
  duration?: () => number;
  /** Read lazily on the first frame. Default: the --ease-scroll-settle token. */
  ease?: () => ((x: number) => number) | null;
  /** After the time is up, keep the tween until this is true (max 400ms more). */
  settle?: () => boolean;
};

/**
 * Tweens `el.scrollTop` to `to`. One tween per element: a new call cancels the
 * running one and starts from the current position. Wheel, touch, key or pointer
 * input cancels it too, leaving the scroll wherever it is. Reduced motion jumps
 * at once. Returns a cancel function.
 */
export function tweenScrollTop(
  el: HTMLElement,
  to: number,
  options: ScrollTween = {},
) {
  active.get(el)?.();

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const start = el.scrollTop;
  if (reduce || start === to) {
    el.scrollTop = to;
    options.onEnd?.();
    return () => {};
  }

  let raf = 0;
  let ended = false;
  const end = () => {
    if (ended) return;
    ended = true;
    cancelAnimationFrame(raf);
    for (const type of INPUTS) window.removeEventListener(type, end, true);
    if (active.get(el) === end) active.delete(el);
    el.style.scrollBehavior = prevBehavior;
    options.onEnd?.();
  };
  for (const type of INPUTS)
    window.addEventListener(type, end, { capture: true, passive: true });
  active.set(el, end);
  // A CSS scroll-behavior: smooth would animate every rAF write and lag behind
  // the tween. None exists today; this keeps it that way for the tween's length.
  const prevBehavior = el.style.scrollBehavior;
  el.style.scrollBehavior = "auto";

  let t0 = -1;
  let duration = scrollDuration(to - start);
  let ease = resolveScrollEase();
  const tick = (now: number) => {
    if (t0 < 0) {
      t0 = now;
      duration = options.duration?.() ?? duration;
      ease = options.ease?.() ?? ease;
    }
    const elapsed = now - t0;
    const x = Math.min(1, elapsed / duration);
    el.scrollTop = start + (to - start) * ease(x);
    if (
      x >= 1 &&
      (!options.settle || options.settle() || elapsed > duration + 400)
    ) {
      el.scrollTop = to;
      end();
      return;
    }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  return end;
}
