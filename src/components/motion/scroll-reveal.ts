import { registerResizeStep } from "@/lib/resize-step";

/**
 * Reveal on scroll (pf-5lp.80): a block below the fold clears as it climbs the foot
 * of the scroll box and fades back as it sinks, locked to the scroll position. The
 * motion is a CSS view timeline (scroll-reveal.css); nothing here runs per frame. This
 * file only says which blocks are on it, through their `data-scroll-reveal`:
 *
 *   (none)  on screen at the open: the with-panel entrance's
 *   scrub   on the timeline
 *   clear   at rest, whatever the scroll position
 *
 * Two rules decide:
 *
 *   A block that fits the first screen never scrubs. At the top of the page it would
 *   rest part-faded with no way to scroll it clear.
 *   A block joins the timeline only while it is below the foot of the box, where
 *   joining cannot be seen. On screen, the focus landing in it clears it, and so does
 *   a new layout that changes its `--wd-scrub-short` (a disclosure near the page's
 *   end): its range would move under it.
 *
 * The pose is a function of where the block is. So a layout that moves a block
 * without changing its shortfall, like late media above it, re-poses it: pushed down,
 * a half-clear figure fades back some.
 *
 * The last blocks cannot climb the whole distance, so each gets its shortfall in
 * `--wd-scrub-short` and is clear when the page is at its end.
 *
 * It fails visible: a browser without view timelines, a page without the script, and
 * reduced motion have no block on the timeline. The procedure, for a new block or
 * page: docs/design-system/motion.md, "Reveal on scroll".
 */
export const SCROLL_REVEAL = "data-scroll-reveal";

/**
 * What reveals. A row of figures is not one block: a tall one (Personal's 26
 * figures) would clear whole while most of it is still off screen, so its figures
 * go one by one, each the outer box of its media (never the parallax layer).
 */
export const REVEAL_BLOCKS = [
  ".wd-prose:not(.about-prose) > :not(.wd-fig-row)",
  ".wd-fig-row .wd-fig",
  ".wd-reader-main > .wd-projnav",
  ".about-lead",
  ".about-photo",
  ".about-text > *",
].join(", ");

/** Wrappers the with-panel entrance moves whole; below the fold they stand still. */
export const REVEAL_WRAPPERS = ".wd-fig-row";

/** The scroll a block at the page's foot falls short by; see scroll-reveal.css. */
export const SCRUB_SHORT = "--wd-scrub-short";
/** Far enough up that no page is longer. */
const ABOVE = "1000000px";

export function supportsScrollReveal(): boolean {
  return (
    typeof IntersectionObserver !== "undefined" &&
    typeof CSS !== "undefined" &&
    typeof CSS.supports === "function" &&
    CSS.supports("animation-timeline: view()") &&
    CSS.supports("animation-range: entry")
  );
}

/**
 * How far the block's top is down the box's content, in layout px. Offsets, not
 * rects: a rect is scaled by the panel's flight and by the reveal itself.
 */
function topIn(box: HTMLElement, block: HTMLElement): number {
  let top = 0;
  let node: Element | null = block;

  while (node instanceof HTMLElement && node !== box && box.contains(node)) {
    top += node.offsetTop;
    node = node.offsetParent;
  }
  // The walk ends on the box, or past it when the box is not a containing block.
  return node === box ? top : top - box.offsetTop;
}

export type ScrubPlace = {
  /** Block's top in the content, box height, scroll position and its maximum. */
  top: number;
  height: number;
  scroll: number;
  max: number;
  /** Where a block is clear, as a share of the box height above its foot. */
  end: number;
};

/** What the page's geometry asks of one block. */
export function placeBlock(place: ScrubPlace): {
  scrubs: boolean;
  below: boolean;
  short: number;
} {
  const { top, height, scroll, max, end } = place;

  return {
    scrubs: top >= height,
    below: top >= scroll + height,
    // A pixel over: engines round the scroll, and 0.99 still draws a filter.
    short: Math.max(0, Math.ceil(top - height * (1 - end) - max) + 1),
  };
}

/** Starts the reveal on a scroll box. The returned function undoes all of it. */
export function armScrollReveal(box: HTMLElement): () => void {
  if (!supportsScrollReveal()) return () => {};

  const watched = new Set<HTMLElement>();
  let finding = false;

  const step = registerResizeStep({
    targets: [box, ...box.children],
    read() {
      const end = getComputedStyle(box).getPropertyValue("--wd-scrub-end");
      const height = box.clientHeight;
      const view = {
        height,
        scroll: box.scrollTop,
        max: box.scrollHeight - height,
        end: (parseFloat(end) || 0) / 100,
      };

      return Array.from(
        box.querySelectorAll<HTMLElement>(
          `${REVEAL_BLOCKS}, ${REVEAL_WRAPPERS}`,
        ),
        // No box, no place: a block that is not displayed is left alone.
        (block) =>
          block.offsetParent
            ? { block, ...placeBlock({ top: topIn(box, block), ...view }) }
            : null,
      );
    },
    write(places) {
      for (const place of places) {
        if (!place) continue;
        const { block, scrubs, below, short } = place;
        const state = block.getAttribute(SCROLL_REVEAL);

        if (!watched.has(block)) {
          watched.add(block);
          foot.observe(block);
        }
        // A row's figures move, not the row.
        if (block.matches(REVEAL_WRAPPERS)) {
          if (below) block.setAttribute(SCROLL_REVEAL, "clear");
          continue;
        }

        const value = `${short}px`;
        const same =
          (block.style.getPropertyValue(SCRUB_SHORT) || "0px") === value;

        if (
          scrubs &&
          below &&
          !finding &&
          !block.contains(document.activeElement)
        ) {
          block.setAttribute(SCROLL_REVEAL, "scrub");
        } else if (state === "scrub" && (!scrubs || !same)) {
          block.setAttribute(SCROLL_REVEAL, "clear");
        }
        if (!same) block.style.setProperty(SCRUB_SHORT, value);
      }
    },
  });

  // A cleared block that has sunk below the foot can join the timeline again.
  const foot = new IntersectionObserver(
    (entries) => {
      if (entries.some(({ isIntersecting }) => !isIntersecting)) step.request();
    },
    { root: box, rootMargin: `${ABOVE} 0px 0px 0px` },
  );

  /**
   * What takes the focus is clear, and stays so until it has sunk below the foot: a
   * figure keeps one pose while the zoom that was opened from it takes the focus.
   */
  function onFocus(event: FocusEvent) {
    (event.target as Element)
      .closest(`[${SCROLL_REVEAL}="scrub"]`)
      ?.setAttribute(SCROLL_REVEAL, "clear");
  }

  /** Find in page: a match can be anywhere, so the whole page is readable. */
  function onKey(event: KeyboardEvent) {
    const find =
      event.key === "F3" ||
      ((event.ctrlKey || event.metaKey) && /^[fg]$/i.test(event.key));

    if (!find) return;
    finding = true;
    for (const block of box.querySelectorAll(`[${SCROLL_REVEAL}="scrub"]`)) {
      block.setAttribute(SCROLL_REVEAL, "clear");
    }
  }

  /** Scrolling by hand again: what is still below the foot goes back on. */
  function onHand() {
    if (!finding) return;
    finding = false;
    step.request();
  }

  // The next frame, not now: a read here would force a layout inside the open.
  step.request();
  box.addEventListener("focusin", onFocus);
  window.addEventListener("keydown", onKey);
  box.addEventListener("wheel", onHand, { passive: true });
  box.addEventListener("touchmove", onHand, { passive: true });

  return () => {
    step.destroy();
    foot.disconnect();
    box.removeEventListener("focusin", onFocus);
    window.removeEventListener("keydown", onKey);
    box.removeEventListener("wheel", onHand);
    box.removeEventListener("touchmove", onHand);
    for (const block of watched) {
      block.removeAttribute(SCROLL_REVEAL);
      block.style.removeProperty(SCRUB_SHORT);
    }
  };
}
