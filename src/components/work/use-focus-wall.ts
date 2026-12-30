import type { FocusEvent as ReactFocusEvent, RefObject } from "react";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { PointerSpot } from "@/lib/pointer-spot";
import { prefersReducedMotion } from "@/lib/reduced-motion";
import { FocusWall } from "./focus-wall";
import { INDEX_SCROLL_ID } from "./work-index-ids";

/**
 * The focus wall of the grid view (focus-wall.ts) on the list in `viewRef`, and
 * the slug of the tile it has open. Off, it holds nothing and hears nothing.
 * `items` names what is mounted, in order: the wall reads the layout again when
 * it changes, and whenever the list changes size. Where the pointer is comes from
 * pointer-spot.ts; `look` asks again after a change nothing here can hear.
 */
export function useFocusWall(
  viewRef: RefObject<HTMLElement | null>,
  on: boolean,
  items: string,
) {
  const [current, setCurrent] = useState<string | null>(null);
  const wallRef = useRef<FocusWall | null>(null);

  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!on || !view) return;

    const pointer = new PointerSpot((moved) => wallRef.current?.look(moved));
    const wall = new FocusWall(view, pointer, setCurrent, prefersReducedMotion);
    wallRef.current = wall;
    const unwatch = pointer.watch();
    const scroll = view.closest<HTMLElement>(`#${INDEX_SCROLL_ID}`);
    const onScroll = () => wall.scrolled(scroll?.scrollTop ?? 0);
    scroll?.addEventListener("scroll", onScroll, { passive: true });
    const resize =
      typeof ResizeObserver === "function"
        ? new ResizeObserver(() => wall.measure())
        : null;
    resize?.observe(view);

    return () => {
      unwatch();
      scroll?.removeEventListener("scroll", onScroll);
      resize?.disconnect();
      wall.dispose();
      wallRef.current = null;
      setCurrent(null);
    };
  }, [on, viewRef]);

  // Before the filter's own glide measures and before paint (use-row-glide.ts).
  const itemsRef = useRef(items);
  useLayoutEffect(() => {
    if (itemsRef.current === items) return;
    itemsRef.current = items;
    wallRef.current?.measure();
  }, [items]);

  const reset = useCallback(() => wallRef.current?.reset(), []);
  const look = useCallback(() => wallRef.current?.look(), []);

  return {
    current,
    /** Drops the hover and the focus: the drawer is on its way out. */
    reset,
    /** What is under the pointer may have changed: ask again. */
    look,
    /** Spread on the element in `viewRef`. */
    hostProps: {
      onFocus: (event: ReactFocusEvent) => {
        if (!event.target.matches(":focus-visible")) return;
        const item = event.target.closest<HTMLElement>("[data-work-slug]");
        if (item) wallRef.current?.focus(item.dataset.workSlug ?? null);
      },
      onBlur: (event: ReactFocusEvent) => {
        const next = event.relatedTarget;
        if (next instanceof Node && event.currentTarget.contains(next)) return;
        wallRef.current?.focus(null);
      },
    },
  };
}
