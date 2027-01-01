import { useCallback, useLayoutEffect, useRef, type RefObject } from "react";
import {
  armScrollReveal,
  type ScrollReveal,
} from "@/components/motion/scroll-reveal";
import "@/components/motion/scroll-reveal.css";
import { gridLaidOut } from "@/lib/index-view";
import { clearPlace, rowItems } from "./entrance-stagger";
import { useDrawerEntrance } from "./use-drawer-entrance";
import { INDEX_SCROLL_ID } from "./work-index-ids";

/**
 * The reveal on scroll (motion/scroll-reveal.ts) for the tiles of an index page's
 * grid: what a case study's blocks do, on the same trigger. The list does not
 * reveal; the reveal stays armed through it and takes up the tiles when the grid is
 * laid out.
 *
 * It moves the tile's own box, between the list item and the link. The item is the
 * entrance's, the filter's and the glide's, the link the focus wall's, so each keeps
 * its own transform and opacity and they add up. A tile on the timeline is taken out of
 * the entrance, which is for what is on screen at the open.
 *
 * `items` names what is mounted, in order, and `current` is the tile the visitor is
 * on. Its row clears as it opens, for the wall moves a row as one: no window opens and
 * no clip plays half faded.
 * Returns what to call once the layout was swapped (view-change.ts).
 */
export function useGridReveal(
  viewRef: RefObject<HTMLElement | null>,
  items: string,
  current: string | null,
): () => void {
  const revealRef = useRef<ScrollReveal | null>(null);

  const disarm = useCallback(() => {
    revealRef.current?.stop();
    revealRef.current = null;
  }, []);
  const arm = useCallback(
    (view: HTMLElement) => {
      disarm();
      const box = view.closest<HTMLElement>(`#${INDEX_SCROLL_ID}`);
      if (!box) return;
      revealRef.current = armScrollReveal(box, {
        on: gridLaidOut,
        onJoin(tile) {
          const item = tile.closest<HTMLElement>(".wd-work-row-item");
          if (item) clearPlace(item);
        },
      });
    },
    [disarm],
  );
  useDrawerEntrance(viewRef, {
    play: arm,
    reset: disarm,
    playOnRest: true,
    playLate: true,
  });

  const relaid = useCallback(() => revealRef.current?.relaid(), []);

  // Before paint, and before the filter's glide measures (use-row-glide.ts).
  const itemsRef = useRef(items);
  useLayoutEffect(() => {
    if (itemsRef.current === items) return;
    itemsRef.current = items;
    relaid();
  }, [items, relaid]);

  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!view || current === null) return;
    const all = rowItems(view);
    const top = all.find(
      ({ dataset }) => dataset.workSlug === current,
    )?.offsetTop;
    revealRef.current?.clear(
      all
        .filter((item) => item.offsetTop === top)
        .flatMap((item) => [
          ...item.querySelectorAll<HTMLElement>(".wd-work-tile"),
        ]),
    );
  }, [current, viewRef]);

  return relaid;
}
