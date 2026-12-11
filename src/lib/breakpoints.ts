/**
 * The site's breakpoints, written once for TypeScript. The same three values
 * sit in src/app/globals.css as `--breakpoint-md` / `-lg` / `-xl` (Tailwind's
 * `md:`, `lg:` and `xl:` utilities read those). CSS cannot read a custom
 * property inside `@media`, so plain-CSS rules repeat the px values; keep them
 * in step with this file (see docs/design-system/spacing-layout.md,
 * "Breakpoints"). The home frames' starts come from here too
 * (src/lib/home-frames.ts).
 *
 * md = 768: the mobile gate ends and the desktop composition (scaled by
 *   --fit) starts; the tablet home frame starts.
 * lg = 1024: the laptop tier (pf-5lp.35): the laptop home frame, the drawers'
 *   side "Top" rail and its room, three masonry columns (the horizon blur no longer steps: glow-blur.ts).
 * xl = 1280: the desktop (1440) home frame starts.
 *
 * Below md is "mobile": `max-width: 767.98px`, not 767px, so a fractional
 * viewport (browser zoom, 767.5px) lands on one side in CSS and in JS.
 */
export const BP = { md: 768, lg: 1024, xl: 1280 } as const;

/** Media queries built from BP. Use these with matchMedia(); never a literal. */
export const mq = {
  belowMd: `(max-width: ${BP.md - 0.02}px)`,
  md: `(min-width: ${BP.md}px)`,
  belowLg: `(max-width: ${BP.lg - 0.02}px)`,
  lg: `(min-width: ${BP.lg}px)`,
  belowXl: `(max-width: ${BP.xl - 0.02}px)`,
  xl: `(min-width: ${BP.xl}px)`,
} as const;
