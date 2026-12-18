/**
 * The swipe gesture for the vertical (phone) stack. Pointer Events along the
 * layout axes; a swipe steps by one through the same `step()` a key press and
 * a tap use, so a swipe is just another input to the one engine.
 *
 * The rule, in one place:
 *   - the axis locks once the finger has travelled LOCK_PX; before that the
 *     gesture is a tap;
 *   - a HORIZONTAL swipe steps from anywhere on the stack;
 *   - a VERTICAL swipe steps only when it STARTED on a stacked small card (the
 *     css gives those cards `touch-action: none`; the main card is `pan-y`, so
 *     a vertical drag over it is the browser's page scroll and arrives here as
 *     a pointercancel);
 *   - it commits at COMMIT_PX of travel, or a flick of FLICK_PX_PER_MS measured
 *     over the last SAMPLE_MS of events;
 *   - finger DOWN or RIGHT is forward (+1: the cards move toward the main
 *     card), UP or LEFT is back (-1);
 *   - a drag of more than CLICK_PX swallows the click that follows it, so a
 *     drag never opens the work or jumps to a card.
 */

export const SWIPE = {
  /** Travel that decides which axis a gesture is on. */
  LOCK_PX: 8,
  /** Travel along the axis that commits a step on release. */
  COMMIT_PX: 40,
  /** Release speed that commits a step whatever the travel. */
  FLICK_PX_PER_MS: 0.5,
  /** The window the release speed is read over. */
  SAMPLE_MS: 100,
  /** A drag longer than this is not a tap. */
  CLICK_PX: 6,
} as const;

export type SwipeAxis = "x" | "y";
export type Sample = { x: number; y: number; t: number };

/** The axis a gesture is on once it has left the lock radius, else null. */
export function lockAxis(dx: number, dy: number): SwipeAxis | null {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (Math.max(ax, ay) < SWIPE.LOCK_PX) return null;
  return ax >= ay ? "x" : "y";
}

/**
 * Release velocity along `axis`, px/ms, sampled back from the last move over
 * SAMPLE_MS using the events' own timestamps (never the wall clock): the oldest
 * sample still inside the window against the newest one.
 */
export function releaseVelocity(samples: Sample[], axis: SwipeAxis): number {
  const last = samples[samples.length - 1];
  if (!last) return 0;
  let first = last;
  for (let i = samples.length - 2; i >= 0; i--) {
    if (last.t - samples[i].t > SWIPE.SAMPLE_MS) break;
    first = samples[i];
  }
  const dt = last.t - first.t;
  if (dt <= 0) return 0;
  return (last[axis] - first[axis]) / dt;
}

/**
 * The step a release asks for: +1 (down / right), -1 (up / left) or 0. A flick
 * decides the direction when there is one (a finger that reverses at the end
 * goes the way it was last moving); otherwise the travel does.
 */
export function swipeStep(travel: number, velocity: number): -1 | 0 | 1 {
  const flick = Math.abs(velocity) >= SWIPE.FLICK_PX_PER_MS;
  if (flick) return velocity > 0 ? 1 : -1;
  if (Math.abs(travel) >= SWIPE.COMMIT_PX) return travel > 0 ? 1 : -1;
  return 0;
}

export type SwipeHandlers = {
  /** Steps the carousel by `by` (1 or -1). */
  step: (by: -1 | 1) => void;
  /** Whether a gesture that started on `target` may claim the vertical axis. */
  claimsVertical: (target: EventTarget | null) => boolean;
  /** One line per gesture (the lab's log). */
  log?: (line: string) => void;
};

type Gesture = {
  id: number;
  x0: number;
  y0: number;
  axis: SwipeAxis | null;
  /** The browser owns this gesture (a vertical drag over the main card). */
  ignored: boolean;
  claimY: boolean;
  samples: Sample[];
  /** The furthest the finger has been from where it landed. */
  far: number;
};

/**
 * Wires the gesture onto `row`. Returns `cancel` (drops a gesture in flight,
 * for a row that is being hidden) and `dispose`.
 */
export function bindSwipe(row: HTMLElement, handlers: SwipeHandlers) {
  let gesture: Gesture | null = null;
  let swallow = false;
  let swallowTimer = 0;

  const log = (line: string) => handlers.log?.(line);

  function stop() {
    gesture = null;
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onCancel);
  }

  function onDown(event: PointerEvent) {
    // A second finger is a pinch or a two-finger scroll, not a swipe.
    if (!event.isPrimary) {
      if (gesture) log("multi-touch: gesture dropped");
      stop();
      return;
    }
    if (event.pointerType === "mouse" && event.button !== 0) return;

    window.clearTimeout(swallowTimer);
    swallow = false;
    stop();
    gesture = {
      id: event.pointerId,
      x0: event.clientX,
      y0: event.clientY,
      axis: null,
      ignored: false,
      claimY: handlers.claimsVertical(event.target),
      samples: [{ x: event.clientX, y: event.clientY, t: event.timeStamp }],
      far: 0,
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
  }

  function onMove(event: PointerEvent) {
    const g = gesture;
    if (!g || event.pointerId !== g.id) return;

    g.samples.push({ x: event.clientX, y: event.clientY, t: event.timeStamp });
    if (g.samples.length > 24) g.samples.shift();

    const dx = event.clientX - g.x0;
    const dy = event.clientY - g.y0;
    g.far = Math.max(g.far, Math.hypot(dx, dy));

    if (!g.axis) {
      g.axis = lockAxis(dx, dy);
      if (!g.axis) return;
      if (g.axis === "y" && !g.claimY) {
        // Over the main card a vertical drag is the page's scroll.
        g.ignored = true;
        log("vertical drag on the main card: left to the page");
      }
    }
  }

  function onUp(event: PointerEvent) {
    const g = gesture;
    if (!g || event.pointerId !== g.id) return;
    stop();

    // Whoever owns the gesture, a drag is not a tap: a mouse that dragged over
    // the main card must not open it on release (a touch drag sends no click).
    if (g.far > SWIPE.CLICK_PX) {
      swallow = true;
      window.clearTimeout(swallowTimer);
      // The click, if the browser sends one, follows the release at once.
      swallowTimer = window.setTimeout(() => {
        swallow = false;
      }, 400);
    }

    if (g.ignored) return;
    if (!g.axis) {
      log("tap");
      return;
    }

    const travel = g.axis === "x" ? event.clientX - g.x0 : event.clientY - g.y0;
    const v = releaseVelocity(g.samples, g.axis);
    const by = swipeStep(travel, v);
    log(
      `swipe ${g.axis} travel ${Math.round(travel)}px v ${v.toFixed(2)}px/ms -> ${
        by === 0 ? "no step" : by > 0 ? "forward" : "back"
      }`,
    );
    if (by !== 0) handlers.step(by);
  }

  function onCancel(event: PointerEvent) {
    const g = gesture;
    if (!g || event.pointerId !== g.id) return;
    stop();
    log("cancelled");
  }

  function onClick(event: MouseEvent) {
    if (!swallow) return;
    swallow = false;
    window.clearTimeout(swallowTimer);
    event.preventDefault();
    event.stopPropagation();
  }

  // A link or image dragged by a mouse starts a native drag, which would end
  // the pointer stream mid-gesture.
  const onDragStart = (event: Event) => event.preventDefault();

  row.addEventListener("pointerdown", onDown);
  row.addEventListener("dragstart", onDragStart);
  row.addEventListener("click", onClick, true);

  return {
    cancel() {
      if (gesture) log("cancelled (row hidden)");
      stop();
    },
    dispose() {
      stop();
      window.clearTimeout(swallowTimer);
      row.removeEventListener("pointerdown", onDown);
      row.removeEventListener("dragstart", onDragStart);
      row.removeEventListener("click", onClick, true);
    },
  };
}
