import type { ThumbVideo } from "./media";

/**
 * Which frame rate a hover thumb plays. The 60 fps clip is the default; the
 * 30 fps one (the same frames, every other one) is the fallback, chosen up
 * front from device and connection signals, or after the fact when the 60 fps
 * clip drops frames in its first moments of playback.
 */

/** The browser signals that ask for the lighter clip. */
export type FpsSignals = {
  saveData?: boolean;
  effectiveType?: string;
  reducedData?: boolean;
  hardwareConcurrency?: number;
};

/** Check the dropped-frame ratio this long after playback starts. */
export const DROP_CHECK_MS = 1500;
export const DROP_RATIO_LIMIT = 0.1;
/** Fewer decoded frames than this is too little to judge (a stalled start). */
export const DROP_MIN_FRAMES = 30;
export const LOW_CORE_COUNT = 4;

/** True when the 30 fps clip should play from the start. */
export function preferLowFps(signals: FpsSignals): boolean {
  if (signals.saveData) return true;
  if (signals.effectiveType === "2g" || signals.effectiveType === "3g") {
    return true;
  }
  if (signals.reducedData) return true;

  return (
    signals.hardwareConcurrency !== undefined &&
    signals.hardwareConcurrency <= LOW_CORE_COUNT
  );
}

/** True when the playback quality says the 60 fps clip is not keeping up. */
export function shouldDowngrade(
  quality: Pick<
    VideoPlaybackQuality,
    "droppedVideoFrames" | "totalVideoFrames"
  >,
): boolean {
  if (quality.totalVideoFrames < DROP_MIN_FRAMES) return false;

  return (
    quality.droppedVideoFrames / quality.totalVideoFrames > DROP_RATIO_LIMIT
  );
}

type NetworkInformation = { saveData?: boolean; effectiveType?: string };

/** Reads the live browser signals; empty off the client. */
export function readFpsSignals(): FpsSignals {
  if (typeof navigator === "undefined") return {};

  const connection = (
    navigator as Navigator & { connection?: NetworkInformation }
  ).connection;

  return {
    saveData: connection?.saveData,
    effectiveType: connection?.effectiveType,
    reducedData:
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-data: reduce)").matches,
    hardwareConcurrency: navigator.hardwareConcurrency,
  };
}

/** Set once a 60 fps clip drops frames; later hovers skip straight to 30. */
let downgraded = false;

export function markDowngraded(): void {
  downgraded = true;
}

export function lowFpsNow(): boolean {
  return downgraded || preferLowFps(readFpsSignals());
}

/** The clip to play: the 30 fps fallback when asked for and one exists. */
export function clipForFps(video: ThumbVideo, low: boolean): ThumbVideo {
  return low && video.fallback ? video.fallback : video;
}

/** Test seam: clears the session memory. */
export function resetDowngrade(): void {
  downgraded = false;
}
