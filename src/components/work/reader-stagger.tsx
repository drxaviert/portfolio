"use client";

import { useLayoutEffect } from "react";
import { ENTER_WITH_PANEL } from "./enter-with-panel";
import { tagStagger } from "./entrance-stagger";
import { READER_SCROLL_ID } from "./parts";

/**
 * Releases the reader's entrance and numbers its beats (entrance-stagger.ts).
 * A case study has none: it enters all at once (enter-with-panel.ts) and is only
 * released. It renders nothing: on mount, and again when the study changes, it walks the scroll
 * column in reading order and gives each rendered beat its number in
 * `--wd-enter-i`. entrance.css turns the number into the delay.
 *
 *   breadcrumb, title, the three kickers (with their rule), the three values,
 *   every body block, the next-study link
 *
 * A block that is not displayed (a case study's MDX paragraphs are hidden)
 * takes no number, so the beat has no gap whatever the study's order is.
 *
 * It runs in a layout effect, before paint and before the drawer's reveal, and
 * sets `data-stagger` on the column when done: until then entrance.css holds
 * the server-rendered blocks hidden, so a direct load never plays a beat that
 * the numbers are about to change.
 */
export function ReaderStagger({ slug }: { slug: string }) {
  useLayoutEffect(() => {
    const scroll = document.getElementById(READER_SCROLL_ID);

    if (!scroll) return;

    if (scroll.classList.contains(ENTER_WITH_PANEL)) {
      scroll.dataset.stagger = "";
      return;
    }

    const all = (selector: string) =>
      Array.from(scroll.querySelectorAll<HTMLElement>(selector));

    tagStagger(
      [
        all(".wd-reader-back-row .wd-breadcrumb"),
        all(".wd-intro-title"),
        all(".wd-cells, .wd-cell .wd-kicker"),
        all(".wd-intro-subtitle"),
        // One beat per body block, in DOM order.
        ...all(".wd-prose:not(.about-prose) > *").map((block) => [block]),
        all(".wd-reader-main > .wd-projnav"),
      ],
      { prop: "--wd-enter-i", skipHidden: true },
    );
    scroll.dataset.stagger = "";
  }, [slug]);

  return null;
}
