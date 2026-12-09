/**
 * Dev-only switch for the drawer's motion (pf-3x9.106).
 *
 *   scale    the shipped drawer: the panel FLIPs out of the card and back.
 *   slide    prototype: the panel slides up from below the viewport and
 *            carries the nav with it (slide-flight.ts).
 *   capsule  prototype: the shipped FLIP, but the nav's Work capsule is the
 *            only origin, whatever was clicked (use-morph.ts findOrigin).
 *
 * `?drawer=<name>` on any URL picks one and it sticks for the tab
 * (sessionStorage), because opening a study replaces the query string.
 * Production always gets `scale`. Read imperatively at the start of a flight,
 * never during render, so server and client markup cannot differ.
 */
export const DRAWER_VARIANTS = ["scale", "slide", "capsule"] as const;

export type DrawerVariant = (typeof DRAWER_VARIANTS)[number];

const KEY = "drawer:variant";

const parse = (value: string | null): DrawerVariant | null =>
  DRAWER_VARIANTS.find((variant) => variant === value) ?? null;

export function drawerVariant(): DrawerVariant {
  if (process.env.NODE_ENV === "production") return "scale";
  if (typeof window === "undefined") return "scale";

  const fromUrl = parse(
    new URLSearchParams(window.location.search).get("drawer"),
  );

  try {
    if (fromUrl) window.sessionStorage.setItem(KEY, fromUrl);

    return fromUrl ?? parse(window.sessionStorage.getItem(KEY)) ?? "scale";
  } catch {
    return fromUrl ?? "scale";
  }
}

/** The debug panel's switch. Applies to the next open or close. */
export function setDrawerVariant(variant: DrawerVariant): void {
  try {
    window.sessionStorage.setItem(KEY, variant);
  } catch {
    /* storage blocked: the URL parameter still works */
  }

  // A `?drawer=` left in the address bar would win over the switch.
  const url = new URL(window.location.href);
  if (!url.searchParams.has("drawer")) return;

  url.searchParams.delete("drawer");
  window.history.replaceState(window.history.state, "", url);
}
