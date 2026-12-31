import { WEIGHT_STEP, type LinkSwellConfig } from "./config";

/**
 * One line of text while its links are open, as pure geometry: where everything
 * rests and how open each letter is goes in, where everything is drawn comes out.
 * Nothing here is read back from what was drawn.
 */

/** A letter of a link, or a word (or punctuation) between links. */
export type LineItem = {
  left: number;
  width: number;
  /** Link letters only: extra advance at the full added weight. */
  heavier?: number;
  letter: boolean;
};

export type LineGeometry = {
  /** In reading order, left to right. */
  items: LineItem[];
  /** The edges the line may not cross: the paragraph plus its free margins. */
  min: number;
  max: number;
};

/**
 * What stays put while the rest makes room: the resting place `x`, drawn
 * `offset` px away from where it rests.
 */
export type Anchor = { x: number; offset: number };

export type SolveOptions = Pick<
  LinkSwellConfig,
  "size" | "weight" | "minGap"
> & {
  /** In px, resolved from the config's em. */
  fade: number;
};

export type LinePose = {
  /** How far each item's left edge is from where it rests. */
  shift: number[];
  scale: number[];
  /** Added wght. */
  weight: number[];
  /** How wide each item is drawn. */
  width: number[];
};

/** Below this a gap is rounding or kerning, not a space. */
export const SPACE = 0.5;

const right = (item: LineItem) => item.left + item.width;

/** The space before item `i`; 0 where it is joined to the one before. */
export function gapBefore(items: LineItem[], i: number): number {
  const space =
    i > 0 && i < items.length ? items[i].left - right(items[i - 1]) : 0;
  return space > SPACE ? space : 0;
}

/** One letter, open by `swell` (0 to 1). */
function grown(item: LineItem, swell: number, options: SolveOptions) {
  const scale = 1 + (options.size - 1) * swell;
  const weight =
    Math.round((options.weight * swell) / WEIGHT_STEP) * WEIGHT_STEP;
  const heavier = options.weight
    ? ((item.heavier ?? 0) * weight) / options.weight
    : 0;
  return { scale, weight, width: (item.width + heavier) * scale };
}

/** All the room a line has: its margins, and what its spaces can give. */
function spareRoom({ items, min, max }: LineGeometry, minGap: number): number {
  let room =
    Math.max(0, items[0].left - min) + Math.max(0, max - right(items.at(-1)!));
  for (let i = 1; i < items.length; i++) {
    room += gapBefore(items, i) * (1 - minGap);
  }
  return room;
}

/**
 * How open the letters `first` to `last` can be with the whole line making room
 * for them: 1, or the largest share of the full size that fits.
 */
export function fitSwell(
  line: LineGeometry,
  first: number,
  last: number,
  options: SolveOptions,
): number {
  const room = spareRoom(line, options.minGap);
  const letters = line.items.slice(first, last + 1);
  const needs = (swell: number) =>
    letters.reduce(
      (sum, item) => sum + grown(item, swell, options).width - item.width,
      0,
    );
  if (needs(1) <= room) return 1;
  let low = 0;
  let high = 1;
  for (let i = 0; i < 20; i++) {
    const middle = (low + high) / 2;
    if (needs(middle) <= room) low = middle;
    else high = middle;
  }
  return low;
}

/**
 * The line grows about its anchor, so what is under the cursor stays there: what
 * is left of it is pushed left, what is right of it right. Each letter takes the
 * room it needs, which moves the next by exactly that much, so letters tile as
 * they do at rest. Past the link every word moves on by the full push, less what
 * the spaces between can give.
 *
 * One rule for room: the push goes out into the free margin; a side that is full
 * sends the rest to the other; and with both full the letters stop growing.
 */
export function solveLine(
  line: LineGeometry,
  /** How open each item is; 0 for anything that is not a link's letter. */
  swell: number[],
  anchor: Anchor,
  options: SolveOptions,
): LinePose {
  const { items } = line;
  const { x } = anchor;
  const n = items.length;
  const poses = items.map((item, i) =>
    item.letter
      ? grown(item, Math.max(0, swell[i]), options)
      : { scale: 1, weight: 0, width: item.width },
  );
  const pose: LinePose = {
    shift: new Array<number>(n).fill(0),
    scale: poses.map((p) => p.scale),
    weight: poses.map((p) => p.weight),
    width: poses.map((p) => p.width),
  };
  const grow = poses.map((p, i) => p.width - items[i].width);
  const total = grow.reduce((sum, g) => sum + g, 0);
  if (!n || (total <= 0 && !anchor.offset)) return pose;

  // Two links open on one line can ask for more than there is for a moment.
  const spare = spareRoom(line, options.minGap);
  if (total > spare + 0.01) {
    const share = spare > 0.01 ? (spare / total) * 0.99 : 0;
    return solveLine(
      line,
      swell.map((s) => s * share),
      anchor,
      options,
    );
  }

  const { shift } = pose;
  const gap = (i: number) => gapBefore(items, i);
  const slack = (i: number) => gap(i) * (1 - options.minGap);
  const marginLeft = Math.max(0, items[0].left - line.min);
  const marginRight = Math.max(0, line.max - right(items[n - 1]));

  // The anchored item, or the first one past the anchor.
  let at = items.findIndex((item) => right(item) > x);
  if (at < 0) at = n;
  const inside = at < n && items[at].left <= x;
  const share = inside ? (x - items[at].left) / items[at].width : 0;
  const own = inside ? grow[at] : 0;

  // How far out each item's outer edge may go before the line is full.
  const roomRight = new Array<number>(n).fill(0);
  const roomLeft = new Array<number>(n).fill(0);
  let room = marginRight;
  for (let i = n - 1; i >= 0; i--) {
    roomRight[i] = room;
    room += slack(i) - grow[i];
  }
  room = marginLeft;
  for (let i = 0; i < n; i++) {
    roomLeft[i] = room;
    room += slack(i + 1) - grow[i];
  }
  const space = gap(at);
  const passed = !inside && space ? (x - right(items[at - 1])) / space : 0;
  const maxRight = inside
    ? roomRight[at]
    : at < n
      ? roomRight[at] - grow[at] + slack(at) * (1 - passed)
      : marginRight;
  const maxLeft = inside
    ? roomLeft[at]
    : at > 0
      ? roomLeft[at - 1] - grow[at - 1] + slack(at) * passed
      : marginLeft;

  // The anchor holds unless a side is full.
  const pin = Math.max(
    share * own - maxLeft,
    Math.min(anchor.offset, maxRight - (1 - share) * own),
  );
  if (inside) shift[at] = pin - share * own;

  /** Carries the push outwards from the anchor, item by item. */
  const sweep = (direction: 1 | -1, first: number, start: number) => {
    let push = start;
    let from = x;
    for (let i = first; i >= 0 && i < n; i += direction) {
      const near = direction > 0 ? items[i].left : right(items[i]);
      const between = direction > 0 ? i : i + 1;
      const space = gap(between);
      if (space) {
        const crossed = Math.min(1, Math.abs(near - from) / space);
        // A link's own length does not weaken what it pushes.
        const before = items[i - direction];
        const over =
          space * crossed + (before && !before.letter ? before.width : 0);
        const faded = push * Math.exp(-over / options.fade);
        push = Math.max(faded, push - slack(between) * crossed);
      }
      from = near;
      const limit = (direction > 0 ? roomRight[i] : roomLeft[i]) - grow[i];
      push = Math.min(push, limit);
      shift[i] = direction > 0 ? push : -push - grow[i];
      push += grow[i];
    }
  };
  sweep(1, inside ? at + 1 : at, pin + (1 - share) * own);
  sweep(-1, at - 1, share * own - pin);

  return pose;
}
