/**
 * The site's breakpoints, written once for TypeScript. The same two values sit
 * in src/app/globals.css as `--breakpoint-md` / `--breakpoint-xl` (Tailwind's
 * `md:` and `xl:` utilities read those). CSS cannot read a custom property
 * inside `@media`, so plain-CSS rules repeat the px values; keep them in step
 * with this file (see docs/design-system/spacing-layout.md, "Breakpoints").
 *
 * md = 768: the mobile gate ends and the desktop composition (scaled by
 *   --fit) starts.
 * xl = 1280: the tablet frame (768-1279) ends and the xl frame starts.
 *
 * Below md is "mobile": `max-width: 767.98px`, not 767px, so a fractional
 * viewport (browser zoom, 767.5px) lands on one side in CSS and in JS.
 */
export const BP = { md: 768, xl: 1280 } as const;

/** Media queries built from BP. Use these with matchMedia(); never a literal. */
export const mq = {
  belowMd: `(max-width: ${BP.md - 0.02}px)`,
  md: `(min-width: ${BP.md}px)`,
  belowXl: `(max-width: ${BP.xl - 0.02}px)`,
  xl: `(min-width: ${BP.xl}px)`,
} as const;
