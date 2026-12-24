/**
 * The entrance preview's JS read (pf-3x9.150). The CSS reads `html[data-entrance]`
 * through dev/entrance-switch; the one lead that lives in JS (the reveal's head
 * start before the panel lands) reads the same attribute here. Only a
 * development build ever sets it, so everywhere else this returns `base`.
 */
export function revealLeadS(base: number, openSeconds: number): number {
  if (process.env.NODE_ENV !== "development") return base;
  if (typeof document === "undefined") return base;

  return document.documentElement.getAttribute("data-entrance") === "with-panel"
    ? openSeconds
    : base;
}
