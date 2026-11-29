"use client";

import Link from "next/link";
import { createPortal } from "react-dom";
import type {
  CSSProperties,
  FocusEvent as ReactFocusEvent,
  PointerEvent as ReactPointerEvent,
  ReactNode,
} from "react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { rectZoom } from "@/components/home/layout-zoom";
import { Cover } from "@/components/work/cover";
import type { ThumbVideo } from "@/lib/media";
import type { WorkMeta } from "@/lib/work";
import { BlurStack } from "./blur-stack";
import type { RowMotion } from "./work-filter";
import { prefersReducedMotion } from "@/components/home/use-reduced-motion";
import { useDrawerEntrance } from "./use-drawer-entrance";
import { INDEX_SCROLL_ID, INDEX_TITLE_ID } from "./work-index-ids";
import "./entrance.css";
import "./work-list.css";

const THUMB_WIDTH = 480;
const THUMB_HEIGHT = 360;
/** The box's height over its width when a study has no measured media. */
const DEFAULT_ASPECT = THUMB_HEIGHT / THUMB_WIDTH;
/** The panel's air from the viewport's bottom when tall media caps it. */
const PANEL_BOTTOM_GAP = 16;
const ENTRANCE_MAX = 12;
/** The top rows' stagger step and the entrance's own length (work-list.css). */
const ENTRANCE_STEP_MS = 80;
const ENTRANCE_DURATION_MS = 900;
const ENTRANCE_LEAD_MS = 300;
const ENTRANCE_HOLD_MS = 160;
/** The step among rows that start together after a scroll (--duration-stagger-1). */
const ENTRANCE_ARRIVAL_STEP_MS = 40;
/** A batch never waits longer than this many steps: nothing sits invisible in view. */
const ENTRANCE_ARRIVAL_MAX_STEPS = 4;
const FAST_SCROLL_PX_PER_MS = 1.5;
/** The panel's air from the reading surface's left edge. */
const PANEL_GUTTER = 16;
/** The panel's air from the list's left edge. */
const PANEL_GAP = 32;
/** Below this the left margin cannot hold a readable panel. */
const PANEL_MIN_WIDTH = 320;
/** Above this the panel stops growing and hugs the list instead. */
const PANEL_MAX_WIDTH = 600;

/** The list keeps its place while a study takes the panel. */
let listScroll = 0;

/**
 * A study's thumbnail at its own ratio (height over width): the hover video's,
 * else the thumb still's or the cover image's, else the old 4:3 box.
 */
function aspectOf(work: WorkMeta | undefined): number {
  const media = work?.thumbVideo ?? work?.thumbImage ?? work?.coverImage;

  return media && media.width > 0 && media.height > 0
    ? media.height / media.width
    : DEFAULT_ASPECT;
}

function canHover(): boolean {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(hover: hover) and (pointer: fine)").matches
  );
}

/**
 * The top of the usable scroll area: below the fixed nav dock, with a small
 * gap. The dock is measured rather than derived from `--wd-nav-height`, which
 * is expressed in `rem` and would read as "4" to parseFloat.
 */
function visibleTop(scrollRect: DOMRect): number {
  const dock = document.querySelector<HTMLElement>("[data-nav-dock]");
  const navBottom = dock
    ? dock.getBoundingClientRect().bottom
    : scrollRect.top + 92;

  return Math.max(scrollRect.top + 8, navBottom + 12);
}

/**
 * A row's hover video. It plays only while it is the visible front slot and
 * rewinds when it leaves, so every hover starts the piece from the top. Under
 * reduced motion it never plays and the poster is the thumbnail.
 */
function HoverVideo({
  video,
  playing,
}: {
  video: ThumbVideo;
  playing: boolean;
}) {
  const ref = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    if (playing && !prefersReducedMotion()) {
      // A play() the browser refuses leaves the poster up; nothing to recover.
      Promise.resolve(element.play()).catch(() => {});
    } else {
      element.pause();
      element.currentTime = 0;
    }
  }, [playing]);

  return (
    <div className="relative h-full w-full overflow-hidden rounded-[12px] bg-surface-container">
      <video
        ref={ref}
        className="absolute inset-0 h-full w-full object-cover"
        src={video.src}
        poster={video.poster}
        width={video.width}
        height={video.height}
        muted
        loop
        playsInline
        preload="auto"
      />
    </div>
  );
}

type Slots = { front: 0 | 1; items: [number | null, number | null] };

// The clip layer needs the body after hydration; an external-store read keeps
// the server render free of it without a mount effect.
const subscribeClient = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

/**
 * The /work index list with one shared hover thumbnail.
 *
 * The row is the shipped list's voice: an 80px year when present, a flexible
 * main column,
 * a 200px right-aligned role, 18x16 padding, a 12px radius and the
 * surface-container hover fill, with a hairline --outline-variant divider
 * between rows. While a row is current the others drop to 40%.
 *
 * The 480x360 thumbnail is centred on the cursor and follows it 1:1 with one
 * rAF-coalesced translate3d per frame. It lives in a fixed layer portalled to
 * the body, above the nav, clipped only by the viewport. With no pointer (a
 * keyboard focus) it parks at the focused row's right end. Touch has no
 * thumbnail. Scroll tracking finds the row under the stationary pointer, and
 * the cursor is hidden only while the thumbnail is showing over a row.
 *
 * Where the centred list leaves an empty left margin wide enough for a 4:3
 * panel (a fine pointer and at least 320px after the gutters), the same media
 * is shown there instead: sticky beside the list, which never moves, with the
 * cursor visible. The media crossfades between rows and nothing shows until a
 * row is current. Below that gate the cursor thumbnail above is the thumbnail.
 */
/** Tags the rows on screen for the entrance stagger; returns how many. */
function markEntranceRows(
  rows: readonly (HTMLElement | null)[],
  scrollRect: DOMRect,
  top: number,
  scale: number,
  scrollHeight: number,
): number {
  let stagger = 0;

  for (const row of rows) {
    if (!row || stagger >= ENTRANCE_MAX) break;

    const rect = row.getBoundingClientRect();
    const rowTop = (rect.top - scrollRect.top) / scale;
    const rowBottom = (rect.bottom - scrollRect.top) / scale;

    if (rowBottom > top && rowTop < scrollHeight) {
      row.dataset.workEnter = "";
      row.style.setProperty("--work-enter-i", String(stagger));
      stagger += 1;
    }
  }

  return stagger;
}

/**
 * Rows below the fold are held at 0 (`data-work-wait`) for the entrance's
 * window. A scroll inside it starts every in-view row that has not started yet
 * (a held row, or a top row still inside its stagger delay), counted from that
 * moment with a small step in reading order (`data-work-late`); the rest are
 * released unanimated when the window ends, so nothing is left hidden and
 * nothing animates on a later scroll.
 */
function waitBelowFold(
  rows: readonly (HTMLElement | null)[],
  scrollRect: DOMRect,
  scrollHeight: number,
  scale: number,
): HTMLElement[] {
  const waiting: HTMLElement[] = [];

  for (const row of rows) {
    if (!row || row.hasAttribute("data-work-enter")) continue;

    if ((row.getBoundingClientRect().top - scrollRect.top) / scale < scrollHeight) {
      continue;
    }

    row.dataset.workWait = "";
    waiting.push(row);
  }

  return waiting;
}

export function WorkList({
  works,
  topControl,
  rowMotion,
}: {
  works: WorkMeta[];
  /** Rows leaving or arriving on a filter change, by slug (work-index.tsx). */
  rowMotion?: Record<string, RowMotion>;
  /** Chrome above the rows (the shared Breadcrumb), part of the column. */
  topControl?: ReactNode;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const [focused, setFocused] = useState<number | null>(null);
  const [dimActive, setDimActive] = useState(false);
  const [panelFits, setPanelFits] = useState(false);
  const portalReady = useSyncExternalStore(
    subscribeClient,
    getClientSnapshot,
    getServerSnapshot,
  );
  const [slots, setSlots] = useState<Slots>({
    front: 1,
    items: [null, null],
  });

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const groupRef = useRef<HTMLDivElement | null>(null);
  const listColumnRef = useRef<HTMLDivElement | null>(null);
  const thumbRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const clipRef = useRef<HTMLDivElement | null>(null);
  const rowRefs = useRef<(HTMLLIElement | null)[]>([]);
  const hoveredRef = useRef<number | null>(null);
  const focusedRef = useRef<number | null>(null);
  const dimTimerRef = useRef<number | null>(null);
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const scrollRafRef = useRef<number | null>(null);
  const fastRef = useRef(false);
  const fastTimerRef = useRef<number | null>(null);
  const lastScrollRef = useRef({ top: 0, time: 0 });
  const velocityRef = useRef(0);
  const frameRef = useRef(0);
  /** The front slot's ratio, which sizes both treatments. */
  const aspectRef = useRef(DEFAULT_ASPECT);
  /** Set when a row-to-row swap changes the ratio of a showing panel. */
  const reshapeRef = useRef(false);
  /** Whether the thumbnail was showing at the last commit. */
  const wasActiveRef = useRef(false);

  /**
   * The panel's gate is a measurement, not a breakpoint: from the reading
   * surface's left edge plus the gutter, to the list's left edge minus the gap,
   * there must be room for a readable 320px panel, and the pointer must be able
   * to hover. Measured from the layout at rest (the drawer's open pose scales
   * the rects, so the phase observer re-measures when it lands) and again on
   * every resize and reveal.
   */
  const measurePanel = useCallback(() => {
    const scroll = scrollRef.current;
    const list = listColumnRef.current;

    if (!scroll || !list) return;

    const surface = scroll.getBoundingClientRect();
    const listRect = list.getBoundingClientRect();
    // The constants are xl design px; the list is drawn at the drawer's --fit
    // zoom, so the gate is the same at every desktop size.
    const fit = rectZoom(list, listRect);
    const available =
      listRect.left - PANEL_GAP * fit - (surface.left + PANEL_GUTTER * fit);

    setPanelFits(available >= PANEL_MIN_WIDTH * fit && canHover());
  }, []);

  // The list keeps its place while a study takes the panel.
  useLayoutEffect(() => {
    const scroll = scrollRef.current;
    if (!scroll) return;

    scroll.scrollTop = listScroll;

    const record = () => {
      listScroll = scroll.scrollTop;
    };

    scroll.addEventListener("scroll", record, { passive: true });

    return () => scroll.removeEventListener("scroll", record);
  }, []);

  /**
   * The panel's box in the empty left margin. The reading surface's left edge
   * plus 16px starts it and the list's left edge minus 32px ends it, so its
   * width is whatever the centred list leaves. Past 600px it stops growing and
   * right-aligns to the list (it keeps hugging the list) rather than drifting
   * away from it. The top-right corner is the anchor: the top is the first
   * row's top and sticks under the nav, the right is the list's edge less the
   * gap. Height follows the current study's own ratio, so nothing is cropped;
   * media too tall for the viewport shrinks (keeping its ratio) toward that
   * corner. Only a ratio change animates the box.
   */
  const placePanel = useCallback(() => {
    const panel = panelRef.current;
    const clip = clipRef.current;
    const scroll = scrollRef.current;
    const list = listColumnRef.current;
    const firstRow = rowRefs.current[0];

    if (!panel || !clip || !scroll || !list || !firstRow) return;

    const clipRect = clip.getBoundingClientRect();
    const scrollRect = scroll.getBoundingClientRect();
    const listRect = list.getBoundingClientRect();
    const firstRowRect = firstRow.getBoundingClientRect();
    // Rects are screen px. The geometry constants are xl design px, scaled by
    // the list's zoom (--fit); the writes go into the clip's own zoomed space.
    const fit = rectZoom(list, listRect);
    const clipZoom = rectZoom(clip, clipRect);
    const left = scrollRect.left + PANEL_GUTTER * fit;
    const right = listRect.left - PANEL_GAP * fit;
    const available = right - left;

    if (available < PANEL_MIN_WIDTH * fit) return;

    const aspect = aspectRef.current;
    const top = Math.max(firstRowRect.top, visibleTop(scrollRect));
    const maxHeight = Math.max(
      PANEL_MIN_WIDTH * fit * aspect,
      window.innerHeight - PANEL_BOTTOM_GAP * fit - top,
    );
    const width = Math.min(
      PANEL_MAX_WIDTH * fit,
      available,
      maxHeight / aspect,
    );
    const height = width * aspect;
    const x = right - width - clipRect.left;
    const y = top - clipRect.top;

    // Only a row-to-row ratio change animates; a resize, a scroll or a fresh
    // hover lands at once.
    if (reshapeRef.current) {
      reshapeRef.current = false;
      panel.setAttribute("data-work-reshape", "");
    }

    panel.style.width = `${width / clipZoom}px`;
    panel.style.height = `${height / clipZoom}px`;
    panel.style.transform = `translate3d(${x / clipZoom}px, ${y / clipZoom}px, 0)`;
  }, []);

  /**
   * Where the thumbnail is. The margin panel places its own fixed box; the
   * cursor thumbnail is centred on the pointer, or parked at the focused row's
   * right end when there is no pointer to follow.
   */
  const placeThumb = useCallback(() => {
    const clip = clipRef.current;

    if (!clip) return;

    if (panelRef.current) {
      placePanel();
      return;
    }

    const thumb = thumbRef.current;
    const point = pointerRef.current;

    if (!thumb) return;

    const clipRect = clip.getBoundingClientRect();
    // The cursor thumbnail keeps its 480px design width (scaled with the
    // clip's --fit zoom) and takes the study's ratio. It snaps: it is already
    // moving with the pointer. Positions are screen px until the write.
    const clipZoom = rectZoom(clip, clipRect);
    const thumbWidth = THUMB_WIDTH * clipZoom;
    const thumbHeight = thumbWidth * aspectRef.current;
    thumb.style.height = `${THUMB_WIDTH * aspectRef.current}px`;
    let x: number;
    let y: number;

    if (hoveredRef.current !== null && point) {
      x = point.x - clipRect.left - thumbWidth / 2;
      y = point.y - clipRect.top - thumbHeight / 2;
    } else if (focusedRef.current !== null) {
      const row = rowRefs.current[focusedRef.current];
      const scroll = scrollRef.current;
      const list = listColumnRef.current;

      if (!row || !scroll || !list) return;

      const scrollRect = scroll.getBoundingClientRect();
      const listRect = list.getBoundingClientRect();
      const rowRect = row.getBoundingClientRect();
      const minTop = visibleTop(scrollRect);

      x =
        Math.max(
          listRect.left + 12 * clipZoom,
          rowRect.right - thumbWidth - 16 * clipZoom,
        ) - clipRect.left;
      y =
        Math.max(
          minTop,
          Math.min(
            rowRect.top,
            scrollRect.bottom - thumbHeight - 12 * clipZoom,
          ),
        ) - clipRect.top;
    } else {
      return;
    }

    thumb.style.transform = `translate3d(${x / clipZoom}px, ${y / clipZoom}px, 0)`;
  }, [placePanel]);

  // One write per frame, always from the latest pointer event.
  const scheduleThumb = useCallback(() => {
    if (frameRef.current) return;

    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = 0;
      placeThumb();
    });
  }, [placeThumb]);

  useEffect(() => {
    return () => {
      // Reset too: a cancelled frame left in the ref blocks every later
      // schedule (dev re-runs effects, and Activity re-runs them on reveal).
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
      frameRef.current = 0;
    };
  }, []);

  const resetHover = useCallback(() => {
    hoveredRef.current = null;
    focusedRef.current = null;
    pointerRef.current = null;
    setHovered(null);
    setFocused(null);
    setDimActive(false);
  }, []);

  // The router caches this segment with React Activity: its effects are torn
  // down while the view is away and run again on every reveal, so this setup is
  // also the reveal. A revealed view is not a hovered one: drop the hover left
  // from before it went away (the pointer may be elsewhere, with no event to say
  // so) and re-measure the margin the panel needs. A resize moves both, so the
  // same handler listens for that.
  useLayoutEffect(() => {
    const sync = () => {
      resetHover();
      measurePanel();
    };

    sync();

    const onResize = () => {
      measurePanel();
      scheduleThumb();
    };

    window.addEventListener("resize", onResize);

    return () => window.removeEventListener("resize", onResize);
  }, [measurePanel, resetHover, scheduleThumb]);

  // A filter swaps the rows: indices now name other studies, so drop the hover,
  // the thumbnail's images and the refs past the new end.
  const shownRef = useRef(works);
  useLayoutEffect(() => {
    if (shownRef.current === works) return;

    shownRef.current = works;
    rowRefs.current.length = works.length;
    resetHover();
    setSlots({ front: 1, items: [null, null] });
  }, [works, resetHover]);

  // The front slot's study sizes the box, in the frame its crossfade starts.
  const frontIndex = slots.items[slots.front];
  const thumbShowing = hovered !== null || focused !== null;
  useLayoutEffect(() => {
    const aspect = aspectOf(
      frontIndex === null ? undefined : works[frontIndex],
    );

    reshapeRef.current =
      wasActiveRef.current && thumbShowing && aspect !== aspectRef.current;
    // Leaving mid-reshape cancels the transition (no transitionend), so drop
    // the flag here or the next fresh hover and every scroll would animate.
    if (!thumbShowing) panelRef.current?.removeAttribute("data-work-reshape");
    wasActiveRef.current = thumbShowing;
    aspectRef.current = aspect;
    scheduleThumb();
  }, [frontIndex, thumbShowing, works, scheduleThumb]);

  // Size and place the parked panel while it is idle, so its first hover cannot
  // paint a zero-sized frame for a frame.
  useLayoutEffect(() => {
    if (panelFits) scheduleThumb();
  }, [panelFits, scheduleThumb]);

  const clearDimTimer = useCallback(() => {
    if (dimTimerRef.current) {
      window.clearTimeout(dimTimerRef.current);
      dimTimerRef.current = null;
    }
  }, []);

  // A list-level dim with an 80ms grace, so moving between rows never flashes
  // the others back to full.
  const scheduleDimClear = useCallback(() => {
    clearDimTimer();
    dimTimerRef.current = window.setTimeout(() => {
      dimTimerRef.current = null;
      if (hoveredRef.current === null && focusedRef.current === null) {
        setDimActive(false);
      }
    }, 80);
  }, [clearDimTimer]);

  /** A fling cuts the cursor thumbnail's crossfade. */
  const markFast = useCallback((on: boolean) => {
    const thumb = thumbRef.current;

    if (!thumb) return;

    if (on) thumb.setAttribute("data-work-fast", "");
    else thumb.removeAttribute("data-work-fast");
  }, []);

  const setSlotsFor = useCallback((index: number) => {
    setSlots((previous) => {
      if (previous.items[previous.front] === index) return previous;

      const front: 0 | 1 = previous.front === 0 ? 1 : 0;
      const next: [number | null, number | null] = [
        previous.items[0],
        previous.items[1],
      ];
      next[front] = index;

      return { front, items: next };
    });
  }, []);

  const show = useCallback(
    (index: number) => {
      if (!canHover()) return;

      clearDimTimer();
      setDimActive(true);

      if (hoveredRef.current === index) return;

      hoveredRef.current = index;
      setHovered(index);
      setSlotsFor(index);
    },
    [clearDimTimer, setSlotsFor],
  );

  const hide = useCallback(() => {
    if (hoveredRef.current === null) return;

    hoveredRef.current = null;
    setHovered(null);

    if (focusedRef.current === null) scheduleDimClear();
  }, [scheduleDimClear]);

  const leaveList = useCallback(() => {
    pointerRef.current = null;
    hoveredRef.current = null;
    setHovered(null);
    clearDimTimer();

    if (focusedRef.current === null) {
      setDimActive(false);
    } else {
      // A keyboard focus still owns the thumbnail after the pointer leaves;
      // bring its image and its parked position back.
      setSlotsFor(focusedRef.current);
      scheduleThumb();
    }
  }, [clearDimTimer, scheduleThumb, setSlotsFor]);

  const onFocus = (event: ReactFocusEvent<HTMLDivElement>) => {
    const target = event.target;

    if (!(target instanceof HTMLElement) || !target.matches(":focus-visible")) {
      return;
    }

    const row = target.closest<HTMLElement>("[data-work-index]");
    if (!row) return;

    const index = Number(row.dataset.workIndex);
    if (!Number.isInteger(index)) return;

    focusedRef.current = index;
    setFocused(index);
    clearDimTimer();
    setDimActive(true);

    if (hoveredRef.current === null) {
      setSlotsFor(index);
      scheduleThumb();
    }
  };

  const onBlur = (event: ReactFocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget;

    if (next instanceof Node && event.currentTarget.contains(next)) return;

    focusedRef.current = null;
    setFocused(null);

    if (hoveredRef.current === null) scheduleDimClear();
  };

  useEffect(() => {
    return () => {
      clearDimTimer();
      if (fastTimerRef.current) window.clearTimeout(fastTimerRef.current);
      if (scrollRafRef.current) cancelAnimationFrame(scrollRafRef.current);
    };
  }, [clearDimTimer]);

  const lateRef = useRef<{ stop: () => void } | null>(null);

  const clearEntrance = useCallback(() => {
    lateRef.current?.stop();
    lateRef.current = null;

    for (const row of rowRefs.current) {
      if (!row) continue;
      row.removeAttribute("data-work-enter");
      row.removeAttribute("data-work-wait");
      row.removeAttribute("data-work-late");
      row.style.removeProperty("--work-enter-i");
    }
  }, []);

  // Scroll with a stationary pointer: find the row under the last pointer
  // position and move the thumbnail's image onto it. The position stays at the
  // cursor. A fling holds the image until the scroll settles, then crossfades.
  useEffect(() => {
    const scroll = scrollRef.current;
    const list = listColumnRef.current;

    if (!scroll || !list) return;

    lastScrollRef.current = {
      top: scroll.scrollTop,
      time: performance.now(),
    };

    const updateFromPoint = () => {
      const point = pointerRef.current;

      if (!point) {
        hide();
        return;
      }

      const listRect = list.getBoundingClientRect();

      if (
        point.x < listRect.left ||
        point.x > listRect.right ||
        point.y < listRect.top ||
        point.y > listRect.bottom
      ) {
        leaveList();
        return;
      }

      const element = document.elementFromPoint(point.x, point.y);
      const row =
        element instanceof Element
          ? element.closest<HTMLElement>("[data-work-index]")
          : null;

      if (!row || !list.contains(row)) {
        if (!(element instanceof Element) || !list.contains(element)) {
          leaveList();
          return;
        }
        hide();
        return;
      }

      const index = Number(row.dataset.workIndex);

      if (!Number.isInteger(index)) return;

      if (!fastRef.current) show(index);
      scheduleThumb();
    };

    const onScroll = () => {
      const now = performance.now();
      const top = scroll.scrollTop;
      const last = lastScrollRef.current;
      const dt = Math.max(1, now - last.time);
      const velocity = Math.abs(top - last.top) / dt;

      lastScrollRef.current = { top, time: now };
      velocityRef.current = Math.max(velocity, velocityRef.current * 0.8);

      if (velocityRef.current > FAST_SCROLL_PX_PER_MS) {
        fastRef.current = true;
        markFast(true);
      }

      if (fastRef.current) {
        if (fastTimerRef.current) window.clearTimeout(fastTimerRef.current);
        fastTimerRef.current = window.setTimeout(() => {
          fastRef.current = false;
          velocityRef.current = 0;
          markFast(false);
          updateFromPoint();
        }, 140);
      }

      if (!scrollRafRef.current) {
        scrollRafRef.current = requestAnimationFrame(() => {
          scrollRafRef.current = null;
          updateFromPoint();
        });
      }
    };

    scroll.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      scroll.removeEventListener("scroll", onScroll);
      if (scrollRafRef.current) cancelAnimationFrame(scrollRafRef.current);
      if (fastTimerRef.current) window.clearTimeout(fastTimerRef.current);
      markFast(false);
    };
  }, [hide, leaveList, markFast, scheduleThumb, show]);

  // A pointer already over the list (switching into this view) gets placed on
  // the next frame once the portal exists.
  useEffect(() => {
    if (!portalReady) return;

    if (pointerRef.current || focusedRef.current !== null) scheduleThumb();
  }, [portalReady, scheduleThumb]);

  // The row entrance joins the drawer's open beat, and replays when this view
  // arrives inside a drawer that is already open (useDrawerEntrance). Only the
  // rows visible at that moment stagger (capped at twelve); everything below
  // the fold wait for the entrance's window: one that scrolls into view inside
  // it plays the entrance as it arrives; after it, rows just appear.
  const playEntrance = useCallback(
    (root: HTMLElement, inFlight: boolean) => {
      clearEntrance();

      // Mid-flight the panel is scaled, so rows are measured in the scroll
      // container's own space.
      const scroll = scrollRef.current;
      const scrollRect = scroll?.getBoundingClientRect();

      if (!scroll || !scrollRect || !scroll.offsetHeight) return;

      const scale = scrollRect.height / scroll.offsetHeight || 1;
      const top = inFlight ? 0 : (visibleTop(scrollRect) - scrollRect.top) / scale;
      const stagger = markEntranceRows(
        rowRefs.current,
        scrollRect,
        top,
        scale,
        scroll.clientHeight,
      );

      const waiting = waitBelowFold(
        rowRefs.current,
        scrollRect,
        scroll.clientHeight,
        scale,
      );

      if (waiting.length > 0) {
        let raf = 0;

        // Every row in view that has not started (held below the fold, or a
        // top row still inside its stagger delay) starts now, in reading
        // order with a small step, so no row waits invisible in view while a
        // later one plays. Rows already under way are left alone.
        const arrive = () => {
          raf = 0;
          const rect = scroll.getBoundingClientRect();
          let step = 0;

          for (const row of rowRefs.current) {
            if (!row) continue;

            const box = row.getBoundingClientRect();

            if (box.bottom <= rect.top || box.top >= rect.bottom) continue;

            if (row.hasAttribute("data-work-wait")) {
              row.style.setProperty(
                "--work-enter-i",
                String(Math.min(step, ENTRANCE_ARRIVAL_MAX_STEPS)),
              );
              row.dataset.workLate = "";
              row.dataset.workEnter = "";
              row.removeAttribute("data-work-wait");
              step += 1;
            } else if (
              row.hasAttribute("data-work-enter") &&
              !row.hasAttribute("data-work-late")
            ) {
              const delay =
                Math.min(step, ENTRANCE_ARRIVAL_MAX_STEPS) *
                ENTRANCE_ARRIVAL_STEP_MS;
              // Not started, and not already due sooner than the new start.
              const pending = row
                .getAnimations?.()
                .filter(
                  (animation) =>
                    Number(animation.effect?.getTiming().delay ?? 0) -
                      Number(animation.currentTime ?? 0) >
                    delay,
                );

              if (!pending?.length) continue;

              for (const animation of pending) {
                animation.effect?.updateTiming({ delay });
                animation.currentTime = 0;
              }

              row.dataset.workLate = "";
              step += 1;
            }
          }
        };
        const onScroll = () => {
          if (!raf) raf = requestAnimationFrame(arrive);
        };

        scroll.addEventListener("scroll", onScroll, { passive: true });

        // The entrance's own length: the lead, a study's exit hold, the last
        // top row's delay and its 900ms. After that, rows just appear.
        const windowMs =
          (inFlight ? ENTRANCE_LEAD_MS : 0) +
          (root.hasAttribute("data-work-hold") ? ENTRANCE_HOLD_MS : 0) +
          (stagger + 1) * ENTRANCE_STEP_MS +
          ENTRANCE_DURATION_MS;
        const stop = () => {
          scroll.removeEventListener("scroll", onScroll);
          if (raf) cancelAnimationFrame(raf);
          window.clearTimeout(timer);
        };
        const timer = window.setTimeout(() => {
          stop();
          lateRef.current = null;

          // Whatever is still held is released without an animation.
          for (const row of waiting) row.removeAttribute("data-work-wait");
        }, windowMs);

        lateRef.current = { stop };
      }

      if (stagger > 0 || waiting.length > 0) {
        if (inFlight) root.dataset.workLead = "";
        else delete root.dataset.workLead;
        root.dataset.workAnim = "on";
      }
    },
    [clearEntrance],
  );

  const resetEntrance = useCallback(
    (root: HTMLElement) => {
      delete root.dataset.workAnim;
      delete root.dataset.workLead;
      clearEntrance();
      resetHover();
    },
    [clearEntrance, resetHover],
  );

  useDrawerEntrance(rootRef, {
    play: playEntrance,
    // The drawer has landed (scale 1), so the panel's margin can be measured
    // for real, including after a soft open.
    onOpen: measurePanel,
    reset: resetEntrance,
    playOnRest: true,
  });

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!canHover()) return;

    pointerRef.current = { x: event.clientX, y: event.clientY };
    scheduleThumb();

    const row = (event.target as Element).closest<HTMLElement>(
      "[data-work-index]",
    );

    if (!row) {
      hide();
      return;
    }

    const index = Number(row.dataset.workIndex);

    if (Number.isInteger(index)) show(index);
  };

  const onPointerLeave = () => {
    leaveList();
  };

  const currentRow = hovered ?? focused;
  const thumbActive = hovered !== null || focused !== null;

  // Two stacked images; the front one is the current row's cover, swapped by
  // the same crossfade in both treatments. The crop is the same too.
  const mediaSlots = ([0, 1] as const).map((slot) => {
    const index = slots.items[slot];
    const work = index === null ? null : works[index];

    return (
      <div
        key={slot}
        className="wd-work-thumb-img"
        data-front={slots.front === slot ? "" : undefined}
      >
        {work?.thumbVideo ? (
          <HoverVideo
            key={work.slug}
            video={work.thumbVideo}
            playing={thumbActive && slots.front === slot}
          />
        ) : work ? (
          <Cover
            scene={work.thumbImage ? `media:${work.slug}` : work.cover}
            coverImage={work.thumbImage ?? work.coverImage}
            fit="cover"
          />
        ) : null}
      </div>
    );
  });

  // Distinct keys: both are a bare div in the same slot, and React would
  // otherwise reuse one DOM node across the swap, keeping the other
  // treatment's inline width/height/transform.
  const thumbNode = (
    <div
      key="cursor-thumb"
      className="wd-work-thumb"
      ref={thumbRef}
      aria-hidden="true"
    >
      <div className="wd-work-thumb-in">{mediaSlots}</div>
    </div>
  );

  // The panel takes the thumb's radius, shadow and cover fit; it is positioned
  // by placePanel in the fixed clip layer, so the list's layout is never
  // involved.
  const panelNode = (
    <div
      key="panel-thumb"
      className="wd-work-panel"
      ref={panelRef}
      aria-hidden="true"
      onTransitionEnd={(event) => {
        if (
          event.target === event.currentTarget &&
          (event.propertyName === "height" || event.propertyName === "width")
        ) {
          event.currentTarget.removeAttribute("data-work-reshape");
        }
      }}
      data-work-active={thumbActive ? "" : undefined}
    >
      {mediaSlots}
    </div>
  );

  return (
    <>
      <BlurStack height="calc(var(--wd-nav-inset) + var(--wd-nav-height))" />

      <div id={INDEX_SCROLL_ID} className="wd-index-scroll" ref={scrollRef}>
        <div
          className="wd-index-column wd-work-column"
          ref={rootRef}
          data-work-pending=""
        >
          <h1 id={INDEX_TITLE_ID} tabIndex={-1} className="wd-work-sr-only">
            Work
          </h1>

          {topControl}

          <div
            className="wd-work-group"
            data-work-dim={dimActive ? "" : undefined}
            ref={groupRef}
            data-work-active={thumbActive ? "" : undefined}
            data-work-pointer={!panelFits && hovered !== null ? "" : undefined}
          >
            <div
              className="wd-work-list-column"
              ref={listColumnRef}
              onPointerMove={onPointerMove}
              onPointerLeave={onPointerLeave}
              onFocus={onFocus}
              onBlur={onBlur}
            >
              <ul className="wd-work-list" aria-label="Case studies">
                {works.map((work, index) => (
                  <li
                    key={work.slug}
                    ref={(element) => {
                      rowRefs.current[index] = element;
                    }}
                    className="wd-work-row-item"
                    data-work-index={index}
                    data-work-current={currentRow === index ? "" : undefined}
                    data-work-filter={rowMotion?.[work.slug]?.kind}
                    inert={
                      rowMotion?.[work.slug]?.kind === "out" ? true : undefined
                    }
                    style={
                      rowMotion?.[work.slug]
                        ? ({
                            "--work-filter-i": rowMotion[work.slug].i,
                          } as CSSProperties)
                        : undefined
                    }
                  >
                    <Link
                      href={`/work/${work.slug}`}
                      className="wd-work-row"
                      data-work-no-year={work.year ? undefined : ""}
                      aria-label={
                        work.year
                          ? `${work.title}, ${work.year}, ${work.role}`
                          : `${work.title}, ${work.role}`
                      }
                    >
                      {work.year ? (
                        <span className="wd-work-year">{work.year}</span>
                      ) : null}
                      <span className="wd-work-main">
                        <span className="wd-work-title" dir="auto">
                          {work.title}
                        </span>
                        <span className="wd-work-summary" dir="auto">
                          {work.summary}
                        </span>
                      </span>
                      <span className="wd-work-role" dir="auto">
                        {work.role}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>

      {portalReady
        ? createPortal(
            <div
              className="wd-work-thumb-clip"
              ref={clipRef}
              aria-hidden="true"
              data-work-active={thumbActive ? "" : undefined}
            >
              {panelFits ? panelNode : thumbNode}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
