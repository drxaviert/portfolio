/**
 * The one fade primitive for the self-hosted music element. Every pause and
 * play path (nav orb, now-playing card, drawers, keyboard) reaches the audio
 * through the backend handle, which owns exactly one of these, so no button
 * has fade logic of its own.
 *
 * The gain is ramped on a Web Audio GainNode with `setTargetAtTime`, never
 * `element.volume` (iOS Safari ignores it). The ramp is scheduled on the
 * audio clock, so a hidden tab (throttled timers) still fades correctly; the
 * JS timer only does the bookkeeping `element.pause()` afterwards.
 *
 * Without a usable graph (no Web Audio, suspended context) a fade is
 * impossible and pause/play fall back to cutting at once.
 */

export const AUDIO_FADE = {
  /** Fade-out length before the element is really paused. */
  outMs: 400,
  /** Fade-in length: short, so pressing play never feels laggy. */
  inMs: 220,
  /**
   * `setTargetAtTime` time constant as a fraction of the fade length. 1/5
   * reaches 99.3% (about -43 dB) at the end. The exponential curve is linear
   * in decibels, which is how loudness is perceived: a fast start that
   * settles, an ease-out in both directions, with no linear-to-0 click.
   */
  tauFraction: 0.2,
} as const;

export type GainParamLike = {
  value: number;
  cancelScheduledValues: (time: number) => unknown;
  setValueAtTime: (value: number, time: number) => unknown;
  setTargetAtTime: (target: number, time: number, tau: number) => unknown;
};

export type FadeTarget = {
  param: GainParamLike;
  currentTime: () => number;
  /** False while the context is suspended or closed: no fade is audible. */
  running: () => boolean;
};

export type Fader = {
  /** Call before `element.play()`. Fades in, or reverses a fade-out. */
  fadeIn: () => void;
  /** Fades to silence, then calls `finish` (the real pause). */
  fadeOut: (finish: () => void) => void;
  /** An external pause, an end or a teardown: drop any pending fade. */
  settle: () => void;
};

export function createFader(
  element: HTMLMediaElement,
  getTarget: () => FadeTarget | null,
  setTimer: (fn: () => void, ms: number) => unknown = (fn, ms) =>
    setTimeout(fn, ms),
  clearTimer: (id: unknown) => void = (id) =>
    clearTimeout(id as ReturnType<typeof setTimeout>),
): Fader {
  let timer: unknown = null;

  function clearPending() {
    if (timer === null) return;

    clearTimer(timer);
    timer = null;
  }

  /** Cancels the schedule and pins the gain where it is now: no jump. */
  function hold(target: FadeTarget, pinTo?: number) {
    const now = target.currentTime();
    const current = pinTo ?? target.param.value;

    target.param.cancelScheduledValues(now);
    target.param.setValueAtTime(current, now);

    return now;
  }

  return {
    fadeIn() {
      clearPending();

      const target = getTarget();

      if (!target) return;

      // A fully paused element restarts from silence; one still fading out
      // (never paused) reverses from wherever the gain currently is.
      const now = hold(target, element.paused ? 0 : undefined);

      target.param.setTargetAtTime(
        1,
        now,
        (AUDIO_FADE.inMs / 1000) * AUDIO_FADE.tauFraction,
      );
    },
    fadeOut(finish) {
      clearPending();

      const target = getTarget();

      if (!target || !target.running() || element.paused) {
        if (target) hold(target, 1);

        finish();
        return;
      }

      const now = hold(target);

      target.param.setTargetAtTime(
        0,
        now,
        (AUDIO_FADE.outMs / 1000) * AUDIO_FADE.tauFraction,
      );
      timer = setTimer(() => {
        timer = null;
        // Land exactly on silence before the element stops.
        const end = getTarget();

        if (end) hold(end, 0);

        finish();
      }, AUDIO_FADE.outMs);
    },
    settle() {
      clearPending();
    },
  };
}
