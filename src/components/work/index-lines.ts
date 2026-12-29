export type Box = { top: number; height: number; leaving: boolean };

/**
 * How much shorter the index gets once the leaving items are gone. In the list
 * every item is its own line, so it is their heights. In the grid the items
 * that stay close up, so it is the whole lines they no longer need.
 */
export function heightLeaving(items: readonly Box[]): number {
  const lines = new Map<number, number>();
  for (const { top } of items) lines.set(top, (lines.get(top) ?? 0) + 1);
  const columns = Math.max(1, ...lines.values());

  if (columns === 1) {
    return items.reduce(
      (sum, item) => sum + (item.leaving ? item.height : 0),
      0,
    );
  }

  const staying = items.filter((item) => !item.leaving).length;
  const tops = [...lines.keys()].sort((a, b) => a - b);
  const pitch =
    tops.length > 1
      ? (tops[tops.length - 1] - tops[0]) / (tops.length - 1)
      : items[0].height;

  return (lines.size - Math.ceil(staying / columns)) * pitch;
}
