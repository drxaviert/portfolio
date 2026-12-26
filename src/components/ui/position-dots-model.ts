/**
 * Which dots a row of position dots shows, and how each one looks. The sizes,
 * spacing and timing are CSS (position-dots.css); this is only the counting.
 */

/** Dots on screen at most. Odd, so the current one can sit in the middle. */
export const DOT_SLOTS = 7;

/**
 * Hidden dots kept mounted past each end of a sliding row, so one that slides
 * out finishes its fade: four cover a step every 55ms on the 220ms move.
 */
export const DOT_BLEED = 4;

/**
 * `on` the current piece; `full` any other; `near` and `edge` the last two on a
 * side that has more pieces beyond it; `out` past the row, not visible.
 */
export type DotLook = "on" | "full" | "near" | "edge" | "out";

/**
 * The piece in the row's first slot. The current piece is kept in the middle
 * until the row reaches an end of the study, so it never lands on a small dot.
 */
export function windowStart(count: number, index: number): number {
  const last = Math.max(count - DOT_SLOTS, 0);

  return Math.min(Math.max(index - (DOT_SLOTS - 1) / 2, 0), last);
}

/** How the dot in `slot` looks (slots outside the row are `out`). */
export function dotLook(slot: number, count: number, index: number): DotLook {
  const slots = Math.min(count, DOT_SLOTS);
  const start = windowStart(count, index);

  if (slot < 0 || slot >= slots) return "out";
  if (start + slot === index) return "on";

  const fromStart = start > 0 ? slot : Infinity;
  const fromEnd = start + slots < count ? slots - 1 - slot : Infinity;
  const inset = Math.min(fromStart, fromEnd);

  return inset === 0 ? "edge" : inset === 1 ? "near" : "full";
}

/** What the row shows, and how far it has slid since it appeared. */
export type DotRow = {
  count: number;
  index: number;
  /** Dots the row has slid by: the place of slot 0 on the strip of dots. */
  offset: number;
};

/**
 * The row after a move. A step to the next or previous piece slides it by the
 * one place its window moves (or not at all near an end). Any longer jump, the
 * wrap from the last piece to the first above all, leaves the row where it is:
 * the dots on screen take their new looks in place, so the light changes ends
 * and the taper changes sides without the whole row racing past.
 */
export function moveRow(row: DotRow, count: number, index: number): DotRow {
  const neighbour = count === row.count && Math.abs(index - row.index) === 1;
  const by = neighbour
    ? windowStart(count, index) - windowStart(row.count, row.index)
    : 0;

  return { count, index, offset: row.offset + by };
}
