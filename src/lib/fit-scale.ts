/**
 * Reads back the --fit scale a fit-scaled surface is painted at (the fit-scale
 * rule in globals.css: the drawer layer and the reader's nav dock). Those
 * surfaces use the individual `scale` property, so the scale is the computed
 * `scale` of the element, not its `zoom`. 1 when the element is unscaled
 * (below 768, `scale: none`, no element, or jsdom, which has no layout).
 * docs/design-system/fit-scale.md
 */
export function readFitScale(element: Element | null | undefined): number {
  if (!element) return 1;

  // `scale` computes to "none", "0.89" or "0.89 0.89": the first number is x.
  const scale = parseFloat(window.getComputedStyle(element).scale);

  return Number.isFinite(scale) && scale > 0 ? scale : 1;
}

/**
 * Keeps the page flow as tall as a fit-scaled, content-sized box is painted.
 * `scale` leaves the layout box at its unscaled height, so a box of unknown
 * height under `scale: var(--fit)` leaves (1 - fit) x its height of blank space
 * below it (zoom shrank the flow itself). This writes the difference as a
 * negative margin-bottom, on mount, on every resize of the box and of the
 * window (a --fit change does not resize the box). Returns the cleanup.
 * A box with a known height does not need it: see `.wd-message-column`.
 * docs/design-system/fit-scale.md
 */
export function trimFitFlowHeight(element: HTMLElement): () => void {
  const trim = () => {
    const scale = readFitScale(element);

    element.style.marginBottom =
      scale === 1 ? "" : `${element.offsetHeight * (scale - 1)}px`;
  };

  trim();

  const observer = new ResizeObserver(trim);

  observer.observe(element);
  window.addEventListener("resize", trim);

  return () => {
    observer.disconnect();
    window.removeEventListener("resize", trim);
    element.style.marginBottom = "";
  };
}
