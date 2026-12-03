"use client";

import { useMemo, useSyncExternalStore, type ReactNode } from "react";
import { distribute, MASONRY_QUERIES } from "./masonry";

export type MasonryItem = { ratio: number; node: ReactNode };

function subscribe(onChange: () => void) {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const lists = MASONRY_QUERIES.map(({ query }) => window.matchMedia(query));
  lists.forEach((list) => list.addEventListener("change", onChange));
  return () =>
    lists.forEach((list) => list.removeEventListener("change", onChange));
}

function columnsNow(): number {
  if (typeof window === "undefined" || !window.matchMedia) return 3;
  for (const { query, columns } of MASONRY_QUERIES) {
    if (window.matchMedia(query).matches) return columns;
  }
  return 1;
}

/**
 * The columns of a masonry row. The server renders three; a narrower client
 * re-distributes once hydrated and again whenever the window crosses a
 * breakpoint.
 */
export function MasonryColumns({ items }: { items: MasonryItem[] }) {
  const columns = useSyncExternalStore(subscribe, columnsNow, () => 3);
  const stacks = useMemo(
    () =>
      distribute(
        items.map((item) => item.ratio),
        columns,
      ),
    [items, columns],
  );

  return (
    <>
      {stacks.map((stack, c) => (
        <div className="wd-masonry-col" key={c}>
          {stack.map((index) => (
            // Carry the source position through the column layout: the zoom
            // steps in reading order, not column by column.
            <div
              className="wd-masonry-cell"
              data-masonry-index={index}
              key={index}
            >
              {items[index].node}
            </div>
          ))}
        </div>
      ))}
    </>
  );
}
