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

const noopSubscribe = () => () => {};

/**
 * The columns of a masonry row.
 *
 * The server cannot know the viewport, and React only learns it once it has
 * hydrated (seconds later on a slow link). Rendering one fixed deal and
 * re-dealing afterwards makes every figure jump. So until hydration the markup
 * carries both the three- and the two-column deal and reader.css shows the one
 * that matches the viewport (below 768 the three-column deal's columns dissolve
 * and the cells stack by `order`, which is the one-column layout). Once
 * hydrated, only the live deal is kept, and again whenever the window crosses
 * a breakpoint. The hidden deal's images are lazy, so it costs markup, not
 * requests.
 */
export function MasonryColumns({ items }: { items: MasonryItem[] }) {
  const columns = useSyncExternalStore(subscribe, columnsNow, () => 3);
  const hydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  const layouts = hydrated ? [columns] : [3, 2];
  const ratios = useMemo(() => items.map((item) => item.ratio), [items]);

  return (
    <>
      {layouts.map((count) => (
        <div
          className="wd-masonry-set"
          data-columns={count}
          data-pending={hydrated ? undefined : ""}
          key={count}
        >
          {distribute(ratios, count).map((stack, c) => (
            <div className="wd-masonry-col" key={c}>
              {stack.map((index) => (
                // Carry the source position through the column layout: the
                // zoom steps in reading order, not column by column.
                <div
                  className="wd-masonry-cell"
                  data-masonry-index={index}
                  key={index}
                  // Reading order for the one-column layout, where the columns
                  // dissolve (`display: contents`) and the cells stack by
                  // `order`.
                  style={{ order: index }}
                >
                  {items[index].node}
                </div>
              ))}
            </div>
          ))}
        </div>
      ))}
    </>
  );
}
