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
