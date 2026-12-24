import type { Vec } from "./head-slingshot";

/**
 * The one way the slingshot finds its slot (the head's empty place in the nav).
 * The nav moves between layouts (home pill, reader, other pages) and its DOM can
 * be swapped, so nothing caches the element or its rect: every read queries the
 * host again. `createSlotTracker` keeps the placeholder ring on the live slot
 * without polling: it is woken by events (route change, resize, scroll, a
 * ResizeObserver on the slot and the dock, a MutationObserver on the dock
 * subtree) and then re-reads every frame only until the slot has stopped moving
 * (a nav flight takes a few hundred ms). With the head at rest and the layout
 * still there is no rAF at all. While the head moves, the physics loop already
 * re-reads the slot each frame.
 */
export const SLOT_SELECTOR = ".orb-shell";

/** Frames the slot must hold still before the settle loop sleeps. */
const STABLE_FRAMES = 12;
/** Hard cap on one settle loop, so a perpetually moving layout cannot spin it forever. */
const MAX_FRAMES = 180;

export function findSlot(host: ParentNode): HTMLElement | null {
  return host.querySelector<HTMLElement>(SLOT_SELECTOR);
}

export function slotCenter(host: ParentNode): Vec | null {
  const el = findSlot(host);

  if (!el) return null;

  const rect = el.getBoundingClientRect();

  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

type Frames = {
  request: (cb: FrameRequestCallback) => number;
  cancel: (id: number) => void;
};

export function createSlotTracker(
  host: Element,
  onChange: (center: Vec | null) => void,
  frames: Frames = {
    request: (cb) => requestAnimationFrame(cb),
    cancel: (id) => cancelAnimationFrame(id),
  },
) {
  let raf = 0;
  let running = false;
  let stable = 0;
  let total = 0;
  let lastEl: HTMLElement | null | undefined;
  let last: Vec | null | undefined;
  let ro: ResizeObserver | null = null;
  let mo: MutationObserver | null = null;

  /** Re-read the slot; true when it moved, appeared, vanished or was replaced. */
  const measure = (): boolean => {
    const el = findSlot(host);
    const center = slotCenter(host);
    const moved =
      el !== lastEl ||
      (center === null) !== (last === null) ||
      (center !== null &&
        last != null &&
        (Math.abs(center.x - last.x) > 0.25 ||
          Math.abs(center.y - last.y) > 0.25));

    if (el !== lastEl && ro) {
      ro.disconnect();
      ro.observe(host);
      if (el) ro.observe(el);
    }

    lastEl = el;
    last = center;

    if (moved) onChange(center);

    return moved;
  };

  const loop = () => {
    raf = 0;
    if (!running) return;

    stable = measure() ? 0 : stable + 1;
    total++;

    if (stable < STABLE_FRAMES && total < MAX_FRAMES) {
      raf = frames.request(loop);
    }
  };

  /** Something may have moved: read now, and keep reading until it holds still. */
  const poke = () => {
    if (!running) return;

    stable = 0;
    total = 0;
    measure();
    if (!raf) raf = frames.request(loop);
  };

  const onWindow = () => poke();

  return {
    start() {
      if (running) return;

      running = true;
      lastEl = undefined;
      last = undefined;

      if (typeof ResizeObserver !== "undefined") {
        ro = new ResizeObserver(poke);
      }

      mo = new MutationObserver(poke);
      mo.observe(host, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: [
          "style",
          "class",
          "data-nav-state",
          "data-nav-leaving",
        ],
      });
      window.addEventListener("resize", onWindow);
      window.addEventListener("scroll", onWindow, { passive: true });
      poke();
    },
    /** Call on a route change (or any outside signal that the layout moved). */
    poke,
    stop() {
      running = false;
      if (raf) frames.cancel(raf);
      raf = 0;
      ro?.disconnect();
      ro = null;
      mo?.disconnect();
      mo = null;
      window.removeEventListener("resize", onWindow);
      window.removeEventListener("scroll", onWindow);
    },
  };
}
