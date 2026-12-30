import { rectZoom } from "@/components/home/layout-zoom";
import { getIndexLayout, gridFits } from "@/lib/index-view";
import { readMs, readPx } from "@/lib/motion-tokens";
import type { PointerSpot } from "@/lib/pointer-spot";
import { rowItems } from "./entrance-stagger";
import {
  carryWidths,
  type FocusRow,
  grownWindow,
  pointedAt,
  rateFor,
  spring,
  startsOf,
  windowsOf,
} from "./focus-row";
import { INDEX_SCROLL_ID } from "./work-index-ids";

type Tile = {
  slug: string;
  link: HTMLElement;
  frame: HTMLElement | null;
  edges: HTMLElement[];
  /** Where its window is at rest, from the row's start. */
  home: number;
  /** The share of the hidden part that is hidden on the left, 0 to 1. */
  focal: number;
  /** The whole picture's box, which is the window's height. */
  picture: { width: number; height: number };
  /** The window's width now, and its speed (px/s). */
  w: number;
  v: number;
  /** How far the card has grown, 0 to 1, and its speed (a second). */
  g: number;
  gv: number;
};
type Row = {
  model: FocusRow;
  tiles: Tile[];
  open: number | null;
  /** The windows are where they are heading. */
  settled: boolean;
};

/** entrance.css `--wd-wall-*` and globals.css, for a list no stylesheet reaches. */
const FALLBACK = { openMs: 300, closeMs: 400, growX: 2.5, growY: 5 };
/**
 * Faster than this the page is going past a pointer that means no tile. Slower,
 * a row takes about two seconds to pass, time enough to open and be seen.
 */
const PAGE_FAST_PX_PER_MS = 0.25;
/** No scroll event for this long: the page has stopped. */
const PAGE_STALE_MS = 80;
/**
 * A row answers this far above and below itself. The layout's own tops are whole
 * pixels and the panel is zoomed, so down a long list they are a pixel or two
 * from what is painted, and a tile's first line of pixels must not be dead.
 */
const ROW_SLACK_PX = 4;
/** The longest step a late frame may take. */
const MAX_STEP_S = 0.05;

/** A used size in layout px, fractions kept; transforms do not change it. */
const sizeOf = (element: Element, pseudo?: string) => {
  const { width, height } = getComputedStyle(element, pseudo);
  return { width: parseFloat(width) || 0, height: parseFloat(height) || 0 };
};

/**
 * The focus wall's motion (motion.md, "Index pages: focus wall"): it decides
 * which tile the pointer or the keyboard means and moves the windows of its row
 * (focus-row.ts). The open tile's card also grows a few px past its box, as a
 * home card does, on the same spring: one movement. Each frame writes the clip
 * and the transforms of the two or three tiles of a moving row; the cells, the
 * row's height and the page are never laid out again. At rest nothing is written and the stylesheet (index-grid.css)
 * draws the wall alone.
 *
 * One rule decides: `wanted()` reads which tile the pointer is on now, and that
 * one opens in the same frame, at any pointer speed. What brought the pointer
 * there does not matter, so a new way of getting there only has to call
 * `look()`. What keeps the wall steady is where things are (`pointedAt()`), not
 * a wait; the one wait left is for a page that is racing past.
 */
export class FocusWall {
  private rows: Row[] = [];
  private list: HTMLElement | null = null;
  private panel: HTMLElement;
  /** The list's own padding at its start: where the first window begins. */
  private inset = 0;
  private active: string | null = null;
  /** The tile the keyboard is on, and which of the two spoke last. */
  private keyed: string | null = null;
  private byKey = false;
  private page = { top: 0, t: -Infinity, speed: 0 };
  /** Where along its row the pointer was, and where it chose the open tile. */
  private x: number | null = null;
  private from: number | null = null;
  /** Asks again once the page has stopped. */
  private timer = 0;
  private raf = 0;
  private last = 0;
  /** How far a card grows, a side: the home cards' own lengths. */
  private out = { x: FALLBACK.growX, y: FALLBACK.growY };
  /** The spring's rates, from the stylesheet's durations. */
  private rate = {
    open: rateFor(FALLBACK.openMs),
    close: rateFor(FALLBACK.closeMs),
  };

  constructor(
    private view: HTMLElement,
    private pointer: Pick<PointerSpot, "over" | "speed">,
    private onActive: (slug: string | null) => void,
    /** Reduced motion: a tile is still chosen, and nothing moves. */
    private still: () => boolean,
  ) {
    this.panel = view.closest<HTMLElement>(`#${INDEX_SCROLL_ID}`) ?? view;
    this.measure();
  }

  /**
   * Read the grid as it is laid out now: at the start, on a resize and when the
   * items change. A row that only changed size stays as it was, resting or
   * open; in one that holds other tiles each window sets off from what it was
   * showing.
   */
  measure() {
    const was = new Map(
      this.rows.flatMap((row) =>
        row.tiles.map((tile) => [tile.slug, { row, tile }] as const),
      ),
    );
    this.list = this.view.querySelector("ul");
    this.rate = {
      open: rateFor(readMs("--wd-wall-open", this.view) ?? FALLBACK.openMs),
      close: rateFor(readMs("--wd-wall-close", this.view) ?? FALLBACK.closeMs),
    };
    this.out = {
      x: readPx("--hover-grow-x") ?? FALLBACK.growX,
      y: readPx("--hover-grow-y") ?? FALLBACK.growY,
    };
    this.rows =
      this.list && getIndexLayout() === "grid" && gridFits()
        ? this.read(this.list)
        : [];
    this.aim();

    for (const row of this.rows) {
      const { tiles, model } = row;
      const before = tiles.map(({ slug }) => was.get(slug));
      const old = before[0]?.row;
      const same =
        old !== undefined &&
        old.tiles.length === tiles.length &&
        before.every((entry) => entry?.row === old);

      if (was.size === 0 || (same && old.settled && old.open === row.open)) {
        this.settle(row);
        continue;
      }

      // The same share of the picture, whatever size the picture is now.
      const widths = carryWidths(
        model.cells,
        tiles.map(({ picture }, n) => {
          const entry = before[n];
          return entry
            ? (entry.tile.w * picture.width) / entry.tile.picture.width
            : null;
        }),
      );
      tiles.forEach((tile, n) => {
        tile.w = widths[n];
        tile.v = same ? (before[n]?.tile.v ?? 0) : 0;
        // As many px at any size, so a card keeps what it had grown.
        tile.g = before[n]?.tile.g ?? 0;
        tile.gv = before[n]?.tile.gv ?? 0;
      });
      row.settled = false;
      this.draw(row);
    }

    if (this.active !== null && !this.rowOf(this.active)) this.commit(null);
    this.run();
    // Other tiles may be under the pointer now.
    this.look();
  }

  /**
   * Something may have changed under the pointer, or the pointer itself moved
   * (`moved`), which takes the wall back from the keyboard.
   */
  look(moved = false) {
    if (moved) this.byKey = false;
    this.consider();
  }

  focus(slug: string | null) {
    this.keyed = slug;
    this.byKey = slug !== null;
    if (slug === null) {
      this.consider();
      return;
    }
    this.commit(slug);
    // Already open for the pointer: its ring needs the window's place.
    const row = this.rowOf(slug);
    if (row?.settled && row.open !== null) this.draw(row);
  }

  /** The page moves under the pointer: the tiles it brings are asked about. */
  scrolled(top: number) {
    const t = performance.now();
    const { top: was, t: before } = this.page;
    const speed = Math.abs(top - was) / Math.max(1, t - before);
    this.page = { top, t, speed };
    this.consider();
  }

  /** Close whatever is open. */
  reset() {
    this.keyed = null;
    this.byKey = false;
    this.commit(null);
  }

  /**
   * Stops where it is: the page is leaving, or the list is about to fade in,
   * and releaseTiles() follows at the swap. A window too narrow for a grid has
   * no swap, so the tiles are handed back here.
   */
  dispose() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.disarm();
    if (!gridFits()) releaseTiles(this.view);
  }

  private read(list: HTMLElement): Row[] {
    const style = getComputedStyle(list);
    const gap = parseFloat(style.columnGap) || 0;
    this.inset = parseFloat(style.paddingInlineStart) || 0;
    const byTop = new Map<number, HTMLElement[]>();
    for (const item of rowItems(this.view)) {
      const row = byTop.get(item.offsetTop);
      if (row) row.push(item);
      else byTop.set(item.offsetTop, [item]);
    }
    const first = [...byTop.keys()][0] ?? 0;

    return [...byTop].map(([top, items]) => {
      const cells = items.map((item) => sizeOf(item).width);
      const parts = items.map(partsOf);
      // An entry without a picture has a plain frame of the same size.
      const pictures = parts.map(({ frame, link }) =>
        frame ? sizeOf(frame) : sizeOf(link, "::before"),
      );
      const homes = startsOf(cells, gap);

      return {
        model: {
          top: top - first - ROW_SLACK_PX,
          bottom:
            top -
            first +
            Math.max(...items.map((item) => item.offsetHeight)) +
            ROW_SLACK_PX,
          cells,
          pictures: pictures.map(({ width }) => width),
          gap,
        },
        tiles: items.map((item, n) => ({
          slug: item.dataset.workSlug ?? "",
          ...parts[n],
          home: homes[n],
          focal: Number(item.style.getPropertyValue("--tile-focal")) || 0,
          picture: pictures[n],
          w: cells[n],
          v: 0,
          g: 0,
          gv: 0,
        })),
        open: null,
        settled: true,
      };
    });
  }

  /** The tile the visitor is on right now. */
  private wanted(): string | null {
    this.x = null;
    if (this.byKey || !this.list) return this.keyed;
    // A tile the pointer opened is held a little past the list (`rowAt()`).
    const on = this.pointer.over(this.view, ".wd-work-row-item");
    const over =
      on ??
      (this.active !== null && this.from !== null
        ? this.pointer.over(this.panel, ".wd-work-row-item")
        : null);
    // The pointer is elsewhere: the focused tile, if there is one, has it back.
    if (!over) return this.keyed;
    if (over instanceof HTMLElement) return over.dataset.workSlug ?? null;

    const box = this.list.getBoundingClientRect();
    // Something lies over the list there: the page's own bar, scrolled onto it.
    const inside =
      over.x >= box.left &&
      over.x < box.right &&
      over.y >= box.top &&
      over.y < box.bottom;
    if (!on && inside) return this.keyed;
    const zoom = rectZoom(this.list, box);
    const x = (over.x - box.left) / zoom - this.inset;
    const y = (over.y - box.top) / zoom;
    const row = this.rowAt(y);
    const found =
      row &&
      pointedAt(
        row.model,
        row.open,
        row.tiles.map(({ w }) => w),
        x,
        this.from,
      );
    if (!row || found == null) return this.keyed;
    this.x = x;

    return row.tiles[found].slug;
  }

  /**
   * The row at this height. Beside every row the one the pointer has open keeps
   * it: all the way to the next row, so crossing over never closes anything, and
   * a gap's width past the first and the last.
   */
  private rowAt(y: number): Row | undefined {
    const on = this.rows.find(
      ({ model }) => y >= model.top && y < model.bottom,
    );
    if (on || this.from === null) return on;

    const row = this.rowOf(this.active);
    if (!row) return undefined;
    const { top, bottom, gap } = row.model;
    const beside = this.rows[this.rows.indexOf(row) + (y < top ? -1 : 1)];
    const reach = !beside
      ? gap
      : y < top
        ? top - beside.model.bottom
        : beside.model.top - bottom;

    return Math.max(top - y, y - bottom) <= reach ? row : undefined;
  }

  private consider() {
    if (this.passing()) {
      this.timer ||= window.setTimeout(() => {
        this.timer = 0;
        this.consider();
      }, PAGE_STALE_MS);
      return;
    }
    this.commit(this.wanted());
  }

  private disarm() {
    window.clearTimeout(this.timer);
    this.timer = 0;
  }

  /** The page is racing past the pointer, not the pointer over the page. */
  private passing() {
    const { t, speed } = this.page;

    return (
      !this.byKey &&
      speed > PAGE_FAST_PX_PER_MS &&
      speed > this.pointer.speed() &&
      performance.now() - t < PAGE_STALE_MS
    );
  }

  private commit(slug: string | null) {
    this.disarm();
    if (slug === this.active) {
      this.from ??= this.x;
      return;
    }
    this.active = slug;
    this.from = this.x;
    this.onActive(slug);
    this.aim();
    this.run();
  }

  private rowOf(slug: string | null) {
    return slug === null
      ? undefined
      : this.rows.find(({ tiles }) => tiles.some((t) => t.slug === slug));
  }

  /** Point every row at the layout the active tile asks for. */
  private aim() {
    for (const row of this.rows) {
      const open = row.tiles.findIndex((tile) => tile.slug === this.active);
      const next = open < 0 || this.still() ? null : open;
      if (next === row.open) continue;
      row.open = next;
      row.settled = false;
    }
  }

  private run() {
    if (this.still()) {
      for (const row of this.rows) if (!row.settled) this.settle(row);
      return;
    }
    if (this.raf || this.rows.every((row) => row.settled)) return;
    this.last = 0;
    this.raf = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    // A late frame moves on by one long step, never by a jump across the wall.
    const dt = this.last
      ? Math.min(MAX_STEP_S, (now - this.last) / 1000)
      : 1 / 60;
    this.last = now;

    for (const row of this.rows) {
      if (row.settled) continue;
      const to = windowsOf(row.model, row.open);
      const rate = row.open === null ? this.rate.close : this.rate.open;
      let near = true;
      row.tiles.forEach((tile, n) => {
        [tile.w, tile.v] = spring(tile.w, tile.v, to[n], dt, rate);
        const full = n === row.open ? 1 : 0;
        [tile.g, tile.gv] = spring(tile.g, tile.gv, full, dt, rate);
        if (
          Math.abs(tile.w - to[n]) > 0.2 ||
          Math.abs(tile.v) > 4 ||
          Math.abs(tile.g - full) > 0.01 ||
          Math.abs(tile.gv) > 0.2
        )
          near = false;
      });
      if (near) this.settle(row);
      else this.draw(row);
    }

    this.raf = this.rows.some((row) => !row.settled)
      ? requestAnimationFrame(this.tick)
      : 0;
  };

  private settle(row: Row) {
    windowsOf(row.model, row.open).forEach((width, n) => {
      row.tiles[n].w = width;
      row.tiles[n].g = n === row.open ? 1 : 0;
      row.tiles[n].v = row.tiles[n].gv = 0;
    });
    row.settled = true;
    if (row.open !== null) {
      this.draw(row);
      return;
    }
    // At rest the stylesheet draws it, at any width.
    row.tiles.forEach(release);
  }

  private draw(row: Row) {
    const starts = startsOf(
      row.tiles.map(({ w }) => w),
      row.model.gap,
    );
    row.tiles.forEach((tile, n) => {
      const { slug, link, frame, edges, home, picture, focal, w, g } = tile;
      const { x, y, scale, start, end } = grownWindow(
        picture,
        w,
        Math.max(0, picture.width - w) * focal,
        { x: this.out.x * g, y: this.out.y * g },
      );
      const right = Math.max(0, picture.width - end);
      const move = `translate(${px(x)}, ${px(y)}) scale(${scale.toFixed(5)})`;
      // The corners keep the radius they have at rest.
      const radius = `calc(var(--radius-lg) / ${scale.toFixed(5)})`;
      const clip = `inset(0 ${px(right)} 0 ${px(start)} round ${radius})`;

      // The caption goes with its window: they are both in the link.
      link.style.transform = shift(starts[n] - home);
      // The ring is a pseudo-element: only a variable reaches it, and only the
      // focused tile pays for one.
      if (slug === this.keyed) {
        link.style.setProperty("--tile-w", px(w));
        link.style.setProperty("--tile-grown", g.toFixed(3));
      }
      if (!frame) {
        // The plain frame of an entry without a picture is one too.
        link.style.setProperty("--tile-move", move);
        link.style.setProperty("--tile-clip", clip);
        return;
      }
      frame.style.transform = move;
      frame.style.clipPath = clip;
      const [first, second] = edges;
      if (!first || !second) return;
      // The halves meet on a whole pixel, so the line shows no seam.
      const middle = (Math.round(w / 2) - x) / scale;
      first.style.borderRadius = second.style.borderRadius = radius;
      first.style.transform = shift(start);
      first.style.clipPath = `inset(0 ${px(picture.width - middle + start)} 0 0)`;
      second.style.transform = shift(-right);
      second.style.clipPath = `inset(0 0 0 ${px(middle + right)})`;
    });
  }
}

const px = (length: number) => `${length.toFixed(2)}px`;
const shift = (length: number) => `translateX(${px(length)})`;

/** What the wall writes on, in one item. */
const partsOf = (item: HTMLElement) => ({
  link: item.querySelector<HTMLElement>("a")!,
  frame: item.querySelector<HTMLElement>(".media-thumb"),
  edges: [...item.querySelectorAll<HTMLElement>(".media-thumb-edge")],
});

/** Every tile in `view` as the stylesheet draws it: none of it is the list's. */
export function releaseTiles(view: HTMLElement) {
  for (const item of rowItems(view)) release(partsOf(item));
}

/** Hand a tile back to the stylesheet. */
function release({ link, frame, edges }: ReturnType<typeof partsOf>) {
  for (const name of [
    "--tile-w",
    "--tile-grown",
    "--tile-move",
    "--tile-clip",
  ]) {
    link.style.removeProperty(name);
  }
  for (const element of [link, frame, ...edges]) {
    for (const name of ["transform", "clip-path", "border-radius"]) {
      element?.style.removeProperty(name);
    }
  }
}
