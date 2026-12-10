import { mq } from "@/lib/breakpoints";

/**
 * Ordered row-wise masonry: items go in reading order, each into the column
 * that is currently shortest (the leftmost on a tie). Heights come from the
 * items' known width/height ratios, so the result needs no measuring and is
 * the same on the server and the client.
 */
export function distribute(ratios: number[], columns: number): number[][] {
  const stacks: number[][] = Array.from({ length: columns }, () => []);
  const heights = new Array<number>(columns).fill(0);

  ratios.forEach((ratio, index) => {
    let target = 0;
    for (let c = 1; c < columns; c += 1) {
      if (heights[c] < heights[target] - 1e-9) target = c;
    }
    stacks[target].push(index);
    heights[target] += 1 / ratio;
  });

  return stacks;
}

/** 3 columns from lg (1024), 2 from md (768), 1 below: the reader's own breakpoints. */
export const MASONRY_QUERIES = [
  { query: mq.lg, columns: 3 },
  { query: mq.md, columns: 2 },
] as const;

/** Parses "4 / 5" or "1.25" into width / height; null when it is neither. */
export function parseAspect(aspect: string): number | null {
  const [w, h = 1] = aspect.split("/").map((part) => Number(part.trim()));
  return w > 0 && h > 0 ? w / h : null;
}
