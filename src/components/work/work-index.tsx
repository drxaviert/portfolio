"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { WorkMeta } from "@/lib/work";
import { Breadcrumb } from "./breadcrumb";
import {
  FILTER_IN_MS,
  FILTER_IN_STEP_MS,
  FILTER_OUT_MS,
  FILTER_OUT_STEP_MS,
  FILTER_REDUCED_MS,
  FILTER_STAGGER_CAP,
  FILTERS,
  type Filter,
  type RowMotion,
  filterDuration,
  filterWork,
} from "./work-filter";
import { INDEX_SCROLL_ID } from "./work-index-ids";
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
function visibleSlugs(rows: WorkMeta[]): Set<string> | null {
  const scroll = document.getElementById(INDEX_SCROLL_ID);
  if (!scroll) return null;

  const view = scroll.getBoundingClientRect();
  const seen = new Set<string>();

  scroll.querySelectorAll<HTMLElement>("[data-work-index]").forEach((row) => {
    const rect = row.getBoundingClientRect();
    const work = rows[Number(row.dataset.workIndex)];

    if (work && rect.bottom > view.top && rect.top < view.bottom) {
      seen.add(work.slug);
    }
  });

  return seen;
}

/**
 * Stagger steps for the rows that change, capped. In runs top-down. Out runs
 * bottom-up, counted over the rows on screen only, so the last visible row
 * leaves first and the wave climbs; rows off screen go at step 0, unseen.
 */
function stagger(
  rows: WorkMeta[],
  changed: Set<string>,
  kind: RowMotion["kind"],
): Record<string, RowMotion> {
  const motion: Record<string, RowMotion> = {};
  const visible = kind === "out" ? visibleSlugs(rows) : null;
  const order = kind === "out" ? [...rows].reverse() : rows;
  let i = 0;

  for (const row of order) {
    if (visible && !visible.has(row.slug) && changed.has(row.slug)) {
      motion[row.slug] = { kind, i: 0 };
      continue;
    }
    if (!changed.has(row.slug)) continue;
    motion[row.slug] = { kind, i: Math.min(i, FILTER_STAGGER_CAP) };
    i += 1;
  }

  return motion;
}

/**
 * The /work index: one list of case studies inside the drawer panel, under the
 * nav. The list owns its own scroll container and the hover thumbnail; this
 * wrapper keeps the drawer's stable `INDEX_TITLE_ID` import and puts the shared
 * Breadcrumb ("Home / Work") and the filter pills at the top of the list.
 *
 * One pill is selected at a time (All, Curated, Web, Motion/3D) and reads as
 * filled; each study shows under the pills it is tagged with. Leaving rows stay mounted while they rise and fade out, and are dropped once
 * the last one is gone; arriving rows mount at once and play the list's own
 * entrance (rise out of a blur), both staggered top-down.
 */
export function WorkIndex({ works }: { works: WorkMeta[] }) {
  const [filter, setFilter] = useState<Filter>(rememberedFilter);
  const [shown, setShown] = useState(() => filterWork(works, rememberedFilter));
  const [motion, setMotion] = useState<Record<string, RowMotion>>({});
  const timerRef = useRef<number | null>(null);
  const measureAfterCommit = useRef(false);
  // When the running entrance's last row finishes (performance.now clock).
  const inEndRef = useRef(0);

  // Arriving rows are in the DOM by this commit: re-measure before paint so the
  // scrollbar's fade-in starts on the click's own frame, not a ResizeObserver
  // frame later.
  useLayoutEffect(() => {
    if (!measureAfterCommit.current) return;
    measureAfterCommit.current = false;
    announceScrollIntent(INDEX_SCROLL_ID, {});
  }, [shown]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const select = (value: Filter) => {
    if (value === filter) return;
    const next = filterWork(works, value);
    const nextSlugs = new Set(next.map((work) => work.slug));
    const reduce = prefersReducedMotion();

    setFilter(value);
    remember(value);
    if (timerRef.current) window.clearTimeout(timerRef.current);

    // Rows still mid-exit are on screen: they count as shown.
    const leaving = new Set(
      shown.map((work) => work.slug).filter((slug) => !nextSlugs.has(slug)),
    );

    // Rows that are not settled on screen (new, or still mid-exit and wanted
    // again) play the entrance once the exit is done.
    const settled = new Set(
      shown
        .filter((work) => motion[work.slug]?.kind !== "out")
        .map((work) => work.slug),
    );
    const arriving = new Set(
      next.map((work) => work.slug).filter((slug) => !settled.has(slug)),
    );

    // Rows still mid-entrance that this filter keeps: their animation must run
    // out. Dropping their motion would snap them to full opacity (a pop).
    const carried: Record<string, RowMotion> = {};
    for (const work of shown) {
      const row = motion[work.slug];
      if (row?.kind === "in" && nextSlugs.has(work.slug)) {
        carried[work.slug] = row;
      }
    }
    const hasCarried = Object.keys(carried).length > 0;
    const carriedLeft = () =>
      hasCarried ? Math.max(0, inEndRef.current - performance.now()) : 0;
    const settle = (ms: number) => {
      inEndRef.current = Math.max(inEndRef.current, performance.now() + ms);
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        setMotion({});
      }, ms);
    };
    const enter = () => {
      measureAfterCommit.current = true;
      setShown(next);
      setMotion({ ...carried, ...stagger(next, arriving, "in") });
      settle(
        Math.max(
          carriedLeft(),
          reduce
            ? FILTER_REDUCED_MS
            : filterDuration(arriving.size, FILTER_IN_MS, FILTER_IN_STEP_MS),
        ),
      );
    };

    // A row still entering that this filter drops gets no exit: it would start
    // from full opacity (a flash, or for a row not yet painted, a pop). It goes
    // at once; only the rows that were settled play the exit.
    const entering = new Set(
      shown
        .filter(
          (work) =>
            motion[work.slug]?.kind === "in" && !nextSlugs.has(work.slug),
        )
        .map((work) => work.slug),
    );
    const exiting = new Set([...leaving].filter((slug) => !entering.has(slug)));

    if (exiting.size > 0) {
      const outMs = reduce
        ? FILTER_REDUCED_MS
        : filterDuration(exiting.size, FILTER_OUT_MS, FILTER_OUT_STEP_MS);

      // Rows leave over `outMs` but only drop out of layout at its end. Predict
      // the height they will leave behind so the scrollbar can fade out now.
      const scroll = document.getElementById(INDEX_SCROLL_ID);
      if (scroll) {
        let removed = 0;
        scroll
          .querySelectorAll<HTMLElement>("[data-work-index]")
          .forEach((row) => {
            const work = shown[Number(row.dataset.workIndex)];
            if (work && leaving.has(work.slug)) removed += row.offsetHeight;
          });
        announceScrollIntent(INDEX_SCROLL_ID, {
          contentHeight: scroll.scrollHeight - removed,
          holdMs: outMs + 120,
        });
      }

      const out = { ...carried, ...stagger(shown, exiting, "out") };
      for (const work of shown) {
        // A row already leaving keeps its running exit (a new delay would
        // restart it from full opacity); one wanted again mid-exit finishes
        // its exit, then enters with the rest.
        if (motion[work.slug]?.kind === "out") {
          out[work.slug] = motion[work.slug];
        }
      }
      if (entering.size > 0) {
        setShown(shown.filter((work) => !entering.has(work.slug)));
      }
      setMotion(out);
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        // Out, then in: a swap mounts its arrivals only after the exit.
        if (arriving.size > 0) enter();
        else {
          setShown(next);
          setMotion(carried);
          if (hasCarried) settle(carriedLeft());
        }
      }, outMs);
      return;
    }

    enter();
  };

  return (
    <WorkList
      works={shown}
      rowMotion={motion}
      topControl={
        <div className="wd-work-controls">
          <Breadcrumb />
          <div className="wd-work-pills" role="group" aria-label="Filter work">
            {FILTERS.map((name) => (
              <button
                key={name}
                type="button"
                className="wd-work-pill"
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
