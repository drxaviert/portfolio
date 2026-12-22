import { setDestination } from "@/lib/nav-destination";

/**
 * Next calls this as a navigation starts: every link, `router.push`,
 * `router.replace` and Back/Forward, before any of it lands.
 */
export function onRouterTransitionStart(url: string): void {
  setDestination(new URL(url, window.location.href).pathname);
}
