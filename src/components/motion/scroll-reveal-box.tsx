"use client";

import { useRef, type ReactNode } from "react";
import { useDrawerEntrance } from "@/components/work/use-drawer-entrance";
import { armScrollReveal } from "./scroll-reveal";
import { armScrollScrub } from "./scroll-scrub";
import "./scroll-reveal.css";

/** The running reveal of each scroll box, so a reset undoes exactly its own. */
const armed = new WeakMap<HTMLElement, () => void>();

/** Preview only (pf-5lp.80): `?reveal=once` is round 1. Goes before the PR. */
function playsOnce(): boolean {
  return new URLSearchParams(window.location.search).get("reveal") === "once";
}

function disarm(box: HTMLElement) {
  armed.get(box)?.();
  armed.delete(box);
}

function arm(box: HTMLElement) {
  disarm(box);
  armed.set(box, playsOnce() ? armScrollReveal(box) : armScrollScrub(box));
}

/**
 * A drawer page's scroll box whose blocks reveal on scroll (scroll-reveal.ts). A
 * page takes the reveal by scrolling in this box.
 *
 * It is armed by the trigger every drawer entrance has (use-drawer-entrance.ts):
 * once per landing, never under reduced motion, kept through a close and a reopen, and
 * undone when the drawer has closed. A late bundle arms it too: only what is off
 * screen by then is held.
 */
export function ScrollRevealBox({
  id,
  className,
  children,
}: {
  id: string;
  className: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement | null>(null);

  useDrawerEntrance(ref, {
    play: arm,
    reset: disarm,
    playOnRest: true,
    playLate: true,
  });

  return (
    <div ref={ref} id={id} className={className}>
      {children}
    </div>
  );
}
