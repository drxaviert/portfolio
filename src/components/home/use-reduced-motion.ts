"use client";

import { useSyncExternalStore } from "react";
import {
  prefersReducedMotion,
  REDUCED_MOTION_QUERY,
} from "@/lib/reduced-motion";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION_QUERY);

  query.addEventListener("change", onChange);

  return () => query.removeEventListener("change", onChange);
}

/**
 * The server cannot know the preference, so it renders the un-reduced page and
 * the client corrects on hydration. This is the same default Motion's
 * `useReducedMotion` uses (`false`, not `null`), so the home route behaves
 * exactly as it did while importing that hook.
 */
function getServerSnapshot() {
  return false;
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribe,
    prefersReducedMotion,
    getServerSnapshot,
  );
}
