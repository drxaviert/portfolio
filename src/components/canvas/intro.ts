/**
 * The reference playground's intro timeline, read from its bundle, in its own
 * ms. The order of the beats and their overlaps are the choreography; ours keeps
 * them and plays the whole of it in INTRO_MS.
 */
const REFERENCE_MS = 3500;

/**
 * How long our intro takes, ms from the first frame where the posters are ready.
 * The one dial: every beat below is the reference's, scaled to it. 2500, chosen
 * by Dat on 2026-12-26 after 1900 felt too fast (pf-9cv.33; 3500 until
 * pf-3x9.164).
 */
export const INTRO_MS = 2500;

/** A time on the reference's clock, on ours. */
function pace(referenceMs: number): number {
  return Math.round((referenceMs * INTRO_MS) / REFERENCE_MS);
}

export const INTRO = {
  cameraDelayMs: pace(1300),
  cameraDurationMs: pace(2000),
  cameraFromZ: 700,
  cameraToZ: 500,
  gapDelayMs: pace(1500),
  gapDurationMs: pace(2000),
  /** Per-plane opacity starts at a deterministic delay in this range. */
  opacityDelayMinMs: pace(500),
  opacityDelayMaxMs: pace(1250),
  opacityDurationMs: pace(2000),
  /** Each tile starts this from its own opacity delay: colour lands before the fade does. */
  grayDurationMs: pace(900),
  zoomDelayMs: pace(1250),
  zoomDurationMs: pace(2250),
  /** The bundle only says "settle"; 1.3 reads as a gentle push in. */
  zoomFrom: 1.3,
  /** The last tweens to finish are the texture zoom and the grid spread. */
  endMs: INTRO_MS,
  /** Visible videos start as soon as the poster load releases the intro clock. */
  videoStartMs: 0,
  /** Reduced motion: no camera/grid motion, just a short opacity fade. */
  reducedFadeMs: 200,
} as const;

export type Ease = (t: number) => number;

export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function power3Out(t: number): number {
  const x = clamp01(t);

  return 1 - Math.pow(1 - x, 3);
}

export function power3InOut(t: number): number {
  const x = clamp01(t);

  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function power4InOut(t: number): number {
  const x = clamp01(t);

  return x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2;
}

function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

export function introSegment(
  elapsedMs: number,
  delayMs: number,
  durationMs: number,
  ease: Ease,
): number {
  return ease(clamp01((elapsedMs - delayMs) / durationMs));
}

export function introCameraZ(elapsedMs: number): number {
  return lerp(
    INTRO.cameraFromZ,
    INTRO.cameraToZ,
    introSegment(
      elapsedMs,
      INTRO.cameraDelayMs,
      INTRO.cameraDurationMs,
      power4InOut,
    ),
  );
}

export function introGapProgress(elapsedMs: number): number {
  return introSegment(
    elapsedMs,
    INTRO.gapDelayMs,
    INTRO.gapDurationMs,
    power4InOut,
  );
}

export function introPlaneOpacity(elapsedMs: number, delayMs: number): number {
  return introSegment(elapsedMs, delayMs, INTRO.opacityDurationMs, power3Out);
}

/**
 * One tile's grayscale, 1 -> 0, starting at the same delay as its opacity
 * fade. The tile is fully grey when it first becomes visible and blooms into
 * colour on power3.out while its longer opacity fade is still running.
 */
export function introGray(elapsedMs: number, delayMs: number): number {
  return 1 - introSegment(elapsedMs, delayMs, INTRO.grayDurationMs, power3Out);
}

export function introZoom(elapsedMs: number): number {
  return lerp(
    INTRO.zoomFrom,
    1,
    introSegment(
      elapsedMs,
      INTRO.zoomDelayMs,
      INTRO.zoomDurationMs,
      power3InOut,
    ),
  );
}

export function introEnded(elapsedMs: number): boolean {
  return elapsedMs >= INTRO.endMs;
}

export function introVideosReady(elapsedMs: number): boolean {
  return elapsedMs >= INTRO.videoStartMs;
}

/** Reduced motion skips the movement and keeps only a 200ms opacity fade. */
export function reducedOpacity(elapsedMs: number): number {
  return clamp01(elapsedMs / INTRO.reducedFadeMs);
}

export function reducedIntroEnded(elapsedMs: number): boolean {
  return elapsedMs >= INTRO.reducedFadeMs;
}
