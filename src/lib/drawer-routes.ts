/** The routes that open as a drawer over the homepage, one segment each. */
export const DRAWER_SECTIONS = [
  "/work",
  "/play",
  "/about",
  "/design-system",
] as const;

export type DrawerSection = (typeof DRAWER_SECTIONS)[number];

/** True for a drawer section's root or anything beneath it (`/work/<slug>`). */
export function isDrawerPath(pathname: string): boolean {
  return DRAWER_SECTIONS.some(
    (section) => pathname === section || pathname.startsWith(`${section}/`),
  );
}

/** True for a section's own route, the index with no study open. */
export function isSectionRoot(pathname: string): boolean {
  return (DRAWER_SECTIONS as readonly string[]).includes(pathname);
}

/**
 * Navigation options for every route change that opens, switches or leaves a
 * drawer (`<Link {...DRAWER_NAV}>`, `router.push(href, DRAWER_NAV)`).
 *
 * The drawer is a fixed layer over a page that never scrolls, so Next's
 * scroll-to-top has nothing to do. It is not free either: after the commit it
 * runs a synchronous `clientHeight` + `getBoundingClientRect` read, which
 * forces a full style and layout of the freshly inserted view in the middle of
 * the open (about 80ms at 4x CPU), ahead of the frame's own layout. `scroll:
 * false` makes that handler a no-op.
 */
export const DRAWER_NAV = { scroll: false } as const;
