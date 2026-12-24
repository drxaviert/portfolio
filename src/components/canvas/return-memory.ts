/**
 * Where the visitor was on the canvas, kept for this page session (pf-h2p.67).
 *
 * The canvas saves once, when its scene is torn down, which every way of
 * leaving goes through. A later scene that finds a save skips the intro and
 * starts settled at that position. Module memory on purpose: a soft navigation
 * keeps it, a full reload drops it and plays the intro again.
 *
 * A work left open full screen is part of the place: it comes back open.
 */

import { nearestPeriodic, wrapCoordinate } from "./wrap";

export type ReturnPoint = { x: number; y: number };

/** One tile of the laid-out grid: its item and its resting centre, px. */
export type ReturnTile = { key: string; baseX: number; baseY: number };

export type ReturnGrid = {
  /** Viewport and item list: equal layouts restore the raw scroll. */
  layoutKey: string;
  pitchX: number;
  pitchY: number;
  halfX: number;
  halfY: number;
  tiles: readonly ReturnTile[];
};

/**
 * The size a layout was built at, and the box it was measured from. `box` comes
 * from layout sizes, which ignore the drawer's entrance transform, so a return
 * to an unchanged window can reuse the exact size and get the same grid.
 */
export type ReturnSize = { box: string; width: number; height: number };

/** The work that was open full screen when the canvas was left. */
export type ReturnOpen = {
  key: string;
  /**
   * The viewer had stepped or swiped on to a DOM slide. Otherwise the canvas's
   * own focused plane was the media.
   */
  slide: boolean;
  /** Which copy of the tile was open: its resting centre in the saved layout. */
  tile: ReturnPoint;
  /** The opened still's sharper image, so it does not come back soft. */
  image?: HTMLImageElement;
};

export type CanvasReturn = {
  size: ReturnSize;
  layoutKey: string;
  scroll: ReturnPoint;
  /** The scroll in grid cells, for a layout that no longer has the anchor. */
  cells: ReturnPoint;
  /** The tile nearest the view centre and its offset from it, in cells. */
  anchor: { key: string; dx: number; dy: number } | null;
  /** Decoded posters by URL, so the tiles are drawn on the first frame. */
  posters: ReadonlyMap<string, HTMLImageElement>;
  open: ReturnOpen | null;
};

let saved: CanvasReturn | null = null;

const CANVAS_ROUTE = "/work/work-playground";

/**
 * True when `pathname` will show the canvas settled, with no intro: whoever
 * covers it has to bring its own exit, and must not fade the canvas in.
 */
export function canvasReturnsAt(pathname: string): boolean {
  return saved !== null && pathname === CANVAS_ROUTE;
}

export function readCanvasReturn(): CanvasReturn | null {
  return saved;
}

/** Test seam: forgets the visit, as a reload would. */
export function resetCanvasReturn(): void {
  saved = null;
}

/** The signed distance round the wrapped grid, in `[-half, half)`. */
function wrap(value: number, half: number): number {
  return half > 0 ? wrapCoordinate(value, half) : value;
}

export function returnBox(host: HTMLElement): string {
  return `${host.offsetWidth}x${host.offsetHeight}@${window.innerWidth}x${window.innerHeight}`;
}

export function saveCanvasReturn(
  size: ReturnSize,
  grid: ReturnGrid,
  scroll: ReturnPoint,
  posters: ReadonlyMap<string, HTMLImageElement>,
  open: ReturnOpen | null = null,
): void {
  let anchor: CanvasReturn["anchor"] = null;
  let best = Infinity;

  for (const tile of grid.tiles) {
    const x = wrap(tile.baseX + scroll.x, grid.halfX);
    const y = wrap(tile.baseY + scroll.y, grid.halfY);
    const distance = x * x + y * y;

    if (distance >= best) continue;
    best = distance;
    anchor = { key: tile.key, dx: x / grid.pitchX, dy: y / grid.pitchY };
  }

  saved = {
    size,
    layoutKey: grid.layoutKey,
    scroll: { x: scroll.x, y: scroll.y },
    cells: { x: scroll.x / grid.pitchX, y: scroll.y / grid.pitchY },
    anchor,
    posters,
    open,
  };
}

/**
 * The scroll that shows the saved view on `grid`. The same layout gets the
 * exact scroll back. After a resize, rotation or content change the same tile
 * returns to the same place relative to the centre.
 */
export function returnScroll(
  from: CanvasReturn,
  grid: ReturnGrid,
): ReturnPoint {
  if (from.layoutKey === grid.layoutKey) return { ...from.scroll };

  const cells = {
    x: from.cells.x * grid.pitchX,
    y: from.cells.y * grid.pitchY,
  };
  const { anchor } = from;
  if (!anchor) return cells;

  // A tile can fill several cells: take the copy nearest the old place.
  let result = cells;
  let best = Infinity;

  for (const tile of grid.tiles) {
    if (tile.key !== anchor.key) continue;

    const x = nearestPeriodic(
      anchor.dx * grid.pitchX - tile.baseX,
      cells.x,
      grid.halfX * 2,
    );
    const y = nearestPeriodic(
      anchor.dy * grid.pitchY - tile.baseY,
      cells.y,
      grid.halfY * 2,
    );
    const distance = (x - cells.x) ** 2 + (y - cells.y) ** 2;

    if (distance >= best) continue;
    best = distance;
    result = { x, y };
  }

  return result;
}

/**
 * The copy of the opened tile to reopen on `grid` at `scroll`: the same one in
 * an unchanged layout, else the one nearest the view centre. Null when the item
 * is gone.
 */
export function returnOpenTile(
  from: CanvasReturn,
  grid: ReturnGrid,
  scroll: ReturnPoint,
): number | null {
  const { open } = from;
  if (!open) return null;

  const same = from.layoutKey === grid.layoutKey;
  let result: number | null = null;
  let best = Infinity;

  grid.tiles.forEach((tile, i) => {
    if (tile.key !== open.key) return;

    const distance =
      same && tile.baseX === open.tile.x && tile.baseY === open.tile.y
        ? -1
        : wrap(tile.baseX + scroll.x, grid.halfX) ** 2 +
          wrap(tile.baseY + scroll.y, grid.halfY) ** 2;

    if (distance >= best) return;
    best = distance;
    result = i;
  });

  return result;
}
