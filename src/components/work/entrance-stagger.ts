import { getIndexLayout, gridFits } from "@/lib/index-view";
import { navAtFoot, visibleTop } from "./hover-thumb";

/**
 * The one stagger behind an index page's rows and tiles (docs/design-system/
 * motion-tokens.md, "Row stagger"). The visual row is the step; the items of a
 * row follow each other left to right inside a spread that is the same however
 * many they are:
 *
 *   delay = (row's beats, up to the cap + offset) * step
 *
 * `placeItems` gives each item its numbers, in beats, from where the layout
 * put it. The clock that plays them (the page's entrance, the view change, the
 * filter's arrivals) brings the step and the cap: work-list.css for the first
 * two, work-filter-motion.ts for the third. A list is the one-column case, one
 * beat a row and no offset.
 *
 * A study, under /work or /play, and About have no beats: they enter all at
 * once, with the panel (enter-with-panel.ts).
 */
export type Place = {
  /** The row's start, in beats after the first one. */
  i: number;
  /** The item's own start inside its row, in beats after the row's. */
  x: number;
  /** Beats from one row to the next: the cap rounds up to a whole row of it. */
  per: number;
};

/** A row of several items takes two beats: it has to read as one row. */
export const GRID_ROW_BEATS = 2;
/**
 * From a row's first item to its last. Well under GRID_ROW_BEATS, so a row is
 * always on its way before the next one starts.
 */
export const ROW_SPREAD_BEATS = 2 / 3;

/**
 * Where each item starts, from the tops the layout gave them, in reading order.
 * Neighbours with the same top are one row, so the column count, a filter and a
 * short last row need no case of their own.
 */
export function placeItems(tops: readonly number[]): Place[] {
  const rows: number[] = [];
  tops.forEach((top, n) => {
    if (n > 0 && top === tops[n - 1]) rows[rows.length - 1] += 1;
    else rows.push(1);
  });
  const per = rows.some((count) => count > 1) ? GRID_ROW_BEATS : 1;

  return rows.flatMap((count, row) =>
    Array.from({ length: count }, (_, n) => ({
      i: row * per,
      x: n === 0 ? 0 : (n / (count - 1)) * ROW_SPREAD_BEATS,
      per,
    })),
  );
}

/** `placeItems` for mounted items, as they are laid out right now. */
export function measurePlaces(items: readonly HTMLElement[]): Place[] {
  // A list is one column by definition: no layout is read, so its entrance
  // costs the open nothing. `offsetTop` ignores the panel's scale and a glide.
  const grid = getIndexLayout() === "grid" && gridFits();

  return placeItems(items.map((item, n) => (grid ? item.offsetTop : n)));
}

export const rowItems = (root: HTMLElement) => [
  ...root.querySelectorAll<HTMLElement>(".wd-work-row-item"),
];

/** Take an item out of the entrance: it is at rest, or something else moves it. */
export function clearPlace(item: HTMLElement) {
  item.removeAttribute("data-work-enter");
  item.style.removeProperty("--work-enter-i");
  item.style.removeProperty("--work-enter-x");
  item.style.removeProperty("--work-enter-per");
}

/** What the nav dock clears off the top of the list, in layout px. */
const NAV_CLEAR = 104;

/** The first item not scrolled off above the list. */
function firstInView(
  items: readonly HTMLElement[],
  scroll: HTMLElement,
): number {
  const scrollRect = scroll.getBoundingClientRect();
  const top = visibleTop(scrollRect);
  const flying =
    scroll.closest<HTMLElement>(".wd-expand-layer")?.dataset.phase ===
    "opening";
  // While the drawer opens the panel is scaled (and zoomed), which shrinks the
  // rows' rects but not the nav dock. A row's own rect/layout height ratio is
  // that scale, so its distance from the scroll box divided by it is in layout
  // px, where the dock clears NAV_CLEAR, the same at every width.
  const scale =
    flying && items[0] && items[0].offsetHeight > 0
      ? items[0].getBoundingClientRect().height / items[0].offsetHeight
      : 0;
  const clear = navAtFoot() ? 0 : NAV_CLEAR;
  const found = items.findIndex((item) =>
    scale > 0
      ? (item.getBoundingClientRect().bottom - scrollRect.top) / scale > clear
      : item.getBoundingClientRect().bottom > top,
  );

  return Math.max(0, found);
}

/**
 * Tag the items for the entrance; returns how many. `scroll` is the scroller of
 * a list that is scrolled down: the first row in view is then the first beat
 * and the rows above it are left untagged, in place, so the screen does not
 * wait for a cascade to reach it.
 */
export function tagPlaces(
  items: readonly HTMLElement[],
  scroll: HTMLElement | null = null,
): number {
  const places = measurePlaces(items);
  const base = scroll ? places[firstInView(items, scroll)]?.i : 0;
  let tagged = 0;

  items.forEach((item, n) => {
    const { i, x, per } = places[n];
    if (i < base) return;
    item.setAttribute("data-work-enter", "");
    item.style.setProperty("--work-enter-i", String(i - base));
    item.style.setProperty("--work-enter-x", String(Number(x.toFixed(3))));
    item.style.setProperty("--work-enter-per", String(per));
    tagged += 1;
  });

  return tagged;
}

/** Undo an entrance, the page's and the view change's alike. */
export function clearEntrance(root: HTMLElement) {
  root
    .querySelector<HTMLElement>("[data-view-enter]")
    ?.removeAttribute("data-view-enter");
  rowItems(root).forEach(clearPlace);
}

/** Rows within this many px of the scroller's box count as in view. */
const NEAR_PX = 120;

/**
 * Play the rows again in a layout that was just swapped, on the view change's
 * clock (`[data-view-enter]`, work-list.css). Rows out of sight only fade: the
 * blur is for what can be seen.
 */
export function enterView(view: HTMLElement, scroll: HTMLElement | null) {
  const items = rowItems(view);
  items.forEach(clearPlace);
  // A CSS animation only starts over if its style was once seen without it.
  void view.offsetWidth;
  const box = scroll?.getBoundingClientRect();
  const far = items.filter((item) => {
    if (!box) return false;
    const { top, bottom } = item.getBoundingClientRect();
    return bottom < box.top - NEAR_PX || top > box.bottom + NEAR_PX;
  });
  view.dataset.viewEnter = "";
  tagPlaces(items, scroll && scroll.scrollTop > 0 ? scroll : null);
  for (const item of far) {
    if (item.hasAttribute("data-work-enter")) item.dataset.workEnter = "far";
  }
}
