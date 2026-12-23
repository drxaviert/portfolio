/*
 * What the horizon's two renderers, its preset and its tuner share. This module
 * imports nothing from them, so none of them has to import each other for it.
 */
import type { HorizonIntensityPeak } from "./horizon-intensity";

/** Blob 2's loop is deliberately a different length, so the pair never syncs. */
export const SECOND_BLOB_PERIOD_RATIO = 0.82;
/** Start blob 2 partway round, not at zero, for the same reason. */
export const SECOND_BLOB_DELAY_RATIO = 0.37;

/** Prototype tuning. All values are plain numbers so sliders can drive them. */
export type HorizonMotionTuning = {
  /** Seconds for blob 1's drift loop; blob 2 runs ~18% faster. */
  driftPeriod?: number;
  /** Horizontal drift travel, percent of the viewport. */
  driftTravelX?: number;
  /** Vertical drift travel, percent of the viewport. */
  driftTravelY?: number;
  /** Seconds for one breathe cycle. */
  breathePeriod?: number;
  /** Scale at the top of the breath, in percent (2 = 1.02). */
  breatheScale?: number;
  /** Opacity drop at the bottom of the breath, in percent (13 = 0.87). */
  breatheDepth?: number;
  /**
   * Breathe-locked strength swing, as a fraction of the blob alpha (0.3 = up to
   * +30%). 0 leaves the glow steady, which is what / ships until a value is
   * picked.
   */
  intensityAmp?: number;
  /** Multiplier on intensityAmp while the Night phase is active (0.6 = softer). */
  nightIntensityScale?: number;
  /** Which end of the breath the intensity envelope peaks on. */
  intensityPeak?: HorizonIntensityPeak;
  /**
   * Glow strength at rest, as a multiple of the phase's own blob alpha. This is
   * the knob the user tunes: 1 is the Figma alpha, 4 the tuned "boost".
   */
  baseIntensity?: number;
  /** Rest strength in the Night phase; blends over the existing phase fade. */
  nightBaseIntensity?: number;
};

/**
 * The "listening" swell: the horizon grows, brightens and softens while the
 * ambient track plays.
 *
 * The shader animates every value on its own clock. The CSS fallback paints the
 * listening state as a second, pre-styled blob layer and only crossfades its
 * opacity, so nothing here ever becomes a per-frame CSS transition.
 */
export type HorizonListeningTuning = {
  /** Multiplier on the resting glow strength (1.35 = +35%). */
  intensityBoost: number;
  /** Breathe period while listening, in seconds. */
  breathePeriod: number;
  /** Breathe intensity swing while listening. */
  intensityAmp: number;
  /** Blob scale at full listen (1.25 = 25% wider). */
  blobScale: number;
  /** Upward lift at full listen, percent of the viewport height. */
  blobLift: number;
  /** Extra blur baked into the listening coverage texture (1.3 = 30% softer). */
  blurScale: number;
  /**
   * Peak viewport edge-blur radius at full listen, px at the 1440 base (the
   * CSS applies --edge-blur-fit). The master Immersion slider does not scale
   * this: it stays an absolute readability budget.
   */
  edgeBlurMax: number;
  /** Edge-blur band height at full listen, px before the content-margin clamp. */
  edgeBlurHeight: number;
  /** Seconds to swell in when playback starts. */
  inDuration: number;
  /** Seconds to settle back when playback pauses. */
  outDuration: number;
  /** Crossfade length under prefers-reduced-motion, in seconds. */
  reducedDuration: number;
};

/** How the static grain layer composites over the glow. */
export type HorizonDitherBlend = "normal" | "overlay" | "soft-light";

/**
 * Static grain that breaks up 8-bit banding in the dark, low-alpha glow.
 * Off by default so / keeps the untouched gradient.
 */
export type HorizonDither = {
  enabled?: boolean;
  /** Overlay opacity in percent (0-8). */
  strength?: number;
  blend?: HorizonDitherBlend;
};

/** Backdrop gradient interpolation; "oklab" adds eased intermediate stops. */
export type HorizonGradientMode = "srgb" | "oklab";
