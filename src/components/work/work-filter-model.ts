import { FILTER_STAGGER_CAP, type RowMotion } from "./work-filter";

/**
 * One model for the filter's row motion (pf-3x9.75, pf-3x9.76).
 *
 * Every mounted row is in exactly one phase:
 *
 *   in       moving to rest (wd-work-soft); `present` once it arrives
 *   present  at rest
 *   out      moving to gone (wd-work-filter-out); unmounted once it arrives
 *
 * A filter click only changes the target set. `select` and `settle` derive
 * every transition from the phases, so an interrupt at any moment is not a case
 * of its own:
 *
 *   - a staying row keeps its phase; a wanted row that was `out` turns back to
 *     `in`, and a leaving row that was `in` turns to `out`. Motion retargets
 *     from what is painted (work-filter-motion.ts), so no pair of states cuts
 *   - a target row with no mounted row is mounted `in`, but only while no row
 *     is `out`, so a swap plays exit, then entrance
 *   - rows leave a phase when their motion reports it (`settle`), not on a timer
 *
 * Pure: the caller supplies the order and which rows are on screen.
 */
export type Phase = RowMotion["kind"] | "present";

export type RowState = { phase: Phase; i: number };
export type Rows = Readonly<Record<string, RowState>>;

/** Every slug at rest: the first render, and the server's. */
export function restingRows(slugs: readonly string[]): Rows {
  const rows: Record<string, RowState> = {};
  for (const slug of slugs) rows[slug] = { phase: "present", i: 0 };
  return rows;
}

/** The target changed. */
export function select(
  rows: Rows,
  target: readonly string[],
  order: readonly string[],
  visible: ReadonlySet<string> | null = null,
): Rows {
  const want = new Set(target);
  const next: Record<string, RowState> = { ...rows };
  const leaving: string[] = [];
  let changed = false;

  for (const slug of order) {
    const row = next[slug];
    if (!row) continue;
    if (want.has(slug)) {
      if (row.phase === "out") {
        next[slug] = { phase: "in", i: 0 };
        changed = true;
      }
    } else if (row.phase !== "out") {
      leaving.push(slug);
    }
  }

  // Bottom-up over the rows on screen, so the wave climbs; off-screen rows go
  // at step 0, unseen.
  let i = 0;
  for (const slug of [...leaving].reverse()) {
    const seen = !visible || visible.has(slug);
    next[slug] = {
      phase: "out",
      i: seen ? Math.min(i, FILTER_STAGGER_CAP) : 0,
    };
    if (seen) i += 1;
    changed = true;
  }

  return admit(changed ? next : rows, target, order);
}

/** A row's motion arrived: rest settles an `in` row, gone drops an `out` row. */
export function settle(
  rows: Rows,
  slug: string,
  reached: "rest" | "gone",
  target: readonly string[],
  order: readonly string[],
): Rows {
  const row = rows[slug];
  if (!row) return rows;

  const next: Record<string, RowState> = { ...rows };
  if (reached === "gone" && row.phase === "out") delete next[slug];
  else if (reached === "rest" && row.phase === "in") {
    next[slug] = { phase: "present", i: 0 };
  } else return rows;

  return admit(next, target, order);
}

/** Mount the target rows with no row, once nothing is still leaving. */
function admit(
  rows: Rows,
  target: readonly string[],
  order: readonly string[],
): Rows {
  if (Object.values(rows).some((row) => row.phase === "out")) return rows;

  const want = new Set(target);
  let next: Record<string, RowState> | null = null;
  let i = 0;
  for (const slug of order) {
    if (!want.has(slug) || rows[slug]) continue;
    next ??= { ...rows };
    next[slug] = { phase: "in", i: Math.min(i, FILTER_STAGGER_CAP) };
    i += 1;
  }

  return next ?? rows;
}

/** The rows to render, in list order. */
export function mounted<T extends { slug: string }>(
  works: readonly T[],
  rows: Rows,
): T[] {
  return works.filter((work) => rows[work.slug]);
}

/** The per-row motion the list renders (rows at rest have none). */
export function rowMotion(rows: Rows): Record<string, RowMotion> {
  const motion: Record<string, RowMotion> = {};
  for (const [slug, row] of Object.entries(rows)) {
    if (row.phase !== "present") motion[slug] = { kind: row.phase, i: row.i };
  }
  return motion;
}
