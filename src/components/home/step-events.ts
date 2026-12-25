/**
 * The home carousel tells the rest of the page while a step runs, so things that
 * follow a pointer (the ring glow) can keep up with a card that moves under a
 * still pointer, in browsers that send no synthetic mouse move after a layout
 * change. Plain window events: nothing in the page needs to import the carousel.
 */
export const CAROUSEL_STEP_START = "wd:carousel-step-start";
export const CAROUSEL_STEP_END = "wd:carousel-step-end";

/** `runMs`: how long the run that starts will take (stepRunMs reads it back). */
export function announceStep(kind: "start" | "end", runMs = 0) {
  window.dispatchEvent(
    kind === "start"
      ? new CustomEvent(CAROUSEL_STEP_START, { detail: { runMs } })
      : new Event(CAROUSEL_STEP_END),
  );
}

/** The length in ms of the run a CAROUSEL_STEP_START announces. */
export function stepRunMs(event: Event): number {
  return (event as CustomEvent<{ runMs: number }>).detail?.runMs ?? 0;
}
