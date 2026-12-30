import { readToken } from "@/lib/motion-tokens";

/**
 * Reveal on scroll (pf-5lp.80): a block below the fold plays the page's entrance
 * (entrance.css: fade, 10px rise, defocus) when the reader scrolls it in, once.
 * What is on screen as the page opens is not touched: it enters with the panel.
 *
 * This file only decides when; scroll-reveal.css says what a state looks like,
 * on the entrance's own tokens. A block's state is its `data-scroll-reveal`:
 *
 *   (none)  on screen at the open, or no script: the with-panel entrance's
 *   wait    below the fold, hidden
 *   in      entering
 *   done    shown, at rest; nothing plays again
 *
 * It fails visible. The server never writes the attribute, and `wait` is only
 * written from the observer's own first report, so with no script, a late one or
 * an error there is no state in which something is hidden and nothing will show it.
 *
 * Two observers per scroll box, no layout read and no per-frame work beyond
 * `scrollTop`:
 *
 *   box   the box itself. Its first report sorts the blocks, after layout and
 *         without forcing one; later it knows what has come on screen
 *   line  the box less `--wd-scroll-reveal-inset` at the foot. Crossing it is the
 *         trigger. Everything above the box counts as crossed, so a block that was
 *         jumped over is shown too
 *
 * A block shows at once, with no fade, when the reader did not scroll to it by
 * hand: a jump (an anchor, a restored position, a dropped frame), focus, or a key
 * that moves the page or searches it. An observer reports one frame late, so those
 * act in their own event, before the frame is painted. And whatever is on screen when the scroll comes to rest is
 * revealed even if it is short of the line, so a resting page has no blank strip and
 * the last block never depends on how far the page can scroll.
 */
export const SCROLL_REVEAL = "data-scroll-reveal";

/**
 * What reveals. A row of figures is not one block: a tall one (Personal's 26
 * figures) would come in whole while most of it is still off screen, so its figures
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

/** Box heights a second above which a scroll is a jump: too fast to see a fade. */
const JUMP_SPEED = 10;
/** The longest frame a speed is worked out over, so a step after a pause counts. */
const FRAME_MAX_MS = 32;
const FRAME_MIN_MS = 4;
/** No step of REST_PX or more for this long is a scroll at rest (Lenis' tail is). */
export const REST_MS = 120;
const REST_PX = 1;
/** Far enough up that no page is longer. */
const ABOVE = "1000000px";

/** Keys that move a page; find in page (Ctrl or Cmd with F or G, F3) is the other. */
const MOVES = new Set([
  "Tab",
  " ",
  "PageDown",
  "PageUp",
  "Home",
  "End",
  "ArrowDown",
  "ArrowUp",
  "F3",
]);

function movesPage(event: KeyboardEvent): boolean {
  return (
    MOVES.has(event.key) ||
    ((event.ctrlKey || event.metaKey) && /^[fg]$/i.test(event.key))
  );
}

/** Starts the reveal on a scroll box. The returned function undoes all of it. */
export function armScrollReveal(box: HTMLElement): () => void {
  if (typeof IntersectionObserver === "undefined") return () => {};

  const waiting = new Set<HTMLElement>();
  const onScreen = new Set<HTMLElement>();
  let line: IntersectionObserver | null = null;
  // Not read: that would force a layout inside the open. A page that starts
  // scrolled counts as a jump to where it is.
  let lastTop = 0;
  let lastTime = 0;
  let rest = 0;

  function show(block: HTMLElement, animate: boolean) {
    if (!waiting.delete(block)) return;
    onScreen.delete(block);
    line?.unobserve(block);
    inBox.unobserve(block);
    block.setAttribute(SCROLL_REVEAL, animate ? "in" : "done");
  }

  function settleSoon() {
    window.clearTimeout(rest);
    rest = window.setTimeout(() => {
      for (const block of [...onScreen]) show(block, true);
    }, REST_MS);
  }

  /** The first report: what is below the fold waits, the rest is left alone. */
  function sort(entries: IntersectionObserverEntry[]) {
    const inset = readToken("--wd-scroll-reveal-inset", box) || "0px";
    line = new IntersectionObserver(
      (crossings) => {
        for (const { isIntersecting, target } of crossings) {
          if (isIntersecting) show(target as HTMLElement, true);
        }
      },
      { root: box, rootMargin: `${ABOVE} 0px -${inset} 0px` },
    );

    for (const { isIntersecting, target } of entries) {
      const block = target as HTMLElement;

      if (isIntersecting || block.matches(REVEAL_WRAPPERS)) {
        inBox.unobserve(block);
        if (!isIntersecting) block.setAttribute(SCROLL_REVEAL, "done");
        continue;
      }

      waiting.add(block);
      block.setAttribute(SCROLL_REVEAL, "wait");
      line.observe(block);
    }
  }

  const inBox = new IntersectionObserver(
    (entries) => {
      if (!line) return sort(entries);

      for (const { isIntersecting, target } of entries) {
        const block = target as HTMLElement;

        if (!waiting.has(block)) continue;
        if (isIntersecting) onScreen.add(block);
        else onScreen.delete(block);
      }
      // Not only a scroll brings a block in: a resize or a closing disclosure does.
      if (onScreen.size > 0) settleSoon();
    },
    { root: box, rootMargin: `${ABOVE} 0px 0px 0px` },
  );

  function onScroll(event: Event) {
    const top = box.scrollTop;
    const step = Math.abs(top - lastTop);
    const ms = Math.min(
      FRAME_MAX_MS,
      Math.max(FRAME_MIN_MS, event.timeStamp - lastTime),
    );

    lastTop = top;
    lastTime = event.timeStamp;
    if (waiting.size === 0) return;
    if ((step / ms) * 1000 > JUMP_SPEED * box.clientHeight) showReached();
    if (step >= REST_PX) settleSoon();
  }

  /** After a jump: everything down to the foot of the box. Reads layout, once a jump. */
  function showReached() {
    const foot = box.getBoundingClientRect().bottom;
    const reached = [...waiting].filter(
      (block) => block.getBoundingClientRect().top < foot,
    );

    for (const block of reached) show(block, false);
  }

  /** A reader on the keyboard gets the whole page: no key press is animated. */
  function onKey(event: KeyboardEvent) {
    if (event.defaultPrevented || !movesPage(event)) return;
    for (const block of [...waiting]) show(block, false);
  }

  function onFocus(event: FocusEvent) {
    for (const block of waiting) {
      if (block.contains(event.target as Node)) return show(block, false);
    }
  }

  function onEnd(event: AnimationEvent) {
    const block = event.target as HTMLElement;

    if (
      event.animationName === "wd-enter-fade" &&
      block.getAttribute(SCROLL_REVEAL) === "in"
    ) {
      block.setAttribute(SCROLL_REVEAL, "done");
    }
  }

  for (const block of box.querySelectorAll(
    `${REVEAL_BLOCKS}, ${REVEAL_WRAPPERS}`,
  )) {
    inBox.observe(block);
  }
  box.addEventListener("scroll", onScroll, { passive: true });
  box.addEventListener("focusin", onFocus);
  box.addEventListener("animationend", onEnd);
  // On the window, so a dialog over the page has already taken its own keys.
  window.addEventListener("keydown", onKey);

  return () => {
    window.clearTimeout(rest);
    inBox.disconnect();
    line?.disconnect();
    box.removeEventListener("scroll", onScroll);
    box.removeEventListener("focusin", onFocus);
    box.removeEventListener("animationend", onEnd);
    window.removeEventListener("keydown", onKey);
    for (const block of box.querySelectorAll(`[${SCROLL_REVEAL}]`)) {
      block.removeAttribute(SCROLL_REVEAL);
    }
  };
}
