"use client";

import { useEffect, useEffectEvent } from "react";
import type { RefObject } from "react";
import { spendPress } from "./press";

/**
 * Closes a small layer (a menu, a popover row) on a press anywhere outside it.
 * The layer goes at once, on the press, and the press is spent on that: its
 * click does not reach what is underneath (press.ts). A scroll or a drag that
 * begins outside closes the layer and carries on.
 *
 * `inside` is the layer and the control that opens it, which toggles by itself.
 */
export function useLightDismiss(
  open: boolean,
  inside: readonly RefObject<Element | null>[],
  onDismiss: () => void,
): void {
  const isInside = useEffectEvent((target: EventTarget | null) =>
    inside.some((ref) => ref.current?.contains(target as Node | null)),
  );
  const dismiss = useEffectEvent(onDismiss);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: PointerEvent) => {
      if (isInside(event.target)) return;

      spendPress();
      dismiss();
    };

    // Capture: nothing under the layer can hide the press from it.
    document.addEventListener("pointerdown", onPointerDown, true);

    return () =>
      document.removeEventListener("pointerdown", onPointerDown, true);
  }, [open]);
}
