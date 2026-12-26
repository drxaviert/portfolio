import {
  lockAxis,
  releaseVelocity,
  swipeStep,
  type Sample,
} from "@/components/home/carousel/carousel-swipe";
import {
  VIEWER_SWIPE,
  drawnOffset,
  fingerOffset,
  releaseStep,
  type SwipeRoom,
} from "./viewer-swipe";

/** What the gesture asks of the viewer. Read fresh on every event. */
export type SwipeHost = {
  /** `wait`: still opening, a finger already down may swipe once it lands. */
  state: () => "ready" | "wait" | "off";
  /** False under reduced motion: the media stays put and a release steps. */
  follows: () => boolean;
  /** The strip is moving on its own. */
  moving: () => boolean;
  /** Drawn distance of the current item from its rest. */
  offset: () => number;
  room: () => SwipeRoom;
  /** The first touch in the viewer. */
  touched: () => void;
  /** The finger has the strip: stop any motion, hand the media to the DOM. */
  start: () => void;
  place: (offset: number) => void;
  /** Let go: to the next (+1), previous (-1) or current item, at px/s. */
  release: (step: -1 | 0 | 1, velocity: number) => void;
  /** One in-place step (reduced motion). */
  step: (by: -1 | 1) => void;
};

type Gesture = {
  id: number;
  x0: number;
  y0: number;
  axis: "x" | null;
  samples: Sample[];
  /** Where the finger took hold, and the finger distance drawn there. */
  origin: number;
  base: number;
};

/** Pressing or dragging one of these is the control's business. */
const CONTROLS =
  'a, button, input, select, textarea, video[controls], [role="slider"], [data-no-swipe]';

/** After a drag, the browser's click (if it sends one) comes at once. */
const SWALLOW_MS = 400;

/** Pinch-zoomed in: one finger pans the zoomed page. */
function pageZoomed(): boolean {
  return (window.visualViewport?.scale ?? 1) > 1.01;
}

/**
 * Binds the horizontal swipe to the open viewer. Touch and pen only: a mouse
 * keeps its clicks. The browser keeps vertical pans and pinches (css
 * `touch-action: pan-y pinch-zoom`); one it claims arrives here as a
 * pointercancel and the strip springs back.
 */
export function bindViewerSwipe(root: HTMLElement, host: SwipeHost) {
  let gesture: Gesture | null = null;
  let swallow = false;
  let swallowTimer = 0;

  const syncZoom = () => root.toggleAttribute("data-page-zoomed", pageZoomed());

  function end(): Gesture | null {
    const g = gesture;
    gesture = null;
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onCancel);
    window.removeEventListener("blur", abandon);
    return g;
  }

  /** The gesture is over without a decision: back to the current item. */
  function abandon() {
    const g = end();
    if (g?.axis && host.follows()) host.release(0, 0);
  }

  function take(g: Gesture, x: number) {
    g.axis = "x";
    if (!host.follows()) return;
    host.start();
    g.origin = x;
    g.base = fingerOffset(host.offset(), host.room(), window.innerWidth);
  }

  function onDown(event: PointerEvent) {
    // A new press is its own click, whatever the last one was.
    window.clearTimeout(swallowTimer);
    swallow = false;
    if (event.pointerType === "mouse") return;
    // A second finger is a pinch, not a swipe.
    if (!event.isPrimary) {
      abandon();
      return;
    }

    abandon();
    host.touched();

    const { clientX: x, clientY: y } = event;
    if (host.state() === "off" || pageZoomed()) return;
    if (
      x < VIEWER_SWIPE.EDGE_PX ||
      x > window.innerWidth - VIEWER_SWIPE.EDGE_PX
    ) {
      return;
    }
    if (event.target instanceof Element && event.target.closest(CONTROLS)) {
      return;
    }

    const g: Gesture = {
      id: event.pointerId,
      x0: x,
      y0: y,
      axis: null,
      samples: [{ x, y, t: event.timeStamp }],
      origin: x,
      base: 0,
    };
    gesture = g;
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("blur", abandon);

    // Landing on a moving strip catches it where it is.
    if (host.moving() && Math.abs(host.offset()) > VIEWER_SWIPE.CATCH_PX) {
      take(g, x);
    }
  }

  function onMove(event: PointerEvent) {
    const g = gesture;
    if (!g || event.pointerId !== g.id) return;

    const { clientX: x, clientY: y } = event;
    const state = host.state();
    if (state === "off") {
      end();
      return;
    }
    if (state === "wait") {
      // Still opening: the swipe starts from wherever the finger is by then.
      g.x0 = x;
      g.y0 = y;
      g.samples = [{ x, y, t: event.timeStamp }];
      return;
    }

    g.samples.push({ x, y, t: event.timeStamp });
    if (g.samples.length > 24) g.samples.shift();

    if (!g.axis) {
      const axis = lockAxis(x - g.x0, y - g.y0);
      if (!axis) return;
      if (axis === "y") {
        end();
        return;
      }
      take(g, x);
      return;
    }

    if (!host.follows()) return;
    host.place(
      drawnOffset(g.base + x - g.origin, host.room(), window.innerWidth),
    );
  }

  function onUp(event: PointerEvent) {
    if (!gesture || event.pointerId !== gesture.id) return;
    const g = end();
    if (!g?.axis) return;

    // A drag or a catch is not a tap.
    swallow = true;
    swallowTimer = window.setTimeout(() => {
      swallow = false;
    }, SWALLOW_MS);

    if (host.state() !== "ready") return;

    const last = g.samples[g.samples.length - 1];
    const velocity =
      event.timeStamp - last.t > VIEWER_SWIPE.STILL_MS
        ? 0
        : releaseVelocity(g.samples, "x");
    const travel = event.clientX - g.x0;
    const room = host.room();

    if (!host.follows()) {
      const by = swipeStep(travel, velocity, VIEWER_SWIPE.FLICK_PX_PER_MS);
      if (by > 0 && room.previous > 0) host.step(-1);
      if (by < 0 && room.next > 0) host.step(1);
      return;
    }

    const offset = host.offset();
    const by = releaseStep({ offset, travel, velocity, room });
    // Past an end the strip was not moving at the finger's speed.
    const stretched = offset < -room.next || offset > room.previous;
    host.release(by, stretched ? 0 : velocity * 1000);
  }

  function onCancel(event: PointerEvent) {
    if (event.pointerId === gesture?.id) abandon();
  }

  function onClick(event: MouseEvent) {
    if (!swallow) return;
    swallow = false;
    window.clearTimeout(swallowTimer);
    event.preventDefault();
    event.stopPropagation();
  }

  /**
   * A swipe is ours, not a pan the browser found nothing to scroll with. Left to
   * it, Chrome times a fling for a fast one and spends the next tap, seconds
   * later, on stopping it: a tap to close or step would do nothing.
   */
  function onTouchMove(event: TouchEvent) {
    if (gesture?.axis && event.cancelable) event.preventDefault();
  }

  root.addEventListener("pointerdown", onDown);
  root.addEventListener("touchmove", onTouchMove, { passive: false });
  root.addEventListener("click", onClick, true);
  window.visualViewport?.addEventListener("resize", syncZoom);
  syncZoom();

  return {
    /** Forget the finger without moving anything (a close, a rotation). */
    drop() {
      end();
    },
    dispose() {
      end();
      window.clearTimeout(swallowTimer);
      root.removeEventListener("pointerdown", onDown);
      root.removeEventListener("touchmove", onTouchMove);
      root.removeEventListener("click", onClick, true);
      window.visualViewport?.removeEventListener("resize", syncZoom);
    },
  };
}
