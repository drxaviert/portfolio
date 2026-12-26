import { ENTRANCE_WAIT_ATTR } from "./entrance-clock-script";

/** Never put work off longer than this for a paint that is not reported. */
const CEILING_MS = 2000;

/**
 * Runs `work` once the page's first contentful frame is on screen and, on the
 * homepage, the entrance has started; then in the browser's next idle moment.
 * For heavy start-up that has a stand-in, so it cannot hold up the first frame.
 * Returns a cancel function.
 */
export function afterFirstPaint(work: () => void): () => void {
  const root = document.documentElement;
  const painted = () =>
    performance.getEntriesByName("first-contentful-paint").length > 0 &&
    !root.hasAttribute(ENTRANCE_WAIT_ATTR);
  let done = false;
  let frame = 0;
  let idle = 0;
  const from = performance.now();

  const run = () => {
    if (done) return;
    done = true;
    work();
  };
  const look = () => {
    if (!painted() && performance.now() - from < CEILING_MS) {
      frame = requestAnimationFrame(look);
    } else if (typeof requestIdleCallback === "function") {
      idle = requestIdleCallback(run, { timeout: 300 });
    } else run();
  };
  look();

  return () => {
    done = true;
    cancelAnimationFrame(frame);
    if (idle) cancelIdleCallback(idle);
  };
}
