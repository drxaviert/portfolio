/**
 * When the canvas's GPU teardown runs (pf-9cv.26 iteration 6).
 *
 * The canvas unmounts in the same React task that commits the next route, so
 * disposing there put `forceContextLoss()` (11-69ms measured on a desktop
 * GPU) and the video unloads on the first frames of the /work list entrance.
 * The visible part of the teardown (removing the canvas, pausing videos) stays
 * synchronous; the GPU release waits until the entrance has played, then for
 * an idle period, so it never lands on an animating frame.
 */
export const TEARDOWN = {
  /** Past the /work list entrance (700ms + its stagger). */
  delayMs: 1200,
  /** Run by then even if the page never goes idle. */
  idleTimeoutMs: 1000,
} as const;

type Scheduler = {
  setTimeout: (run: () => void, ms: number) => unknown;
  requestIdleCallback?: (
    run: () => void,
    options: { timeout: number },
  ) => unknown;
};

/** Run `release` once, after the delay and then an idle period. */
export function deferTeardown(
  release: () => void,
  scheduler: Scheduler = window,
): void {
  scheduler.setTimeout(() => {
    if (scheduler.requestIdleCallback) {
      scheduler.requestIdleCallback(release, {
        timeout: TEARDOWN.idleTimeoutMs,
      });
    } else {
      release();
    }
  }, TEARDOWN.delayMs);
}
