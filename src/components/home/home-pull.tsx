"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef } from "react";
import {
  EDGE_PULL,
  EDGE_PULL_REST,
  feedPull,
  isPullAtRest,
  pullOffset,
  stepPull,
  wheelPull,
} from "@/components/motion/edge-pull";
import type { EdgePull, EdgePullTuning } from "@/components/motion/edge-pull";
import { DOCK_SELECTOR } from "@/components/nav/nav-flight";
import { mq } from "@/lib/breakpoints";
import { isHomeCovered } from "./home-cover";
import { useReducedMotion } from "./use-reduced-motion";
import "./home-pull.css";

/**
 * What the pull moves: what native scroll moves on this page. The frame holds
 * the cards and the hairlines; the nav is a sibling of the page that sits in the
 * composition's last row from 768 up, so it gets the same offset. Both are
 * zoomed by --home-fit, so the same px paints the same. The sky and the edge
 * blur are the window's and stay still.
 */
const MOVES = ["[data-home-frame]", DOCK_SELECTOR];

/**
 * Dev only: `/?pull` compares three strengths live. The NODE_ENV test folds to
 * false in a production build, so the import never survives it.
 */
const PullCompare =
  process.env.NODE_ENV === "development"
    ? dynamic(() =>
        import("@/components/dev/pull-compare").then((m) => m.PullCompare),
      )
    : null;

/** The wake has no frame before it: count one. */
const FIRST_FRAME_MS = 1000 / 120;

/** A box between the target and the page that scrolls by itself. */
function inOwnScroller(target: EventTarget | null): boolean {
  let node = target instanceof Element ? target : null;

  for (; node && node !== document.body; node = node.parentElement) {
    if (
      node.scrollHeight > node.clientHeight &&
      /auto|scroll/.test(getComputedStyle(node).overflowY)
    ) {
      return true;
    }
  }

  return false;
}

/**
 * The homepage's edge pull (motion/edge-pull.ts): scroll past the top or the
 * bottom of the page and the composition gives, then springs back. At most
 * window sizes home does not scroll at all, so any wheel is past the end; on a
 * window shorter than the composition the page scrolls first.
 *
 * It only listens. The wheel listener is passive, so nothing it does can hold up
 * a scroll, a zoom or a carousel step, and nothing on the homepage reads the
 * wheel. Touch is not read: below 768 the stack steps on every vertical drag,
 * and from 768 the browser has its own answer (pull-to-refresh, the bounce).
 *
 * Off while the page's scroll is locked (the drawer from its first frame to its
 * last, the painting's dialog), until the entrance has played, where the nav is
 * the phone dock, on a pinch-zoomed page and under reduced motion. Off means no
 * new input: a pull already out springs home.
 */
export function HomePull() {
  const reduced = useReducedMotion();
  const tuning = useRef(EDGE_PULL);
  const pick = useCallback((next: EdgePullTuning) => {
    tuning.current = next;
  }, []);

  useEffect(() => {
    if (reduced || typeof window.matchMedia !== "function") return;

    const composed = window.matchMedia(mq.topNav);
    const root = document.documentElement;
    let pull: EdgePull = EDGE_PULL_REST;
    let movers: HTMLElement[] = [];
    let raf = 0;
    let frameAt: number | null = null;
    // Read once per gesture, scrolling or not: the page's scroll range, and
    // whether the wheel is over a box that scrolls by itself.
    let wheelAt = Number.NEGATIVE_INFINITY;
    let range = 0;
    let elsewhere = false;
    // Where the page was before the event in hand. The browser scrolls first and
    // tells a passive listener after, so the live scrollTop already includes
    // this event; the last scroll event does not.
    let top = 0;

    const onScroll = () => {
      top = (document.scrollingElement ?? root).scrollTop;
    };

    const listening = () =>
      composed.matches &&
      root.dataset.entrancePlayed === "true" &&
      document.body.style.overflow !== "hidden" &&
      (window.visualViewport?.scale ?? 1) <= 1.01;

    /** Back at 0 with nothing left on the elements. */
    function rest() {
      cancelAnimationFrame(raf);
      raf = 0;
      frameAt = null;
      // The gesture is kept: its inertia may still be arriving.
      pull = { ...pull, edge: EDGE_PULL_REST.edge, drive: 0 };
      if (movers.length === 0) return;

      for (const element of movers) {
        element.style.removeProperty("translate");
        element.style.removeProperty("will-change");
      }
      movers = [];
      root.style.removeProperty("overflow");
      // The cards moved under a still pointer, like a scroll: whatever caches
      // their boxes (the ring glow, the hover peek, the hairline light, the
      // orb's gaze) re-reads them on this event.
      window.dispatchEvent(new Event("scroll"));
    }

    function frame(now: number) {
      raf = 0;
      if (isHomeCovered()) return rest();

      pull = stepPull(
        pull,
        (frameAt === null ? FIRST_FRAME_MS : now - frameAt) / 1000,
        tuning.current,
      );
      frameAt = now;
      if (isPullAtRest(pull)) return rest();

      const offset = `0 ${pullOffset(pull, tuning.current).toFixed(2)}px`;
      for (const element of movers) element.style.translate = offset;
      raf = requestAnimationFrame(frame);
    }

    function wake() {
      if (raf) return;

      movers = MOVES.flatMap(
        (selector) => document.querySelector<HTMLElement>(selector) ?? [],
      );
      for (const element of movers) element.style.willChange = "translate";
      // The nav is the body's child, not <main>'s, so nothing clips it: pushed
      // past the window's bottom edge it makes the page taller, and a page with
      // no scrollbar would flash one and narrow. There is nothing to scroll, so
      // the page is held for the length of the pull.
      if (range <= 0) root.style.overflow = "hidden";
      raf = requestAnimationFrame(frame);
    }

    function onWheel(event: WheelEvent) {
      const px = wheelPull(event);
      if (px === 0 || !listening()) return;

      if (event.timeStamp - wheelAt > EDGE_PULL.gestureGapMs) {
        const page = document.scrollingElement ?? root;
        // Not while a pull is out: the nav it pushes down counts as page.
        if (!raf) range = page.scrollHeight - page.clientHeight;
        elsewhere = inOwnScroller(event.target);
      }
      wheelAt = event.timeStamp;
      if (elsewhere) return;
      // The page still had somewhere to go: the scroll is the browser's.
      if (px > 0 ? top < range - 1 : top > 0) return;

      pull = feedPull(pull, -px, event.timeStamp, tuning.current);
      // Inertia that no longer counts adds nothing: stay asleep.
      if (!isPullAtRest(pull)) wake();
    }

    function onVisibility() {
      if (document.hidden) rest();
    }

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("wheel", onWheel, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    composed.addEventListener("change", rest);

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("wheel", onWheel);
      document.removeEventListener("visibilitychange", onVisibility);
      composed.removeEventListener("change", rest);
      rest();
    };
  }, [reduced]);

  return PullCompare ? <PullCompare onPick={pick} /> : null;
}
