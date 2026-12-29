"use client";

import type { ReactNode } from "react";
import { useCallback, useLayoutEffect, useMemo, useRef } from "react";
import { isDrawerPath } from "@/lib/drawer-routes";
import { useTheme } from "@/components/theme/theme-provider";
import { pickThumbVideo, rowStill } from "@/lib/thumb-phase";
import type { WorkMeta } from "@/lib/work";
import { BlurStack } from "./blur-stack";
import { IndexList, type IndexEntry } from "./index-list";
import { OverlayScrollbar } from "@/components/ui/overlay-scrollbar";
import type { RowMotion } from "./work-filter";
import { clearEntrance, rowItems, tagPlaces } from "./entrance-stagger";
import { useDrawerEntrance } from "./use-drawer-entrance";
import { INDEX_SCROLL_ID } from "./work-index-ids";
import { IndexRail } from "./reader-rail";
import "./entrance.css";
import "./reader.css";
import "./work-index.css";
import "./work-list.css";
import "./drawer-grid.css";

/** The list keeps its place while a study is open. */
let listScroll = 0;

/**
 * The /work page's scroller and entrance around the shared list (index-list.tsx),
 * which draws the studies as rows with one hover thumbnail, or as a grid.
 */
export function WorkList({
  works,
  topControl,
  rowMotion,
  onViewSwap,
}: {
  works: WorkMeta[];
  /** Rows leaving or arriving on a filter change, by slug (work-index.tsx). */
  rowMotion?: Record<string, RowMotion>;
  /** The list / grid layout is about to be swapped, unseen (index-list.tsx). */
  onViewSwap?: () => void;
  /** Chrome above the rows (the shared Breadcrumb), part of the column. */
  topControl?: ReactNode;
}) {
  const { phase } = useTheme();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const entries = useMemo<IndexEntry[]>(
    () =>
      works.map((work) => ({
        slug: work.slug,
        href: `/work/${work.slug}`,
        title: work.title,
        year: work.year,
        role: work.role,
        summary: work.summary,
        thumb: rowStill(work, phase),
        clip: pickThumbVideo(work, phase),
      })),
    [works, phase],
  );

  // The list keeps its place while a study is open.
  useLayoutEffect(() => {
    const scroll = scrollRef.current;
    if (!scroll) return;

    // A fresh list is already at the top; writing 0 anyway forces a style and
    // layout pass in the middle of the open/close commit.
    if (listScroll > 0) scroll.scrollTop = listScroll;

    const record = () => {
      // Going home hides this tree, and its box resets to 0; that is not where
      // the visitor left the list. The phase can lag the route by a frame, so
      // the route is the signal, and it still lets the visitor's own trip to
      // the top (the rail's "↑ Top") be remembered.
      if (!isDrawerPath(window.location.pathname)) return;

      const phase =
        scroll.closest<HTMLElement>(".wd-expand-layer")?.dataset.phase;
      if (phase === "closing" || phase === "closed") return;

      listScroll = scroll.scrollTop;
    };

    scroll.addEventListener("scroll", record, { passive: true });

    return () => scroll.removeEventListener("scroll", record);
  }, []);

  // The row entrance joins the drawer's open beat, and replays when this view
  // arrives inside a drawer that is already open (useDrawerEntrance). The
  // stagger counts from the first row in view, through the rest of the list in
  // order; rows above it (a list restored scrolled down) get no entrance.
  const playEntrance = useCallback((root: HTMLElement, inFlight: boolean) => {
    clearEntrance(root);

    // The list is at its top (nothing restored): no rect needs reading.
    const scrolled = listScroll > 0 ? scrollRef.current : null;

    if (tagPlaces(rowItems(root), scrolled) > 0) {
      // The lead (entrance.css) lets the panel visibly grow before the first row.
      // A list restored scrolled down starts at once, as it does inside an open
      // drawer.
      if (inFlight && (scrollRef.current?.scrollTop ?? 0) === 0) {
        root.dataset.workLead = "";
      } else {
        delete root.dataset.workLead;
      }
      root.dataset.workAnim = "on";
    }
  }, []);

  const resetEntrance = useCallback((root: HTMLElement) => {
    delete root.dataset.workAnim;
    delete root.dataset.workLead;
    clearEntrance(root);
  }, []);

  useDrawerEntrance(rootRef, {
    play: playEntrance,
    reset: resetEntrance,
    playOnRest: true,
  });

  return (
    <>
      <BlurStack height="calc(var(--wd-nav-inset) + var(--wd-nav-height))" />
      <OverlayScrollbar targetId={INDEX_SCROLL_ID} />

      <div id={INDEX_SCROLL_ID} className="wd-index-scroll" ref={scrollRef}>
        <div
          className="wd-index-column wd-work-column"
          ref={rootRef}
          data-work-pending=""
        >
          {topControl}

          <IndexRail />

          <IndexList
            entries={entries}
            label="Case studies"
            preview={works}
            rowMotion={rowMotion}
            onViewSwap={onViewSwap}
          />
        </div>
      </div>
    </>
  );
}
