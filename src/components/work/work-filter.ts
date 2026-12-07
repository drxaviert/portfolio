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

/** A row's part in a filter change: leaving, or arriving, at stagger step i. */
export type RowMotion = {
  kind: "out" | "in" | "back";
  i: number;
  /** In only: ms the entrance waits so it overlaps the exit (a crossfade). */
  lead?: number;
  /**
   * Out and back: the row's look at the click, so a row interrupted mid-way
   * continues from where it is instead of snapping to the keyframe's start.
   */
  from?: { opacity: number; y: number; blur: number };
};

/**
 * The filter's timing (work-list.css plays it). Out is quicker than in, and
 * both stagger top-down, capped so a long list never waits on its tail.
 */
export const FILTER_OUT_MS = 360;
export const FILTER_OUT_STEP_MS = 24;
export const FILTER_IN_MS = 700;
export const FILTER_IN_STEP_MS = 40;
export const FILTER_STAGGER_CAP = 10;
export const FILTER_REDUCED_MS = 150;
/** Arrivals start this far into the exit, so the two overlap. */
export const FILTER_CROSSFADE_AT = 0.4;

/** How long arrivals wait when the exit takes outMs. */
export function filterLead(outMs: number): number {
  return Math.round(outMs * FILTER_CROSSFADE_AT);
}

/** The inline custom properties a row's filter motion reads (work-list.css). */
export function rowMotionVars(
  motion: RowMotion | undefined,
): Record<string, string | number> | undefined {
  if (!motion) return undefined;

  const vars: Record<string, string | number> = {
    "--work-filter-i": motion.i,
    "--work-filter-lead": `${motion.lead ?? 0}ms`,
  };

  if (motion.from) {
    vars["--work-filter-o"] = motion.from.opacity;
    vars["--work-filter-y"] = `${motion.from.y}px`;
    vars["--work-filter-b"] = `${motion.from.blur}px`;
  }

  return vars;
}

/** When the last staggered row finishes. */
export function filterDuration(
  count: number,
  ms: number,
  step: number,
): number {
  return ms + Math.min(Math.max(count - 1, 0), FILTER_STAGGER_CAP) * step;
}
