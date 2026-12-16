import { registerResizeStep } from "@/lib/resize-step";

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
  /** Write phase: runs after every registered read of the frame. */
  onChange?: (geometry: ScrollGeometry) => void,
  /** Extra layout reads that belong to the same read phase. */
  onMeasure?: (geometry: ScrollGeometry) => void,
): ScrollGeometry {
  const geometry: ScrollGeometry = {
    boxes: [],
    rootTop: 0,
    rootLeft: 0,
    scrollTop: 0,
    measure: () => step.runNow(),
    destroy,
  };

  // The read phase of the reader's shared resize step (lib/resize-step.ts):
  // layout reads only; `onChange` is the write phase.
  const step = registerResizeStep({
    targets: [root, ...Array.from(root.children)],
    read() {
      const rootRect = root.getBoundingClientRect();

      geometry.rootTop = rootRect.top;
      geometry.rootLeft = rootRect.left;
      geometry.scrollTop = root.scrollTop;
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
      onMeasure?.(geometry);

      return geometry;
    },
    write: onChange,
  });
  const schedule = () => step.request();

  // A late image or video changes sizes without resizing an observed box.
  root.addEventListener("load", schedule, true);
  root.addEventListener("loadedmetadata", schedule, true);

  // A match that mounts late (a disclosure's divider after its first open)
  // changes no observed box's size by itself, so it would never be measured.
  // Added nodes that are or contain a match queue one batched re-measure; the
  // observer callback itself touches no layout.
  const mutations =
    typeof MutationObserver === "undefined"
      ? null
      : new MutationObserver((records) => {
          for (const record of records) {
            for (const node of record.addedNodes) {
              if (
                node instanceof HTMLElement &&
                (node.matches(selector) || node.querySelector(selector))
              ) {
                schedule();

                return;
              }
            }
          }
        });

  mutations?.observe(root, { childList: true, subtree: true });
  step.runInitial();

  function destroy() {
    mutations?.disconnect();
    step.destroy();
    root.removeEventListener("load", schedule, true);
    root.removeEventListener("loadedmetadata", schedule, true);
  }

  return geometry;
}
