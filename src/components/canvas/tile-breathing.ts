import type { RefObject } from "react";
import {
  BREATH,
  breathEnvelope,
  breathPhase,
  easeBreathLevel,
} from "./breathing";
import type { BreathSettings } from "./breathing";
import type { HoverSettings } from "./hover";
import type { Plane } from "./media-types";
import type { TransitionPhase } from "./transition";

export type TileBreathingEnv = {
  planes: () => Plane[];
  breathRef: RefObject<BreathSettings>;
  hoverRef: RefObject<HoverSettings>;
  pausedRef: RefObject<boolean>;
  introEnded: () => boolean;
  phase: () => TransitionPhase;
  reduced: () => boolean;
};

/** The per-frame breathing of the tile grid and its idle clock (pf-h2p.59). */
export function createTileBreathing(env: TileBreathingEnv) {
  /** Breathing stays at rest until the canvas has been settled for a beat. */
  let breathIdleSince = 0;
  let breathActive = false;
  let breathLevel = 0;
  let breathAmplitude = 0;
  let breathIdleMs = 0;
  let breathSample = 1;

  function resetBreathScales(): void {
    for (const plane of env.planes()) {
      plane.mesh.scale.set(plane.tileWidth, plane.tileHeight, 1);
    }
  }

  /**
   * The whole tile breathes around its centre while the canvas is settled.
   * The grid col/row keys the phase, so a wrap across the seam cannot jump.
   * The level is the only thing that fades; the phase keeps running, and a
   * move takes the level to 0 over a short fade instead of freezing it.
   */
  function updateBreathing(
    now: number,
    moving: boolean,
    dtMs: number,
  ): boolean {
    const idle =
      env.introEnded() && env.phase() === "idle" && !env.pausedRef.current;

    if (!idle) {
      breathLevel = 0;
      breathIdleSince = now;
      breathActive = false;
      breathAmplitude = 0;
      breathIdleMs = 0;
      return false;
    }

    if (!breathIdleSince) breathIdleSince = now;

    const settings = env.breathRef.current;
    const config = {
      ...BREATH,
      amplitude: settings.amplitude,
      periodMs: settings.periodMs,
    };

    if (env.reduced()) {
      breathLevel = 0;
      breathIdleSince = now;
      breathActive = false;
      breathAmplitude = 0;
      breathIdleMs = 0;
      resetBreathScales();
      return false;
    }

    const idleMs = now - breathIdleSince;
    const envelope = breathEnvelope(idleMs, {
      moving,
      enabled: true,
      reduced: false,
      config,
    });

    breathLevel = easeBreathLevel(breathLevel, envelope, dtMs, config);

    const amplitude = settings.amplitude * breathLevel;
    const hoverScale = Math.max(1, env.hoverRef.current.scale);

    const planes = env.planes();

    for (const plane of planes) {
      const scale =
        1 +
        amplitude * Math.sin(breathPhase(now, plane.col, plane.row, config));
      const hover = 1 + (hoverScale - 1) * plane.hoverLevel;

      plane.mesh.scale.set(
        plane.tileWidth * scale * hover,
        plane.tileHeight * scale * hover,
        1,
      );
    }

    breathActive = !moving;
    breathAmplitude = amplitude;
    breathIdleMs = moving ? 0 : idleMs;
    breathSample = planes[0]
      ? 1 +
        amplitude *
          Math.sin(breathPhase(now, planes[0].col, planes[0].row, config))
      : 1;

    if (moving) breathIdleSince = now;

    return !moving;
  }

  return {
    update: updateBreathing,
    /**
     * After a close: the idle clock still points at the frame before the open.
     * The next frame restarts it, from a level of 0.
     */
    restartClock(): void {
      breathIdleSince = 0;
      breathLevel = 0;
      breathActive = false;
      breathAmplitude = 0;
    },
    active: (): boolean => breathActive,
    amplitude: (): number => breathAmplitude,
    idleMs: (): number => breathIdleMs,
    sample: (): number => breathSample,
  };
}
