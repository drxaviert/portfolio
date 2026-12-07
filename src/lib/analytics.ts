import { track } from "@vercel/analytics";

/**
 * Custom Vercel Analytics events (Pro plan feature; a no-op for reporting on
 * Hobby). Kept to two properties per event, the Pro limit.
 */
type Surface = "home" | "daily-art";

/** The art card lives on the homepage and inside /play/daily-art. */
function currentSurface(): Surface {
  return window.location.pathname === "/" ? "home" : "daily-art";
}

export function trackArtOpen(): void {
  try {
    track("art_open", { surface: currentSurface() });
  } catch {
    // Analytics must never break an interaction.
  }
}

export function trackArtShred(action: "shred" | "restore"): void {
  try {
    track("art_shred", { surface: currentSurface(), action });
  } catch {
    // Analytics must never break an interaction.
  }
}
