import type { Vec } from "./head-slingshot";

/**
 * The one way the slingshot finds its slot (the head's empty place in the nav).
 * The nav moves between layouts (home pill, reader, other pages) and its DOM can
 * be swapped, so nothing caches the element or its rect: every read queries the
 * host again, and `createSlotTracker` re-reads it every frame while the head is
 * away so the placeholder ring always sits in the live slot.
 */
export const SLOT_SELECTOR = ".orb-shell";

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

/**
 * Calls `onChange` with the slot's center (null when the page has no slot)
 * whenever it moves, appears, disappears, or is replaced by another element.
 * Fires once on `start` so the first read is never skipped. One cheap
 * rect read per frame, only while started (the head is away).
 */
export function createSlotTracker(
  host: ParentNode,
  onChange: (center: Vec | null) => void,
  frames: Frames = {
    request: (cb) => requestAnimationFrame(cb),
    cancel: (id) => cancelAnimationFrame(id),
  },
) {
  let raf = 0;
  let running = false;
  let lastEl: HTMLElement | null | undefined;
  let last: Vec | null | undefined;

  const read = () => {
    const el = findSlot(host);
    const center = slotCenter(host);
    const moved =
      el !== lastEl ||
      (center === null) !== (last === null) ||
      (center !== null &&
        last != null &&
        (Math.abs(center.x - last.x) > 0.25 || Math.abs(center.y - last.y) > 0.25));

    lastEl = el;
    last = center;

    if (moved) onChange(center);
  };

  const loop = () => {
    raf = 0;
    if (!running) return;
    read();
    raf = frames.request(loop);
  };

  return {
    start() {
      if (running) return;

      running = true;
      lastEl = undefined;
      last = undefined;
      read();
      raf = frames.request(loop);
    },
    stop() {
      running = false;
      if (raf) frames.cancel(raf);
      raf = 0;
    },
  };
}
