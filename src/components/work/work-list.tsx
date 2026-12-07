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
import { isDrawerPath } from "@/lib/drawer-routes";
import { useTheme } from "@/components/theme/theme-provider";
import { pickThumbVideo } from "@/lib/thumb-phase";
import {
  clipForFps,
  DROP_CHECK_MS,
  lowFpsNow,
  markDowngraded,
  shouldDowngrade,
} from "@/lib/thumb-fps";
import type { ThumbVideo } from "@/lib/media";
import type { WorkMeta } from "@/lib/work";
import { BlurStack } from "./blur-stack";
import { OverlayScrollbar } from "@/components/ui/overlay-scrollbar";
import type { RowMotion } from "./work-filter";
import { prefersReducedMotion } from "@/components/home/use-reduced-motion";
import { useDrawerEntrance } from "./use-drawer-entrance";
import { INDEX_SCROLL_ID, INDEX_TITLE_ID } from "./work-index-ids";
import { IndexRail } from "./reader-rail";
import "./entrance.css";
import "./reader.css";
import "./work-index.css";
import "./work-list.css";
import "./drawer-grid.css";

const THUMB_WIDTH = 480;
const THUMB_HEIGHT = 360;
/** The follow thumb never takes more than this share of the viewport width. */
const THUMB_MAX_VW = 0.66;
/** The follow thumb's top-left corner sits this far below-right of the cursor. */
const FOLLOW_OFFSET = 20;
/** Closest the follow thumb comes to the viewport edge before it flips. */
const FOLLOW_EDGE = 8;
/** Share of the remaining distance the follow thumb closes per 60Hz frame. */
const FOLLOW_EASE = 0.2;
/** The box's height over its width when a study has no measured media. */
const DEFAULT_ASPECT = THUMB_HEIGHT / THUMB_WIDTH;
const FAST_SCROLL_PX_PER_MS = 1.5;

/** The list keeps its place while a study is open. */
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
  // The 60 fps clip unless the device or connection asks for the 30 fps one,
  // or an earlier hover this session already saw 60 fps drop frames.
  const [low, setLow] = useState(lowFpsNow);
  const resumeAt = useRef<number | null>(null);
  const clip = clipForFps(video, low);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    if (playing && !prefersReducedMotion()) {
      // A play() the browser refuses leaves the poster up; nothing to recover.
      Promise.resolve(element.play()).catch(() => {});
    } else {
      resumeAt.current = null;
      element.pause();
      element.currentTime = 0;
    }
  }, [playing, clip.src]);

  // First ~1.5 s of playback: if the 60 fps clip drops too many frames, swap
  // to the 30 fps one at the same time (same frames, so the motion carries on).
  useEffect(() => {
    if (!playing || low || !video.fallback || prefersReducedMotion()) return;

    const timer = window.setTimeout(() => {
      const element = ref.current;
      const quality = element?.getVideoPlaybackQuality?.();

      if (element && quality && shouldDowngrade(quality)) {
        resumeAt.current = element.currentTime;
        markDowngraded();
        setLow(true);
      }
    }, DROP_CHECK_MS);

    return () => window.clearTimeout(timer);
  }, [playing, low, video.fallback]);

  const resume = (element: HTMLVideoElement) => {
    if (resumeAt.current === null) return;

    element.currentTime = resumeAt.current;
    resumeAt.current = null;
  };

  return (
    <div className="relative h-full w-full overflow-hidden rounded-[12px] bg-surface-container">
      <video
        ref={ref}
        className="absolute inset-0 h-full w-full object-cover"
        src={clip.src}
        poster={clip.poster}
        onLoadedMetadata={(event) => resume(event.currentTarget)}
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
 * The 480x360 thumbnail (capped at 66vw and half the viewport height) sits
 * below-right of the cursor, flipping left or up at the viewport edge and
 * easing after it, one translate3d per frame, so it never covers the cursor.
 * It is the one preview at every width. It lives in a fixed layer portalled to
 * the body, above the nav, clipped only by the viewport. With no pointer (a
 * keyboard focus) it parks at the focused row's right end. Touch has no
 * thumbnail. Scroll tracking finds the row under the stationary pointer. The
 * media crossfades between rows.
 */
/** What the nav dock clears off the top of the list, in layout px. */
const NAV_CLEAR = 104;

/**
 * Tags the rows for the entrance stagger; returns how many. The first row in
 * view (the list is already scrolled back to its place) is index 0 and the
 * rows after it continue the count. Rows above it are left untagged and sit in
 * place, so returning low in the list does not wait for the cascade to reach
 * the screen. At scrollTop 0 that row is the first one.
 */
function markEntranceRows(
  rows: readonly (HTMLElement | null)[],
  scroll: HTMLElement | null,
): number {
  const live = rows.filter((row): row is HTMLElement => row !== null);
  const scrollRect = scroll?.getBoundingClientRect();
  const top = scrollRect ? visibleTop(scrollRect) : 0;
  const flying =
    scroll?.closest<HTMLElement>(".wd-expand-layer")?.dataset.phase ===
    "opening";
  // While the drawer opens the panel is scaled (and zoomed), which shrinks the
  // rows' rects but not the nav dock. A row's own rect/layout height ratio is
  // that scale, so its distance from the scroll box divided by it is in layout
  // px, where the dock clears NAV_CLEAR, the same at every width.
  const scale =
    flying && live[0] && live[0].offsetHeight > 0
      ? live[0].getBoundingClientRect().height / live[0].offsetHeight
      : 0;
  const found = live.findIndex((row) =>
    scale > 0 && scrollRect
      ? (row.getBoundingClientRect().bottom - scrollRect.top) / scale >
        NAV_CLEAR
      : row.getBoundingClientRect().bottom > top,
  );
  const first = found < 0 ? 0 : found;

  live.forEach((row, i) => {
    if (i < first) return;

    row.dataset.workEnter = "";
    row.style.setProperty("--work-enter-i", String(i - first));
  });

  return live.length - first;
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
  const { phase } = useTheme();
  const [hovered, setHovered] = useState<number | null>(null);
  const [focused, setFocused] = useState<number | null>(null);
  const [dimActive, setDimActive] = useState(false);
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
  /** The follow thumb's eased position (clip px) and when it was written. */
  const followRef = useRef<{
    x: number;
    y: number;
    t: number;
    flipX: boolean;
    flipY: boolean;
  } | null>(null);
  /** The front slot's ratio, which sizes the thumbnail. */
  const aspectRef = useRef(DEFAULT_ASPECT);

  // The list keeps its place while a study is open.
  useLayoutEffect(() => {
    const scroll = scrollRef.current;
    if (!scroll) return;

    scroll.scrollTop = listScroll;

    const record = () => {
      // Going home hides this tree, and its box resets to 0; that is not where
      // the visitor left the list. The phase can lag the route by a frame, so
      // the route is the signal, and it still lets the visitor's own trip to
      // the top (the rail's "↑ Top") be remembered.
      if (!isDrawerPath(window.location.pathname)) return;

      const phase =
        scroll.closest<HTMLElement>(".wd-expand-layer")?.dataset.phase;
      if (phase === "closing" || phase === "closed") return;

      listScroll = scroll.scrollTop;
    };

    scroll.addEventListener("scroll", record, { passive: true });

    return () => scroll.removeEventListener("scroll", record);
  }, []);

  /**
   * Where the thumbnail is. It eases toward a spot below-right of the pointer, or parks
   * at the focused row's right end when there is no pointer to follow.
   * Returns true while the ease still has distance to cover.
   */
  const placeThumb = useCallback((): boolean => {
    const clip = clipRef.current;

    if (!clip) return false;

    const thumb = thumbRef.current;
    const point = pointerRef.current;

    if (!thumb) return false;

    const clipRect = clip.getBoundingClientRect();
    // The cursor thumbnail is 480 design px wide (scaled with the clip's --fit
    // zoom) and takes the study's ratio. It is capped at 66vw, and its height
    // at half the viewport less the cursor gap and edge, so it always fits
    // above or below the cursor and never sits over it; recomputed on every
    // resize. Positions are screen px until the write.
    const clipZoom = rectZoom(clip, clipRect);
    const aspect = aspectRef.current;
    const thumbWidth = Math.min(
      THUMB_WIDTH * clipZoom,
      window.innerWidth * THUMB_MAX_VW,
      (window.innerHeight / 2 - (FOLLOW_OFFSET + FOLLOW_EDGE) * clipZoom) /
        aspect,
    );
    const thumbHeight = thumbWidth * aspect;
    thumb.style.width = `${thumbWidth / clipZoom}px`;
    thumb.style.height = `${thumbHeight / clipZoom}px`;
    let x: number;
    let y: number;
    let moving = false;

    if (hoveredRef.current !== null && point) {
      const gap = FOLLOW_OFFSET * clipZoom;
      const edge = FOLLOW_EDGE * clipZoom;
      const flipX = point.x + gap + thumbWidth > window.innerWidth - edge;
      const flipY = point.y + gap + thumbHeight > window.innerHeight - edge;
      // Flipped or not, the box is clamped inside the viewport edges.
      const clampTo = (v: number, size: number, max: number) =>
        Math.min(Math.max(v, edge), max - edge - size);
      const targetX =
        clampTo(
          flipX ? point.x - gap - thumbWidth : point.x + gap,
          thumbWidth,
          window.innerWidth,
        ) - clipRect.left;
      const targetY =
        clampTo(
          flipY ? point.y - gap - thumbHeight : point.y + gap,
          thumbHeight,
          window.innerHeight,
        ) - clipRect.top;
      const now = performance.now();
      const prev = followRef.current;

      // The entrance scale grows out of the corner nearest the cursor.
      const inner = thumb.firstElementChild as HTMLElement | null;
      if (inner) {
        inner.style.transformOrigin = `${flipX ? "right" : "left"} ${flipY ? "bottom" : "top"}`;
      }

      if (
        !prev ||
        prev.flipX !== flipX ||
        prev.flipY !== flipY ||
        prefersReducedMotion()
      ) {
        // First show, a side flip and reduced motion snap: no slide in from
        // elsewhere, and a flip never drags the box across the cursor and the
        // rows on its way to the other side.
        x = targetX;
        y = targetY;
      } else {
        // Frame-rate independent ease; a long idle gap is capped so a resumed
        // move does not jump.
        const frames = Math.min(now - prev.t, 50) / (1000 / 60);
        const k = 1 - Math.pow(1 - FOLLOW_EASE, frames);
        x = prev.x + (targetX - prev.x) * k;
        y = prev.y + (targetY - prev.y) * k;

        if (Math.abs(targetX - x) < 0.5 && Math.abs(targetY - y) < 0.5) {
          x = targetX;
          y = targetY;
        } else {
          moving = true;
        }
      }

      followRef.current = { x, y, t: now, flipX, flipY };
    } else if (focusedRef.current !== null) {
      const row = rowRefs.current[focusedRef.current];
      const scroll = scrollRef.current;
      const list = listColumnRef.current;

      if (!row || !scroll || !list) return false;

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
      return false;
    }

    thumb.style.transform = `translate3d(${x / clipZoom}px, ${y / clipZoom}px, 0)`;
    return moving;
  }, []);

  // One write per frame, always from the latest pointer event; the loop runs
  // on while the follow ease still has distance to cover.
  const scheduleThumb = useCallback(() => {
    if (frameRef.current) return;

    const tick = () => {
      frameRef.current = 0;
      if (placeThumb()) frameRef.current = requestAnimationFrame(tick);
    };

    frameRef.current = requestAnimationFrame(tick);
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
    followRef.current = null;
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
  // so). A resize re-places the thumbnail.
  useLayoutEffect(() => {
    const sync = () => {
      resetHover();
    };

    sync();

    window.addEventListener("resize", scheduleThumb);

    return () => window.removeEventListener("resize", scheduleThumb);
  }, [resetHover, scheduleThumb]);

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
    aspectRef.current = aspectOf(
      frontIndex === null ? undefined : works[frontIndex],
    );
    scheduleThumb();
  }, [frontIndex, thumbShowing, works, scheduleThumb]);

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
    followRef.current = null;
    setHovered(null);

    if (focusedRef.current === null) scheduleDimClear();
  }, [scheduleDimClear]);

  const leaveList = useCallback(() => {
    pointerRef.current = null;
    hoveredRef.current = null;
    followRef.current = null;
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

  const clearEntrance = useCallback(() => {
    for (const row of rowRefs.current) {
      if (!row) continue;
      row.removeAttribute("data-work-enter");
      row.style.removeProperty("--work-enter-i");
    }
  }, []);

  // The filter owns a row's animation while it moves. The drawer entrance's
  // selector (0,5,0: its :is() takes its most specific argument) outranks the
  // filter's (0,4,0), and its data-work-enter stays on the first-viewport rows
  // after the entrance plays, so those rows would swap with no animation on the
  // first filter. Hand them over before paint.
  useLayoutEffect(() => {
    if (!rowMotion) return;
    for (const row of rowRefs.current) {
      if (!row?.hasAttribute("data-work-filter")) continue;
      row.removeAttribute("data-work-enter");
      row.style.removeProperty("--work-enter-i");
    }
  }, [rowMotion]);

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
  // arrives inside a drawer that is already open (useDrawerEntrance). The
  // stagger counts from the first row in view, through the rest of the list in
  // order; rows above it (a list restored scrolled down) get no entrance.
  const playEntrance = useCallback(
    (root: HTMLElement, inFlight: boolean) => {
      clearEntrance();

      const stagger = markEntranceRows(rowRefs.current, scrollRef.current);

      if (stagger > 0) {
        // The 300ms lead lets the panel visibly grow before the first row. A list
        // restored scrolled down starts at once, as it does inside an open drawer.
        if (inFlight && (scrollRef.current?.scrollTop ?? 0) === 0) {
          root.dataset.workLead = "";
        } else {
          delete root.dataset.workLead;
        }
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
    const thumbVideo = work ? pickThumbVideo(work, phase) : undefined;

    return (
      <div
        key={slot}
        className="wd-work-thumb-img"
        data-front={slots.front === slot ? "" : undefined}
      >
        {work && thumbVideo ? (
          <HoverVideo
            key={work.slug}
            video={thumbVideo}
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

  return (
    <>
      <BlurStack height="calc(var(--wd-nav-inset) + var(--wd-nav-height))" />
      <OverlayScrollbar targetId={INDEX_SCROLL_ID} />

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

          <IndexRail />

          <div
            className="wd-work-group"
            data-work-dim={dimActive ? "" : undefined}
            ref={groupRef}
            data-work-active={thumbActive ? "" : undefined}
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
              {thumbNode}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
