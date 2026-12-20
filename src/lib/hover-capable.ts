import { useSyncExternalStore } from "react";

/**
 * The one capability check for anything that reacts to a hovering pointer:
 * hover-to-play, the hover peek, warming clips ahead of a hover. A touch screen
 * has no hover, but Android Chrome still sends emulated mouse events after a
 * tap and leaves `:hover` stuck on the tapped element, so hover logic must never
 * key off a mouse or pointer event alone.
 *
 * Two parts, both required:
 *  - the primary input can hover and is precise (`HOVER_QUERY`), so a phone or
 *    a tablet never qualifies; and
 *  - the event itself came from a hovering pointer (`isHoverPointer`), so a
 *    finger on a hybrid laptop with a mouse attached is not a hover either.
 *
 * CSS counterpart: put every `:hover` rule that changes media (video, poster,
 * stacking) inside `@media (hover: hover) and (pointer: fine)`.
 */
export const HOVER_QUERY = "(hover: hover) and (pointer: fine)";

export function canHover(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia(HOVER_QUERY).matches
  );
}

/** A pointer that can really hover: not touch (the pen hovers, a finger does not). */
export function isHoverPointer(event: { pointerType?: string }): boolean {
  return event.pointerType !== "touch";
}

function subscribe(onChange: () => void) {
  if (typeof window.matchMedia !== "function") return () => {};

  const list = window.matchMedia(HOVER_QUERY);
  list.addEventListener?.("change", onChange);
  return () => list.removeEventListener?.("change", onChange);
}

/** True for a mouse-like pointer that can really hover (not touch). */
export function useHoverCapable(): boolean {
  return useSyncExternalStore(subscribe, canHover, () => false);
}
