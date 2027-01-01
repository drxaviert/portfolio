import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { rectZoom } from "@/components/home/layout-zoom";
import { prefersReducedMotion } from "@/lib/reduced-motion";
import { INDEX_SCROLL_ID } from "./work-index-ids";
import {
  glideDeltas,
  playGlide,
  playResize,
  type Point,
  resizeScale,
} from "./row-glide";

type Glide = { cancel: () => void };
type Measured = {
  row: HTMLElement;
  left: number;
  top: number;
  height: number;
  /** A grid tile's picture; a list draws none on a desktop. */
  picture: HTMLElement | null;
  /** Its height on screen, 0 for none. */
  pictureHeight: number;
};

const CAPTIONS = ".wd-work-title, .wd-work-role, .wd-work-year";

/** Every mounted row's on-screen corner, and the row, by slug. */
function measure(): {
  view: DOMRect | null;
  zoom: number;
  rows: Map<string, Measured>;
} {
  const rows = new Map<string, Measured>();
  const scroll = document.getElementById(INDEX_SCROLL_ID);
  scroll?.querySelectorAll<HTMLElement>("li[data-work-slug]").forEach((row) => {
    const rect = row.getBoundingClientRect();
    const picture = row.querySelector<HTMLElement>(".media-thumb");
    rows.set(row.dataset.workSlug as string, {
      row,
      left: rect.left,
      top: rect.top,
      height: rect.height,
      picture,
      pictureHeight: picture?.getBoundingClientRect().height ?? 0,
    });
  });
  const view = scroll?.getBoundingClientRect() ?? null;

  return { view, zoom: scroll && view ? rectZoom(scroll, view) : 1, rows };
}

/**
 * The rows that stay glide to their new place when the mounted set changes
 * (row-glide.ts), instead of jumping when a row above them mounts or unmounts.
 *
 * Call `snapshot()` just before the state change that mounts or unmounts rows
 * (the DOM still has the old rows, and a glide still running is in the rect, so
 * an interrupted glide continues from where the row is painted); the layout
 * effect reads the new corners before paint and plays the difference. `key`
 * changes with the mounted set. Rects are the viewport's (screen px, under the
 * drawer's --fit zoom, which the glide divides by), so a scroll clamp or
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

    const { view, zoom, rows: after } = measure();
    const starts = new Map<string, Point>();
    const ends = new Map<string, Point>();
    // A row that was far off screen starts from just past the edge: it slides
    // in from there, not across the whole list.
    for (const [slug, m] of from) {
      starts.set(slug, {
        x: m.left / zoom,
        y:
          (view
            ? Math.min(Math.max(m.top, view.top - m.height), view.bottom)
            : m.top) / zoom,
      });
    }
    for (const [slug, m] of after) {
      ends.set(slug, { x: m.left / zoom, y: m.top / zoom });
    }

    const outside = (m: Measured) =>
      !view || m.top > view.bottom || m.top + m.height < view.top;

    const deltas = glideDeltas(starts, ends);
    const ms = fullMsRef.current();
    for (const [slug, now] of after) {
      const was = from.get(slug);
      if (!was || (outside(was) && outside(now))) continue;
      const delta = deltas.get(slug);
      const scale = resizeScale(was.pictureHeight, now.pictureHeight);
      const resized = scale !== 1 && now.picture !== null;
      const glides = [
        delta ? playGlide(now.row, delta, ms, resized) : null,
        ...(resized
          ? playResize(
              now.picture!,
              now.row.querySelectorAll<HTMLElement>(CAPTIONS),
              scale,
              // The layout's: the rect has the reveal's scale in it too.
              now.picture!.offsetHeight,
              ms,
            )
          : []),
      ].filter((glide) => glide !== null);
      if (glides.length > 0) {
        running.current.set(slug, {
          cancel: () => glides.forEach((glide) => glide.cancel()),
        });
      }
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
