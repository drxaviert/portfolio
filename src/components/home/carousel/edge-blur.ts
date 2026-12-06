/**
 * The row's edge treatment (no modes left to compare).
 *
 *   edge    an alpha mask on the row's card layer fades both ends while a step
 *           runs, and only the leaving and entering cards blur. Nothing paints
 *           a colour. Resting cards, rings and shadows are untouched.
 */
export type BlurSettings = {
  /** Edge mask fade width, px. */
  edgeWidth: number;
  /** Blur of a leaving or entering card, px. */
  edgeBlur: number;
};

export const DEFAULT_BLUR: BlurSettings = {
  edgeWidth: 28,
  edgeBlur: 2.5,
};

export function blur(px: number): string {
  return px > 0.01 ? `blur(${px.toFixed(2)}px)` : "none";
}

/**
 * The edge mask's strength over a run's time: eases in, holds, eases out, so
 * the mask never switches on or off. Used by steps and by the hover peek.
 */
export const EDGE_KEYFRAMES: {
  offset: number;
  fade: number;
  easing?: string;
}[] = [
  { offset: 0, fade: 0, easing: "ease-in-out" },
  { offset: 0.35, fade: 1, easing: "linear" },
  { offset: 0.65, fade: 1, easing: "ease-in-out" },
  { offset: 1, fade: 0 },
];

/** How much of the run's envelope is in force at `t`: the same ease-in, hold and
 *  ease-out as EDGE_KEYFRAMES, evaluated directly so it can be scaled per frame. */
function envelopeAt(t: number): number {
  const smooth = (u: number) => u * u * (3 - 2 * u);
  const [, b, c, d] = EDGE_KEYFRAMES;
  if (t <= b.offset) return smooth(t / b.offset) * b.fade;
  if (t <= c.offset) return 1;
  if (t >= d.offset) return 0;
  return 1 - smooth((t - c.offset) / (d.offset - c.offset));
}

type Spot = { x: number; w: number };

/**
 * The row's left-edge mask over a run, scaled by what is actually under that
 * edge. The mask used to hold full strength from 35% to 65% of every run, but a
 * card arriving at the left slot (a step back, or the next card growing into
 * the wide slot) has all but arrived by then: its first 28px, the title's first
 * letter included, were melted for half the run. A card only needs the fade
 * while it overhangs the edge, so the strength is the envelope times how far
 * the most-overhanging card is past the edge (as a share of the fade width).
 *
 * `at(p)` gives every card's drawn box at eased progress p; `start` is the
 * strength the row is drawn at when the run is planned (a retarget carries it
 * on and lets it go over the first fifth of the run).
 */
export function leftMaskKeyframes(
  at: (progress: number) => Spot[],
  edgeWidth: number,
  start = 0,
  samples = 24,
): { offset: number; "--car-rm": number }[] {
  return Array.from({ length: samples + 1 }, (_, i) => {
    const t = i / samples;
    const over = at(t).reduce(
      (most, { x, w }) => (x + w > 0 ? Math.max(most, -x / edgeWidth) : most),
      0,
    );
    const live = envelopeAt(t) * Math.min(Math.max(over, 0), 1);
    const carried = start * Math.max(0, 1 - t / 0.2);

    return { offset: t, "--car-rm": Math.max(live, carried) };
  });
}
