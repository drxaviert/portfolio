import type { GlideSpring } from "@/components/home/glide-spring";

/**
 * Every number of the link swell (pf-3x9.192), in one place. Lengths are in em
 * of the paragraph, so they hold at any text size and page zoom.
 */
export type LinkSwellConfig = {
  /** Scale of the letter right under the cursor. */
  peak: number;
  /** How far along the line the swell reaches from the cursor (em). */
  radius: number;
  /** How far above or below the line's text the swell still answers (em). */
  reach: number;
  /** wght added at the peak, on top of the link's own weight. */
  weight: number;
  /** The push on neighbouring words drops to about a third over this (em). */
  push: number;
  /** A space next to a pushed word never closes below this share of itself. */
  minGap: number;
  /** How far a line may grow past its paragraph's edges (em). */
  spill: number;
  /** The swell coming up and going down. */
  spring: GlideSpring;
  /** The swell's centre following the cursor. */
  follow: GlideSpring;
};

export const LINK_SWELL: LinkSwellConfig = {
  peak: 1.35,
  radius: 3,
  reach: 0.5,
  weight: 100,
  push: 8,
  minGap: 0.7,
  spill: 0.5,
  // Settles in about 250ms, with no overshoot to shake the words around it.
  spring: { stiffness: 480, dampingRatio: 1 },
  // Tight: enough to round off a jump, not enough to trail the hand.
  follow: { stiffness: 1600, dampingRatio: 1 },
};

/**
 * Weights are drawn in steps this wide. Each distinct weight is its own glyph
 * raster, so a continuous value would never hit the browser's glyph cache.
 */
export const WEIGHT_STEP = 10;

/** Where the effect runs at all; elsewhere links only change colour. */
export const LINK_SWELL_QUERY =
  "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)";
