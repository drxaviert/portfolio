import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { prefersReducedMotion } from "@/lib/reduced-motion";
import { INDEX_SCROLL_ID } from "./work-index-ids";
import { glideDeltas, playGlide } from "./row-glide";

type Glide = { cancel: () => void };
type Measured = { row: HTMLElement; top: number; height: number };

/** Every mounted row's on-screen top, and the row, by slug. */
function measure(): { view: DOMRect | null; rows: Map<string, Measured> } {
  const rows = new Map<string, Measured>();
  const scroll = document.getElementById(INDEX_SCROLL_ID);
  scroll?.querySelectorAll<HTMLElement>("li[data-work-slug]").forEach((row) => {
    const rect = row.getBoundingClientRect();
    rows.set(row.dataset.workSlug as string, {
      row,
      top: rect.top,
      height: rect.height,
    });
  });
  return { view: scroll?.getBoundingClientRect() ?? null, rows };
}

/**
 * The rows that stay glide to their new place when the mounted set changes
 * (row-glide.ts), instead of jumping when a row above them mounts or unmounts.
 *
 * Call `snapshot()` just before the state change that mounts or unmounts rows
 * (the DOM still has the old rows, and a glide still running is in the rect, so
 * an interrupted glide continues from where the row is painted); the layout
 * effect reads the new tops before paint and plays the difference. `key`
 * changes with the mounted set. Rects are viewport tops, so a scroll clamp or
 * scroll anchoring is part of the measured move, not a case of its own. A row
 * that is off screen before and after has nothing to show and does not glide;
 * one that was off screen before starts from the edge of the view. `fullMs` is
 * the length of a full move, asked for when a glide starts.
 */
export function useRowGlide(key: string, fullMs: () => number): () => void {
  const before = useRef<Map<string, Measured> | null>(null);
  const running = useRef(new Map<string, Glide>());
  const fullMsRef = useRef(fullMs);
  useLayoutEffect(() => {
    fullMsRef.current = fullMs;
  });

  const snapshot = useCallback(() => {
    before.current = measure().rows;
  }, []);

  useLayoutEffect(() => {
    const from = before.current;
    before.current = null;
    if (!from) return;

    // The new tops are measured without the old glides, which restart from
    // wherever the row was seen.
    for (const glide of running.current.values()) glide.cancel();
    running.current.clear();
    if (prefersReducedMotion()) return;

    const { view, rows: after } = measure();
    const fromTops = new Map<string, number>();
    const afterTops = new Map<string, number>();
    // A row that was far off screen starts from just past the edge: it slides
    // in from there, not across the whole list.
    for (const [slug, m] of from) {
      fromTops.set(
        slug,
        view
          ? Math.min(Math.max(m.top, view.top - m.height), view.bottom)
          : m.top,
      );
    }
    for (const [slug, m] of after) afterTops.set(slug, m.top);

    const outside = (m: Measured) =>
      !view || m.top > view.bottom || m.top + m.height < view.top;

    for (const [slug, delta] of glideDeltas(fromTops, afterTops)) {
      const was = from.get(slug)!;
      const now = after.get(slug)!;
      if (outside(was) && outside(now)) continue;
      const glide = playGlide(now.row, delta, fullMsRef.current());
      if (glide) running.current.set(slug, glide);
    }
  }, [key]);

  useEffect(() => {
    const glides = running.current;
    return () => {
      for (const glide of glides.values()) glide.cancel();
    };
  }, []);

  return snapshot;
}
