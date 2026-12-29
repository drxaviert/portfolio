"use client";

import type { CSSProperties, RefObject } from "react";
import { useLayoutEffect, useRef } from "react";
import type { ThumbVideo } from "@/lib/media";
import { useHoverCapable } from "@/lib/hover-capable";
import { subscribeIndexView, useGridShown } from "@/lib/index-view";
import type { WorkMeta } from "@/lib/work";
import { useHoverThumb } from "./hover-thumb";
import { IndexRow, type IndexRowProps } from "./index-row";
import { TileClip } from "./tile-clip";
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

/**
 * The entries of an index page, in whichever view the visitor chose: the one
 * list both /work and /play draw, and all a new index page needs (with
 * `ViewSwitch` in its controls).
 *
 * There is one set of items and links. List or grid is the stylesheet's
 * (index-grid.css, on <html>), so the entrance, the filter's motion and the
 * links are the same code in both, and a hard load or a resize across 1024
 * needs nothing from React. What does change here is what the pointer does: a
 * list with `preview` shows the hover thumbnail, a grid plays the tile's clip.
 */
export function IndexList({
  entries,
  label,
  preview,
  rowMotion,
  rowRefs,
}: {
  entries: readonly IndexEntry[];
  label: string;
  /** The studies behind `entries`, in order: the list's hover thumbnail. */
  preview?: readonly WorkMeta[];
  /** Rows leaving or arriving on a filter change, by slug (work-index.tsx). */
  rowMotion?: Record<string, RowMotion>;
  /**
   * The items, for a page that times their entrance itself (work-list.tsx).
   * Without it every item takes its place in the cascade from the markup.
   */
  rowRefs?: RefObject<(HTMLLIElement | null)[]>;
}) {
  const viewRef = useRef<HTMLDivElement | null>(null);
  const grid = useGridShown();
  const hoverCapable = useHoverCapable();
  const pointed = grid || preview !== undefined;
  const {
    current,
    active,
    dimActive,
    reset: resetHover,
    hostProps,
    thumb,
  } = useHoverThumb({
    works: preview ?? NO_PREVIEW,
    hostRef: viewRef,
    scrollSelector: `#${INDEX_SCROLL_ID}`,
    follow: !grid && preview !== undefined,
  });

  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!view) return;

    const change = new ViewChange(view, () =>
      view.closest<HTMLElement>(`#${INDEX_SCROLL_ID}`),
    );
    const stop = subscribeIndexView(() => change.sync());

    return () => {
      stop();
      change.finish();
    };
  }, []);

  // The drawer starts to close: a hover does not follow the panel out.
  useLayoutEffect(() => {
    const layer = viewRef.current?.closest<HTMLElement>(".wd-expand-layer");
    if (!layer) return;

    const observer = new MutationObserver(() => {
      const { phase } = layer.dataset;
      if (phase === "closing" || phase === "closed") resetHover();
    });
    observer.observe(layer, {
      attributes: true,
      attributeFilter: ["data-phase"],
    });

    return () => observer.disconnect();
  }, [resetHover]);

  return (
    <>
      <div
        className="wd-work-group"
        data-work-dim={pointed && dimActive ? "" : undefined}
        data-work-active={pointed && active ? "" : undefined}
      >
        <div
          className="wd-work-list-column"
          ref={viewRef}
          {...(pointed ? hostProps : null)}
        >
          <ul className="wd-work-list" aria-label={label}>
            {entries.map(({ slug, clip, ...row }, index) => (
              <li
                key={slug}
                ref={(element) => {
                  if (rowRefs) rowRefs.current[index] = element;
                }}
                className="wd-work-row-item"
                data-work-index={index}
                data-work-slug={slug}
                data-work-current={
                  pointed && current === index ? "" : undefined
                }
                data-work-filter={rowMotion?.[slug]?.kind}
                inert={rowMotion?.[slug]?.kind === "out" ? true : undefined}
                {...(rowRefs
                  ? null
                  : {
                      "data-work-enter": "",
                      style: { "--work-enter-i": index } as CSSProperties,
                    })}
              >
                <IndexRow {...row}>
                  {clip && grid ? (
                    <TileClip
                      video={clip}
                      active={hoverCapable && current === index}
                    />
                  ) : null}
                </IndexRow>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {thumb}
    </>
  );
}
