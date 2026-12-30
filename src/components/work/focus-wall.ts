import { rectZoom } from "@/components/home/layout-zoom";
import { getIndexLayout, gridFits } from "@/lib/index-view";
import { readMs, readPx } from "@/lib/motion-tokens";
import { type PointerSpot, STOPPED_MS } from "@/lib/pointer-spot";
import { rowItems } from "./entrance-stagger";
import {
  carryWidths,
  type FocusRow,
  pointedAt,
  rateFor,
  spring,
  startsOf,
  windowsOf,
} from "./focus-row";

type Tile = {
  slug: string;
  link: HTMLElement;
  frame: HTMLElement | null;
  /** The still and the clip, inside the frame. */
  image: HTMLElement | null;
  edges: HTMLElement[];
  /** Where its window is at rest, from the row's start. */
  home: number;
  /** The share of the hidden part that is hidden on the left, 0 to 1. */
  focal: number;
  picture: number;
  /** The picture's size while its tile is the open one, 1 at rest. */
  grown: number;
  /** The window's width now, and its speed (px/s). */
  w: number;
  v: number;
};
type Row = {
  model: FocusRow;
  tiles: Tile[];
  open: number | null;
  /** The windows are where they are heading. */
  settled: boolean;
};

/** entrance.css `--wd-wall-*` and globals.css, for a list no stylesheet reaches. */
const FALLBACK = { openMs: 300, closeMs: 400, growPx: 5 };
/**
 * Rest this long on a tile before a row opens: a sweep down the page passes. As
 * long as it takes to know that the pointer has stopped, and no longer: until
 * the first frame moves, the visitor is only waiting.
 */
export const ENTER_MS = STOPPED_MS;
/** Crossing the space between two rows does not close the first at once. */
export const LEAVE_MS = 90;
/** Faster than this the pointer is on its way somewhere else. */
const FAST_PX_PER_MS = 1.2;
/**
 * Faster than this the page is still going past the pointer. The slow end of a
 * smooth scroll is under it: some 25px to go, and over half a second.
 */
const PAGE_FAST_PX_PER_MS = 0.15;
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

/** A used width in layout px, fractions kept; transforms do not change it. */
const widthOf = (element: Element) =>
  parseFloat(getComputedStyle(element).width) || 0;

/**
 * The focus wall's motion (motion.md, "Index pages: focus wall"): it decides
 * which tile the pointer or the keyboard means and moves the windows of its row
 * (focus-row.ts). Each frame writes the clip and the transforms of the two or
 * three tiles of a moving row; the cells, the row's height and the page are never
 * laid out again. At rest nothing is written and the stylesheet (index-grid.css)
 * draws the wall alone.
 *
 * One rule decides: `wanted()` reads which tile the pointer is on now, and as
 * long as that is not the open one a wait is running that will ask again. What
 * brought the pointer there does not matter, so a new way of getting there only
 * has to call `look()`.
 */
export class FocusWall {
  private rows: Row[] = [];
  private list: HTMLElement | null = null;
  /** The list's own padding at its start: where the first window begins. */
  private inset = 0;
  private active: string | null = null;
  /** The tile the keyboard is on, and which of the two spoke last. */
  private keyed: string | null = null;
  private byKey = false;
  private page = { top: 0, t: -Infinity, speed: 0 };
  /** The wait before a decision, then the frame that takes it. */
  private timer = 0;
  private asking = 0;
  private raf = 0;
  private last = 0;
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
          return entry ? (entry.tile.w * picture) / entry.tile.picture : null;
        }),
      );
      tiles.forEach((tile, n) => {
        tile.w = widths[n];
        tile.v = same ? (before[n]?.tile.v ?? 0) : 0;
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

  /**
   * The page moves under the pointer. Nothing is measured here, a scroll has its
   * frame to make: the wait that is running, or a new one, decides.
   */
  scrolled(top: number) {
    const t = performance.now();
    const { top: was, t: before } = this.page;
    const speed = Math.abs(top - was) / Math.max(1, t - before);
    this.page = { top, t, speed };
    if (!this.byKey && !this.timer) this.arm(ENTER_MS);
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
    // The home cards' own growth: as many px a side, whatever the tile's size.
    const grow = 2 * (readPx("--hover-grow-y") ?? FALLBACK.growPx);

    return [...byTop].map(([top, items]) => {
      const cells = items.map(widthOf);
      const pictures = items.map((item, n) => {
        const picture = item.querySelector(".media-thumb");
        return picture ? widthOf(picture) : cells[n];
      });
      const homes = startsOf(cells, gap);

      return {
        model: {
          top: top - first,
          bottom:
            top - first + Math.max(...items.map((item) => item.offsetHeight)),
          cells,
          pictures,
          gap,
        },
        tiles: items.map((item, n) => {
          const parts = partsOf(item);
          const height = parts.frame?.offsetHeight ?? 0;
          return {
            slug: item.dataset.workSlug ?? "",
            ...parts,
            grown: height > 0 ? 1 + grow / height : 1,
            home: homes[n],
            focal: Number(item.style.getPropertyValue("--tile-focal")) || 0,
            picture: pictures[n],
            w: cells[n],
            v: 0,
          };
        }),
        open: null,
        settled: true,
      };
    });
  }

  /** The tile the visitor is on right now. */
  private wanted(): string | null {
    if (this.byKey || !this.list) return this.keyed;
    const over = this.pointer.over(this.view, ".wd-work-row-item");
    // The pointer is elsewhere: the focused tile, if there is one, has it back.
    if (!over) return this.keyed;
    if (over instanceof HTMLElement) return over.dataset.workSlug ?? null;

    const box = this.list.getBoundingClientRect();
    const zoom = rectZoom(this.list, box);
    const x = (over.x - box.left) / zoom - this.inset;
    const y = (over.y - box.top) / zoom;
    const row = this.rows.find(
      ({ model }) =>
        y >= model.top - ROW_SLACK_PX && y < model.bottom + ROW_SLACK_PX,
    );
    const found = row ? pointedAt(row.model, row.open, x) : null;

    return row && found !== null ? row.tiles[found].slug : null;
  }

  private consider() {
    const slug = this.wanted();
    if (slug === this.active) {
      this.disarm();
      return;
    }
    const row = this.rowOf(slug);
    if (row && row === this.rowOf(this.active) && !this.fast(slug)) {
      this.commit(slug);
      return;
    }
    // One wait at a time, and it decides at its end: a pointer trembling on a
    // boundary still opens a tile, and a sweep opens none.
    if (!this.timer) this.arm(slug === null ? LEAVE_MS : ENTER_MS);
  }

  private arm(ms: number) {
    this.timer = window.setTimeout(() => {
      // On a busy page the pointer's moves wait for the next frame, and a sweep
      // looks like a stop until they arrive: decide once they are in.
      this.asking = requestAnimationFrame((now) => {
        this.timer = this.asking = 0;
        const slug = this.wanted();
        if (this.fast(slug)) this.arm(ENTER_MS / 2);
        else this.commit(slug, now);
      });
    }, ms);
  }

  private disarm() {
    window.clearTimeout(this.timer);
    cancelAnimationFrame(this.asking);
    this.timer = this.asking = 0;
  }

  /** The pointer is passing this tile, or the page is passing the pointer. */
  private fast(slug: string | null) {
    if (this.byKey) return false;
    const { t, speed } = this.page;

    return (
      (slug !== null &&
        slug !== this.keyed &&
        this.pointer.speed() > FAST_PX_PER_MS) ||
      (speed > PAGE_FAST_PX_PER_MS && performance.now() - t < PAGE_STALE_MS)
    );
  }

  /** `now` when a frame is already being made: the row moves in it. */
  private commit(slug: string | null, now?: number) {
    this.disarm();
    if (slug === this.active) return;
    this.active = slug;
    this.onActive(slug);
    this.aim();
    this.run(now);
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
      // Its transition is the stylesheet's (index-grid.css), so a change of mind
      // turns it round from what is painted, as the windows do.
      row.tiles.forEach(({ image, grown }, n) => {
        if (n === next)
          image?.style.setProperty("transform", `scale(${grown})`);
        else image?.style.removeProperty("transform");
      });
      if (next === row.open) continue;
      row.open = next;
      row.settled = false;
    }
  }

  private run(now?: number) {
    if (this.still()) {
      for (const row of this.rows) if (!row.settled) this.settle(row);
      return;
    }
    if (this.raf || this.rows.every((row) => row.settled)) return;
    this.last = 0;
    if (now === undefined) this.raf = requestAnimationFrame(this.tick);
    else this.tick(now);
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
        if (Math.abs(tile.w - to[n]) > 0.2 || Math.abs(tile.v) > 4)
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
      row.tiles[n].v = 0;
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
      const { slug, link, frame, edges, home, picture, focal, w } = tile;
      const left = Math.max(0, picture - w) * focal;
      const right = Math.max(0, picture - w - left);

      // The caption goes with its window: they are both in the link.
      link.style.transform = shift(starts[n] - home);
      // The ring is a pseudo-element: only a variable reaches it, and only the
      // focused tile pays for one.
      if (slug === this.keyed) link.style.setProperty("--tile-w", px(w));
      if (!frame) {
        // The plain frame of an entry without a picture is one too.
        link.style.setProperty("--tile-l", px(left));
        link.style.setProperty("--tile-r", px(right));
        return;
      }
      frame.style.transform = shift(-left);
      frame.style.clipPath = `inset(0 ${px(right)} 0 ${px(left)} round var(--radius-lg))`;
      const [first, second] = edges;
      if (!first || !second) return;
      // The halves meet on a whole pixel, so the line shows no seam.
      const middle = Math.round(left + w / 2);
      first.style.transform = shift(left);
      first.style.clipPath = `inset(0 ${px(picture - middle + left)} 0 0)`;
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
  image: item.querySelector<HTMLElement>(".media-thumb-picture"),
  edges: [...item.querySelectorAll<HTMLElement>(".media-thumb-edge")],
});

/** Every tile in `view` as the stylesheet draws it: none of it is the list's. */
export function releaseTiles(view: HTMLElement) {
  for (const item of rowItems(view)) release(partsOf(item));
}

/** Hand a tile back to the stylesheet. */
function release({ link, frame, image, edges }: ReturnType<typeof partsOf>) {
  for (const name of ["--tile-w", "--tile-l", "--tile-r"]) {
    link.style.removeProperty(name);
  }
  for (const element of [link, frame, image, ...edges]) {
    element?.style.removeProperty("transform");
    element?.style.removeProperty("clip-path");
  }
}
