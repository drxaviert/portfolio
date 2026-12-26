"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
} from "react";
import { readMs, readToken } from "@/lib/motion-tokens";
import { prefersReducedMotion } from "@/lib/reduced-motion";

/** The row's press area reaches this far above and below its dots. */
const SPOT_PX = 22;

/**
 * The lightbox's row of dots, which stands half way between the picture and the
 * bottom of the screen (media-zoom.css) and so moves with a piece of another
 * height. The stylesheet says where it stands, at every size and on every
 * resize; this is the two things that follow from its moving.
 *
 * It glides: a step starts the row where it was drawn and lets it go to its new
 * place on the dots' own clock. Another step on the way starts from there.
 *
 * And a press stays good: the next click on the same spot, with the pointer not
 * moved, is meant for the row even if the row has left. Without that, a second
 * click for "next" would land on the picture and close the lightbox.
 */
export function useDotsRow({
  open,
  rootRef,
  place,
}: {
  open: boolean;
  rootRef: RefObject<HTMLElement | null>;
  /** Changes with every step. */
  place: number;
}) {
  const rowRef = useRef<HTMLDivElement>(null);
  const glideRef = useRef<Animation | null>(null);
  const leftRef = useRef<{ top: number; ms: number; ease: string } | null>(
    null,
  );
  const spotRef = useRef<{ x: number; y: number } | null>(null);

  /** Call before a step: notes where the row stands. */
  const leave = useCallback(() => {
    const row = rowRef.current;
    // Steps that share a render leave from the same place.
    if (!row || leftRef.current) return;
    leftRef.current = {
      top: row.offsetTop,
      ms: readMs("--pd-duration", row) ?? 220,
      ease: readToken("--pd-ease", row) || "ease-out",
    };
  }, []);

  useLayoutEffect(() => {
    const row = rowRef.current;
    const left = leftRef.current;
    leftRef.current = null;
    if (!row || !left || prefersReducedMotion()) return;

    // What the last glide still had to go, read before it is dropped.
    const running = glideRef.current?.playState === "running";
    const rest = running
      ? new DOMMatrixReadOnly(getComputedStyle(row).transform).m42
      : 0;
    glideRef.current?.cancel();
    glideRef.current = null;

    const from = left.top + rest - row.offsetTop;
    if (Math.abs(from) < 0.5) return;
    glideRef.current = row.animate(
      [{ transform: `translateY(${from}px)` }, { transform: "none" }],
      { duration: left.ms, easing: left.ease },
    );
  }, [place]);

  const setSpot = useCallback(
    (spot: { x: number; y: number } | null) => {
      spotRef.current = spot;
      rootRef.current?.toggleAttribute("data-on-dots", spot !== null);
    },
    [rootRef],
  );

  // The next lightbox has not been pressed yet.
  useEffect(() => {
    if (!open) spotRef.current = null;
  }, [open]);

  /** A pointer event in the lightbox: a pointer that goes elsewhere lets go. */
  const follow = useCallback(
    ({ clientX, clientY }: PointerEvent) => {
      const spot = spotRef.current;
      if (spot && Math.hypot(clientX - spot.x, clientY - spot.y) > SPOT_PX) {
        setSpot(null);
      }
    },
    [setSpot],
  );

  /** A click, before anything has acted on it: one on the row is remembered. */
  const note = useCallback(
    ({ target, detail, clientX, clientY }: MouseEvent) => {
      // A screen reader's or a keyboard's click has no place (`detail` 0).
      if (detail > 0 && rowRef.current?.contains(target as Node)) {
        setSpot({ x: clientX, y: clientY });
      }
    },
    [setSpot],
  );

  /**
   * The step a click beside the row was meant for: back, on, or 0 on the current
   * dot. Null when it was not meant for the row.
   */
  const stepMeant = useCallback(
    ({ clientX }: MouseEvent): -1 | 0 | 1 | null => {
      if (!spotRef.current) return null;
      // The row never moves sideways, so the click still falls on one side of the
      // current dot, or on it.
      const side = [
        ...(rowRef.current?.querySelectorAll<HTMLElement>("[data-by]") ?? []),
      ].find((button) => {
        const { left, right } = button.getBoundingClientRect();
        return clientX >= left && clientX <= right;
      });
      if (!side) return 0;
      return side.dataset.by === "1" ? 1 : -1;
    },
    [],
  );

  return { rowRef, leave, follow, note, stepMeant };
}
