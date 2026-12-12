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
