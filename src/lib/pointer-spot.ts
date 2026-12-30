import { anyHover, isHoverPointer } from "./hover-capable";

/** No move for this long: the pointer has stopped, and its speed says nothing. */
export const STOPPED_MS = 40;
/** A browser's made-up mouse events after a tap come within this. */
const TAP_MS = 500;

/** The last input was a finger. Kept between watches: `:hover` sticks to a tap. */
let finger = false;

/**
 * Where the hovering pointer is, for a surface that has to answer to it however
 * it got there: it moved, or the page moved, loaded or changed under it. It
 * hears the whole window, because the surface itself is told nothing while the
 * pointer stands still, and it goes by the pointer that spoke, not by the
 * device: a mouse on a laptop with a touch screen hovers, a finger never does.
 *
 * `over(view)` is the one question to ask. Ask it again whenever `changed` runs
 * and whenever the surface has moved by itself (a scroll, a new layout).
 */
export class PointerSpot {
  private at: { x: number; y: number; t: number; speed: number } | null = null;
  /** The pointer has left the window. */
  private gone = false;
  private tapped = -Infinity;

  /** `moved` is false when the page changed under a pointer that did not. */
  constructor(private changed: (moved: boolean) => void) {}

  /** Start hearing the window; returns the way to stop. */
  watch(): () => void {
    const options = { capture: true, passive: true };
    const events = {
      pointermove: this.hear,
      // The browser sends this one when something new is under a still pointer.
      pointerover: this.hear,
      pointerdown: this.hear,
      pointerout: this.leave,
    };
    for (const [name, hear] of Object.entries(events)) {
      window.addEventListener(name, hear as EventListener, options);
    }
    window.addEventListener("focus", this.resume);
    document.addEventListener("visibilitychange", this.resume);

    return () => {
      for (const [name, hear] of Object.entries(events)) {
        window.removeEventListener(name, hear as EventListener, options);
      }
      window.removeEventListener("focus", this.resume);
      document.removeEventListener("visibilitychange", this.resume);
    };
  }

  /**
   * Where in `view` the pointer is: a point on the screen, or, when it has not
   * moved since the page came up, the element matching `item` it rests on.
   * `null` when it is elsewhere or something else covers the view there.
   */
  over(
    view: HTMLElement,
    item: string,
  ): { x: number; y: number } | HTMLElement | null {
    if (this.at) {
      const hit = document.elementFromPoint(this.at.x, this.at.y);
      return hit && view.contains(hit) ? this.at : null;
    }
    // No event has said where it is. The browser knows all the same.
    if (this.gone || finger || !anyHover()) {
      return null;
    }
    const resting = view.querySelector<HTMLElement>(`${item}:hover`);
    return resting?.closest("[inert]") ? null : resting;
  }

  /** How fast the pointer itself is going, in px/ms. */
  speed(): number {
    return this.at && performance.now() - this.at.t < STOPPED_MS
      ? this.at.speed
      : 0;
  }

  private hear = (event: PointerEvent) => {
    if (!isHoverPointer(event)) {
      finger = true;
      this.tapped = event.timeStamp;
      this.at = null;
      this.changed(false);
      return;
    }
    if (
      event.type === "pointerover" &&
      event.timeStamp - this.tapped < TAP_MS
    ) {
      return;
    }

    finger = false;
    this.gone = false;
    const { clientX: x, clientY: y, timeStamp: t } = event;
    const was = this.at;
    const moved = was
      ? was.x !== x || was.y !== y
      : event.type === "pointermove";
    // An event in the same place is the page's doing: it says nothing of speed.
    if (!was || moved) {
      const speed = was
        ? Math.hypot(x - was.x, y - was.y) / Math.max(1, t - was.t)
        : 0;
      this.at = { x, y, t, speed };
    }
    this.changed(moved);
  };

  private leave = (event: PointerEvent) => {
    // Into another element: its own pointerover follows.
    if (event.relatedTarget !== null || !isHoverPointer(event)) return;
    this.at = null;
    this.gone = true;
    this.changed(false);
  };

  /** Back from another window or tab: the pointer may be anywhere. */
  private resume = () => {
    if (document.visibilityState === "hidden") return;
    this.gone = false;
    this.changed(false);
  };
}
