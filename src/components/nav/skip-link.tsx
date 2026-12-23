"use client";

import type { MouseEvent } from "react";
import { usePathname } from "next/navigation";
import { DOCK_SELECTOR } from "./nav-flight";
import "./skip-link.css";

/**
 * The first tab stop: "Skip to navigation" (pf-h2p.60). The nav is mounted
 * after the page (layout.tsx, so the overlay's focus trap can cycle from the
 * panel into it) but painted at the top, which put it behind every row of a
 * drawer page. This link jumps to it without reordering the DOM. It shows only
 * while focused. The overlay's trap counts it as its first stop
 * (use-overlay-behaviour.ts, `data-skip-link`); message screens have no nav
 * from 768 and hide it there (message-screen.css).
 */
export function SkipLink() {
  // The /dev prototypes draw their own chrome and get no dock.
  if (usePathname().startsWith("/dev")) return null;

  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    // Focus moves; the URL and history stay as they are.
    event.preventDefault();
    document
      .querySelector<HTMLElement>(`${DOCK_SELECTOR} a[href]`)
      ?.focus({ preventScroll: true });
  }

  return (
    <a
      className="skip-link"
      href="#site-nav"
      data-skip-link=""
      onClick={onClick}
    >
      Skip to navigation
    </a>
  );
}
