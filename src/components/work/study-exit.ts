/**
 * The clock of the one study exit (drawer-shell.css `wd-study-out`).
 *
 * A CSS animation is timed from the frame it is applied in, drawn or not. The
 * page the study uncovers mounts in the same moment (a canvas brings up WebGL,
 * an index its rows), with frames 100ms and more apart, so an exit started at
 * once was spent before anything could be painted: the page simply popped. The
 * leaving study is therefore held whole (`data-wait`) until the destination
 * says it is drawn and frames are flowing again.
 */

/** A frame this soon after the last one counts as flowing. */
const FLOWING_MS = 40;
/** Flowing frames in a row, and how long they cover, before the clock starts. */
const FLOWING_FRAMES = 3;
const FLOWING_SPAN_MS = 48;
/**
 * A slow device never flows: once drawn, it waits no more frames than this.
 * Frames, not time: the mount itself can block for half a second in one.
 */
const SETTLE_CAP_FRAMES = 40;
/** A destination that never says it is drawn stops holding the exit. */
export const EXIT_WAIT_CAP_MS = 4000;

/** Holds `copy` until the exit can be seen. Returns the cancel. */
export function holdStudyExit(
  copy: HTMLElement,
  drawn: () => boolean,
): () => void {
  copy.setAttribute("data-wait", "");

  let frame = 0;
  let last: number | null = null;
  let first: number | null = null;
  let drawnFrames = 0;
  let flowing = 0;
  let span = 0;

  const tick = (now: number) => {
    first ??= now;
    if (drawnFrames > 0 || drawn()) drawnFrames += 1;
    const delta = last === null ? Infinity : now - last;
    const flows = drawnFrames > 1 && delta < FLOWING_MS;
    flowing = flows ? flowing + 1 : 0;
    span = flows ? span + delta : 0;
    last = now;

    if (
      (flowing >= FLOWING_FRAMES && span >= FLOWING_SPAN_MS) ||
      drawnFrames > SETTLE_CAP_FRAMES ||
      now - first >= EXIT_WAIT_CAP_MS
    ) {
      copy.removeAttribute("data-wait");
      return;
    }

    frame = requestAnimationFrame(tick);
  };

  frame = requestAnimationFrame(tick);

  return () => cancelAnimationFrame(frame);
}
