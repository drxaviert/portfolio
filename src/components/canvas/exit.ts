import {
  INTRO,
  clamp01,
  introSegment,
  power3InOut,
  power4InOut,
} from "./intro";

/**
 * The canvas exit: the intro played backwards, quicker. The bottom chrome
 * leaves first, then the grid pulls together, the camera eases back to the
 * intro's start distance, the tiles go grey and fade out. Everything lerps
 * from the pose the exit started in, so an exit mid-intro retargets without
 * a jump.
 */
export const EXIT = {
  /** The chrome goes first, on an accelerating curve: it is leaving. */
  chromeDurationMs: 200,
  gapDelayMs: 100,
  gapDurationMs: 500,
  cameraDelayMs: 100,
  cameraDurationMs: 550,
  cameraToZ: INTRO.cameraFromZ,
  grayDelayMs: 150,
  grayDurationMs: 350,
  opacityDelayMs: 300,
  opacityDurationMs: 350,
  /** Last tween to finish: camera and opacity, 650ms. */
  endMs: 650,
  /** Reduced motion: no movement, one opacity pass for grid and chrome. */
  reducedFadeMs: 180,
  /** The route leaves even if frames stop (hidden tab, lost context). */
  capMs: 1000,
} as const;

/** The pose the exit starts from: whatever the intro or the idle grid drew. */
export type ExitStart = {
  cameraZ: number;
  /** Grid spread, 0 = intro-packed, 1 = final gap. */
  gap: number;
};

export type ExitPose = {
  cameraZ: number;
  gap: number;
};

function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

export function exitEndMs(reduced: boolean): number {
  return reduced ? EXIT.reducedFadeMs : EXIT.endMs;
}

export function exitEnded(elapsedMs: number, reduced: boolean): boolean {
  return elapsedMs >= exitEndMs(reduced);
}

/** Camera and grid spread at `elapsedMs`. Reduced motion holds both still. */
export function exitPose(
  elapsedMs: number,
  start: ExitStart,
  reduced: boolean,
): ExitPose {
  if (reduced) return { cameraZ: start.cameraZ, gap: start.gap };

  return {
    cameraZ: lerp(
      start.cameraZ,
      EXIT.cameraToZ,
      introSegment(
        elapsedMs,
        EXIT.cameraDelayMs,
        EXIT.cameraDurationMs,
        power4InOut,
      ),
    ),
    gap: lerp(
      start.gap,
      0,
      introSegment(elapsedMs, EXIT.gapDelayMs, EXIT.gapDurationMs, power4InOut),
    ),
  };
}

/** One tile's grayscale, from its own start value to fully grey. */
export function exitGray(
  elapsedMs: number,
  fromGray: number,
  reduced: boolean,
): number {
  if (reduced) return fromGray;

  return lerp(
    fromGray,
    1,
    introSegment(elapsedMs, EXIT.grayDelayMs, EXIT.grayDurationMs, power3InOut),
  );
}

/** One tile's opacity, from its own start value to 0. */
export function exitOpacity(
  elapsedMs: number,
  fromOpacity: number,
  reduced: boolean,
): number {
  const t = reduced
    ? clamp01(elapsedMs / EXIT.reducedFadeMs)
    : introSegment(
        elapsedMs,
        EXIT.opacityDelayMs,
        EXIT.opacityDurationMs,
        power3InOut,
      );

  return lerp(fromOpacity, 0, t);
}

export type EscapeDecision =
  /** Play the exit, then run the drawer's own Esc. */
  | "exit"
  /** An exit is already running: swallow the press so it does not stack. */
  | "swallow"
  /** Someone else owns this Esc (the viewer, or the tile selection). */
  | "pass";

/**
 * Esc on the canvas. Only the idle grid exits: with the viewer open (or
 * closing) Esc closes the viewer, and with a keyboard-selected tile it only
 * clears the selection.
 */
export function escapeDecision(state: {
  viewerOpen: boolean;
  tileSelected: boolean;
  leaving: boolean;
}): EscapeDecision {
  if (state.leaving) return "swallow";
  if (state.viewerOpen || state.tileSelected) return "pass";

  return "exit";
}
