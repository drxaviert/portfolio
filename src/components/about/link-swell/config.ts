import type { GlideSpring } from "@/components/home/glide-spring";

/**
 * Every number of the link swell (pf-3x9.192), in one place. Lengths are in em
 * of the paragraph, so they hold at any text size and page zoom.
 */
export type LinkSwellConfig = {
  /** Scale of a whole link once it is open; less where the line has no room. */
  size: number;
  /** wght added at full size, on top of the link's own weight. */
  weight: number;
  /** Seconds the wave takes to cross a link whose far end is `REACH` away. */
  spread: number;
  /** Length of the wave's edge (em): how many letters are part-way at once. */
  softness: number;
  /** Each letter following the wave, and the line settling back. */
  spring: GlideSpring;
  /** Where spaces can give, a push drops to about a third over this (em). */
  fade: number;
  /** A space next to a pushed word never closes below this share of itself. */
  minGap: number;
  /** How far a line may grow into the free margin beside its paragraph (em). */
  spill: number;
  /** Kept clear of whatever ends that margin: a picture, the drawer's edge (em). */
  clear: number;
};

export const LINK_SWELL: LinkSwellConfig = {
  size: 1.35,
  weight: 100,
  spread: 0.2,
  softness: 2.5,
  // About 150ms behind the wave, with no overshoot to shake the line.
  spring: { stiffness: 900, dampingRatio: 1 },
  fade: 8,
  minGap: 0.7,
  spill: 1.5,
  clear: 0.5,
};

/** The far end `spread` is timed for (em): a typical link, entered mid-word. */
export const REACH = 6;

/**
 * Weights are drawn in steps this wide. Each distinct weight is its own glyph
 * raster, so a continuous value would never hit the browser's glyph cache.
 */
export const WEIGHT_STEP = 20;

/** Where the effect runs at all; elsewhere links only change colour. */
export const LINK_SWELL_QUERY =
  "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)";
