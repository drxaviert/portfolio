/**
 * The grid's row rule: how many tiles each row of an index page holds, for any
 * number of items (specs/index-grid.md). Rows alternate 2 large and 3 smaller
 * tiles and every row is full, so a filter or a new entry needs no case of its
 * own and nothing is ever left over. What is left after the fives decides which
 * kind leads; at most one neighbour repeats, at the end.
 *
 *   5k      2 3 2 3 ...        5k + 1  3 2 ... 3 3
 *   5k + 2  2 3 ... 2          5k + 3  3 2 ... 3
 *   5k + 4  2 3 ... 2 2
 *
 * One item alone is a row of one: a large tile that shows its whole picture,
 * having no neighbour to share the row with (index-grid.css).
 */
export type RowLength = 1 | 2 | 3;

export function tileRows(count: number): RowLength[] {
  if (count <= 0) return [];
  if (count === 1) return [1];

  const rest = count % 5;
  const lead = rest === 1 || rest === 3 ? 3 : 2;
  const alternate = (rows: number) =>
    Array.from({ length: rows }, (_, n): RowLength =>
      n % 2 === 0 ? lead : lead === 2 ? 3 : 2,
    );
  const fives = 2 * Math.floor(count / 5);

  if (rest === 0) return alternate(fives);
  if (rest === 1) return [...alternate(fives - 1), 3];
  if (rest === 4) return [...alternate(fives + 1), 2];
  return alternate(fives + 1);
}

/** The length of the row each item sits in, in order. */
export const rowLengths = (count: number): RowLength[] =>
  tileRows(count).flatMap((length) =>
    Array.from({ length }, (): RowLength => length),
  );

/**
 * How wide a tile draws its picture (index-grid.css), for `<img sizes>`: 643px
 * in a row of one or two, 424px in a row of three, less under 1440 with the
 * column.
 */
export const tileSizes = (length: RowLength) =>
  length === 3
    ? "(min-width: 1440px) 424px, 30vw"
    : "(min-width: 1440px) 643px, 45vw";
