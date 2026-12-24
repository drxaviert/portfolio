import { retargetSpec } from "./carousel-math";
import type { Ease, Entity } from "./carousel-math";

/**
 * The swipe gesture for the home carousel on touch: the vertical (phone) stack
 * and the horizontal row of a landscape phone. Pointer Events along the layout
 * axes; a swipe steps by one through the same `step()` a key press and a tap
 * use, so a swipe is just another input to the one engine.
 *
 * The rule, in one place:
 *   - the axis locks once the finger has travelled LOCK_PX; before that the
 *     gesture is a tap;
 *   - only a drag along `stepAxis` steps (decision, Dat 2026-12-21,
 *     pf-h2p.32): the stack steps on UP/DOWN only and a sideways drag is
 *     ignored, left to the browser (css touch-action pan-x); the landscape row
 *     steps on LEFT/RIGHT only and leaves vertical drags to the page scroll
 *     (pan-y, pf-h2p.29.4);
 *   - on the stack, a VERTICAL swipe is claimed by `claimsAxis` below, the one rule the css
 *     `touch-action` mirrors: the page does not scroll at phone heights, so the
 *     whole stack claims it (a pan the browser keeps is pull-to-refresh at
 *     scrollTop 0, and arrives here as a pointercancel); only in a short
 *     viewport (the page really scrolls) does the main card keep `pan-y`;
 *   - it commits at COMMIT_PX of travel, or a flick of FLICK_PX_PER_MS measured
 *     over the last SAMPLE_MS of events;
 *   - finger DOWN (stack) or LEFT (row) is forward (+1: the cards move toward
 *     the main card... on the row, the next card comes in from the right), UP
 *     or RIGHT is back (-1);
 *   - a drag of more than CLICK_PX swallows the click that follows it, so a
 *     drag never opens the work or jumps to a card. (A tap that lands on a
 *     moving carousel is caught in home-carousel.tsx onActivate, pf-h2p.32.1.)
 *
 * SLIDE (the axis table's `drag` flag, on for both layouts; the row's by touch): the cards follow the
 * finger. Once the axis locks, the plan for a one-slot step is built paused and
 * scrubbed by `p = clamp(finger distance from the lock point / travel, 0, 1)`,
 * a LINEAR map, where `travel` is the furthest any visible card edge moves in
 * that step (so no card outruns the finger and the lead edge tracks it 1:1).
 * A drag past one slot holds at p = 1. Turning back through zero re-plans the
 * step the other way from where the cards are drawn. On release it COMMITS at
 * p >= COMMIT_PROGRESS or a flick of FLICK_PX_PER_MS in the drag direction,
 * else cancels, and a flick back cancels from anywhere; either way the same animations carry on from the drawn state
 * at the finger's release speed on the engine's retarget spring (dragEase).
 * Where slide is off (reduced motion, a plan that would stack cards) the
 * threshold step above is the whole gesture.
 */

/**
 * Every number that decides how the carousel answers a finger, in one place
 * (tuned for the phone in pf-3x9.145).
 */
export const SWIPE = {
  /** Travel that decides which axis a gesture is on. */
  LOCK_PX: 8,
  /** Travel along the axis that commits a step on release. */
  COMMIT_PX: 40,
  /** Release speed that decides a step whatever the travel. */
  FLICK_PX_PER_MS: 0.3,
  /** The window the release speed is read over. */
  SAMPLE_MS: 100,
  /** A finger still for this long before it lifts has no speed: no flick. */
  STILL_MS: 90,
  /** A drag longer than this is not a tap. */
  CLICK_PX: 6,
  /**
   * How near its place the main card must be drawn for a touch to be a tap on
   * it and not a catch: under the lock distance, nothing reads as moving.
   */
  CATCH_PX: 8,
  /** Slide: the share of a one-slot step a release commits at. */
  COMMIT_PROGRESS: 0.28,
  /** Slide: how far back past the lock point the finger turns the drag round. */
  FLIP_PX: 2,
  /** Slide: a step that moves less than this is not worth following. */
  MIN_TRAVEL_PX: 16,
} as const;

/** The viewport where the page scrolls (landscape phones); css mirrors it. */
export const SHORT_VIEWPORT_QUERY = "(max-height: 467.98px)";

/**
 * Whether a gesture that started on slot `slot` (null: not on a card) may claim
 * the vertical axis. Mirrors home-carousel.css `touch-action`: none on the whole
 * stack, except in a short viewport where the main card and the gaps are
 * `pan-y` and only the small cards claim.
 */
export function claimsAxis(slot: number | null, shortViewport: boolean) {
  if (!shortViewport) return true;
  return slot !== null && slot !== 0;
}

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
 * sample still inside the window against the newest one. A finger at rest sends
 * no moves, so `liftedAt` (the release's timestamp) tells a finger that stopped
 * first from one that left moving.
 */
export function releaseVelocity(
  samples: Sample[],
  axis: SwipeAxis,
  liftedAt?: number,
): number {
  const last = samples[samples.length - 1];
  if (!last) return 0;
  if (liftedAt !== undefined && liftedAt - last.t > SWIPE.STILL_MS) return 0;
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
export function swipeStep(
  travel: number,
  velocity: number,
  flickSpeed: number = SWIPE.FLICK_PX_PER_MS,
): -1 | 0 | 1 {
  const flick = Math.abs(velocity) >= flickSpeed;
  if (flick) return velocity > 0 ? 1 : -1;
  if (Math.abs(travel) >= SWIPE.COMMIT_PX) return travel > 0 ? 1 : -1;
  return 0;
}

/** Slide progress for a finger `delta` px along the drag direction (0..1). */
export function dragProgress(delta: number, travel: number): number {
  if (!(travel > 0) || !(delta > 0)) return 0;
  return Math.min(delta / travel, 1);
}

/**
 * What a slide release does. `p` is the progress it is released at, `along`
 * the release speed in px/ms in the direction the drag went (negative: the
 * finger was coming back). A flick decides on its own, either way: with the
 * commit this near the start, most drags pass it, and flicking back has to stay
 * a way out. Without a flick the progress decides.
 */
export function releaseDrag(p: number, along: number): "commit" | "cancel" {
  if (Math.abs(along) >= SWIPE.FLICK_PX_PER_MS)
    return along > 0 ? "commit" : "cancel";
  return p >= SWIPE.COMMIT_PROGRESS ? "commit" : "cancel";
}

/**
 * The distance (px) a one-slot step moves the card that goes furthest: the
 * finger distance that is one whole step. A card is followed by either of its
 * edges (a card that grows moves them at different speeds), and only cards
 * with something inside the row count. A seam copy is a card like any other: a
 * slide that catches a wrap in flight can have nothing but copies left to move,
 * and leaving them out made 20px of finger throw them half the stack
 * (pf-3x9.144). From rest a copy never has the furthest to go.
 */
export function dragTravel(planned: Entity[], rowLength: number): number {
  const inside = (p: { x: number; w: number }) =>
    p.x < rowLength && p.x + p.w > 0;
  let travel = 0;

  for (const e of planned) {
    if (!inside(e.from) && !inside(e.to)) continue;
    travel = Math.max(
      travel,
      Math.abs(e.to.x - e.from.x),
      Math.abs(e.to.x + e.to.w - (e.from.x + e.from.w)),
    );
  }

  return travel;
}

/**
 * The curve a released slide plays to finish: progress runs from `from` to
 * `to` over the last `|to - from|` of the run's clock (so a short remainder
 * takes proportionally less of the usual duration), on the engine's retarget
 * spring, entering at `rate` (the release speed as travel per run-duration,
 * see retargetEase). Before that point it holds `from`. As a function (for
 * sampling) and as CSS `linear()`; `start` is the clock fraction it begins at.
 */
export function dragEase(
  from: number,
  to: number,
  rate: number,
): { fn: Ease; css: string; start: number } {
  const q = Math.abs(to - from);
  const start = 1 - q;
  const spring = retargetSpec(rate).fn;
  const fn: Ease = (x) => {
    if (q === 0) return to;
    if (x <= start) return from;
    return from + (to - from) * spring((x - start) / q);
  };
  const r = (v: number) => Math.round(v * 1e4) / 1e4;
  const stops = [`${r(from)} 0%`, `${r(from)} ${r(start * 100)}%`];
  const points = 48;

  for (let i = 1; i <= points; i++) {
    const x = start + q * (i / points) ** 1.8;
    stops.push(`${r(fn(x))} ${r(x * 100)}%`);
  }

  return { fn, css: `linear(${stops.join(", ")})`, start };
}

/** What the component does with a slide (home-carousel.tsx). */
export type DragHandlers = {
  /**
   * Plans a one-slot step toward `k`, paused at progress 0, from the cards as
   * they are drawn. Returns its travel in px, or null when it cannot follow
   * (reduced motion, a plan that would stack cards): the release then falls
   * back to the threshold step. Called again with the other sign when the drag
   * turns round.
   */
  begin: (k: -1 | 1) => number | null;
  /** Draws progress `p` (0..1). Called at most once a frame. */
  scrub: (p: number) => void;
  /** Releases at `p` with `along` px/ms (see releaseDrag). */
  end: (outcome: "commit" | "cancel", p: number, along: number) => void;
};

export type SwipeHandlers = {
  /** Slide; absent where the axis table does not turn it on. */
  drag?: DragHandlers;
  /** Steps the carousel by `by` (1 or -1). */
  step: (by: -1 | 1) => void;
  /** Whether a gesture that started on `target` may claim the vertical axis. */
  claimsVertical: (target: EventTarget | null) => boolean;
  /**
   * The one axis a drag steps on; a drag that locks to the other axis is
   * ignored and left to the browser. Absent: either axis steps.
   */
  stepAxis?: SwipeAxis;
  /** Row only: finger LEFT is forward (the next card enters from the right). */
  leftIsForward?: boolean;
  /** Row only: a mouse drag is not a swipe (the desktop row keeps its clicks). */
  touchOnly?: boolean;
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
  /**
   * Slide: the way the FINGER went (+1 down/right, -1 up/left); 0 until it
   * starts. The step it asks for is stepFor(k).
   */
  k: -1 | 0 | 1;
  /** Slide: where along the axis the cards started following the finger. */
  origin: number;
  travel: number;
  /** Slide: begin() declined, so the release steps by threshold. */
  declined: boolean;
  /** Slide: the finger's latest place along the axis, and progress drawn. */
  at: number;
  p: number;
  frame: number;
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

  /** The row reads a finger moving LEFT as forward; the stack, DOWN. */
  const stepFor = (axis: SwipeAxis | null, finger: -1 | 1): -1 | 1 =>
    handlers.leftIsForward && axis === "x" ? (-finger as -1 | 1) : finger;

  /** Ends a slide in flight by springing back (a gesture that was dropped). */
  function dropSlide(g: Gesture) {
    window.cancelAnimationFrame(g.frame);
    g.frame = 0;
    if (g.k !== 0 && !g.declined) handlers.drag?.end("cancel", g.p, 0);
    g.k = 0;
  }

  function stop(keepSlide = false) {
    const g = gesture;
    gesture = null;
    if (g && !keepSlide) dropSlide(g);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onCancel);
    window.removeEventListener("blur", onBlur);
  }

  function onDown(event: PointerEvent) {
    // A second finger is a pinch or a two-finger scroll, not a swipe.
    if (!event.isPrimary) {
      if (gesture) log("multi-touch: gesture dropped");
      stop();
      return;
    }
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (handlers.touchOnly && event.pointerType === "mouse") return;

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
      k: 0,
      origin: 0,
      travel: 0,
      declined: false,
      at: 0,
      p: 0,
      frame: 0,
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("blur", onBlur);
  }

  /** Draws the slide for the finger's latest place (once per frame). */
  function frame(g: Gesture) {
    g.frame = 0;
    const drag = handlers.drag;
    if (!drag || g.k === 0 || g.declined) return;

    let signed = (g.at - g.origin) * g.k;
    if (signed < -SWIPE.FLIP_PX) {
      // Back through the lock point and past it: the step the other way, planned
      // from the cards as they are drawn now (no jump).
      const k = -g.k as -1 | 1;
      const travel = drag.begin(stepFor(g.axis, k));
      if (travel !== null) {
        g.k = k;
        g.travel = travel;
        signed = -signed;
        log(`slide turned ${stepFor(g.axis, k) > 0 ? "forward" : "back"}`);
      } else signed = 0;
    }
    g.p = dragProgress(signed, g.travel);
    drag.scrub(g.p);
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
      if (handlers.stepAxis && g.axis !== handlers.stepAxis) {
        // Off-axis (a sideways drag on the stack, a vertical one on the row):
        // not ours, the browser keeps it.
        g.ignored = true;
        log(`${g.axis} drag: off the step axis, left to the browser`);
        return;
      }
      if (g.axis === "y" && !g.claimY) {
        // Short viewport, main card: a vertical drag is the page's scroll.
        g.ignored = true;
        log("vertical drag on the main card: left to the page");
        return;
      }
      // The cards start following the finger from here, so nothing jumps by
      // the lock radius.
      const drag = handlers.drag;
      if (drag) {
        const along = g.axis === "x" ? dx : dy;
        const k = along > 0 ? 1 : -1;
        const travel = drag.begin(stepFor(g.axis, k));
        g.origin = g.axis === "x" ? event.clientX : event.clientY;
        if (travel === null || travel < SWIPE.MIN_TRAVEL_PX) {
          g.declined = true;
          if (travel !== null) drag.end("cancel", 0, 0);
        } else {
          g.k = k;
          g.travel = travel;
          log(
            `slide ${g.axis} ${stepFor(g.axis, k) > 0 ? "forward" : "back"} travel ${Math.round(travel)}px`,
          );
        }
      }
      return;
    }

    if (g.ignored || g.k === 0) return;
    g.at = g.axis === "x" ? event.clientX : event.clientY;
    if (!g.frame) g.frame = window.requestAnimationFrame(() => frame(g));
  }

  function onUp(event: PointerEvent) {
    const g = gesture;
    if (!g || event.pointerId !== g.id) return;
    stop(true);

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

    const speed = releaseVelocity(g.samples, g.axis, event.timeStamp);

    if (g.k !== 0 && handlers.drag) {
      // Slide: draw the last place the finger was, then let go from there.
      window.cancelAnimationFrame(g.frame);
      g.frame = 0;
      g.at = g.axis === "x" ? event.clientX : event.clientY;
      frame(g);
      const along = speed * g.k;
      const outcome = releaseDrag(g.p, along);
      log(
        `slide ${g.axis} p ${g.p.toFixed(2)} v ${along.toFixed(2)}px/ms -> ${outcome}`,
      );
      g.k = 0;
      handlers.drag.end(outcome, g.p, along);
      return;
    }

    const sign = stepFor(g.axis, 1);
    const travel =
      sign * (g.axis === "x" ? event.clientX - g.x0 : event.clientY - g.y0);
    const v = sign * speed;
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

  // The window lost focus mid-drag: the release will never arrive.
  function onBlur() {
    if (!gesture) return;
    stop();
    log("cancelled (window blur)");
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
