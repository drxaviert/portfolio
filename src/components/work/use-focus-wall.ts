import type {
  FocusEvent as ReactFocusEvent,
  PointerEvent as ReactPointerEvent,
  RefObject,
} from "react";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "@/lib/reduced-motion";
import { FocusWall } from "./focus-wall";
import { INDEX_SCROLL_ID } from "./work-index-ids";

/**
 * The focus wall of the grid view (focus-wall.ts) on the list in `viewRef`, and
 * the slug of the tile it has open. Off, it holds nothing and hears nothing.
 * `items` names what is mounted, in order: the wall reads the layout again when
 * it changes, and whenever the list changes size.
 */
export function useFocusWall(
  viewRef: RefObject<HTMLElement | null>,
  on: boolean,
  /** The pointer can hover; without one only the keyboard opens a tile. */
  hover: boolean,
  items: string,
) {
  const [current, setCurrent] = useState<string | null>(null);
  const wallRef = useRef<FocusWall | null>(null);

  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!on || !view) return;

    const wall = new FocusWall(view, setCurrent, prefersReducedMotion);
    wallRef.current = wall;
    const scroll = view.closest<HTMLElement>(`#${INDEX_SCROLL_ID}`);
    const onScroll = () => wall.scrolled();
    scroll?.addEventListener("scroll", onScroll, { passive: true });
    const resize =
      typeof ResizeObserver === "function"
        ? new ResizeObserver(() => wall.measure())
        : null;
    resize?.observe(view);

    return () => {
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

  return {
    current,
    /** Drops the hover and the focus: the drawer is on its way out. */
    reset,
    /** Spread on the element in `viewRef`. */
    hostProps: {
      onPointerMove: (event: ReactPointerEvent) => {
        // A finger on a hybrid laptop reports moves too: never for touch.
        if (event.pointerType === "touch" || !hover) return;
        wallRef.current?.move(event.clientX, event.clientY, event.timeStamp);
      },
      onPointerLeave: () => wallRef.current?.leave(),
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
