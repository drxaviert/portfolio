"use client";

import {
  type CSSProperties,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import type { ThumbVideo } from "@/lib/media";
import { subscribeIndexView, useGridShown } from "@/lib/index-view";
import type { WorkMeta } from "@/lib/work";
import { useHoverThumb } from "./hover-thumb";
import { IndexRow, type IndexRowProps } from "./index-row";
import { TileClip } from "./tile-clip";
import { rowLengths, tileSizes } from "./tile-rows";
import { useFocusWall } from "./use-focus-wall";
import { useIndexReveal } from "./use-index-reveal";
import { ViewChange } from "./view-change";
import type { RowMotion } from "./work-filter";
import { INDEX_SCROLL_ID } from "./work-index-ids";
import "./work-list.css";
import "./index-grid.css";

export type IndexEntry = Omit<IndexRowProps, "children"> & {
  slug: string;
  /** What the entry's tile plays while it is the current one. */
  clip?: ThumbVideo;
};

const NO_PREVIEW: readonly WorkMeta[] = [];

/** The point across a picture its tile keeps at rest, 0 to 1 (index-grid.css). */
function tileFocal(thumb: IndexRowProps["thumb"]): number {
  if (!thumb || thumb === "orb") return 0.5;

  return (thumb.tileFocal ?? thumb.focal?.x ?? 50) / 100;
}

/**
 * The entries of an index page, in whichever view the visitor chose: the one
 * list both /work and /play draw, and all a new index page needs (with
 * `ViewSwitch` in its controls).
 *
 * There is one set of items and links. List or grid is the stylesheet's
 * (index-grid.css, on <html>), so the entrance, the filter's motion and the
 * links are the same code in both, and a hard load or a resize across 1024
 * needs nothing from React. What does change here is what the pointer does: a
 * list with `preview` shows the hover thumbnail (hover-thumb.tsx), a grid opens
 * the tile and plays its clip (use-focus-wall.ts).
 */
export function IndexList({
  entries,
  label,
  preview,
  rowMotion,
  onViewSwap,
}: {
  entries: readonly IndexEntry[];
  label: string;
  /** The studies behind `entries`, in order: the list's hover thumbnail. */
  preview?: readonly WorkMeta[];
  /** Rows leaving or arriving on a filter change, by slug (work-index.tsx). */
  rowMotion?: Record<string, RowMotion>;
  /**
   * The layout is about to be swapped, with nothing on screen: end anything
   * still changing which items there are (work-index.tsx).
   */
  onViewSwap?: () => void;
}) {
  const viewRef = useRef<HTMLDivElement | null>(null);
  const onViewSwapRef = useRef(onViewSwap);
  useEffect(() => {
    onViewSwapRef.current = onViewSwap;
  });
  const grid = useGridShown();
  const listed = !grid && preview !== undefined;
  const hover = useHoverThumb({
    works: preview ?? NO_PREVIEW,
    hostRef: viewRef,
    scrollSelector: `#${INDEX_SCROLL_ID}`,
    enabled: listed,
  });
  const lengths = useMemo(() => rowLengths(entries.length), [entries.length]);
  const items = entries.map(({ slug }) => slug).join();
  const wall = useFocusWall(viewRef, grid, items);
  const revealAgain = useIndexReveal(viewRef, items, grid, wall.current);
  const current = grid
    ? entries.findIndex(({ slug }) => slug === wall.current)
    : listed
      ? (hover.current ?? -1)
      : -1;
  const hostProps = grid ? wall.hostProps : listed ? hover.hostProps : null;
  const { reset: resetHover } = hover;
  const { reset: resetWall, look: lookAgain } = wall;

  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!view) return;

    const change = new ViewChange(
      view,
      () => view.closest<HTMLElement>(`#${INDEX_SCROLL_ID}`),
      () => onViewSwapRef.current?.(),
      revealAgain,
    );
    const stop = subscribeIndexView(() => change.sync());

    return () => {
      stop();
      change.finish();
    };
  }, [revealAgain]);

  // The drawer starts to close: a hover does not follow the panel out. Open, it
  // takes the pointer again, which may have been resting there all along.
  useLayoutEffect(() => {
    const layer = viewRef.current?.closest<HTMLElement>(".wd-expand-layer");
    if (!layer) return;

    const observer = new MutationObserver(() => {
      const { phase } = layer.dataset;
      if (phase === "closing" || phase === "closed") {
        resetHover();
        resetWall();
      } else if (phase === "open") lookAgain();
    });
    observer.observe(layer, {
      attributes: true,
      attributeFilter: ["data-phase"],
    });

    return () => observer.disconnect();
  }, [resetHover, resetWall, lookAgain]);

  return (
    <>
      <div
        className="wd-work-group"
        data-work-dim={
          (grid ? current >= 0 : listed && hover.dimActive) ? "" : undefined
        }
        data-work-active={current >= 0 ? "" : undefined}
      >
        <div className="wd-work-list-column" ref={viewRef} {...hostProps}>
          <ul className="wd-work-list" aria-label={label}>
            {entries.map(({ slug, clip, ...row }, index) => (
              <li
                key={slug}
                className="wd-work-row-item"
                data-work-index={index}
                data-work-slug={slug}
                data-tile-row={lengths[index]}
                style={
                  { "--tile-focal": tileFocal(row.thumb) } as CSSProperties
                }
                data-work-current={current === index ? "" : undefined}
                data-work-filter={rowMotion?.[slug]?.kind}
                inert={rowMotion?.[slug]?.kind === "out" ? true : undefined}
              >
                {/* The box the reveal on scroll moves (use-index-reveal.ts). The
                    item is the entrance's and the filter's, the link the wall's. */}
                <div className="wd-work-tile">
                  <IndexRow {...row} tileSizes={tileSizes(lengths[index])}>
                    {/* There in the list too, unseen: the frame it was left on is
                        still up when the grid comes back. */}
                    {clip ? (
                      <TileClip
                        key={clip.src}
                        video={clip}
                        active={grid && current === index}
                      />
                    ) : null}
                  </IndexRow>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {hover.thumb}
    </>
  );
}
