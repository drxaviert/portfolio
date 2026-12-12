"use client";

import { useEffect } from "react";
import type { RefObject } from "react";

/**
 * One observer for the root's `data-overlay-open` flag, shared by every shot.
 *
 * The cover hold used to be a CSS rule keyed on that attribute with a
 * universal subject (`:root[data-overlay-open] main .fu-shot [data-mode] *`).
 * The engine cannot narrow an invalidation set whose subject is `*`, so every
 * toggle of the attribute restyled the whole document, even a page with no
 * shot on it (~50ms at 4x CPU inside the About / case-study open commit). The
 * flag now reaches a shot as the same `data-paused` the offscreen hold uses,
 * set on the shot alone.
 */
const listeners = new Set<() => void>();
let observer: MutationObserver | null = null;

function subscribeCover(listener: () => void) {
  listeners.add(listener);

  if (!observer) {
    observer = new MutationObserver(() => listeners.forEach((fn) => fn()));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-overlay-open"],
    });
  }

  return () => {
    listeners.delete(listener);

    if (listeners.size === 0) {
      observer?.disconnect();
      observer = null;
    }
  };
}

/**
 * Loops are decoration. Hold every animated frame while the shot is offscreen,
 * the tab is hidden, or a reader covers the page the shot sits in (a shot in a
 * reader is never covered), then resume from the same frame. The CSS holds the
 * frames when the shot carries `data-paused`.
 */
export function useScenePause(shotRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = shotRef.current;

    if (!root) return;

    // Only a shot under the covered `main` is held by the cover.
    const underCover = root.closest("main") !== null;
    let onScreen = true;
    let visible = !document.hidden;
    let covered = false;

    const sync = () => {
      root.toggleAttribute("data-paused", !onScreen || !visible || covered);
    };

    const syncCover = () => {
      covered =
        underCover && document.documentElement.hasAttribute("data-overlay-open");
      sync();
    };

    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      sync();
    });

    observer.observe(root);

    const onVisibilityChange = () => {
      visible = !document.hidden;
      sync();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);

    const unsubscribe = underCover ? subscribeCover(syncCover) : undefined;

    syncCover();

    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      unsubscribe?.();
    };
  }, [shotRef]);
}
