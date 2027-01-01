import { useSyncExternalStore } from "react";
import { mq } from "./breakpoints";
import { INDEX_VIEW_KEY } from "./index-view-script";

/**
 * How the index pages (/work, /play) are laid out: a list, or a grid of tiles
 * from 1024. One choice for every index page, remembered in the browser.
 *
 * Two attributes on <html> carry it, so the stylesheet alone draws the right
 * view on the first paint and React never has to guess on the server:
 *
 *   data-index-view    what the visitor chose: the switch's own look
 *   data-index-layout  what the page is laid out as; it follows the choice at
 *                      the bottom of the view change's fade (view-change.ts)
 *
 * The grid's rules sit behind `min-width: 1024px`, so a remembered grid is a
 * list on anything narrower and a live resize needs no script.
 */
export type IndexView = "list" | "grid";

export const INDEX_VIEWS = ["list", "grid"] as const satisfies IndexView[];

const listeners = new Set<() => void>();

const parse = (value: string | undefined): IndexView =>
  value === "grid" ? "grid" : "list";

/** The visitor's choice. <html> holds it, so it lasts with storage blocked. */
export function getIndexView(): IndexView {
  return parse(document.documentElement.dataset.indexView);
}

export function setIndexView(view: IndexView): void {
  if (view === getIndexView()) return;

  document.documentElement.dataset.indexView = view;
  try {
    window.localStorage.setItem(INDEX_VIEW_KEY, view);
  } catch {
    // Not remembered past this page load.
  }
  listeners.forEach((listener) => listener());
}

/** What the page is laid out as right now. */
export function getIndexLayout(): IndexView {
  return parse(document.documentElement.dataset.indexLayout);
}

export function setIndexLayout(view: IndexView): void {
  document.documentElement.dataset.indexLayout = view;
}

export function subscribeIndexView(listener: () => void): () => void {
  listeners.add(listener);

  return () => listeners.delete(listener);
}

/** True where the grid can be drawn at all. */
export function gridFits(): boolean {
  return (
    typeof window.matchMedia === "function" && window.matchMedia(mq.lg).matches
  );
}

/** True while the page is laid out as a grid, which follows the choice. */
export function gridLaidOut(): boolean {
  return getIndexLayout() === "grid" && gridFits();
}

/** The choice; null on the server and while hydrating, which cannot know it. */
export function useIndexView(): IndexView | null {
  return useSyncExternalStore(subscribeIndexView, getIndexView, () => null);
}

function subscribeGrid(listener: () => void) {
  const stop = subscribeIndexView(listener);
  if (typeof window.matchMedia !== "function") return stop;

  const wide = window.matchMedia(mq.lg);
  wide.addEventListener?.("change", listener);

  return () => {
    stop();
    wide.removeEventListener?.("change", listener);
  };
}

/** True while the grid is what the visitor sees: chosen, and wide enough. */
export function useGridShown(): boolean {
  return useSyncExternalStore(
    subscribeGrid,
    () => getIndexView() === "grid" && gridFits(),
    () => false,
  );
}
