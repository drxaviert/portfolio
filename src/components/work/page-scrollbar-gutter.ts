/**
 * The page's scrollbar width, kept measured so locking the page's scroll never
 * has to ask for it (pf-3x9.115.10).
 *
 * `innerWidth - documentElement.clientWidth` is a layout read. Taken at lock
 * time it runs in the middle of the overlay's open commit, right after React
 * has dirtied the tree, and forces the whole style and layout pass there
 * (~40 ms at 4x CPU on /about). The gutter only changes when the viewport
 * resizes, the zoom or DPR changes, or the page gains or loses its scrollbar,
 * and every one of those changes the <html> box's width. So one
 * ResizeObserver on <html> keeps the number: its callback runs after the frame's
 * layout, where the read is free.
 *
 * Not updated while a lock holds the page (overflow hidden removes the
 * scrollbar, so the reading would be 0); the first frame after the release
 * reads again. If the observer has not reported yet, `pageScrollbarGutter`
 * measures directly, which is the old behaviour.
 */
let gutter: number | null = null;
let held = false;

function measure() {
  return Math.max(0, window.innerWidth - document.documentElement.clientWidth);
}

if (typeof window !== "undefined" && "ResizeObserver" in window) {
  new ResizeObserver(() => {
    if (!held) gutter = measure();
  }).observe(document.documentElement);
}

/** The scrollbar width the page has now, in CSS px (0 for overlay scrollbars). */
export function pageScrollbarGutter(): number {
  return gutter ?? measure();
}

/**
 * Tells the cache a scroll lock holds the page, so the observer leaves the
 * number alone while the scrollbar is gone. Called by the one scroll lock.
 */
export function holdPageScrollbarGutter(isHeld: boolean) {
  held = isHeld;
}
