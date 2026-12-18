"use client";

import Lenis from "lenis";
import { useEffect } from "react";
import { useReducedMotion } from "@/components/home/use-reduced-motion";
import "./smooth-scroll.css";

/**
 * The live drawer view. The selector deliberately excludes the outgoing
 * snapshot (`data-leave`) and a closed shell. A route swap replaces the view,
 * so the provider rebinds to the new element.
 */
const LIVE_VIEW =
  '.wd-expand-layer:not([data-phase="closed"]) .wd-drawer-view:not([data-leave])';

/**
 * Every surface that scrolls on the site, and the content box inside it that
 * Lenis measures. This list is the single source of truth: a new scroller gets
 * smooth scrolling by being added here, never by a second provider.
 */
const TARGETS: { scroller: string; column: string }[] = [
  // Studies, About and Play.
  { scroller: `${LIVE_VIEW} #wd-reader-scroll`, column: ".wd-reader-column" },
  // The Work index and its sections, and the design-system page, which lives
  // in the same box.
  { scroller: `${LIVE_VIEW} #wd-index-scroll`, column: ".wd-index-column" },
  // The painting dialog's text, when it is taller than the dialog.
  { scroller: ".art-dialog-copy", column: "" },
];

/**
 * Lenis smooth scrolling for every scroll box the site has.
 *
 * The shipped routes are fitted to the viewport, so the window itself does not
 * scroll on `/` or `/work*`; content scrolls inside the drawer's reader and
 * index boxes, and inside the art dialog. One Lenis instance is mounted per
 * box, directly on it (wrapper, content and event target), not on the window,
 * and `allowNestedScroll` stays off, so a box that is not in `TARGETS` is never
 * adopted.
 *
 * Surfaces that must keep their own wheel behaviour carry
 * `data-lenis-prevent`: the WebGL canvas (pan and wheel zoom) and its focus
 * viewer. They are not in `TARGETS`. The art dialog root carries it too, so
 * wheel over its artwork stays native; only its text column is smoothed.
 *
 * Touch is never smoothed (`syncTouch: false`), so the mobile gate and every
 * touch scroll stay native. Reduced motion is not a softer lerp: every
 * instance is destroyed and the page falls back to the browser's own scrolling.
 */
export function SmoothScroll() {
  const reduced = useReducedMotion();

  useEffect(() => {
    if (reduced) return;

    // The hook starts from the server snapshot (false) and corrects after
    // hydration, but this effect can run first. Read the live preference so a
    // reduced-motion load never constructs Lenis in that window.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    type Binding = { cleanup: () => void };
    const bound = new Map<HTMLElement, Binding>();
    let frame = 0;

    function unbind(element: HTMLElement) {
      bound.get(element)?.cleanup();
      bound.delete(element);
    }

    function bindOne(element: HTMLElement, columnSelector: string) {
      const column =
        (columnSelector &&
          element.querySelector<HTMLElement>(columnSelector)) ||
        element;
      const lenis = new Lenis({
        wrapper: element,
        content: column,
        eventsTarget: element,
        lerp: 0.1,
        autoRaf: true,
        wheelMultiplier: 1,
        syncTouch: false,
        // Explicit: only the listed wrappers are smoothed. Lenis must not
        // discover and adopt any other scroll box.
        allowNestedScroll: false,
        respectReducedMotion: true,
      });

      function settle() {
        lenis.scrollTo(lenis.actualScroll, { immediate: true, force: true });
      }

      /**
       * A native programmatic scroll (`scrollTo({ behavior: "smooth" })`, an
       * anchor, a scrollbar drag, PageDown) must win over Lenis' in-flight
       * animation. Lenis ignores native scroll events while it is animating, so
       * without this the reader's "↑ Top" and any in-page jump were pulled back
       * to the wheel's target. When the actual position leaves the value Lenis
       * last wrote, close the animation on the native position; the browser's
       * own scroll then continues undisturbed.
       */
      function yieldToNativeScroll() {
        if (lenis.isScrolling !== "smooth") return;
        if (Math.abs(lenis.actualScroll - lenis.animatedScroll) < 2) return;
        settle();
      }

      /**
       * A press or key that will scroll natively must land before Lenis writes
       * its next frame: the write itself would cancel the browser's smooth
       * scroll. Stop the momentum first, but only for events inside this
       * scroller; the canvas, the viewer and the nav are not in scope.
       */
      function stopInertia(event: Event) {
        const target = event.target;

        if (!(target instanceof Node) || !element.contains(target)) return;
        if (lenis.isScrolling !== "smooth") return;
        settle();
      }

      element.addEventListener("scroll", yieldToNativeScroll, {
        passive: true,
      });
      document.addEventListener("pointerdown", stopInertia, {
        capture: true,
        passive: true,
      });
      document.addEventListener("keydown", stopInertia, { capture: true });

      bound.set(element, {
        cleanup: () => {
          element.removeEventListener("scroll", yieldToNativeScroll);
          document.removeEventListener("pointerdown", stopInertia, {
            capture: true,
          });
          document.removeEventListener("keydown", stopInertia, {
            capture: true,
          });
          lenis.destroy();
        },
      });
    }

    function bind() {
      const live = new Map<HTMLElement, string>();

      for (const { scroller, column } of TARGETS) {
        for (const element of document.querySelectorAll<HTMLElement>(
          scroller,
        )) {
          live.set(element, column);
        }
      }

      // Gone from the page (route swap, closed shell, closed dialog): destroy.
      for (const element of [...bound.keys()]) {
        if (!live.has(element)) unbind(element);
      }

      // Same element keeps its live instance; a new one is bound.
      for (const [element, column] of live) {
        if (!bound.has(element)) bindOne(element, column);
      }
    }

    function schedule() {
      if (frame) return;

      frame = requestAnimationFrame(() => {
        frame = 0;
        bind();
      });
    }

    // Delay the first bind by one frame: Lenis adds `.lenis` to the
    // server-rendered scroller, and doing that before React has finished
    // hydrating the page reads as an attribute mismatch. By the first frame
    // the hydration pass is done.
    schedule();

    // A view swap replaces the scroller; a close flips the layer's phase; the
    // dialog mounts and unmounts. Watch just those facts instead of re-reading
    // the DOM on every frame.
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-phase", "data-leave"],
    });

    return () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
      for (const element of [...bound.keys()]) unbind(element);
    };
  }, [reduced]);

  return null;
}
