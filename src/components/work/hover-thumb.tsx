"use client";

import { createPortal } from "react-dom";
import type {
  FocusEvent as ReactFocusEvent,
  PointerEvent as ReactPointerEvent,
  RefObject,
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
import { prefersReducedMotion } from "@/lib/reduced-motion";
import { useTheme } from "@/components/theme/theme-provider";
import { Cover } from "@/components/work/cover";
import { mq } from "@/lib/breakpoints";
import type { ThumbVideo } from "@/lib/media";
import { focalStyle } from "@/lib/media-focal";
import {
  clipForFps,
  DROP_CHECK_MS,
  lowFpsNow,
  markDowngraded,
  shouldDowngrade,
} from "@/lib/thumb-fps";
import { pickThumbVideo } from "@/lib/thumb-phase";
import type { WorkMeta } from "@/lib/work";
import "./hover-thumb.css";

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

/** The nav is the phone's bottom dock, so it takes nothing off the top. */
export const navAtFoot = () => window.matchMedia(mq.phoneNav).matches;

/**
 * The top of the usable scroll area: below the fixed nav dock, with a small
 * gap. The dock is measured rather than derived from `--wd-nav-height`, which
 * is expressed in `rem` and would read as "4" to parseFloat.
 */
export function visibleTop(scrollRect: DOMRect): number {
  // The phone dock is at the foot: the scroll box's own top is the edge.
  if (navAtFoot()) return scrollRect.top + 8;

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
    <div
      className="relative h-full w-full overflow-hidden rounded-lg bg-surface-container"
      style={focalStyle(video.focal)}
    >
      <video
        ref={ref}
        className="absolute inset-0 h-full w-full object-cover object-[var(--media-focal,center)]"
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
 * The hover thumbnail: one shared picture that follows the cursor over a group
 * of study links. The /work rows and a study's Previous / Next use this one
 * hook, so the size, the follow, the flips, the fades and the crossfade are the
 * same on both.
 *
 * The host is the element around the links; each item in it carries
 * `data-work-index`, its place in `works`. The 480x360 thumbnail (capped at
 * 66vw and half the viewport height) sits below-right of the cursor, flipping
 * left or up at the viewport edge and easing after it, one translate3d per
 * frame, so it never covers the cursor. It lives in a fixed layer portalled to
 * the body, above the nav, clipped only by the viewport. Scrolling finds the
 * item under the stationary pointer, and the media crossfades between items.
 * With no pointer (a keyboard focus) it parks at the focused item. Touch never
 * gets it.
 *
 * `follow: false` keeps everything but the picture: which item is current, the
 * dim and the scroll under a still pointer, for a view that shows its media in
 * place (the index grid, index-list.tsx).
 */
export function useHoverThumb({
  works,
  hostRef,
  scrollSelector,
  park = "row-end",
  follow = true,
}: {
  /** Keep the array's identity while the studies are the same. */
  works: readonly WorkMeta[];
  hostRef: RefObject<HTMLElement | null>;
  /** The host's scroll container. */
  scrollSelector: string;
  /** Where a keyboard focus puts it: over a wide row's end, or above a link. */
  park?: "row-end" | "above";
  /** False draws and loads no thumbnail; the hover state still runs. */
  follow?: boolean;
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

  const thumbRef = useRef<HTMLDivElement | null>(null);
  const clipRef = useRef<HTMLDivElement | null>(null);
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

  /**
   * Where the thumbnail is. It eases toward a spot below-right of the pointer, or parks
   * at the focused item (`park`) when there is no pointer to follow.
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
      const host = hostRef.current;
      const scroll = host?.closest(scrollSelector);
      const item = host?.querySelector(
        `[data-work-index="${focusedRef.current}"]`,
      );

      if (!host || !scroll || !item) return false;

      const scrollRect = scroll.getBoundingClientRect();
      const hostRect = host.getBoundingClientRect();
      const itemRect = item.getBoundingClientRect();
      const minTop = visibleTop(scrollRect);
      const maxTop = scrollRect.bottom - thumbHeight - 12 * clipZoom;

      if (park === "above") {
        // Over the item, on the edge its text is anchored to; under it when
        // there is no room above.
        const gap = FOLLOW_OFFSET * clipZoom;
        const above = itemRect.top - gap - thumbHeight;
        const atEnd =
          itemRect.left + itemRect.width / 2 >
          hostRect.left + hostRect.width / 2;

        x =
          (atEnd ? itemRect.right - thumbWidth : itemRect.left) - clipRect.left;
        y =
          (above >= minTop
            ? above
            : Math.max(minTop, Math.min(itemRect.bottom + gap, maxTop))) -
          clipRect.top;
      } else {
        x =
          Math.max(
            hostRect.left + 12 * clipZoom,
            itemRect.right - thumbWidth - 16 * clipZoom,
          ) - clipRect.left;
        y = Math.max(minTop, Math.min(itemRect.top, maxTop)) - clipRect.top;
      }
    } else {
      return false;
    }

    thumb.style.transform = `translate3d(${x / clipZoom}px, ${y / clipZoom}px, 0)`;
    return moving;
  }, [hostRef, park, scrollSelector]);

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

  // Other studies (a filter swaps the rows): the indices now name different
  // ones, so drop the hover and the thumbnail's images. The same when the
  // thumbnail comes or goes with the view.
  const shownRef = useRef({ works, follow });
  useLayoutEffect(() => {
    const shown = shownRef.current;
    if (shown.works === works && shown.follow === follow) return;

    shownRef.current = { works, follow };
    resetHover();
    setSlots({ front: 1, items: [null, null] });
  }, [works, follow, resetHover]);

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

  const setSlotsFor = useCallback(
    (index: number) => {
      if (!follow) return;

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
    },
    [follow],
  );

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

    // Nothing is drawn without a hover-capable pointer, so load nothing.
    if (hoveredRef.current === null && canHover()) {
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

  // Scroll with a stationary pointer: find the row under the last pointer
  // position and move the thumbnail's image onto it. The position stays at the
  // cursor. A fling holds the image until the scroll settles, then crossfades.
  useEffect(() => {
    const list = hostRef.current;
    const scroll = list?.closest(scrollSelector);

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
  }, [hide, hostRef, leaveList, markFast, scheduleThumb, scrollSelector, show]);

  // A pointer already over the list (switching into this view) gets placed on
  // the next frame once the portal exists.
  useEffect(() => {
    if (!portalReady) return;

    if (pointerRef.current || focusedRef.current !== null) scheduleThumb();
  }, [portalReady, scheduleThumb]);

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    // A finger on a hybrid laptop reports moves too: never for touch.
    if (event.pointerType === "touch" || !canHover()) return;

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

  const active = hovered !== null || focused !== null;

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
            playing={active && slots.front === slot}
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

  const thumb =
    portalReady && follow
      ? createPortal(
          <div
            className="wd-work-thumb-clip"
            ref={clipRef}
            aria-hidden="true"
            data-work-active={active ? "" : undefined}
          >
            <div className="wd-work-thumb" ref={thumbRef}>
              <div className="wd-work-thumb-in">{mediaSlots}</div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return {
    /** The item the thumbnail is showing, by index. */
    current: hovered ?? focused,
    active,
    /** `active`, held for 80ms across the gaps between items. */
    dimActive,
    /** Drops the hover and the focus at once. */
    reset: resetHover,
    /** Spread on the host element. */
    hostProps: { onPointerMove, onPointerLeave: leaveList, onFocus, onBlur },
    /** The portalled layer: render it anywhere. */
    thumb,
  };
}
