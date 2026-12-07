/**
 * Which close choreography runs: `old` (the shipped sequence) or `new` (the
 * overlapped one, close-choreography.ts). `?close=new` / `?close=old` picks one
 * for the session so Dat can compare them; with no choice made it is `old`.
 *
 * Imported for its side effect by the nav (every route), so the query is read
 * and latched on the page the visitor landed on, before a client navigation
 * drops it. No motion code lives here: it must stay out of the home route's
 * first-load JS.
 */
export type CloseVariant = "old" | "new";

const KEY = "wd-close-variant";

export function closeVariant(): CloseVariant {
  if (typeof window === "undefined") return "old";

  try {
    const asked = new URLSearchParams(window.location.search).get("close");

    if (asked === "new" || asked === "old") {
      window.sessionStorage.setItem(KEY, asked);

      return asked;
    }

    return window.sessionStorage.getItem(KEY) === "new" ? "new" : "old";
  } catch {
    return "old";
  }
}

// Latch the choice as soon as any page loads.
closeVariant();
