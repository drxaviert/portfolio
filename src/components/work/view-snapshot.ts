"use client";

/**
 * A static copy of a live overlay subtree, for the frame or two a motion needs
 * it after React has already swapped the real one out.
 *
 * The page under the drawer's layout is a router slot, not a frozen element: the
 * layout's `children` is the same slot across `/work` and `/work/<slug>`, and it
 * re-renders with the new route's content in place. Re-rendering the old
 * element would therefore paint the *new* study while an exit animation runs —
 * which is exactly the flash the audit found. Cloning the DOM before the commit
 * is the only frozen copy available.
 *
 * Ids and tab stops are stripped: the copy must never be a second target for
 * `getElementById` or Tab, and it is marked inert and hidden from assistive
 * technology by the caller.
 */
export function snapshotElement<T extends HTMLElement>(element: T): T {
  const clone = element.cloneNode(true) as T;

  freezeEntrance(element, clone);
  freezeVideos(element, clone);

  for (const node of clone.querySelectorAll<HTMLElement>("[id]")) {
    node.removeAttribute("id");
  }

  for (const node of clone.querySelectorAll<HTMLElement>("[tabindex]")) {
    node.setAttribute("tabindex", "-1");
  }

  for (const node of clone.querySelectorAll<HTMLElement>("[autofocus]")) {
    node.removeAttribute("autofocus");
  }

  clone.setAttribute("aria-hidden", "true");
  clone.setAttribute("inert", "");

  return clone;
}

/** What an entrance animates, so what a copy has to be told. */
const FROZEN = ["opacity", "transform", "filter"] as const;

/**
 * A copy plays no entrance (drawer-shell.css), so one taken while the page is
 * still entering would show every block at full. Write what each part shows
 * right now onto its copy: the blocks, the rules drawn as `::before` (through
 * custom properties, a pseudo-element takes no inline style), and the view's own
 * fade-in when a second swap follows the first. A block still waiting for its beat
 * counts: it shows at 0. Only while the source is in the document: a detached
 * element has no animations to read, which is why every copy is taken before
 * React removes the page.
 */
export function freezeEntrance(source: HTMLElement, clone: HTMLElement): void {
  if (typeof source.getAnimations !== "function") return;

  const blocks = new Set<Element>();
  const rules = new Set<Element>();
  for (const animation of source.getAnimations({ subtree: true })) {
    const effect = animation.effect as KeyframeEffect | null;
    const target = effect?.target;
    // One a script plays goes by its id (motion/scroll-reveal.ts).
    const name = (animation as CSSAnimation).animationName ?? animation.id;
    if (!target) continue;

    if (!/^wd-(view-in$|enter-|rule-)/.test(name)) continue;
    if (!effect.pseudoElement) blocks.add(target);
    else if (effect.pseudoElement === "::before") rules.add(target);
  }
  if (blocks.size === 0 && rules.size === 0) return;

  const copies = [clone, ...clone.querySelectorAll<HTMLElement>("*")];
  [source, ...source.querySelectorAll("*")].forEach((element, index) => {
    const copy = copies[index];

    if (blocks.has(element)) {
      const live = getComputedStyle(element);
      for (const name of FROZEN) copy.style[name] = live[name];
      delete copy.dataset.enter;
    }
    if (rules.has(element)) {
      const live = getComputedStyle(element, "::before");
      for (const name of FROZEN) {
        copy.style.setProperty(`--wd-frozen-${name}`, live[name]);
      }
      copy.dataset.frozenRule = "";
    }
  });
}

const HELD = "canvas[data-held]";

/**
 * What `cloneNode` leaves out: the pixels of a video and of a held frame.
 *
 * It copies a `<video>`'s markup, not its decoded frame: the copy
 * reloads and shows frame 0 (or the poster) until it buffers, so a clip the
 * visitor was watching visibly snapped back to its start as the exit faded.
 * Replace each copy with a `<canvas>` holding the frame the live video is on.
 * A canvas is a replaced element, so the copy's classes, data attributes, inline
 * style and `object-fit` keep it drawn like the video. A video with nothing
 * decoded yet is left as the plain copy. The frame a grid tile's clip was left on
 * (`canvas[data-held]`, tile-clip.tsx) comes out of `cloneNode` empty: drawn again.
 */
export function freezeVideos(source: HTMLElement, clone: HTMLElement): void {
  const live = source.querySelectorAll("video");

  clone.querySelectorAll("video").forEach((copy, index) => {
    const video = live[index];

    if (!video || video.readyState < 2 || !video.videoWidth) return;

    try {
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext("2d")?.drawImage(video, 0, 0);
      canvas.className = copy.className;
      Object.assign(canvas.dataset, copy.dataset);
      canvas.setAttribute("style", copy.getAttribute("style") ?? "");
      copy.replaceWith(canvas);
    } catch {
      // Keep the plain copy rather than break the exit.
    }
  });

  const held = source.querySelectorAll<HTMLCanvasElement>(HELD);
  clone.querySelectorAll<HTMLCanvasElement>(HELD).forEach((copy, index) => {
    if (held[index]?.width) {
      copy.getContext("2d")?.drawImage(held[index], 0, 0);
    }
  });
}

const SCROLLERS = ".wd-reader-scroll, .wd-index-scroll";

/**
 * Where the reader's and the index's scrollers are, read from the live element.
 * `cloneNode` copies the markup, not the scroll position, so the copy starts at
 * the top unless these are carried across.
 *
 * Read while the source is still in the document: a scroller with no layout box
 * reports `scrollTop` 0, so the same read after the swap would find nothing.
 */
export function readScrollOffsets(element: HTMLElement): number[] {
  return Array.from(
    element.querySelectorAll<HTMLElement>(SCROLLERS),
    (node) => node.scrollTop,
  );
}

/**
 * Put those positions on the copy. The copy must already be in the document:
 * a detached scroller has a scroll height of 0, so the browser clamps every
 * write back to 0 — which is why the cross-fade used to flash the top of a
 * page the visitor had scrolled.
 */
export function writeScrollOffsets(
  copy: HTMLElement,
  offsets: readonly number[],
): void {
  const targets = copy.querySelectorAll<HTMLElement>(SCROLLERS);

  offsets.forEach((top, index) => {
    const target = targets[index];

    // A fresh copy already sits at the top. Skipping the write also skips the
    // synchronous style + layout a `scrollTop` write forces: the copy is laid
    // out once, with the new view, in the frame's own rendering update.
    if (target && top > 0) target.scrollTop = top;
  });
}

/**
 * Track a live view's scroll offsets without per-event DOM queries.
 *
 * A scroll event only stores `target.scrollTop` (one read, layout is clean at
 * that point in the frame) in a map keyed by the scroller; a scroller that has
 * never scrolled reads as 0; the scroller list is
 * resolved only in `read()`, which also works after the view detaches (a
 * detached scroller reports 0, but the map still holds its last live value).
 */
export function trackScrollOffsets(element: HTMLElement) {
  // No initial read: a view starts at the top, and a restored or programmatic
  // scroll fires a scroll event that lands in the map. Reading `scrollTop` at
  // mount forced a full style + layout of the new view inside the open commit
  // (about 90ms at 4x CPU).
  const last = new Map<HTMLElement, number>();

  const onScroll = (event: Event) => {
    const node = event.target;

    if (node instanceof HTMLElement && node.matches(SCROLLERS)) {
      last.set(node, node.scrollTop);
    }
  };

  element.addEventListener("scroll", onScroll, {
    capture: true,
    passive: true,
  });

  return {
    read: () =>
      Array.from(
        element.querySelectorAll<HTMLElement>(SCROLLERS),
        (node) => last.get(node) ?? 0,
      ),
    stop: () =>
      element.removeEventListener("scroll", onScroll, { capture: true }),
  };
}
