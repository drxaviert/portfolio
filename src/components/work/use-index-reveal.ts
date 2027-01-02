import { useCallback, useLayoutEffect, useRef, type RefObject } from "react";
import {
  armScrollReveal,
  type ScrollReveal,
} from "@/components/motion/scroll-reveal";
import "@/components/motion/scroll-reveal.css";
import { clearPlace, rowItems } from "./entrance-stagger";
import { useDrawerEntrance } from "./use-drawer-entrance";
import { INDEX_SCROLL_ID } from "./work-index-ids";

const TILE = ".wd-work-tile";

/**
 * The reveal on scroll (motion/scroll-reveal.ts) for the items of an index page, as
 * tiles or as rows: what a case study's blocks do, on the same trigger. A row is
 * clear sooner than a tile (`--wd-scrub-end-row`, entrance.css).
 *
 * It moves the item's own box, between the list item and the link. The item is the
 * entrance's, the filter's and the glide's, the link the focus wall's, so each keeps
 * its own transform and opacity and they add up. An item on the timeline is taken out
 * of the entrance, which is for what is on screen at the open.
 *
 * `items` names what is mounted, in order, and `current` is the tile the visitor has
 * open. Its row clears as it opens, for the wall moves a row as one: no window opens
 * and no clip plays half faded. In the list, a row the mouse is on clears.
 * Returns what to call once the layout was swapped (view-change.ts).
 */
export function useIndexReveal(
  viewRef: RefObject<HTMLElement | null>,
  items: string,
  grid: boolean,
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

  // Before paint, and before the filter's glide measures (use-row-glide.ts).
  const itemsRef = useRef(items);
  useLayoutEffect(() => {
    if (itemsRef.current === items) return;
    itemsRef.current = items;
    revealRef.current?.relaid();
  }, [items]);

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
        .flatMap((item) => [...item.querySelectorAll<HTMLElement>(TILE)]),
    );
  }, [current, viewRef]);

  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!view || grid) return;

    const onOver = ({ target, pointerType }: PointerEvent) => {
      if (pointerType === "touch") return;
      const tile = (target as Element)
        .closest(".wd-work-row-item")
        ?.querySelector<HTMLElement>(TILE);
      if (tile) revealRef.current?.clear([tile]);
    };
    view.addEventListener("pointerover", onOver);

    return () => view.removeEventListener("pointerover", onOver);
  }, [grid, viewRef]);

  // Nothing of the old layout counts in the new one, which is not painted yet.
  return useCallback(() => {
    const view = viewRef.current;
    if (!view || !revealRef.current) return;
    arm(view);
    revealRef.current.relaid();
  }, [arm, viewRef]);
}
