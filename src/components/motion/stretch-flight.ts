/**
 * The stretch-and-snap flight: the one motion every sliding highlight uses
 * (the phase picker, the scroll ruler, the nav's active pill).
 *
 * A pill is two edges. The leading edge leaves at once and gets there in 180ms
 * on a cubic ease-out; the trailing edge holds for 120ms, then closes in 220ms
 * on a quint ease-out. The pill elongates over both items and contracts onto
 * the target with no overshoot, and it stays fully opaque the whole way.
 * Both edges start from where the shape is now, so a retarget mid-flight
 * continues instead of restarting.
 */
export const TRAILING_DELAY_MS = 120;
export const LEADING_DURATION_MS = 180;
export const TRAILING_DURATION_MS = 220;

export function leadingEase(t: number): number {
  return 1 - (1 - t) ** 3;
}

export function trailingEase(t: number): number {
  return 1 - (1 - t) ** 5;
}

export type StretchFlight = {
  /** Set on the first painted frame; null until then. */
  start: number | null;
  leadFrom: number;
  leadTo: number;
  trailFrom: number;
  trailTo: number;
  leadingRight: boolean;
};

/** A flight from the current edges to a target box. */
export function createStretchFlight(
  edgeLeft: number,
  edgeRight: number,
  targetLeft: number,
  targetRight: number,
): StretchFlight {
  const center = (edgeLeft + edgeRight) / 2;
  const movingRight = (targetLeft + targetRight) / 2 >= center;

  return {
    start: null,
    leadFrom: movingRight ? edgeRight : edgeLeft,
    leadTo: movingRight ? targetRight : targetLeft,
    trailFrom: movingRight ? edgeLeft : edgeRight,
    trailTo: movingRight ? targetLeft : targetRight,
    leadingRight: movingRight,
  };
}

/**
 * The edges at `now` (ms). The clock starts on the first frame that paints,
 * so a held render (the theme crossfade) does not eat the flight.
 */
export function sampleStretchFlight(
  flight: StretchFlight,
  now: number,
): { left: number; right: number; done: boolean } {
  flight.start ??= now;

  const elapsed = Math.max(0, (now - flight.start) / 1000);
  const leadProgress = Math.min(1, elapsed / (LEADING_DURATION_MS / 1000));
  const trailProgress = Math.min(
    1,
    Math.max(0, elapsed - TRAILING_DELAY_MS / 1000) /
      (TRAILING_DURATION_MS / 1000),
  );
  const lead =
    flight.leadFrom +
    (flight.leadTo - flight.leadFrom) * leadingEase(leadProgress);
  const trail =
    flight.trailFrom +
    (flight.trailTo - flight.trailFrom) * trailingEase(trailProgress);

  return {
    left: flight.leadingRight ? trail : lead,
    right: flight.leadingRight ? lead : trail,
    done: leadProgress >= 1 && trailProgress >= 1,
  };
}
