import { WEIGHT_STEP, type LinkSwellConfig } from "./config";

/**
 * One line of text under the swell, as pure geometry: where everything rests
 * goes in, where everything is drawn comes out. All distances are measured from
 * resting positions, so a pose never feeds back into the next one.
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
  /** The edges the line may not cross. */
  min: number;
  max: number;
};

/** The swell on this line: its centre, and 0 (flat) to 1 (full). */
export type Lens = { x: number; strength: number };

/** Lengths in px, resolved from the config's em. */
export type SolveOptions = Pick<
  LinkSwellConfig,
  "peak" | "weight" | "minGap"
> & {
  radius: number;
  push: number;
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
const SPACE = 0.5;

/** 1 at the centre, 0 at the radius, level at both ends. */
export function falloff(distance: number, radius: number): number {
  if (radius <= 0) return 0;
  const t = Math.max(0, 1 - Math.abs(distance) / radius);
  return t * t * (3 - 2 * t);
}

/**
 * The letters grow about the cursor: what is under it stays put, so the text
 * keeps lining up with the real link that takes the click. Each letter takes the
 * room it needs, which moves the next one by exactly that much, so letters tile
 * as they do at rest. Past the link the push runs out word by word, taken from
 * the spaces.
 */
export function solveLine(
  line: LineGeometry,
  lens: Lens,
  options: SolveOptions,
): LinePose {
  const { items } = line;
  const { x } = lens;
  const n = items.length;
  const scale = new Array<number>(n).fill(1);
  const weight = new Array<number>(n).fill(0);
  const grow = new Array<number>(n).fill(0);
  const shift = new Array<number>(n).fill(0);
  const width = items.map((item) => item.width);
  let grown = 0;

  items.forEach((item, i) => {
    if (!item.letter) return;
    const swell =
      Math.max(0, lens.strength) *
      falloff(x - (item.left + item.width / 2), options.radius);
    if (!swell) return;
    scale[i] = 1 + (options.peak - 1) * swell;
    weight[i] =
      Math.round((options.weight * swell) / WEIGHT_STEP) * WEIGHT_STEP;
    const heavier = options.weight
      ? ((item.heavier ?? 0) * weight[i]) / options.weight
      : 0;
    grow[i] = item.width * (scale[i] - 1) + heavier * scale[i];
    width[i] += grow[i];
    grown += grow[i];
  });
  if (!n || !grown) return { shift, scale, weight, width };

  const right = (i: number) => items[i].left + items[i].width;
  /** The space before item i, and how much of it may be taken. */
  const gap = (i: number) => {
    const space = i > 0 && i < n ? items[i].left - right(i - 1) : 0;
    return space > SPACE ? space : 0;
  };
  const slack = (i: number) => gap(i) * (1 - options.minGap);

  let spare =
    Math.max(0, items[0].left - line.min) +
    Math.max(0, line.max - right(n - 1));
  for (let i = 1; i < n; i++) spare += slack(i);
  // A line with no room for the whole swell gets as much of it as fits.
  if (grown > spare) {
    return solveLine(
      line,
      {
        x,
        strength: spare > 0.01 ? lens.strength * (spare / grown) * 0.99 : 0,
      },
      options,
    );
  }

  // The item under the cursor, or the first one past it.
  let at = items.findIndex((_, i) => right(i) > x);
  if (at < 0) at = n;
  const inside = at < n && items[at].left <= x;
  const share = inside ? (x - items[at].left) / items[at].width : 0;
  const own = inside ? grow[at] : 0;
  const after = inside ? at + 1 : at;

  // How far out each item's outer edge may go before the line hits its limit.
  const roomRight = new Array<number>(n + 1).fill(0);
  const roomLeft = new Array<number>(n + 1).fill(0);
  let room = Math.max(0, line.max - right(n - 1));
  for (let i = n - 1; i >= 0; i--) {
    roomRight[i] = room;
    room += slack(i) - grow[i];
  }
  room = Math.max(0, items[0].left - line.min);
  for (let i = 0; i < n; i++) {
    roomLeft[i] = room;
    room += slack(i + 1) - grow[i];
  }
  const space = gap(at);
  const passed = !inside && space ? (x - right(at - 1)) / space : 0;
  const maxRight = inside
    ? roomRight[at]
    : at < n
      ? roomRight[at] - grow[at] + slack(at) * (1 - passed)
      : Math.max(0, line.max - right(n - 1));
  const maxLeft = inside
    ? roomLeft[at]
    : at > 0
      ? roomLeft[at - 1] - grow[at - 1] + slack(at) * passed
      : Math.max(0, items[0].left - line.min);

  // Still under the cursor, unless one side is out of room.
  const pin = Math.max(
    share * own - maxLeft,
    Math.min(0, maxRight - (1 - share) * own),
  );

  if (inside) shift[at] = pin - share * own;

  /** Carries the push outwards from the cursor, item by item. */
  const sweep = (direction: 1 | -1, first: number, start: number) => {
    let push = start;
    let from = x;
    for (let i = first; i >= 0 && i < n; i += direction) {
      const near = direction > 0 ? items[i].left : right(i);
      const between = direction > 0 ? i : i + 1;
      const space = gap(between);
      if (space) {
        const crossed = Math.min(1, Math.abs(near - from) / space);
        const faded = push * Math.exp(-Math.abs(near - from) / options.push);
        push = Math.max(faded, push - slack(between) * crossed);
        from = near;
      }
      const limit = (direction > 0 ? roomRight[i] : roomLeft[i]) - grow[i];
      push = Math.min(push, limit);
      shift[i] = direction > 0 ? push : -push - grow[i];
      push += grow[i];
    }
  };
  sweep(1, after, pin + (1 - share) * own);
  sweep(-1, at - 1, share * own - pin);

  return { shift, scale, weight, width };
}
