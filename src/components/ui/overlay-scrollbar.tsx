"use client";

import { useEffect, useRef } from "react";
import { registerResizeStep } from "@/lib/resize-step";
import "./overlay-scrollbar.css";

const MIN_THUMB = 32;

/** How long the thumb eases to a new length after a filter settles. */
const SETTLE_MS = 260;

/**
 * Dispatched on the scroller by a caller that is about to change its content
 * height (the /work filter). `contentHeight` is the scrollHeight the content
 * will settle at, held for `holdMs` while rows are still leaving, so the bar
 * can fade the moment the intent is known rather than when layout catches up.
 * Without `contentHeight` it is a synchronous re-measure of the committed DOM.
 */
export const SCROLL_INTENT_EVENT = "wd:scroll-intent";
export type ScrollIntent = { contentHeight?: number; holdMs?: number };

/** Sends a ScrollIntent to the scroller with this id, on the caller's click. */
export function announceScrollIntent(targetId: string, detail: ScrollIntent) {
  document
    .getElementById(targetId)
    ?.dispatchEvent(
      new CustomEvent<ScrollIntent>(SCROLL_INTENT_EVENT, { detail }),
    );
}

/**
 * The drawer's scrollbar. The scroll container hides its native bar (a native
 * bar pops in and out with the content and sits under the blur bands), and this
 * thumb is painted in a sibling layer above the BlurStack, so the blur never
 * touches it and its fade is ours to time.
 *
 * It reads the scroller by id, positions itself by writing CSS variables and a
 * data attribute directly (no React state, so scrolling never re-renders), and
 * supports dragging and track clicks.
 */
export function OverlayScrollbar({ targetId }: { targetId: string }) {
  const barRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const scroller = document.getElementById(targetId);
    const bar = barRef.current;
    const thumb = thumbRef.current;
    if (!scroller || !bar || !thumb) return;

    let predicted: number | null = null;
    let holdTimer = 0;
    let settleTimer = 0;
    // Registered with the reader's one resize step (lib/resize-step.ts): the
    // read phase touches layout, the write phase only writes the bar.
    const step = registerResizeStep({
      targets: [scroller, ...Array.from(scroller.children)],
      read() {
        const { scrollHeight, clientHeight, scrollTop } = scroller;

        return {
          scrollHeight,
          clientHeight,
          scrollTop,
          track: bar.clientHeight,
          predicted,
        };
      },
      write({ scrollHeight, clientHeight, scrollTop, track, predicted }) {
        const overflow = (predicted ?? scrollHeight) - clientHeight > 1;
        bar.dataset.overflow = overflow ? "true" : "false";
        /* Freeze the last overflowing geometry through the fade-out: with no
           overflow the thumb would recompute to the full track and snap. */
        if (!overflow || predicted !== null) return;
        const size = Math.max(
          MIN_THUMB,
          (clientHeight / Math.max(scrollHeight, 1)) * track,
        );
        const range = scrollHeight - clientHeight;
        const offset = range > 0 ? (scrollTop / range) * (track - size) : 0;
        thumb.style.height = `${size}px`;
        thumb.style.transform = `translate3d(0, ${offset}px, 0)`;
      },
    });
    const measure = () => step.runNow();
    const schedule = () => step.request();

    const settle = () => {
      bar.dataset.settle = "true";
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => {
        delete bar.dataset.settle;
      }, SETTLE_MS);
    };
    const onIntent = (event: Event) => {
      const { contentHeight, holdMs = 0 } =
        (event as CustomEvent<ScrollIntent>).detail ?? {};
      window.clearTimeout(holdTimer);
      predicted = contentHeight ?? null;
      measure();
      if (predicted !== null) {
        holdTimer = window.setTimeout(() => {
          predicted = null;
          settle();
          measure();
        }, holdMs);
      } else {
        settle();
      }
    };

    scroller.addEventListener(SCROLL_INTENT_EVENT, onIntent);
    scroller.addEventListener("scroll", schedule, { passive: true });
    /* A height transition ending can change the scrollable overflow without
       resizing any observed box (an overflow:clip flipping, a clamped
       transform), so re-measure when any transition inside settles or cancels. */
    scroller.addEventListener("transitionend", schedule);
    scroller.addEventListener("transitioncancel", schedule);
    const mutate = new MutationObserver(() => {
      for (const child of Array.from(scroller.children)) step.observe(child);
      schedule();
    });
    mutate.observe(scroller, { childList: true });
    step.runInitial();

    let dragFrom: { y: number; top: number } | null = null;
    const onThumbDown = (event: PointerEvent) => {
      event.preventDefault();
      event.stopPropagation();
      thumb.setPointerCapture(event.pointerId);
      dragFrom = { y: event.clientY, top: scroller.scrollTop };
      bar.dataset.dragging = "true";
    };
    const onMove = (event: PointerEvent) => {
      if (!dragFrom) return;
      const track = bar.clientHeight - thumb.offsetHeight;
      const range = scroller.scrollHeight - scroller.clientHeight;
      if (track <= 0) return;
      scroller.scrollTop =
        dragFrom.top + ((event.clientY - dragFrom.y) / track) * range;
    };
    const onUp = () => {
      dragFrom = null;
      delete bar.dataset.dragging;
    };
    const onTrackDown = (event: PointerEvent) => {
      if (event.target !== bar) return;
      const rect = thumb.getBoundingClientRect();
      const dir = event.clientY < rect.top ? -1 : 1;
      scroller.scrollBy({ top: dir * scroller.clientHeight * 0.9 });
    };

    thumb.addEventListener("pointerdown", onThumbDown);
    thumb.addEventListener("pointermove", onMove);
    thumb.addEventListener("pointerup", onUp);
    thumb.addEventListener("pointercancel", onUp);
    bar.addEventListener("pointerdown", onTrackDown);

    return () => {
      step.destroy();
      window.clearTimeout(holdTimer);
      window.clearTimeout(settleTimer);
      scroller.removeEventListener(SCROLL_INTENT_EVENT, onIntent);
      scroller.removeEventListener("scroll", schedule);
      scroller.removeEventListener("transitionend", schedule);
      scroller.removeEventListener("transitioncancel", schedule);
      mutate.disconnect();
      thumb.removeEventListener("pointerdown", onThumbDown);
      thumb.removeEventListener("pointermove", onMove);
      thumb.removeEventListener("pointerup", onUp);
      thumb.removeEventListener("pointercancel", onUp);
      bar.removeEventListener("pointerdown", onTrackDown);
    };
  }, [targetId]);

  return (
    <div
      ref={barRef}
      className="wd-scrollbar"
      data-overflow="false"
      aria-hidden="true"
    >
      <div ref={thumbRef} className="wd-scrollbar-thumb" />
    </div>
  );
}
