"use client";

import { useSyncExternalStore } from "react";

/**
 * "Home is covered": the one flag for the homepage layer under a drawer.
 *
 * Covered means the drawer (a case study, the index, About) has landed and is
 * at rest over the page, so the homepage cannot be seen, reached or measured.
 * Since pf-3x9.126 it shares its boundary with `data-overlay-open` (both hold only
 * while the drawer rests landed); two flags, one for layout, one for ambient frames:
 * the home must stay laid out while the flight measures and flies from its card.
 *
 * While covered:
 *  - CSS takes the home root out of style and layout (`content-visibility:
 *    hidden`, see home-cover.css). It stays mounted, so the carousel position,
 *    the clips and the entrance state survive.
 *  - Every home resize / scroll / observer handler early-outs through
 *    `guardHome` (or reads `isHomeCovered()`), so a window drag pays nothing for
 *    a layer nobody can see.
 *
 * On uncover (the close starts, before the exit reveals the page) every guarded
 * handler that was skipped runs once, at the current viewport size, and a
 * window `resize` is dispatched once if the viewport changed while covered, so
 * the handlers that only listen to `resize` re-measure too.
 *
 * New home components that listen to resize, scroll, a ResizeObserver or run a
 * rAF loop MUST go through this module. Do not add a private flag.
 */
export const HOME_COVERED_ATTR = "data-home-covered";

/**
 * The homepage layer, by the one attribute HomeLayout puts on its root
 * (`data-home-root`). Every "the page behind the drawer" rule reads it: the
 * covered CSS (home-cover.css) and the overlay's inert background
 * (use-overlay-behaviour.ts). Never select the page by tag or tree position:
 * `<main>` sits inside the shell's wrappers, so `body > main` matched nothing
 * (pf-3x9.127). The drawer and the nav are siblings of this element, never
 * descendants, so inerting it cannot reach them.
 */
export const HOME_ROOT_SELECTOR = "[data-home-root]";

type Listener = () => void;

const holders = new Set<symbol>();
const guarded = new Set<{ run: () => void; pending: boolean }>();
const subscribers = new Set<Listener>();
let sizeWhenCovered: { w: number; h: number } | null = null;

export function isHomeCovered(): boolean {
  return (
    typeof document !== "undefined" &&
    document.documentElement.hasAttribute(HOME_COVERED_ATTR)
  );
}

/** Held by the drawer shell while it rests over the page. Returns the release. */
export function holdHomeCovered(): () => void {
  const token = Symbol("home-covered");
  const root = document.documentElement;

  if (holders.size === 0) {
    sizeWhenCovered = { w: window.innerWidth, h: window.innerHeight };
    root.setAttribute(HOME_COVERED_ATTR, "");
    subscribers.forEach((notify) => notify());
  }
  holders.add(token);

  return () => {
    if (!holders.delete(token) || holders.size > 0) return;

    root.removeAttribute(HOME_COVERED_ATTR);
    subscribers.forEach((notify) => notify());

    // The handlers that were skipped catch up once, now laid out again.
    const resized =
      sizeWhenCovered !== null &&
      (sizeWhenCovered.w !== window.innerWidth ||
        sizeWhenCovered.h !== window.innerHeight);
    sizeWhenCovered = null;

    for (const entry of [...guarded]) {
      if (!entry.pending) continue;
      entry.pending = false;
      entry.run();
    }

    if (resized) window.dispatchEvent(new Event("resize"));
  };
}

/**
 * Wrap a home resize / scroll / observer handler. While covered the call is
 * dropped and remembered; the uncover runs it once with no arguments. Call
 * `dispose` in the effect cleanup.
 */
export function guardHome<Args extends unknown[]>(
  handler: (...args: Args) => void,
): ((...args: Args) => void) & { dispose: () => void } {
  const entry = {
    pending: false,
    run: () => handler(...([] as unknown as Args)),
  };

  guarded.add(entry);

  const wrapped = (...args: Args) => {
    if (isHomeCovered()) {
      entry.pending = true;
      return;
    }
    handler(...args);
  };

  return Object.assign(wrapped, {
    dispose: () => {
      guarded.delete(entry);
    },
  });
}

function subscribe(listener: Listener) {
  subscribers.add(listener);
  return () => {
    subscribers.delete(listener);
  };
}

/** React read of the flag, for effects that start or stop work with it. */
export function useHomeCovered(): boolean {
  return useSyncExternalStore(subscribe, isHomeCovered, () => false);
}
