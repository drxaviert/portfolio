export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/**
 * The current preference, for code that runs outside React (effects, handlers).
 * False on the server and where `matchMedia` is missing. Components that must
 * re-render on a change use `useReducedMotion`.
 */
export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia(REDUCED_MOTION_QUERY).matches
  );
}
