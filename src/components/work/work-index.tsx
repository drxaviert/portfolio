"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { WorkMeta } from "@/lib/work";
import { Breadcrumb } from "./breadcrumb";
import {
  FILTER_OUT_MS,
  FILTER_OUT_STEP_MS,
  FILTER_REDUCED_MS,
  FILTER_STAGGER_CAP,
  FILTERS,
  type Filter,
  filterWork,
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
import { useRowGlide } from "./use-row-glide";
import { PageHeader } from "./page-header";
import { INDEX_SCROLL_ID, INDEX_TITLE_ID } from "./work-index-ids";
import { announceScrollIntent } from "@/components/ui/overlay-scrollbar";
import { WorkList } from "./work-list";
import "./work-index.css";

export { INDEX_SCROLL_ID, INDEX_TITLE_ID } from "./work-index-ids";

/**
 * The pill's last state, kept for the session's client navigation: closing the
 * drawer to Home and opening Work again remounts the index with it. A reload
 * starts on again, which is also what the server renders.
 */
let rememberedFilter: Filter = "All";

function remember(value: Filter) {
  rememberedFilter = value;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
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
 * filled; each study shows under the pills it is tagged with. The rows' motion
 * is one model (work-filter-model.ts) played by one engine
 * (work-filter-motion.ts): leaving rows stay mounted while they rise and fade
 * out, arriving rows mount after the last one is gone, the rows that stay glide
 * to their new place (use-row-glide.ts), and a click that lands mid-motion
 * retargets every row from what is on screen.
 */
export function WorkIndex({ works }: { works: WorkMeta[] }) {
  const [filter, setFilter] = useState<Filter>(rememberedFilter);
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
  const snapshot = useRowGlide(key);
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
    engineRef.current?.sync(motion, rowElements());

    // Arriving rows are in the DOM by this commit: re-measure so the
    // scrollbar's fade-in starts on the click's own frame.
    const fresh = shown.some((work) => !seenRef.current.has(work.slug));
    seenRef.current = new Set(shown.map((work) => work.slug));
    if (fresh) announceScrollIntent(INDEX_SCROLL_ID, {});
  }, [motion, shown]);

  const select = (value: Filter) => {
    if (value === filter) return;
    const nextTarget = filterWork(works, value).map((work) => work.slug);
    const reduce = prefersReducedMotion();

    setFilter(value);
    remember(value);
    targetRef.current = nextTarget;

    const next = selectRows(rowsRef.current, nextTarget, order, visibleSlugs());

    // Rows leave over the exit but only drop out of layout at its end. Predict
    // the height they will leave behind so the scrollbar can fade out now.
    const scroll = document.getElementById(INDEX_SCROLL_ID);
    const leaving = Object.entries(next).filter(
      ([, row]) => row.phase === "out",
    );
    if (scroll && leaving.length > 0) {
      const gone = new Set(leaving.map(([slug]) => slug));
      let removed = 0;
      rowElements().forEach((row, slug) => {
        if (gone.has(slug)) removed += row.offsetHeight;
      });
      const outMs = reduce
        ? FILTER_REDUCED_MS
        : FILTER_OUT_MS +
          Math.min(leaving.length - 1, FILTER_STAGGER_CAP) * FILTER_OUT_STEP_MS;
      announceScrollIntent(INDEX_SCROLL_ID, {
        contentHeight: scroll.scrollHeight - removed,
        holdMs: outMs + 120,
      });
    }

    apply(next);
  };

  return (
    <WorkList
      works={shown}
      rowMotion={motion}
      topControl={
        <div className="wd-work-controls">
          <Breadcrumb titled />
          <PageHeader
            className="wd-index-header"
            title="Work"
            titleId={INDEX_TITLE_ID}
            hiddenFromMd
          />
          <div className="wd-work-pills" role="group" aria-label="Filter work">
            {FILTERS.map((name) => (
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
        </div>
      }
    />
  );
}
