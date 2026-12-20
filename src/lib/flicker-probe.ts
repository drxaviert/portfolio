import { useMemo, useSyncExternalStore } from "react";

/**
 * Dev-only isolation switches for bisecting a media flicker on a real device
 * (pf-ay5.24). `?probe=clips-off,instant` on any dev or preview URL; each flag
 * removes one suspect, so a phone either flickers or does not for each URL.
 * Never active in a production build.
 *
 *  - clips-off  no <video> mounts anywhere on the home cards: posters only.
 *  - premount   the side cards' clips mount paused before any step (as the
 *               desktop warm-up does), so a tap mounts nothing.
 *  - instant    the carousel step takes the reduced-motion path (a crossfade):
 *               no transform / clip tween.
 *  - noposter   the poster image and the <video poster> are hidden, so a poster
 *               flash (grey / first frame) and a decoder black frame differ.
 *  - nomask     the row's step-time mask-image and clip-path are dropped (CSS,
 *               feature-cards.css), so no mask is promoted over the video.
 *  - nomask-row only the .car-row element: its step clip-path and fade.
 *  - noclip-frame only .fc-frame's animated rounded clip-path.
 *  - oldmask    the row's previous mask-image step fade instead of the overlay.
 */
export type Probe =
  | "clips-off"
  | "premount"
  | "instant"
  | "noposter"
  | "nomask"
  | "nomask-row"
  | "noclip-frame"
  | "oldmask";

const ALL: readonly Probe[] = [
  "clips-off",
  "premount",
  "instant",
  "noposter",
  "nomask",
  "nomask-row",
  "noclip-frame",
  "oldmask",
];
const NONE: ReadonlySet<Probe> = new Set();

export function parseProbes(search: string): ReadonlySet<Probe> {
  if (process.env.NODE_ENV === "production") return NONE;
  const raw = new URLSearchParams(search).get("probe");
  if (!raw) return NONE;
  return new Set(
    raw.split(",").filter((f): f is Probe => ALL.includes(f as Probe)),
  );
}

function subscribe(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  return () => window.removeEventListener("popstate", onChange);
}

export function useProbes(): ReadonlySet<Probe> {
  const search = useSyncExternalStore(
    subscribe,
    () => window.location.search,
    () => "",
  );
  return useMemo(() => parseProbes(search), [search]);
}
