"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { WorkMeta } from "@/lib/work";
import { Breadcrumb } from "./breadcrumb";
import {
  FILTER_TIMING,
  type Filter,
  filterOutEndMs,
  filtersFor,
  filterWork,
  readFilterTiming,
} from "./work-filter";
import {
  type Rows,
  mounted,
  restingRows,
  rowMotion,
  select as selectRows,
  settle,
} from "./work-filter-model";
import { RowMotionEngine } from "./work-filter-motion";
import { measurePlaces, type Place } from "./entrance-stagger";
import { useRowGlide } from "./use-row-glide";
import { heightLeaving } from "./index-lines";
import { ViewSwitch } from "./view-switch";
import { PageHeader } from "./page-header";
import { INDEX_SCROLL_ID } from "./work-index-ids";
import { announceScrollIntent } from "@/components/ui/overlay-scrollbar";
import { WorkList } from "./work-list";
import "./work-index.css";
import { prefersReducedMotion } from "@/lib/reduced-motion";

export { INDEX_SCROLL_ID } from "./work-index-ids";

/**
 * The pill's last state, kept for the session's client navigation: closing the
 * drawer to Home and opening Work again remounts the index with it. A reload
 * starts on again, which is also what the server renders.
 */
let rememberedFilter: Filter = "All";

function remember(value: Filter) {
  rememberedFilter = value;
}

/** Slugs whose rows are on screen in the index's scroll area. */
function visibleSlugs(): Set<string> | null {
  const scroll = document.getElementById(INDEX_SCROLL_ID);
  if (!scroll) return null;

  const view = scroll.getBoundingClientRect();
  const seen = new Set<string>();

  scroll.querySelectorAll<HTMLElement>("li[data-work-slug]").forEach((row) => {
    const rect = row.getBoundingClientRect();
    if (rect.bottom > view.top && rect.top < view.bottom) {
      seen.add(row.dataset.workSlug as string);
    }
  });

  return seen;
}

function rowElements(): Map<string, HTMLElement> {
  const map = new Map<string, HTMLElement>();
  document
    .getElementById(INDEX_SCROLL_ID)
    ?.querySelectorAll<HTMLElement>("li[data-work-slug]")
    .forEach((row) => map.set(row.dataset.workSlug as string, row));
  return map;
}

const sameSet = (a: Rows, b: Rows) => {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => k in b);
};

/**
 * Breadcrumb ("Home / Work"), the page's title (drawn on a phone, read out only
 * from 768, as on /play) and the filter pills at the top of the list.
 *
 * One pill is selected at a time (All, Curated, Web, Motion/3D) and reads as
 * filled; each study shows under the pills it is tagged with, and a pill no
 * study is tagged with is not drawn. The rows' motion
 * is one model (work-filter-model.ts) played by one engine
 * (work-filter-motion.ts): leaving rows stay mounted while they rise and fade
 * out, arriving rows mount after the last one is gone, the rows that stay glide
 * to their new place (use-row-glide.ts), and a click that lands mid-motion
 * retargets every row from what is on screen.
 */
export function WorkIndex({ works }: { works: WorkMeta[] }) {
  const [filter, setFilter] = useState<Filter>(rememberedFilter);
  const filters = useMemo(() => filtersFor(works), [works]);
  const order = useMemo(() => works.map((work) => work.slug), [works]);
  const target = useMemo(
    () => filterWork(works, filter).map((work) => work.slug),
    [works, filter],
  );
  const [rows, setRows] = useState<Rows>(() =>
    restingRows(filterWork(works, rememberedFilter).map((work) => work.slug)),
  );
  const rowsRef = useRef(rows);
  const targetRef = useRef(target);
  const shown = useMemo(() => mounted(works, rows), [works, rows]);
  const motion = useMemo(() => rowMotion(rows), [rows]);
  const key = shown.map((work) => work.slug).join();
  // Read from the stylesheet on each click and kept for that change's motion.
  const timingRef = useRef(FILTER_TIMING);
  const snapshot = useRowGlide(key, () => timingRef.current.glideMs);
  const engineRef = useRef<RowMotionEngine | null>(null);
  const seenRef = useRef(new Set(shown.map((work) => work.slug)));

  // Every state change goes through here: rows that stay glide when the
  // mounted set changes, so measure them before it does.
  const apply = (next: Rows) => {
    if (next === rowsRef.current) return;
    if (!sameSet(rowsRef.current, next)) snapshot();
    rowsRef.current = next;
    setRows(next);
  };
  const applyRef = useRef(apply);
  useLayoutEffect(() => {
    applyRef.current = apply;
  });

  useLayoutEffect(() => {
    const engine = new RowMotionEngine(
      (slug, reached) =>
        applyRef.current(
          settle(rowsRef.current, slug, reached, targetRef.current, order),
        ),
      prefersReducedMotion,
      () => timingRef.current,
    );
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [order]);

  // Play each row's phase before paint: arrivals start from their first
  // frame, an interrupted row retargets from what the last frame painted.
  useLayoutEffect(() => {
    const elements = rowElements();
    // Arriving rows are in the DOM by this commit, so their places are the
    // layout's: they enter row by row, like the page (entrance-stagger.ts).
    const arriving = shown
      .map((work) => work.slug)
      .filter((slug) => !seenRef.current.has(slug) && elements.has(slug));
    const places = measurePlaces(arriving.map((slug) => elements.get(slug)!));
    engineRef.current?.sync(
      motion,
      elements,
      new Map<string, Place>(arriving.map((slug, n) => [slug, places[n]])),
    );

    // Re-measure so the scrollbar's fade-in starts on the click's own frame.
    const fresh = arriving.length > 0;
    seenRef.current = new Set(shown.map((work) => work.slug));
    if (fresh) announceScrollIntent(INDEX_SCROLL_ID, {});
  }, [motion, shown]);

  // The view is about to change layout, unseen. Once for the rows that leave,
  // once more for the ones their going lets in.
  const land = () => {
    flushSync(() => engineRef.current?.land());
    flushSync(() => engineRef.current?.land());
  };

  const select = (value: Filter) => {
    if (value === filter) return;
    const nextTarget = filterWork(works, value).map((work) => work.slug);
    const reduce = prefersReducedMotion();
    const scroll = document.getElementById(INDEX_SCROLL_ID);
    timingRef.current = readFilterTiming(scroll);

    setFilter(value);
    remember(value);
    targetRef.current = nextTarget;

    const next = selectRows(rowsRef.current, nextTarget, order, visibleSlugs());

    // Rows leave over the exit but only drop out of layout at its end. Predict
    // the height they will leave behind so the scrollbar can fade out now.
    const leaving = Object.entries(next).filter(
      ([, row]) => row.phase === "out",
    );
    if (scroll && leaving.length > 0) {
      const gone = new Set(leaving.map(([slug]) => slug));
      const boxes = [...rowElements()].map(([slug, row]) => ({
        top: row.offsetTop,
        height: row.offsetHeight,
        leaving: gone.has(slug),
      }));
      announceScrollIntent(INDEX_SCROLL_ID, {
        contentHeight: scroll.scrollHeight - heightLeaving(boxes),
        holdMs: filterOutEndMs(timingRef.current, leaving.length, reduce) + 120,
      });
    }

    apply(next);
  };

  return (
    <WorkList
      works={shown}
      rowMotion={motion}
      onViewSwap={land}
      topControl={
        <div className="wd-work-controls">
          <Breadcrumb titled />
          <PageHeader className="wd-index-header" title="Work" hiddenFromMd />
          <div className="wd-work-pills" role="group" aria-label="Filter work">
            {filters.map((name) => (
              <button
                key={name}
                type="button"
                className="wd-work-pill touch-hit"
                aria-pressed={filter === name}
                onClick={() => select(name)}
              >
                {name}
              </button>
            ))}
          </div>
          <ViewSwitch />
        </div>
      }
    />
  );
}
