import { BP } from "@/lib/breakpoints";

/**
 * The horizon glow's blur as one continuous function of viewport width
 * (pf-5lp.41). `--horizon-blob-blur` is the 1440 value; the glow softens less
 * on narrower windows. It used to step at 768 / 1024 / 1280 (0.45, 0.5333,
 * 0.7111, 1), so a window drag crossing one made the glow jump.
 *
 * The knots keep the old step values in the middle of each tier and reach 1 at
 * the desktop breakpoint, so 1280 and wider is unchanged. Between knots the
 * factor is linear; outside them it is flat.
 *
 * Both renderers read this file: the shader calls `glowBlurFactor(innerWidth)`
 * and the CSS fallback paints `glowBlurFilter()`, the same knots written as a
 * `calc()` of the viewport width, so they cannot disagree.
 */
export const GLOW_BLUR_KNOTS: ReadonlyArray<readonly [number, number]> = [
  // Midpoint of the tier below md (the old 0.45 step).
  [BP.md - (BP.lg - BP.md) / 2, 0.45],
  // Midpoints of the md and lg tiers (the old 0.5333 and 0.7111 steps).
  [(BP.md + BP.lg) / 2, 0.5333],
  [(BP.lg + BP.xl) / 2, 0.7111],
  // The 1440 value from the desktop breakpoint up.
  [BP.xl, 1],
];

/** Blur multiplier (1 = the `--horizon-blob-blur` token) at a viewport width. */
export function glowBlurFactor(width: number): number {
  const first = GLOW_BLUR_KNOTS[0];
  const last = GLOW_BLUR_KNOTS[GLOW_BLUR_KNOTS.length - 1];

  if (width <= first[0]) return first[1];
  if (width >= last[0]) return last[1];

  for (let i = 1; i < GLOW_BLUR_KNOTS.length; i += 1) {
    const [x0, y0] = GLOW_BLUR_KNOTS[i - 1];
    const [x1, y1] = GLOW_BLUR_KNOTS[i];

    if (width <= x1) return y0 + ((y1 - y0) * (width - x0)) / (x1 - x0);
  }

  return last[1];
}

/**
 * The same function as a CSS `calc()` of `100vw` (a unitless px count through
 * `tan(atan2(100vw, 1px))`, the division trick faux-ui.css uses): the first
 * knot's value plus each segment's slope times the width travelled inside it.
 */
export function glowBlurFactorCss(): string {
  const px = "tan(atan2(100vw, 1px))";
  const terms = GLOW_BLUR_KNOTS.slice(1).map(([x1, y1], i) => {
    const [x0, y0] = GLOW_BLUR_KNOTS[i];
    const slope = (y1 - y0) / (x1 - x0);

    return `${slope}*clamp(0, ${px} - ${x0}, ${x1 - x0})`;
  });

  return `calc(${GLOW_BLUR_KNOTS[0][1]} + ${terms.join(" + ")})`;
}

/**
 * The blob's `filter` for the CSS renderers. `scale` is the listening
 * layer's extra softness (`--horizon-blob-blur-scale`, a CSS var).
 */
export const GLOW_BLUR_FILTER = `blur(calc(var(--horizon-blob-blur) * ${glowBlurFactorCss()} * var(--horizon-blob-blur-scale, 1)))`;
