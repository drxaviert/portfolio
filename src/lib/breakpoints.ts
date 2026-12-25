/**
 * The site's breakpoints, written once for TypeScript. The same three values
 * sit in src/app/globals.css as `--breakpoint-md` / `-lg` / `-xl` (Tailwind's
 * `md:`, `lg:` and `xl:` utilities read those). CSS cannot read a custom
 * property inside `@media`, so plain-CSS rules repeat the px values; keep them
 * in step with this file (see docs/design-system/spacing-layout.md,
 * "Breakpoints"). The home frames' starts come from here too
 * (src/lib/home-frames.ts).
 *
 * md = 768: the phone layout ends and the desktop composition (scaled by
 *   --fit) starts; the tablet home frame starts.
 * lg = 1024: the laptop tier (pf-5lp.35): the laptop home frame, the drawers'
 *   side "Top" rail and its room, three masonry columns (the horizon blur no longer steps: glow-blur.ts).
 * xl = 1280: the desktop (1440) home frame starts.
 *
 * Below md is "mobile": `max-width: 767.98px`, not 767px, so a fractional
 * viewport (browser zoom, 767.5px) lands on one side in CSS and in JS.
 *
 * phoneNav = where the nav is the bottom dock on every page (pf-h2p.36): below
 *   md, or a phone on its side (wider than tall, at most 500 tall). topNav is
 *   its exact complement: the drawer's nav is the panel's top row. CSS repeats
 *   both conditions verbatim (globals.css, nav-dock.css).
 *
 * shortStack = the viewport is shorter than the phone stack at its floor plus
 *   the rest of the page (MOBILE_STACK minH + reserve, home-frames.ts), so the
 *   phone page scrolls. A height, not a tier: it only decides who gets a
 *   vertical drag. home-carousel.css repeats it; breakpoints.test.ts holds the
 *   three together.
 */
export const BP = { md: 768, lg: 1024, xl: 1280 } as const;

/** Below this height the phone home scrolls (see shortStack above). */
export const SHORT_STACK_H = 468;

const BELOW_MD = `(max-width: ${BP.md - 0.02}px)`;
/** A phone on its side: too short for a composition, so the page scrolls. */
const PHONE_LANDSCAPE = "(orientation: landscape) and (max-height: 500px)";

/** Media queries built from BP. Use these with matchMedia(); never a literal. */
export const mq = {
  belowMd: BELOW_MD,
  md: `(min-width: ${BP.md}px)`,
  belowLg: `(max-width: ${BP.lg - 0.02}px)`,
  lg: `(min-width: ${BP.lg}px)`,
  belowXl: `(max-width: ${BP.xl - 0.02}px)`,
  xl: `(min-width: ${BP.xl}px)`,
  phoneLandscape: PHONE_LANDSCAPE,
  shortStack: `(max-height: ${SHORT_STACK_H - 0.02}px)`,
  phoneNav: `${BELOW_MD}, ${PHONE_LANDSCAPE}`,
  topNav: `(min-width: ${BP.md}px) and (orientation: portrait), (min-width: ${BP.md}px) and (min-height: 500.02px)`,
} as const;
