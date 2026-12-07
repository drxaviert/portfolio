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
  filterLead,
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

/** Each mounted row's look right now, read before its motion is replaced. */
function rowLooks(rows: WorkMeta[]): Map<string, RowMotion["from"]> {
  const looks = new Map<string, RowMotion["from"]>();
  const scroll = document.getElementById(INDEX_SCROLL_ID);
  if (!scroll) return looks;

  scroll.querySelectorAll<HTMLElement>("[data-work-index]").forEach((row) => {
    const work = rows[Number(row.dataset.workIndex)];
    if (!work) return;

    const style = getComputedStyle(row);
    const blur = /blur(([d.]+)px)/.exec(style.filter);
    looks.set(work.slug, {
      opacity: Number(style.opacity),
      y:
        style.transform === "none"
          ? 0
          : new DOMMatrixReadOnly(style.transform).m42,
      blur: blur ? Number(blur[1]) : 0,
    });
  });

  return looks;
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
    timerRef.current = null;

    // Rows still mid-exit are on screen: they count as shown.
    const shownSlugs = new Set(shown.map((work) => work.slug));
    const leaving = new Set(
      [...shownSlugs].filter((slug) => !nextSlugs.has(slug)),
    );
    const arriving = new Set(
      [...nextSlugs].filter((slug) => !shownSlugs.has(slug)),
    );
    const looks = rowLooks(shown);
    const kept: Record<string, RowMotion> = {};
    const back: Record<string, RowMotion> = {};
    let backCount = 0;

    // Rows already in motion: one still leaving carries on untouched, one
    // wanted again fades back from where it is (never from 0), and one still
    // arriving carries on. A row that now has to leave starts from its look.
    for (const work of shown) {
      const current = motion[work.slug];
      if (!current) continue;
      if (current.kind === "out" && nextSlugs.has(work.slug)) {
        back[work.slug] = {
          kind: "back",
          i: 0,
          from: looks.get(work.slug),
        };
        backCount += 1;
      } else if (current.kind === "in" && leaving.has(work.slug)) {
        // Handled below as a new exit, from its current look.
      } else {
        kept[work.slug] = current;
      }
    }

    const newlyLeaving = new Set(
      [...leaving].filter((slug) => kept[slug]?.kind !== "out"),
    );
    const out = stagger(shown, newlyLeaving, "out");
    for (const slug of newlyLeaving) {
      if (out[slug] && motion[slug]) out[slug].from = looks.get(slug);
    }

    const outMs = reduce
      ? FILTER_REDUCED_MS
      : filterDuration(
          Math.max(leaving.size, 1),
          FILTER_OUT_MS,
          FILTER_OUT_STEP_MS,
        );
    // Arrivals overlap the exit: they mount now and wait out the lead.
    const lead = leaving.size > 0 && !reduce ? filterLead(outMs) : 0;
    const arrive = stagger(next, arriving, "in");
    for (const slug of arriving) arrive[slug].lead = lead;

    const settledMotion = { ...kept, ...back, ...out, ...arrive };
    const inCount =
      arriving.size +
      backCount +
      Object.values(kept).filter((item) => item.kind !== "out").length;
    const inMs = reduce
      ? FILTER_REDUCED_MS
      : filterDuration(inCount, FILTER_IN_MS, FILTER_IN_STEP_MS);

    // The scrollbar fades out ahead of an exit with nothing arriving, by the
    // height the leaving rows will take with them. Otherwise it re-measures
    // after the rows mount.
    const scroll = document.getElementById(INDEX_SCROLL_ID);
    if (leaving.size > 0 && arriving.size === 0 && scroll) {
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
    } else {
      measureAfterCommit.current = true;
    }

    // Leaving rows stay mounted (and inert) until the exit ends; arrivals are
    // mounted at once, beside them, and start 40% into it.
    setShown(
      leaving.size > 0
        ? works.filter(
            (work) => shownSlugs.has(work.slug) || nextSlugs.has(work.slug),
          )
        : next,
    );
    setMotion(settledMotion);

    const finish = () => {
      timerRef.current = null;
      setMotion({});
    };

    if (leaving.size > 0) {
      timerRef.current = window.setTimeout(() => {
        // Drop the leaving rows; arrivals and returning rows play on.
        setShown(next);
        setMotion((current) => {
          const rest: Record<string, RowMotion> = {};
          for (const [slug, item] of Object.entries(current)) {
            if (item.kind !== "out") rest[slug] = item;
          }
          return rest;
        });
        const left = Math.max(lead + inMs - outMs, 0);
        timerRef.current = inCount > 0 ? window.setTimeout(finish, left) : null;
      }, outMs);
      return;
    }

    timerRef.current = window.setTimeout(finish, inMs);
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
