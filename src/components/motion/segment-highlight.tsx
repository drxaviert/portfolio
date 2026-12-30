"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent, Ref, RefObject } from "react";
import { prefersReducedMotion } from "@/lib/reduced-motion";
import { isPhaseSwitching, whenPhaseSwitchEnds } from "@/lib/theme";
import {
  createStretchFlight,
  sampleStretchFlight,
  type StretchFlight,
} from "./stretch-flight";
import "./segment-highlight.css";

/**
 * The highlight of a segmented control: a capsule on the selected segment that
 * stretches to the next one and snaps onto it, and a faint second capsule that
 * comes out from under it to follow the pointer. The theme picker and the
 * List / Grid switch both run on it. How to adopt it:
 * docs/design-system/segment-highlight.md.
 *
 * It takes any number of segments of any width. Lengths are CSS px in the
 * track's padding box, before any `zoom` on it.
 */

/** A segment's left and right edge. */
export type SegmentBox = { left: number; right: number };

/** The track's padding box, and the capsule in it. */
export type HighlightFrame = {
  width: number;
  height: number;
  /** Space above and below the capsule. */
  inset: number;
  /** Capped at half the capsule's height, so any large number is a pill. */
  radius: number;
};

/* ---------- The capsule ---------- */

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** A rounded capsule from `left` to `right`, as tall as the frame allows. */
export function capsulePath(
  { left, right }: SegmentBox,
  { height, inset, radius }: Omit<HighlightFrame, "width">,
): string {
  const x = Math.min(left, right);
  const w = Math.max(2, Math.abs(right - left));
  const tall = height - inset * 2;
  const r = Math.min(radius, tall / 2, w / 2);
  const end = x + w;
  const bottom = inset + tall;

  return [
    `M${round2(x + r)},${inset}`,
    `H${round2(end - r)}`,
    `A${r},${r} 0 0 1 ${round2(end)},${inset + r}`,
    `V${bottom - r}`,
    `A${r},${r} 0 0 1 ${round2(end - r)},${bottom}`,
    `H${round2(x + r)}`,
    `A${r},${r} 0 0 1 ${round2(x)},${bottom - r}`,
    `V${inset + r}`,
    `A${r},${r} 0 0 1 ${round2(x + r)},${inset}`,
    "Z",
  ].join("");
}

type CapsuleState = {
  placed: boolean;
  lastVisible: boolean;
  /** The segment it is on, or on its way to, and where that segment is. */
  index: number | null;
  target: SegmentBox;
  /** What is painted now. */
  edges: SegmentBox;
  flight: StretchFlight | null;
  raf: number;
};

/**
 * One capsule path. The leading edge leaves on its own, the trailing edge holds
 * and then closes (stretch-flight.ts). Both start from the shape's current
 * edges, so a new target mid-flight retargets instead of restarting, and the
 * layer is exactly the track's box, so nothing can paint outside it.
 *
 * It is placed, with no travel, the first time it has somewhere to be, when it
 * becomes visible, and when its own segment moves or changes size.
 */
function Capsule({
  boxes,
  frame,
  index,
  active,
  ready,
  visible = true,
  hover = false,
  layerRef,
}: {
  boxes: readonly SegmentBox[] | null;
  frame: HighlightFrame;
  index: number;
  active: boolean;
  ready: boolean;
  visible?: boolean;
  hover?: boolean;
  layerRef?: Ref<HTMLSpanElement>;
}) {
  const pathRef = useRef<SVGPathElement>(null);
  const stateRef = useRef<CapsuleState>({
    placed: false,
    lastVisible: false,
    index: null,
    target: { left: 0, right: 0 },
    edges: { left: 0, right: 0 },
    flight: null,
    raf: 0,
  });
  const { width, height, inset, radius } = frame;
  const box = (ready && boxes?.[index]) || null;
  const left = box ? box.left : null;
  const right = box ? box.right : null;

  useEffect(() => {
    const path = pathRef.current;

    if (!path) {
      return;
    }

    const st = stateRef.current;
    const layer = path.ownerSVGElement?.parentElement;
    const stop = () => {
      if (st.raf) {
        window.cancelAnimationFrame(st.raf);
        st.raf = 0;
      }
    };

    // Nowhere to be yet (the server's placeholder, a track that is not
    // displayed): draw nothing, and be placed afresh when there is.
    if (left === null || right === null) {
      stop();
      st.placed = false;
      st.flight = null;
      path.removeAttribute("d");
      layer?.removeAttribute("data-placed");

      return;
    }

    const target = { left, right };
    const draw = () => {
      path.setAttribute("d", capsulePath(st.edges, { height, inset, radius }));
    };
    const place = () => {
      stop();
      st.index = index;
      st.target = target;
      st.edges = target;
      st.flight = null;
      draw();
    };

    if (!st.placed) {
      place();
      st.placed = true;
      st.lastVisible = visible;
      layer?.setAttribute("data-placed", "");

      return;
    }

    if (!active || prefersReducedMotion()) {
      place();

      return;
    }

    if (!visible) {
      st.lastVisible = false;

      return;
    }

    if (!st.lastVisible) {
      // The hover capsule appears where the pointer already is.
      st.lastVisible = true;
      place();

      return;
    }

    if (st.index === index) {
      if (st.target.left !== left || st.target.right !== right) {
        place();

        return;
      }

      if (!st.flight) {
        draw();

        return;
      }
    } else {
      st.index = index;
      st.target = target;
      st.flight = createStretchFlight(
        st.edges.left,
        st.edges.right,
        left,
        right,
      );
    }

    stop();

    const loop = (now: number) => {
      if (!st.flight) {
        return;
      }

      /* The clock starts on the first painted frame (see stretch-flight.ts). */
      const next = sampleStretchFlight(st.flight, now);

      if (next.done) {
        st.raf = 0;
        place();

        return;
      }

      st.edges = { left: next.left, right: next.right };
      draw();
      st.raf = window.requestAnimationFrame(loop);
    };

    st.raf = window.requestAnimationFrame(loop);

    return stop;
  }, [index, left, right, active, visible, width, height, inset, radius]);

  return (
    <span
      ref={layerRef}
      aria-hidden="true"
      className={hover ? "shape-layer shape-layer--hover" : "shape-layer"}
    >
      <svg
        className="highlight-svg"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        <path ref={pathRef} />
      </svg>
    </span>
  );
}

/**
 * Both capsules. Render it first inside the track, so the segments' labels and
 * icons paint above it.
 */
export function SegmentHighlight({
  boxes,
  frame,
  selectedIndex,
  hover,
  active = true,
  ready = true,
}: {
  /** Null while they are not known: nothing is drawn. */
  boxes: readonly SegmentBox[] | null;
  frame: HighlightFrame;
  selectedIndex: number;
  hover: Pick<SegmentHover, "index" | "layerRef">;
  /** False while the track is hidden: a change places instead of flying. */
  active?: boolean;
  /**
   * False while the selection is only the server's placeholder. Nothing is
   * drawn until it is true, and the first draw is a placement on the real
   * index, so a remembered choice never plays a flight on load.
   */
  ready?: boolean;
}) {
  return (
    <>
      <Capsule
        boxes={boxes}
        frame={frame}
        index={hover.index ?? selectedIndex}
        active={active}
        visible={hover.index !== null}
        hover
        ready={ready}
        layerRef={hover.layerRef}
      />
      <Capsule
        boxes={boxes}
        frame={frame}
        index={selectedIndex}
        active={active}
        ready={ready}
      />
    </>
  );
}

/* ---------- Which segment the pointer is on ---------- */

/** False on touch-first devices. */
export function canHover(): boolean {
  return typeof window.matchMedia === "function"
    ? window.matchMedia("(hover: hover)").matches
    : true;
}

/** The hover capsule follows only a device that hovers with a fine pointer. */
function canHoverHighlight(): boolean {
  return typeof window.matchMedia === "function"
    ? window.matchMedia("(hover: hover) and (pointer: fine)").matches
    : true;
}

export type SegmentHover<T extends HTMLElement = HTMLElement> = {
  /** The hovered segment, or null. */
  index: number | null;
  layerRef: RefObject<HTMLSpanElement | null>;
  /** Both go on the track. */
  onPointerOver: (event: ReactPointerEvent<T>) => void;
  onPointerLeave: (event: ReactPointerEvent<T>) => void;
};

/**
 * The hovered segment of a track, for `SegmentHighlight`. `segment` is the
 * selector of the segments inside it.
 */
export function useSegmentHover<T extends HTMLElement = HTMLElement>({
  segment,
  onEnter,
  onLeave,
}: {
  segment: string;
  /** The pointer reached a segment it was not on. */
  onEnter?: (segment: HTMLElement, track: HTMLElement) => void;
  /** The pointer has really left the track. */
  onLeave?: (event: ReactPointerEvent<T>) => void;
}): SegmentHover<T> {
  const current = useRef<number | null>(null);
  const cancelHold = useRef<(() => void) | null>(null);
  const [index, setIndex] = useState<number | null>(null);
  const layerRef = useRef<HTMLSpanElement>(null);

  useEffect(() => () => cancelHold.current?.(), []);

  function leave(event: ReactPointerEvent<T>) {
    current.current = null;
    setIndex(null);
    layerRef.current?.classList.remove("is-visible");
    onLeave?.(event);
  }

  /**
   * A theme crossfade takes hit testing away from the page, so the browser
   * reports a leave for a pointer that has not moved and re-enters at the end.
   * Hiding the capsule for that would blink it and replay the icon settle, so
   * the leave is held until the crossfade ends and only honoured if :hover says
   * the pointer is really gone.
   */
  function onPointerLeave(event: ReactPointerEvent<T>) {
    const track = event.currentTarget;

    cancelHold.current?.();
    cancelHold.current = null;

    if (isPhaseSwitching()) {
      cancelHold.current = whenPhaseSwitchEnds(() => {
        cancelHold.current = null;

        if (!track.matches(":hover")) {
          leave(event);
        }
      });

      return;
    }

    leave(event);
  }

  /** Moves the faint hover capsule under the segment the pointer is on. */
  function onPointerOver(event: ReactPointerEvent<T>) {
    if (!canHover()) {
      return;
    }

    const track = event.currentTarget;
    const target = (event.target as Element).closest<HTMLElement>(segment);

    if (!target || !track.contains(target)) {
      return;
    }

    const next = Array.from(track.querySelectorAll(segment)).indexOf(target);

    if (next < 0 || current.current === next) {
      return;
    }

    onEnter?.(target, track);

    // Fine-pointer hover only: touch has no hover to follow.
    if (canHoverHighlight()) {
      setIndex(next);
      layerRef.current?.classList.add("is-visible");
    }

    current.current = next;
  }

  return { index, layerRef, onPointerOver, onPointerLeave };
}

/* ---------- Where the segments are ---------- */

export type MeasuredSegments = {
  boxes: SegmentBox[];
  width: number;
  height: number;
};

const px = (value: string) => Number.parseFloat(value) || 0;

/**
 * The segments' boxes as laid out. The computed width is fractional and knows
 * nothing of transforms or `zoom`, so its ratio to the painted width takes both
 * off the painted positions: an entrance on the page or a press on a segment
 * does not change the result. Null when the track is not displayed.
 */
export function measureSegments(
  track: HTMLElement,
  segment: string,
): MeasuredSegments | null {
  const style = getComputedStyle(track);
  const rect = track.getBoundingClientRect();
  const width = px(style.width);
  const scale = width > 0 ? rect.width / width : 0;

  if (!(scale > 0)) {
    return null;
  }

  const start = px(style.borderLeftWidth);
  const boxes = Array.from(
    track.querySelectorAll<HTMLElement>(segment),
    (node) => {
      const painted = node.getBoundingClientRect();
      const half = px(getComputedStyle(node).width) / 2;
      const center =
        ((painted.left + painted.right) / 2 - rect.left) / scale - start;

      return { left: center - half, right: center + half };
    },
  );

  return {
    boxes,
    width: width - start - px(style.borderRightWidth),
    height:
      px(style.height) - px(style.borderTopWidth) - px(style.borderBottomWidth),
  };
}

const near = (a: number, b: number) => Math.abs(a - b) < 0.01;

function sameSegments(a: MeasuredSegments | null, b: MeasuredSegments | null) {
  return a && b
    ? near(a.width, b.width) &&
        near(a.height, b.height) &&
        a.boxes.length === b.boxes.length &&
        a.boxes.every(
          (box, i) =>
            near(box.left, b.boxes[i].left) &&
            near(box.right, b.boxes[i].right),
        )
    : a === b;
}

/**
 * `measureSegments`, kept up to date: a font that arrives, a label that changes,
 * a live resize. It reads in a ResizeObserver, after layout, so it forces none,
 * and never on a click. Null until the first read and while the track is not
 * displayed. The track and its segments must be `box-sizing: border-box`.
 */
export function useSegmentBoxes(
  trackRef: RefObject<HTMLElement | null>,
  segment: string,
  count: number,
): MeasuredSegments | null {
  const [measured, setMeasured] = useState<MeasuredSegments | null>(null);

  useLayoutEffect(() => {
    const track = trackRef.current;

    if (!track) {
      return;
    }

    const observer = new ResizeObserver(() => {
      const next = measureSegments(track, segment);

      setMeasured((last) => (sameSegments(last, next) ? last : next));
    });

    observer.observe(track);
    track
      .querySelectorAll(segment)
      .forEach((node) => observer.observe(node, { box: "border-box" }));

    return () => observer.disconnect();
  }, [trackRef, segment, count]);

  return measured;
}
