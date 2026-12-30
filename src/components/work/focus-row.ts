/**
 * The focus wall's arithmetic, without a DOM (motion.md, "Work index: focus
 * wall"). A tile is a window of fixed height on a 16:9 picture that never
 * changes size. At rest the window is narrower than the picture; the focused
 * tile's opens to the whole of it and the others in its row share what is left,
 * so the row's width, its height and its gaps are the same at every moment.
 */
export type FocusRow = {
  top: number;
  bottom: number;
  /** The resting windows' widths, in layout px, left to right. */
  cells: readonly number[];
  /** Each whole picture's width: the most its window can show. */
  pictures: readonly number[];
  gap: number;
};

const sum = (widths: readonly number[]) => widths.reduce((a, b) => a + b, 0);

/** Every window's width while `open` is the focused one. */
export function windowsOf(row: FocusRow, open: number | null): number[] {
  const { cells, pictures } = row;
  // A row of one has nobody to yield to: it already shows its whole picture.
  if (open === null || cells.length < 2) return [...cells];

  const all = sum(cells);
  const big = Math.min(Math.max(cells[open], pictures[open]), all);
  const left = (all - big) / (all - cells[open]);

  return cells.map((cell, n) => (n === open ? big : cell * left));
}

/** Where windows of these widths start: side by side, one gap apart. */
export function startsOf(widths: readonly number[], gap: number): number[] {
  let x = 0;

  return widths.map((width) => {
    const start = x;
    x += width + gap;
    return start;
  });
}

/**
 * What draws a window `w` wide that starts `left` px into its picture, once
 * the card has grown by `out` px a side, as a home card does under the pointer.
 * The outline is the window plus `out`. The picture scales with its height, evenly
 * and about the window's middle, so it still covers the card without being
 * stretched, at any window wider than half its height.
 *
 * `x`, `y` and `scale` place the picture's box from the window's own corner;
 * `start` and `end` are the outline's sides inside that box, before the scale.
 */
export function grownWindow(
  picture: { width: number; height: number },
  w: number,
  left: number,
  out: { x: number; y: number },
) {
  const scale = picture.height > 0 ? 1 + (2 * out.y) / picture.height : 1;
  const x = -left - (scale - 1) * (left + w / 2);

  return {
    x,
    y: -out.y,
    scale,
    start: (-out.x - x) / scale,
    end: (w + out.x - x) / scale,
  };
}

/** The window at `x`. Half a gap belongs to each neighbour, so none is dead. */
function windowAt(row: FocusRow, widths: readonly number[], x: number) {
  const half = row.gap / 2;
  const found = startsOf(widths, row.gap).findIndex(
    (start, n) => x >= start - half && x < start + widths[n] + half,
  );

  return found < 0 ? null : found;
}

/**
 * Which tile the pointer means: the one it is seen on (`widths`, the windows as
 * they are now). The windows move, so one thing is held against that: an edge
 * that passes under the pointer changes nothing, only the pointer passing an
 * edge does. While the pointer is where the open tile's window will be, another
 * one takes over only if the pointer has gone more than a gap towards it since
 * the open one was chosen at `from` (`null`: not by the pointer). Past the row's
 * own ends the open row holds on for a gap more, so an end does not flicker.
 *
 * No clock is needed. However a row is interrupted, a tile's window stays inside
 * the window it has when open, so a tile that is chosen where it is seen covers
 * that point for good: a still pointer gets one answer, and at rest the open
 * tile is the one under it.
 */
export function pointedAt(
  row: FocusRow,
  open: number | null,
  widths: readonly number[],
  x: number,
  from: number | null,
): number | null {
  if (open === null) return windowAt(row, widths, x);

  const end = sum(widths) + row.gap * (widths.length - 1);
  const held = Math.min(Math.max(x, 0), end);
  if (Math.abs(x - held) > 1.5 * row.gap) return null;

  const seen = windowAt(row, widths, held);
  if (seen === null || seen === open) return seen;
  if (windowAt(row, windowsOf(row, open), held) !== open) return seen;

  const gone = from === null ? Infinity : (x - from) * Math.sign(seen - open);
  return gone > row.gap ? seen : open;
}

/**
 * The widths a row starts from when its items or its size change under it: what
 * was on screen (`null` for a tile that is new to the row), made to fill the
 * row exactly. New tiles take what the known ones leave.
 */
export function carryWidths(
  cells: readonly number[],
  seen: readonly (number | null)[],
): number[] {
  // Alone it owes nobody a sum: it opens or closes from where it was.
  if (cells.length === 1) return [seen[0] ?? cells[0]];

  const all = sum(cells);
  const known = sum(seen.map((width) => width ?? 0));
  const fresh = sum(cells.filter((_, n) => seen[n] === null));
  if (fresh > 0 && known < all) {
    return cells.map((cell, n) => seen[n] ?? (cell * (all - known)) / fresh);
  }

  const widths = cells.map((cell, n) => seen[n] ?? cell);
  const over = sum(widths);
  return widths.map((width) => (width * all) / over);
}

/** `rate * seconds` at which a critically damped spring has 1% left to go. */
const SETTLED = 6.638;

/**
 * The rate at which the spring below is there, bar 1%, after `ms`: what makes a
 * duration token a spring. Half of the way takes a quarter of that time.
 */
export const rateFor = (ms: number) => SETTLED / (Math.max(1, ms) / 1000);

/**
 * One step of a critically damped spring, exact for any `dt` (s). Every window
 * of a row runs on this one linear rule at one rate, so whatever moment it is
 * retargeted the widths still add up to the row.
 */
export function spring(
  value: number,
  velocity: number,
  target: number,
  dt: number,
  rate: number,
): [value: number, velocity: number] {
  const from = value - target;
  const push = velocity + rate * from;
  const decay = Math.exp(-rate * dt);

  return [
    target + (from + push * dt) * decay,
    (velocity - rate * push * dt) * decay,
  ];
}
