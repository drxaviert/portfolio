import { readMs, readToken } from "@/lib/motion-tokens";
import type { WorkMeta } from "@/lib/work";

/** The study every filter leaves in place, at the top of the list. */
export const PINNED_SLUG = "work-playground";

/** The one role the index can toggle. */
export const MOTION_3D = "Motion/3D";

/** The index's pills, in order; "All" is the default. */
export const FILTERS = ["All", "Curated", "Web", MOTION_3D] as const;
export type Filter = (typeof FILTERS)[number];

/** The rows the index shows: all of them, or those carrying the tag. */
export function filterWork(works: WorkMeta[], filter: Filter): WorkMeta[] {
  if (filter === "All") return works;

  return works.filter((work) => work.tags.includes(filter));
}

/** The pills worth showing: one that would empty the list is left out. */
export function filtersFor(works: WorkMeta[]): Filter[] {
  return FILTERS.filter(
    (filter) => filter === "All" || filterWork(works, filter).length > 0,
  );
}

/** A row's part in a filter change: leaving, or arriving, `i` rows after the first. */
export type RowMotion = { kind: "out" | "in"; i: number };

/** Everything a filter change is timed by. Durations and steps in ms. */
export type FilterTiming = {
  outMs: number;
  outStepMs: number;
  inMs: number;
  inStepMs: number;
  /** Rows past this many share its delay, so a long list never waits on its tail. */
  cap: number;
  /** The rows that stay, moving a full row's height or more (row-glide.ts). */
  glideMs: number;
  /** One opacity pass, for either direction. */
  reducedMs: number;
  /** The defocus a row leaves into and arrives out of, px; 0 on a touch screen. */
  blurPx: number;
};

/**
 * The desktop's timing, for a detached list and the tests. The source is
 * entrance.css (`--wd-filter-*` on `.wd-reader-panel`, with a phone's own);
 * work-filter.test.ts keeps the two equal.
 */
export const FILTER_TIMING: FilterTiming = {
  outMs: 240,
  outStepMs: 16,
  inMs: 400,
  inStepMs: 40,
  cap: 6,
  glideMs: 600,
  reducedMs: 150,
  blurPx: 8,
};

/** The timing in force on `list` right now, from the panel's tokens. */
export function readFilterTiming(list: Element | null): FilterTiming {
  if (!list) return FILTER_TIMING;

  const cap = Number.parseInt(readToken("--wd-index-enter-cap", list), 10);
  const defocus = readToken("--wd-defocus-out", list);

  return {
    outMs: readMs("--wd-filter-out-duration", list) ?? FILTER_TIMING.outMs,
    outStepMs: readMs("--wd-filter-out-step", list) ?? FILTER_TIMING.outStepMs,
    inMs: readMs("--wd-filter-in-duration", list) ?? FILTER_TIMING.inMs,
    inStepMs: readMs("--wd-filter-in-step", list) ?? FILTER_TIMING.inStepMs,
    cap: Number.isFinite(cap) ? cap : FILTER_TIMING.cap,
    glideMs:
      readMs("--wd-filter-glide-duration", list) ?? FILTER_TIMING.glideMs,
    reducedMs: readMs("--duration-short-3", list) ?? FILTER_TIMING.reducedMs,
    blurPx: defocus === "none" ? 0 : (blurOf(defocus) ?? FILTER_TIMING.blurPx),
  };
}

/** The radius of a `blur(8px)`, or null when the filter has none. */
export function blurOf(filter: string): number | null {
  const radius = /blur\(([\d.]+)px\)/.exec(filter)?.[1];

  return radius === undefined ? null : Number(radius);
}

/** When the last of `rows` leaving rows is gone, ms after the click. */
export function filterOutEndMs(
  timing: FilterTiming,
  rows: number,
  reduced: boolean,
): number {
  if (reduced) return timing.reducedMs;

  return timing.outMs + Math.min(rows - 1, timing.cap) * timing.outStepMs;
}
