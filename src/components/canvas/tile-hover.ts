import type { RefObject } from "react";
import { hoverIntentReady, hoverValue, retargetHover } from "./hover";
import type { CanvasItem } from "./infinite-canvas";
import { projectLabel } from "./items";
import type { CanvasTransition, Plane } from "./media-types";
import { markPerf, perfEnabled } from "./perf";

/** Gap the hover tag keeps from the canvas's right and bottom edges. */
const HOVER_LABEL_INSET = 12;
/**
 * During a close the featured plane is the one leaving the focus. It must
 * paint after every sibling for the whole shrink, or a sibling whose plane
 * overlaps the large focus rect can cover the media being closed.
 */
const CLOSE_TARGET_RENDER_ORDER = 2;

export type TileHoverEnv = {
  items: CanvasItem[];
  planes: () => Plane[];
  containerRef: RefObject<HTMLDivElement | null>;
  labelRef: RefObject<HTMLSpanElement | null>;
  pausedRef: RefObject<boolean>;
  introEnded: () => boolean;
  transition: () => CanvasTransition;
  leaving: () => boolean;
  reduced: () => boolean;
  planeAt: (x: number, y: number) => Plane | null;
  warm: (itemIndex: number) => void;
  wake: () => void;
  /** The keyboard selection, which borrows the same lift. */
  keyboardSelected: () => boolean;
  focusedPlane: () => Plane | null;
  gliding: () => boolean;
  /** A moving pointer ends keyboard mode. */
  clearKeyboardFocus: () => void;
  /** The same, without waking the loop: the canvas is being paused. */
  dropKeyboardFocus: () => void;
};

/**
 * The pointer hover lift with its delayed cursor and tag (pf-h2p.59). The tween
 * maths is in hover.ts; this owns which plane is lifted.
 */
export function createTileHover(env: TileHoverEnv) {
  /** Pointer hover, sampled once per frame through the inverse lens. */
  let hoverPoint: { x: number; y: number } | null = null;
  let hoverDirty = false;
  let hoverWasAllowed = false;
  let hoveredPlane: Plane | null = null;
  /** The tile the pointer is resting on, waiting out the 200ms intent. */
  let hoverIntentPlane: Plane | null = null;
  let hoverIntentAt = 0;

  function setHoverCursor(active: boolean): void {
    const surface = env.containerRef.current;

    if (!surface) return;

    if (active) surface.dataset.hover = "true";
    else delete surface.dataset.hover;
  }

  /** The tag's size, measured when its text changes. */
  let hoverLabelWidth = 0;
  let hoverLabelHeight = 0;

  /**
   * Show or hide the pointer tag. Showing names the plane's project (the
   * viewer chip's label) and re-clamps, since the name sets the tag's width.
   */
  function setHoverLabel(visible: boolean, plane?: Plane | null): void {
    const label = env.labelRef.current;

    if (!label) return;

    if (!visible) {
      delete label.dataset.visible;
      return;
    }

    const item = plane ? env.items[plane.itemIndex] : undefined;
    if (item) {
      const text = projectLabel(item.project);
      if (label.textContent !== text) {
        label.textContent = text;
        hoverLabelWidth = label.offsetWidth;
        hoverLabelHeight = label.offsetHeight;
      }
    }
    if (hoverPoint) positionHoverLabel(hoverPoint.x, hoverPoint.y);
    label.dataset.visible = "true";
  }

  /** Move the tag with the pointer, clamped inside the canvas surface. */
  function positionHoverLabel(clientX: number, clientY: number): void {
    const surface = env.containerRef.current;
    const label = env.labelRef.current;

    if (!surface || !label) return;

    const rect = surface.getBoundingClientRect();
    const x = Math.min(
      Math.max(0, clientX - rect.left + 14),
      Math.max(0, rect.width - hoverLabelWidth - HOVER_LABEL_INSET),
    );
    const y = Math.min(
      Math.max(0, clientY - rect.top + 18),
      Math.max(0, rect.height - hoverLabelHeight - HOVER_LABEL_INSET),
    );

    label.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  }

  /** Leaving or changing tiles cancels a pending intent immediately. */
  function cancelHoverIntent(): void {
    hoverIntentPlane = null;
    setHoverLabel(false);
    setHoverCursor(false);
  }

  /**
   * One raycast per frame at the last pointer position, through the inverse
   * lens. Only the idle state hovers; each plane's tween retargets from its
   * current value so fast passes and interruptions never jump. Keyboard
   * focus borrows the same lift, so the selected tile is the lifted one.
   */
  function updateHover(now: number, moving: boolean): boolean {
    const keyboard =
      !env.leaving() &&
      env.keyboardSelected() &&
      env.introEnded() &&
      env.transition().phase === "idle" &&
      !env.pausedRef.current;
    const allowed =
      !env.leaving() &&
      !keyboard &&
      !env.gliding() &&
      env.introEnded() &&
      env.transition().phase === "idle" &&
      !env.pausedRef.current &&
      !moving;

    if (allowed !== hoverWasAllowed) {
      hoverWasAllowed = allowed;
      hoverDirty = true;
    }

    if (hoverDirty) {
      hoverDirty = false;

      const next = keyboard
        ? env.focusedPlane()
        : allowed && hoverPoint
          ? env.planeAt(hoverPoint.x, hoverPoint.y)
          : null;

      if (next !== hoveredPlane) {
        if (hoveredPlane) {
          hoveredPlane.hover = retargetHover(hoveredPlane.hover, 0, now);
        }

        hoveredPlane = next;

        if (next) {
          next.hover = retargetHover(next.hover, 1, now);
          env.warm(next.itemIndex);

          // The lift starts now; the cursor and label wait out the intent.
          if (!keyboard) {
            hoverIntentPlane = next;
            hoverIntentAt = now;
          }
          setHoverLabel(false);
          setHoverCursor(false);
        } else {
          cancelHoverIntent();
        }
      }
    }

    if (hoverIntentPlane) {
      if (!allowed || keyboard || hoverIntentPlane !== hoveredPlane) {
        cancelHoverIntent();
      } else if (hoverIntentReady(hoverIntentAt, now)) {
        hoverIntentPlane = null;
        setHoverCursor(true);
        setHoverLabel(true, hoveredPlane);

        if (perfEnabled) {
          markPerf("cursor-change", { hover: true });
        }
      }
    }

    const intentPending = hoverIntentPlane !== null;
    const transition = env.transition();
    const closeTarget =
      transition.phase === "closing" ? transition.target : null;
    let active = false;

    const reduced = env.reduced();

    for (const plane of env.planes()) {
      if (reduced) {
        plane.hoverLevel = 0;
        plane.hover = { from: 0, to: 0, startedAt: now, durationMs: 0 };
        plane.mesh.renderOrder =
          closeTarget && plane === closeTarget ? CLOSE_TARGET_RENDER_ORDER : 0;
        continue;
      }

      plane.hoverLevel = hoverValue(plane.hover, now);

      if (
        plane.hover.durationMs > 0 &&
        now < plane.hover.startedAt + plane.hover.durationMs
      ) {
        active = true;
      }

      plane.mesh.renderOrder = closeTarget
        ? plane === closeTarget
          ? CLOSE_TARGET_RENDER_ORDER
          : 0
        : plane === hoveredPlane || plane.hoverLevel > 0.001
          ? 1
          : 0;
    }

    return active || intentPending;
  }

  function clearHoverNow(): void {
    if (perfEnabled) markPerf("hover-clear");
    hoverPoint = null;
    hoverDirty = false;
    hoverWasAllowed = false;
    hoveredPlane = null;
    hoverIntentPlane = null;
    env.dropKeyboardFocus();
    setHoverLabel(false);
    setHoverCursor(false);

    for (const plane of env.planes()) {
      plane.hover = { from: 0, to: 0, startedAt: 0, durationMs: 0 };
      plane.hoverLevel = 0;
      plane.mesh.renderOrder = 0;
    }
  }

  /** A still pointer already has a raycast plane from the hover sampler. */
  function planeForPointer(x: number, y: number): Plane | null {
    if (
      hoveredPlane &&
      hoverPoint &&
      Math.hypot(hoverPoint.x - x, hoverPoint.y - y) < 3
    ) {
      return hoveredPlane;
    }

    return env.planeAt(x, y);
  }

  const onHoverPointerMove = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return;

    // A moving pointer means pointer mode: the keyboard selection hands the
    // surface back to continuous pan and pointer hover.
    env.clearKeyboardFocus();

    hoverPoint = { x: event.clientX, y: event.clientY };
    positionHoverLabel(event.clientX, event.clientY);
    hoverDirty = true;
    env.wake();
  };

  const onHoverPointerLeave = () => {
    hoverPoint = null;
    cancelHoverIntent();
    hoverDirty = true;
    env.wake();
  };

  return {
    update: updateHover,
    clearNow: clearHoverNow,
    cancelIntent: cancelHoverIntent,
    planeForPointer,
    onPointerMove: onHoverPointerMove,
    onPointerLeave: onHoverPointerLeave,
    hoveredPlane: (): Plane | null => hoveredPlane,
    /** Sample again on the next frame: what may be lifted has changed. */
    markDirty(): void {
      hoverDirty = true;
    },
    /** The planes are being rebuilt; the lifted one is gone. */
    dropPlane(): void {
      hoveredPlane = null;
      hoverDirty = true;
      setHoverCursor(false);
    },
    /**
     * Forget the pointer: the label and cursor go at once, while the lifted
     * tile settles on its own tween.
     */
    dismiss(): void {
      hoverPoint = null;
      hoverDirty = true;
      setHoverLabel(false);
      setHoverCursor(false);
    },
  };
}
