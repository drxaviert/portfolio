/**
 * Cached geometry for a scroll box's children.
 *
 * Scroll handlers must never read layout per frame. This measures each match
 * once and re-measures only when layout really changes: the
 * scroller or its content resizes, the window resizes, a late image / video /
 * font changes sizes. Per frame, callers combine `scrollTop` with these cached
 * offsets and touch no DOM.
 */
export type CachedBox = {
  el: HTMLElement;
  /** Top edge relative to the scroller's top edge, at `geometry.scrollTop`. */
  top: number;
  /** Left edge relative to the scroller's left edge, in screen px. */
  left: number;
  /** Border-box width in screen px (after any zoom). */
  width: number;
  /** Screen px per layout px (fit zoom). */
  zoom: number;
};

export type ScrollGeometry = {
  boxes: CachedBox[];
  /** The scroller's top edge on screen when last measured (screen px). */
  rootTop: number;
  rootLeft: number;
  /** The scroller's scrollTop when `top` was measured. */
  scrollTop: number;
  /** Force a measurement now (reads layout; call outside scroll frames). */
  measure(): void;
  destroy(): void;
};

export function createScrollGeometry(
  root: HTMLElement,
  selector: string,
  onChange?: (geometry: ScrollGeometry) => void,
): ScrollGeometry {
  const geometry: ScrollGeometry = {
    boxes: [],
    rootTop: 0,
    rootLeft: 0,
    scrollTop: 0,
    measure,
    destroy,
  };
  let pending = 0;
  let destroyed = false;

  function measure() {
    const rootRect = root.getBoundingClientRect();
    const scrollTop = root.scrollTop;

    geometry.rootTop = rootRect.top;
    geometry.rootLeft = rootRect.left;
    geometry.scrollTop = scrollTop;
    geometry.boxes = Array.from(
      root.querySelectorAll<HTMLElement>(selector),
      (el) => {
        const rect = el.getBoundingClientRect();

        return {
          el,
          top: rect.top - rootRect.top,
          left: rect.left - rootRect.left,
          width: rect.width,
          zoom: rect.width / (el.offsetWidth || rect.width || 1),
        };
      },
    );
    onChange?.(geometry);
  }

  // Coalesce bursts (a resize drag, several images landing) into one measure.
  function schedule() {
    if (!destroyed && !pending) {
      pending = requestAnimationFrame(() => {
        pending = 0;
        measure();
      });
    }
  }

  const observer = new ResizeObserver(schedule);

  observer.observe(root);
  for (const child of root.children) observer.observe(child);
  window.addEventListener("resize", schedule);
  root.addEventListener("load", schedule, true);
  root.addEventListener("loadedmetadata", schedule, true);
  void document.fonts?.ready.then(schedule);
  measure();

  function destroy() {
    destroyed = true;
    if (pending) cancelAnimationFrame(pending);
    observer.disconnect();
    window.removeEventListener("resize", schedule);
    root.removeEventListener("load", schedule, true);
    root.removeEventListener("loadedmetadata", schedule, true);
  }

  return geometry;
}
