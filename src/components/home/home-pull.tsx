"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import {
  createEdgePull,
  EDGE_PULL,
  wheelPull,
} from "@/components/motion/edge-pull";
import type { PullEngine } from "@/components/motion/edge-pull";
import { DOCK_SELECTOR } from "@/components/nav/nav-flight";
import { mq } from "@/lib/breakpoints";
import { guardHome, isHomeCovered } from "./home-cover";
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
 * Dev only: `/?pull` compares how three versions feel, live. The NODE_ENV test folds to
 * false in a production build, so the import never survives it.
 */
const PullCompare =
  process.env.NODE_ENV === "development"
    ? dynamic(() =>
        import("@/components/dev/pull-compare").then((m) => m.PullCompare),
      )
    : null;

/** From this window height up the pull has its full travel. */
const FULL_HEIGHT_PX = 900;

/**
 * The share of the travel a window gets: its height against the full one, cubed.
 * A short window keeps its nav under 20px from the bottom edge, so in plain
 * proportion a hard flick would still push most of it out of sight. Cubed, 800px
 * gets 70%, 700px 47% and 600px 30%, with no step anywhere.
 */
const reachAt = (height: number) => Math.min(1, height / FULL_HEIGHT_PX) ** 3;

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
 * bottom of the page and the composition gives, then snaps back. At most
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
 * new input: a pull already out goes home.
 */
export function HomePull() {
  const reduced = useReducedMotion();
  // Only the dev comparison ever changes it.
  const [createPull, setCreatePull] = useState(() => createEdgePull);
  const pick = useCallback(
    (create: () => PullEngine) => setCreatePull(() => create),
    [],
  );

  useEffect(() => {
    if (reduced || typeof window.matchMedia !== "function") return;

    const composed = window.matchMedia(mq.topNav);
    const root = document.documentElement;
    const pull = createPull();
    let reach = reachAt(window.innerHeight);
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
      pull.settle();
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

      pull.step((frameAt === null ? FIRST_FRAME_MS : now - frameAt) / 1000);
      frameAt = now;
      if (pull.atRest()) return rest();

      const offset = `0 ${(pull.offset() * reach).toFixed(2)}px`;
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

      pull.feed(-px, event.timeStamp);
      // Inertia that no longer counts adds nothing: stay asleep.
      if (!pull.atRest()) wake();
    }

    function onVisibility() {
      if (document.hidden) rest();
    }

    // A pull already out takes the new size from its next frame.
    const onResize = guardHome(() => {
      reach = reachAt(window.innerHeight);
    });

    onScroll();
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("wheel", onWheel, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    composed.addEventListener("change", rest);

    return () => {
      onResize.dispose();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("wheel", onWheel);
      document.removeEventListener("visibilitychange", onVisibility);
      composed.removeEventListener("change", rest);
      rest();
    };
  }, [reduced, createPull]);

  return PullCompare ? <PullCompare onPick={pick} /> : null;
}
