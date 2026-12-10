"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type {
  ComponentPropsWithoutRef,
  FocusEvent,
  KeyboardEvent,
  PointerEvent as ReactPointerEvent,
  ReactNode,
  Ref,
} from "react";
import { useTheme } from "@/components/theme/theme-provider";
import { isPhaseSwitching, whenPhaseSwitchEnds } from "@/lib/theme";
import type { DayPhase, Mode } from "@/lib/theme";
import "./theme-toggle.css";

/** How long the phase row lingers after the pointer leaves it and the toggle. */
export const PHASE_ROW_CLOSE_DELAY_MS = 100;

/**
 * Outlives the last icon settle: the final segment's icon starts at 330ms and
 * swings for 600ms, so it lands at 930ms; 990ms adds a 60ms buffer before
 * hover may stack a second animation.
 */
const ROW_ENTER_SETTLE_MS = 990;

/** Fallback for the CSS exit duration if it cannot be read. */
export const PHASE_ROW_EXIT_MS = 240;

type ModeOption = {
  mode: Mode;
  label: string;
  tooltip: string;
};

const OPTIONS: ModeOption[] = [
  { mode: "day", label: "Day", tooltip: "Day" },
  { mode: "night", label: "Night", tooltip: "Night" },
  { mode: "auto", label: "Auto", tooltip: "Auto · follows your clock" },
];

type PhaseOption = {
  phase: DayPhase;
  label: string;
  tooltip: string;
};

const PHASE_OPTIONS: PhaseOption[] = [
  {
    phase: "clock",
    label: "Clock",
    tooltip: "Clock · follows the time of day",
  },
  { phase: "dawn", label: "Dawn", tooltip: "Dawn" },
  { phase: "day", label: "Midday", tooltip: "Midday" },
  { phase: "dusk", label: "Dusk", tooltip: "Dusk" },
];

type Glyph = Mode | "dawn" | "dusk" | "dayclock";

/** False on touch-first devices, where the row is opened by tapping Day. */
function canHover(): boolean {
  return typeof window.matchMedia === "function"
    ? window.matchMedia("(hover: hover)").matches
    : true;
}

/** The highlight hover follows only a device that hovers with a fine pointer. */
function canHoverHighlight(): boolean {
  return typeof window.matchMedia === "function"
    ? window.matchMedia("(hover: hover) and (pointer: fine)").matches
    : true;
}

const ICON_SETTLE_DURATION = 600;
const ICON_SETTLE_EASING = "cubic-bezier(0.34, 1.3, 0.64, 1)";
const ICON_SCALE_POSE = "scale(0.745)";

/**
 * The entrance offset each glyph settles out of on hover. Night and Auto are
 * not here: their hover is CSS (moon arc, clock hands sweep) in
 * theme-toggle.css.
 */
const ICON_HOVER_POSES: Record<string, { part: string; from: string }[]> = {
  day: [{ part: "[data-rays]", from: "rotate(-76.5deg)" }],
  dawn: [{ part: "[data-sun]", from: "translateY(6.8px)" }],
  dusk: [
    { part: "[data-sun]", from: "translateY(-6.8px)" },
    { part: "[data-rays]", from: "translateY(-6.8px)" },
  ],
  dayclock: [
    { part: "[data-rays]", from: "rotate(-76.5deg)" },
    { part: "[data-hands]", from: "rotate(-102deg)" },
  ],
};

function settleFrom(element: Element, from: string) {
  if (typeof (element as HTMLElement).animate !== "function") {
    return;
  }

  const running =
    typeof element.getAnimations === "function"
      ? element
          .getAnimations()
          .filter((animation) => animation.playState === "running")
      : [];
  const current = window.getComputedStyle(element).transform;
  const start = running.length > 0 && current !== "none" ? current : from;

  running.forEach((animation) => animation.cancel());
  (element as HTMLElement).animate(
    [{ transform: start }, { transform: "none" }],
    {
      duration: ICON_SETTLE_DURATION,
      easing: ICON_SETTLE_EASING,
      fill: "none",
    },
  );
}

/** True while the segment's icon still has a transition or animation running. */
function isSettling(segment: HTMLElement): boolean {
  return Array.from(
    segment.querySelectorAll("[data-glyph], [data-glyph] *"),
  ).some((element) =>
    element.getAnimations?.().some((a) => a.playState === "running"),
  );
}

/** Plays the entrance settle once for the hovered segment; ends at rest. */
function playIconSettle(segment: HTMLElement) {
  const svg = segment.querySelector<SVGElement>("[data-glyph]");

  if (!svg) {
    return;
  }

  const glyph = svg.dataset.glyph ?? "";

  if (glyph === "night" || glyph === "auto") {
    return;
  }

  for (const pose of ICON_HOVER_POSES[glyph] ?? []) {
    if (pose.part === "") {
      settleFrom(svg, pose.from);
    } else {
      const part = svg.querySelector(pose.part);

      if (part) {
        settleFrom(part, pose.from);
      }
    }
  }

  settleFrom(svg, ICON_SCALE_POSE);
}

/*
 * Moon hover. The orbit (radius 45 about the icon) is clipped to the segment,
 * so only its top slice shows. One 600ms animation (the shared icon settle
 * duration) with the hidden part of the turn cut out: 0 to +MOON_EXIT_DEG
 * (just past clipped on the right) over the first MOON_EXIT_SHARE, an instant
 * jump to -MOON_EXIT_DEG (clipped on the left, same offset), then the entry
 * back to 0 on the shared spring (--ease-spring), so the moon settles into
 * centre like the sun, the clock and the phase icons, with the same small
 * overshoot (about 1px, well inside the clip).
 */
const MOON_EXIT_DEG = 33;
const MOON_EXIT_SHARE = 0.3;
/** --ease-exit-in: the moon accelerates out of view. */
const MOON_EXIT_EASING = "cubic-bezier(0.4, 0, 1, 1)";

const moonRuns = new WeakMap<Element, Animation[]>();

function moonParts(segment: Element) {
  const orbit = segment.querySelector<SVGGElement>("[data-orbit]");
  const moon = segment.querySelector<SVGGElement>("[data-moon]");

  return orbit && moon && typeof orbit.animate === "function"
    ? { orbit, moon }
    : null;
}

function moonAngle(orbit: Element): number {
  const matrix = window.getComputedStyle(orbit).transform;

  if (!matrix || matrix === "none") {
    return 0;
  }

  const values = matrix.slice(matrix.indexOf("(") + 1, -1).split(",");

  return (
    Math.atan2(Number.parseFloat(values[1]), Number.parseFloat(values[0])) *
    (180 / Math.PI)
  );
}

type MoonFrame = { angle: number; offset: number; easing?: string };

function runMoon(segment: Element, keyframes: MoonFrame[], duration: number) {
  const parts = moonParts(segment);

  if (!parts) {
    return;
  }

  moonRuns.get(segment)?.forEach((a) => a.cancel());

  const frames = (sign: 1 | -1) =>
    keyframes.map(({ angle, offset, easing }) => ({
      transform: `rotate(${sign * angle}deg)`,
      offset,
      ...(easing ? { easing } : {}),
    }));
  const options = { duration, fill: "none" as const };

  moonRuns.set(segment, [
    parts.orbit.animate(frames(1), options),
    parts.moon.animate(frames(-1), options),
  ]);
}

function canIconMove(event: { pointerType: string }): boolean {
  return (
    event.pointerType !== "touch" &&
    window.matchMedia?.(
      "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)",
    ).matches
  );
}

/**
 * Plays the visible exit and entry once, to completion: leaving does not cut
 * it short, like the sun's settle. Re-entering mid-run restarts from the
 * current pose (the sun does the same): in the exit slice it replays from the
 * current angle, in the entry slice it finishes the entry.
 */
function playMoonOrbit(segment: Element) {
  const parts = moonParts(segment);

  if (!parts) {
    return;
  }

  const running = moonRuns.get(segment)?.[0]?.playState === "running";
  const start = running ? moonAngle(parts.orbit) : 0;

  if (start < 0) {
    runMoon(
      segment,
      [
        { angle: start, offset: 0, easing: ICON_SETTLE_EASING },
        { angle: 0, offset: 1 },
      ],
      ICON_SETTLE_DURATION * (1 - MOON_EXIT_SHARE),
    );
    return;
  }

  runMoon(
    segment,
    [
      { angle: start, offset: 0, easing: MOON_EXIT_EASING },
      { angle: MOON_EXIT_DEG, offset: MOON_EXIT_SHARE },
      {
        angle: -MOON_EXIT_DEG,
        offset: MOON_EXIT_SHARE,
        easing: ICON_SETTLE_EASING,
      },
      { angle: 0, offset: 1 },
    ],
    ICON_SETTLE_DURATION,
  );
}

/*
 * Clock hover, the same way: the minute hand turns once, 600ms on the spring,
 * played to completion. The hour hand stays still. Re-entering mid-run
 * restarts from the current angle.
 */
function playClockSweep(segment: Element) {
  const minute = segment.querySelector<SVGElement>("[data-minute]");

  if (!minute || typeof minute.animate !== "function") {
    return;
  }

  const running = minute
    .getAnimations()
    .filter((a) => a.playState === "running");
  const angle = running.length > 0 ? moonAngle(minute) : 0;
  const minuteFrom = angle < 0 ? angle + 360 : angle;

  running.forEach((a) => a.cancel());
  minute.animate(
    [
      { transform: `rotate(${minuteFrom}deg)` },
      { transform: "rotate(360deg)" },
    ],
    { duration: ICON_SETTLE_DURATION, easing: ICON_SETTLE_EASING },
  );
}

function GlyphIcon({ glyph }: { glyph: Glyph }) {
  // The dusk rays lift above the box at the entrance pose; overflow visible
  // keeps the viewBox from slicing them while they settle.
  const clipId = `sun-clip-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  return (
    <svg
      data-glyph={glyph}
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      overflow="visible"
      aria-hidden="true"
      focusable="false"
    >
      {glyph === "day" ? (
        <>
          <circle cx="8" cy="8" r="3" />
          <g data-rays>
            <path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M12.6 3.4l-1.1 1.1M4.5 11.5l-1.1 1.1" />
          </g>
        </>
      ) : glyph === "night" ? (
        // The crescent's painted bbox is 0.65px left of the icon box; nudge it
        // so its optical center lines up with the sun above.
        <>
          <defs>
            {/*
             * The 34x28 segment, in icon coordinates (the 16px icon sits 9px
             * in and 6px down). The orbit is clipped here, not by overflow on
             * the segment, so the focus ring and the tooltip stay unclipped.
             */}
            <clipPath id={clipId}>
              <rect x="-9" y="-6" width="34" height="28" rx="6" />
            </clipPath>
          </defs>
          <g clipPath={`url(#${clipId})`}>
            <g data-orbit>
              <g data-moon>
                <path
                  transform="translate(0.65 0)"
                  d="M13.2 9.7A5.8 5.8 0 0 1 6.3 2.8a5.9 5.9 0 1 0 6.9 6.9Z"
                />
              </g>
            </g>
          </g>
        </>
      ) : glyph === "dawn" ? (
        <>
          <defs>
            {/*
             * Sunrise: hide the sun below the horizon while it rises. The
             * edge clears the 1.4px horizon stroke (11.3-12.7), so clipping
             * never touches the resting dome.
             */}
            <clipPath id={clipId}>
              <rect x="0" y="0" width="16" height="13" />
            </clipPath>
          </defs>
          <path d="M2 12h12" />
          <g clipPath={`url(#${clipId})`}>
            <g data-sun>
              <path d="M5 12a3 3 0 0 1 6 0" />
              <path d="M8 2.5v1.7M4.7 4.4l1.2 1.2M11.3 4.4l-1.2 1.2" />
            </g>
          </g>
        </>
      ) : glyph === "dusk" ? (
        <>
          <defs>
            {/*
             * Sunset is the mirror image: the disk sits below the horizon at
             * rest, so hide the part that would show above it while the sun
             * sinks. The edge clears the horizon stroke (9.8-11.2), leaving
             * the resting glyph pixel-identical.
             */}
            <clipPath id={clipId}>
              <rect x="0" y="9.6" width="16" height="6.4" />
            </clipPath>
          </defs>
          <path d="M2 10.5h12" />
          <g clipPath={`url(#${clipId})`}>
            <g data-sun>
              <path d="M5 10.5a3 3 0 0 0 6 0" />
            </g>
          </g>
          {/*
           * The dusk rays sit above the horizon, so they are never
           * horizon-clipped.
           */}
          <g data-rays>
            <path d="M8 2.5v1.5M4.8 4.4l1.1 1.1M11.2 4.4l-1.1 1.1" />
          </g>
        </>
      ) : glyph === "dayclock" ? (
        // A sun with clock hands: the day's time rather than a clock alone,
        // which is what Auto keeps.
        <>
          <circle cx="8" cy="8" r="3.2" />
          <g data-rays>
            <path d="M8 1.6v1.4M8 13v1.4M1.6 8h1.4M13 8h1.4" />
          </g>
          <g data-hands>
            <path d="M8 6V8l1.6.8" />
          </g>
        </>
      ) : (
        <>
          <circle cx="8" cy="8" r="6" />
          <path data-minute d="M8 8V4.6" />
          <path data-hour d="M8 8l2.4 1.4" />
        </>
      )}
    </svg>
  );
}

/** Maps a pin to the glyph that reads as it. */
function dayPhaseGlyph(phase: DayPhase): Glyph {
  if (phase === "clock") return "dayclock";
  if (phase === "day") return "day";
  return phase;
}

/** The exit duration the CSS actually uses, so the fallback cannot drift. */
function readRowExitMs(row: HTMLElement | null): number {
  if (!row) {
    return PHASE_ROW_EXIT_MS;
  }

  const value = Number.parseFloat(
    window.getComputedStyle(row).getPropertyValue("--phase-row-exit-ms").trim(),
  );

  return Number.isFinite(value) ? value : PHASE_ROW_EXIT_MS;
}

/**
 * Whole-pixel segment width shared by every track. The Figma toggle is 104px
 * with 3 × 33.33px segments; rounding to 34px keeps every segment center on an
 * integer so the row and toggle columns line up exactly (106px and 140px
 * tracks, right edges aligned).
 */
const SEGMENT_WIDTH = 34;
const TRACK_INSET = 4;

function trackWidth(segments: number): string {
  return `${segments * SEGMENT_WIDTH + TRACK_INSET}px`;
}

/* ---------- Selection highlight: stretch & snap ---------- */

const TRACK_HEIGHT = 32;
const SHAPE_PADDING = 2;
const SHAPE_RADIUS = 6;
const PILL_HEIGHT = 28;

/**
 * The chosen motion, baked in: at Lag 100 the trailing edge waits 120ms, then
 * closes at 220ms while the leading edge gets there first in 180ms. The curves
 * are the ones picked in the dev comparison - a fast ease-out on the leading
 * edge and a stronger one on the trailing edge, so the capsule elongates over
 * both segments and contracts onto the target with no overshoot.
 */
export const TRAILING_DELAY_MS = 120;
export const LEADING_DURATION_MS = 180;
export const TRAILING_DURATION_MS = 220;

const LEADING_DURATION = LEADING_DURATION_MS / 1000;
const TRAILING_DURATION = TRAILING_DURATION_MS / 1000;
const TRAILING_DELAY = TRAILING_DELAY_MS / 1000;

export function leadingEase(t: number): number {
  return 1 - (1 - t) ** 3;
}

export function trailingEase(t: number): number {
  return 1 - (1 - t) ** 5;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Rounded pill path; at rest this is the exact Figma silhouette. */
function pillPath(x: number, width: number): string {
  const w = Math.max(2, width);
  const r = Math.min(SHAPE_RADIUS, PILL_HEIGHT / 2, w / 2);
  const right = x + w;
  const bottom = SHAPE_PADDING + PILL_HEIGHT;

  return [
    `M${round2(x + r)},${SHAPE_PADDING}`,
    `H${round2(right - r)}`,
    `A${r},${r} 0 0 1 ${round2(right)},${SHAPE_PADDING + r}`,
    `V${bottom - r}`,
    `A${r},${r} 0 0 1 ${round2(right - r)},${bottom}`,
    `H${round2(x + r)}`,
    `A${r},${r} 0 0 1 ${round2(x)},${bottom - r}`,
    `V${SHAPE_PADDING + r}`,
    `A${r},${r} 0 0 1 ${round2(x + r)},${SHAPE_PADDING}`,
    "Z",
  ].join("");
}

function segmentLeft(index: number): number {
  return SHAPE_PADDING + index * SEGMENT_WIDTH;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

type HighlightState = {
  targetIndex: number | null;
  placed: boolean;
  lastVisible: boolean;
  edgeLeft: number;
  edgeRight: number;
  flight: {
    /** Set on the first painted frame; null until then. */
    start: number | null;
    leadFrom: number;
    leadTo: number;
    trailFrom: number;
    trailTo: number;
    leadingRight: boolean;
  } | null;
  raf: number;
};

function createHighlightState(): HighlightState {
  return {
    targetIndex: null,
    placed: false,
    lastVisible: false,
    edgeLeft: 0,
    edgeRight: 0,
    flight: null,
    raf: 0,
  };
}

function snapHighlight(st: HighlightState, index: number): void {
  const left = segmentLeft(index);

  st.targetIndex = index;
  st.edgeLeft = left;
  st.edgeRight = left + SEGMENT_WIDTH;
  st.flight = null;
}

function drawHighlight(path: SVGPathElement, st: HighlightState): void {
  const left = Math.min(st.edgeLeft, st.edgeRight);
  const right = Math.max(st.edgeLeft, st.edgeRight);

  path.setAttribute("d", pillPath(left, right - left));
}

/**
 * One capsule path that stretches toward the new segment: the leading edge
 * leaves on its own, the trailing edge holds for the lag and then closes with a
 * stronger ease-out. Both edges are captured from the shape's current position,
 * so a new selection mid-flight retargets instead of restarting, and the layer
 * is exactly the track box, so nothing can paint outside it.
 */
function StretchHighlight({
  width,
  targetIndex,
  active,
  visible = true,
  hover = false,
  hydrated = true,
  layerRef,
}: {
  width: number;
  targetIndex: number;
  active: boolean;
  visible?: boolean;
  /**
   * False while the index is only the server's placeholder. Nothing is drawn
   * until it is true, and the first draw is a placement on the real index, so
   * a visitor whose stored mode is not the placeholder never sees a flight.
   */
  hydrated?: boolean;
  hover?: boolean;
  layerRef?: Ref<HTMLSpanElement>;
}) {
  const pathRef = useRef<SVGPathElement>(null);
  const stateRef = useRef<HighlightState>(createHighlightState());

  useEffect(() => {
    const path = pathRef.current;

    if (!path) {
      return;
    }

    const st = stateRef.current;
    const stop = () => {
      if (st.raf) {
        window.cancelAnimationFrame(st.raf);
        st.raf = 0;
      }
    };

    // Nothing is drawn for the server's placeholder index: the capsule first
    // appears on the real selection instead of on Auto and then jumping.
    if (!hydrated) {
      return;
    }

    if (!st.placed) {
      snapHighlight(st, targetIndex);
      st.placed = true;
      st.lastVisible = visible;
      drawHighlight(path, st);

      return;
    }

    if (!active || prefersReducedMotion()) {
      stop();
      snapHighlight(st, targetIndex);
      drawHighlight(path, st);

      return;
    }

    if (!visible) {
      st.lastVisible = false;

      return;
    }

    if (!st.lastVisible) {
      // The hover pill appears where the pointer already is, with no travel.
      st.lastVisible = true;
      stop();
      snapHighlight(st, targetIndex);
      drawHighlight(path, st);

      return;
    }

    if (st.targetIndex === targetIndex) {
      drawHighlight(path, st);

      return;
    }

    const left = segmentLeft(targetIndex);
    const center = (st.edgeLeft + st.edgeRight) / 2;
    const movingRight = left + SEGMENT_WIDTH / 2 >= center;

    st.targetIndex = targetIndex;
    st.flight = {
      start: null,
      leadFrom: movingRight ? st.edgeRight : st.edgeLeft,
      leadTo: movingRight ? left + SEGMENT_WIDTH : left,
      trailFrom: movingRight ? st.edgeLeft : st.edgeRight,
      trailTo: movingRight ? left : left + SEGMENT_WIDTH,
      leadingRight: movingRight,
    };

    stop();

    const loop = (now: number) => {
      const flight = st.flight;

      if (!flight) {
        return;
      }

      /*
       * The clock starts on the first frame that actually paints. A theme
       * switch holds rendering for a couple hundred ms while the page
       * snapshots; timing from the click would spend most of the flight there
       * and land the first visible frame near the end state.
       */
      flight.start ??= now;

      const elapsed = Math.max(0, (now - flight.start) / 1000);
      const leadProgress = Math.min(1, elapsed / LEADING_DURATION);
      const trailProgress = Math.min(
        1,
        Math.max(0, elapsed - TRAILING_DELAY) / TRAILING_DURATION,
      );
      const lead =
        flight.leadFrom +
        (flight.leadTo - flight.leadFrom) * leadingEase(leadProgress);
      const trail =
        flight.trailFrom +
        (flight.trailTo - flight.trailFrom) * trailingEase(trailProgress);

      if (flight.leadingRight) {
        st.edgeRight = lead;
        st.edgeLeft = trail;
      } else {
        st.edgeLeft = lead;
        st.edgeRight = trail;
      }

      drawHighlight(path, st);

      if (leadProgress >= 1 && trailProgress >= 1) {
        snapHighlight(st, targetIndex);
        drawHighlight(path, st);
        st.raf = 0;

        return;
      }

      st.raf = window.requestAnimationFrame(loop);
    };

    st.raf = window.requestAnimationFrame(loop);

    return stop;
  }, [targetIndex, active, visible, width, hydrated]);

  useEffect(() => {
    const st = stateRef.current;

    return () => {
      if (st.raf) {
        window.cancelAnimationFrame(st.raf);
      }
    };
  }, []);

  return (
    <span
      ref={layerRef}
      aria-hidden="true"
      className={hover ? "shape-layer shape-layer--hover" : "shape-layer"}
    >
      <svg
        className="highlight-svg"
        viewBox={`0 0 ${width} ${TRACK_HEIGHT}`}
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        <path ref={pathRef} />
      </svg>
    </span>
  );
}
function segmentClasses(selected: boolean): string {
  return [
    // Figma 126:8942, rounded to 34x28 so both tracks share integer centers:
    // segments sit inside a 106x32 / 140x32 track with a 2px inset. The
    // transitions live in theme-toggle.css so the selected fill can be
    // enter-only.
    "segment group relative flex h-7 flex-1 items-center justify-center rounded-[6px] outline-hidden",
    "active:scale-[0.96]",
    "focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary",
    selected
      ? "bg-toggle-selected text-on-surface"
      : "text-on-surface-variant hover:text-on-surface data-[hover-held]:text-on-surface",
  ].join(" ");
}

/** Extends the 28px pill into the track inset, for a full 32px hit target. */
const EXPANDED_HIT_AREA =
  "before:absolute before:inset-x-0 before:-top-0.5 before:-bottom-0.5 before:content-['']";

/**
 * Fingers get no use out of the 2px inset the fine-pointer pill relies on, so a
 * coarse pointer widens each md+ segment to 34x40 (see theme-toggle.css). The
 * 32px track keeps its Figma size either way.
 */
const COARSE_HIT_AREA = "segment-coarse-hit-area";

const HIT_AREA_CLASS = {
  track: EXPANDED_HIT_AREA,
  finger: COARSE_HIT_AREA,
} as const;

type SegmentTrackProps = {
  label: string;
  segments: number;
  /** Index of the checked segment; the highlight rests on it. */
  selectedIndex: number;
  /** False while the track is hidden (the phase row before it opens). */
  active?: boolean;
  /** The parent needs the root node; a callback keeps React refs out of props. */
  trackRef?: (node: HTMLDivElement | null) => void;
  /** False until the client has read the real selection; see StretchHighlight. */
  hydrated?: boolean;
} & ComponentPropsWithoutRef<"div">;

/**
 * Shared track shell: same height, inset, radius and highlight for every count.
 * The selected fill is painted by an SVG capsule under the icons, so the
 * segments themselves only carry labels and hit areas.
 */
export function SegmentTrack({
  label,
  segments,
  selectedIndex,
  active = true,
  trackRef,
  className,
  children,
  hydrated,
  onPointerLeave,
  ...rest
}: SegmentTrackProps) {
  const hoveredIndex = useRef<number | null>(null);
  const trackElement = useRef<HTMLDivElement | null>(null);
  const cancelHold = useRef<(() => void) | null>(null);
  const [hoverTarget, setHoverTarget] = useState<number | null>(null);
  const hoverLayer = useRef<HTMLSpanElement>(null);
  const width = segments * SEGMENT_WIDTH + TRACK_INSET;

  function hidePill() {
    hoveredIndex.current = null;
    setHoverTarget(null);
    hoverLayer.current?.classList.remove("is-visible");
  }

  useEffect(() => () => cancelHold.current?.(), []);

  /**
   * A theme crossfade takes hit testing away from the page, so the browser
   * reports a leave for a pointer that has not moved and re-enters at the end.
   * Hiding the capsule for that would blink it and replay the icon settle, so
   * the leave is held until the crossfade ends and only honoured if :hover says
   * the pointer is really gone.
   */
  function leaveTrack(event: ReactPointerEvent<HTMLDivElement>) {
    cancelHold.current?.();
    cancelHold.current = null;

    if (isPhaseSwitching()) {
      cancelHold.current = whenPhaseSwitchEnds(() => {
        cancelHold.current = null;

        if (trackElement.current?.matches(":hover")) {
          return;
        }

        hidePill();
        onPointerLeave?.(event);
      });

      return;
    }

    hidePill();
    onPointerLeave?.(event);
  }

  /** Moves the faint hover capsule under the segment the pointer is on. */
  function showPill(event: ReactPointerEvent<HTMLDivElement>) {
    if (!canHover()) {
      return;
    }

    const target = (event.target as Element).closest<HTMLElement>(
      '[role="radio"]',
    );

    if (!target || !event.currentTarget.contains(target)) {
      return;
    }

    const buttons = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]'),
    );
    const index = buttons.indexOf(target);

    if (index < 0) {
      return;
    }

    const previous = hoveredIndex.current;

    if (previous === index) {
      return;
    }

    // The hovered icon replays the entrance settle once. The row skips this
    // only while that icon's own entrance settle is still in flight, so the
    // CSS settle continues without a second animation. The entering flag
    // outlives every icon's settle (990ms), so it alone would swallow the
    // hover of an icon that has already settled.
    const isRow = event.currentTarget.hasAttribute("data-phase-row");
    const entering =
      event.currentTarget.getAttribute("data-entering") === "true";
    const reduced = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    if (!reduced && !(isRow && entering && isSettling(target))) {
      playIconSettle(target);
    }

    // Fine-pointer hover only: touch has no hover to follow.
    if (canHoverHighlight()) {
      setHoverTarget(index);
      hoverLayer.current?.classList.add("is-visible");
    }

    hoveredIndex.current = index;
  }

  return (
    <div
      {...rest}
      ref={(node) => {
        trackElement.current = node;

        trackRef?.(node);
      }}
      role="radiogroup"
      aria-label={label}
      style={{ width: trackWidth(segments) }}
      onPointerOver={showPill}
      onPointerLeave={leaveTrack}
      className={[
        "flex h-8 items-center rounded-md bg-toggle-track p-0.5",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <StretchHighlight
        width={width}
        targetIndex={hoverTarget ?? selectedIndex}
        active={active}
        visible={hoverTarget !== null}
        hover
        hydrated={hydrated}
        layerRef={hoverLayer}
      />
      <StretchHighlight
        width={width}
        targetIndex={selectedIndex}
        active={active}
        hydrated={hydrated}
      />
      {children}
    </div>
  );
}
type SegmentProps = {
  selected: boolean;
  label: string;
  tooltip: string;
  /** The theme's own glyphs; other tracks pass their icon as children. */
  glyph?: Glyph;
  children?: ReactNode;
  onClick: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
  buttonRef?: Ref<HTMLButtonElement>;
  onPointerEnter?: () => void;
  onPointerLeave?: () => void;
  onFocus?: () => void;
  hitArea?: "track" | "finger";
};

/** Shared segment button: same classes, icon size and tooltip everywhere. */
export function Segment({
  selected,
  label,
  tooltip,
  glyph,
  children,
  onClick,
  onKeyDown,
  buttonRef,
  onPointerEnter,
  onPointerLeave,
  onFocus,
  hitArea,
}: SegmentProps) {
  /**
   * True from the pointer entering to it really leaving. A theme crossfade
   * takes hit testing away from the page, so Chrome reports a leave and then
   * an enter for a pointer that never moved: the icon would replay its hover
   * motion and the tooltip its delay half a second after the click. The leave
   * is held (and the tooltip pinned with data-hover-held) until the crossfade
   * ends; if :hover says the pointer is gone by then, it is a real leave.
   */
  const hovered = useRef(false);
  const cancelHold = useRef<(() => void) | null>(null);

  useEffect(() => () => cancelHold.current?.(), []);

  return (
    <button
      ref={buttonRef}
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={label}
      tabIndex={selected ? 0 : -1}
      onClick={onClick}
      onKeyDown={onKeyDown}
      onPointerEnter={(event) => {
        // The re-entry that follows a held leave is not a new hover.
        if (hovered.current) {
          return;
        }

        hovered.current = true;

        if (canIconMove(event)) {
          if (glyph === "night") {
            playMoonOrbit(event.currentTarget);
          } else if (glyph === "auto") {
            playClockSweep(event.currentTarget);
          }
        }
        onPointerEnter?.();
      }}
      onPointerLeave={(event) => {
        const segment = event.currentTarget;

        cancelHold.current?.();
        cancelHold.current = null;

        if (isPhaseSwitching()) {
          segment.setAttribute("data-hover-held", "");
          cancelHold.current = whenPhaseSwitchEnds(() => {
            cancelHold.current = null;
            segment.removeAttribute("data-hover-held");

            if (segment.matches(":hover")) {
              return;
            }

            hovered.current = false;
            onPointerLeave?.();
          });

          return;
        }

        hovered.current = false;
        onPointerLeave?.();
      }}
      onFocus={onFocus}
      className={[
        segmentClasses(selected),
        hitArea ? HIT_AREA_CLASS[hitArea] : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {glyph ? <GlyphIcon glyph={glyph} /> : children}
      <Tooltip>{tooltip}</Tooltip>
    </button>
  );
}

/**
 * The label's side is the dock's business, not the button's: whichever dock the
 * toggle is in puts the label away from the phase row (nav-dock.css), so a
 * tooltip never lands under a popover.
 */
export function Tooltip({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className="segment-tooltip pointer-events-none absolute left-1/2 -translate-x-1/2 rounded-md bg-on-surface px-2 py-1 text-xs whitespace-nowrap text-surface"
    >
      {children}
    </span>
  );
}

export function ThemeToggle() {
  const { hydrated, mode, dayPhase, setMode, setDayPhase } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const [rowOpen, setRowOpen] = useState(false);
  const [rowExiting, setRowExiting] = useState(false);
  const [rowEntering, setRowEntering] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const desktopRef = useRef<HTMLDivElement>(null);
  const dayRef = useRef<HTMLButtonElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  /** Reports the phase row's root node without handing the child a ref object. */
  const setRowRef = useCallback((node: HTMLDivElement | null) => {
    rowRef.current = node;
  }, []);
  const closeTimer = useRef<number | null>(null);
  const exitTimer = useRef<number | null>(null);
  const enterTimer = useRef<number | null>(null);
  /** True when the row is closing while one of its options has focus. */
  const rowHadFocus = useRef(false);
  const focusInside = useRef(false);
  /** True while the pointer is over Day, the gap bridge, or the row. */
  const hoverRegion = useRef(false);
  const bridgeRef = useRef<HTMLSpanElement>(null);
  /** Waits for a crossfade to end before re-reading a swallowed leave. */
  const switchObserver = useRef<MutationObserver | null>(null);
  const suppressFocusOpen = useRef(false);
  /** Only keyboard focus may hold the row open; pointer focus may not. */
  const inputModality = useRef<"pointer" | "keyboard">("pointer");

  const currentMode =
    OPTIONS.find((option) => option.mode === mode) ?? OPTIONS[2];
  const dayActive = mode === "day";
  const modeIndex = Math.max(
    0,
    OPTIONS.findIndex((option) => option.mode === mode),
  );
  const phaseIndex = Math.max(
    0,
    PHASE_OPTIONS.findIndex((option) => option.phase === dayPhase),
  );

  const clearCloseTimer = useCallback(() => {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }, []);

  const clearExit = useCallback(() => {
    if (exitTimer.current !== null) {
      window.clearTimeout(exitTimer.current);
      exitTimer.current = null;
    }

    setRowExiting(false);
  }, []);

  const startExit = useCallback(() => {
    const exitMs = readRowExitMs(rowRef.current);

    if (exitMs <= 0) {
      clearExit();
      return;
    }

    setRowExiting(true);

    if (exitTimer.current !== null) {
      window.clearTimeout(exitTimer.current);
    }

    // transitionend normally clears this; the timer covers a missed event.
    exitTimer.current = window.setTimeout(() => {
      exitTimer.current = null;
      setRowExiting(false);
    }, exitMs + 50);
  }, [clearExit]);

  const clearEnter = useCallback(() => {
    if (enterTimer.current !== null) {
      window.clearTimeout(enterTimer.current);
      enterTimer.current = null;
    }

    setRowEntering(false);
  }, []);

  /**
   * Keeps the entering flag alive long enough for the last icon settle
   * (330ms segment delay + 600ms swing), so hover can bypass the delay while
   * the icons are still arriving.
   */
  const startEnter = useCallback(() => {
    clearEnter();
    setRowEntering(true);
    enterTimer.current = window.setTimeout(() => {
      enterTimer.current = null;
      setRowEntering(false);
    }, ROW_ENTER_SETTLE_MS);
  }, [clearEnter]);

  const openRow = useCallback(() => {
    clearCloseTimer();
    clearExit();
    startEnter();
    setRowOpen(true);
  }, [clearCloseTimer, clearExit, startEnter]);

  const closeRow = useCallback(() => {
    clearCloseTimer();
    clearEnter();
    // The row goes inert on this commit, which would drop focus to <body>;
    // remember that focus was inside so it can be handed back to Day.
    rowHadFocus.current = Boolean(
      rowRef.current?.contains(document.activeElement),
    );
    // data-visible flips false now, but the row keeps painting for the exit
    // fade; hold the nav raise until that finishes.
    if (rowOpen) {
      startExit();
    }
    setRowOpen(false);
  }, [clearCloseTimer, clearEnter, rowOpen, startExit]);

  const scheduleClose = useCallback(() => {
    clearCloseTimer();

    const holdsOpen = () =>
      focusInside.current && inputModality.current === "keyboard";

    if (holdsOpen()) {
      return;
    }

    // The bridge keeps travel between the toggle and the row inside the same
    // hover region; this timer only starts once the pointer leaves both.
    closeTimer.current = window.setTimeout(() => {
      closeTimer.current = null;

      if (!holdsOpen()) {
        closeRow();
      }
    }, PHASE_ROW_CLOSE_DELAY_MS);
  }, [clearCloseTimer, closeRow]);

  // Track the input modality independently of focus: a pointerdown marks the
  // interaction as pointer before focus moves, and a keydown marks it as
  // keyboard before Tab moves focus.
  useEffect(() => {
    const onPointerDown = () => {
      inputModality.current = "pointer";
    };
    const onKeyDown = () => {
      inputModality.current = "keyboard";
    };

    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown, true);

    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, []);

  // A closed row must not keep a pending close timer: the next reopen would
  // inherit it.
  useEffect(() => {
    if (!rowOpen && closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }, [rowOpen]);

  /**
   * A row that closes while one of its options has focus must not strand the
   * user: the row becomes inert, so focus returns to Day instead of falling
   * back to <body> (which would restart Tab at the top of the page).
   */
  useEffect(() => {
    if (rowOpen || !rowHadFocus.current) {
      return;
    }

    rowHadFocus.current = false;
    suppressFocusOpen.current = true;
    dayRef.current?.focus();
    suppressFocusOpen.current = false;
  }, [rowOpen]);

  useEffect(() => {
    return () => {
      if (closeTimer.current !== null) {
        window.clearTimeout(closeTimer.current);
      }

      if (exitTimer.current !== null) {
        window.clearTimeout(exitTimer.current);
      }

      if (enterTimer.current !== null) {
        window.clearTimeout(enterTimer.current);
      }

      switchObserver.current?.disconnect();
    };
  }, []);

  // Escape closes the row from anywhere in the toggle and hands focus back to
  // Day.
  useEffect(() => {
    if (!rowOpen) {
      return;
    }

    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      // Keyboard use inside the row holds it open, even if a pointer-leave
      // timer was already running.
      if (focusInside.current) {
        if (closeTimer.current !== null) {
          window.clearTimeout(closeTimer.current);
          closeTimer.current = null;
        }
      }

      if (event.key !== "Escape") {
        return;
      }

      // Only the row's own interaction owns the key. A row still open while
      // focus and pointer are elsewhere (a keyboard user already tabbed on into
      // the reader) must not swallow the drawer's Escape and pull focus back to
      // Day.
      if (!focusInside.current && !hoverRegion.current) {
        return;
      }

      // The row consumed this Escape. Marking the event keeps a reader-level
      // Esc (which closes the whole work drawer) from firing on the same
      // keypress, so one Esc dismisses the row and the next one leaves.
      event.preventDefault();
      closeRow();

      // Restoring focus to Day must not count as "focus entered Day" and
      // reopen the row it just closed.
      suppressFocusOpen.current = true;
      dayRef.current?.focus();
      suppressFocusOpen.current = false;
    };

    document.addEventListener("keydown", onKeyDown);

    return () => document.removeEventListener("keydown", onKeyDown);
  }, [rowOpen, closeRow]);

  // Touch has no pointer-leave, so a tap outside is the close gesture.
  useEffect(() => {
    if (!rowOpen || canHover()) {
      return;
    }

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;

      if (target && !desktopRef.current?.contains(target)) {
        closeRow();
      }
    };

    document.addEventListener("pointerdown", onPointerDown);

    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [rowOpen, closeRow]);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;

      if (
        target &&
        !menuRef.current?.contains(target) &&
        !triggerRef.current?.contains(target)
      ) {
        setMenuOpen(false);
      }
    };

    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        // Same contract as the Day row: dismiss the menu, and let anything
        // above it (the reader) know the keypress was already used.
        event.preventDefault();
        setMenuOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }

    const selected =
      menuRef.current?.querySelector<HTMLElement>('[aria-checked="true"]') ??
      menuRef.current?.querySelector<HTMLElement>('[role="menuitemradio"]');

    selected?.focus();
  }, [menuOpen]);

  /** Moves keyboard focus onto the checked phase once the row can take it. */
  function focusPhaseRow() {
    rowRef.current
      ?.querySelectorAll<HTMLElement>('[role="radio"]')
      [phaseIndex]?.focus();
  }

  /**
   * Opens the row if needed and puts focus on the checked phase. A row that is
   * still inert cannot take focus until this commit lands, so that case waits
   * a task.
   */
  function enterPhaseRow() {
    if (rowOpen) {
      focusPhaseRow();
      return;
    }

    openRow();
    window.setTimeout(focusPhaseRow, 0);
  }

  function onSegmentKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    const option = OPTIONS[index];

    /*
     * A forward Tab from Day has to reach the phase group even when the row
     * was closed while Day kept focus (Escape, or the pointer leaving after a
     * click). Opening during keydown runs before the browser picks the next
     * focusable, so in Day this same Tab lands inside the row. Night and Auto
     * offer the row the same way, but their checked segment sits between Day
     * and the row, so there the row is focused directly once it is no longer
     * inert.
     */
    if (event.key === "Tab" && !event.shiftKey && option.mode === "day") {
      if (dayActive) {
        if (!rowOpen) {
          openRow();
        }

        return;
      }

      event.preventDefault();
      enterPhaseRow();

      return;
    }

    /*
     * Up from Day reaches the phase group above it, matching where the row
     * sits on screen. Night and Auto offer the same row, so Day takes the same
     * key instead of stepping the mode selection.
     */
    if (event.key === "ArrowUp" && option.mode === "day") {
      event.preventDefault();
      enterPhaseRow();

      return;
    }

    let nextIndex: number;

    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        nextIndex = (index + 1) % OPTIONS.length;
        break;
      case "ArrowLeft":
      case "ArrowUp":
        nextIndex = (index + OPTIONS.length - 1) % OPTIONS.length;
        break;
      case "Home":
        nextIndex = 0;
        break;
      case "End":
        nextIndex = OPTIONS.length - 1;
        break;
      default:
        return;
    }

    event.preventDefault();

    const next = OPTIONS[nextIndex];

    setMode(next.mode);

    if (next.mode === "day") {
      openRow();
    } else {
      closeRow();
    }

    event.currentTarget
      .closest('[role="radiogroup"]')
      ?.querySelectorAll<HTMLElement>('[role="radio"]')
      [nextIndex]?.focus();
  }

  /**
   * Picking a phase lands in Day at that phase. In Night or Auto the pin is
   * stored first while that mode still ignores it, then Day applies it, so the
   * document fades once from the current phase straight to the chosen one
   * instead of detouring through the previously pinned one.
   */
  function chooseDayPhase(phase: DayPhase) {
    setDayPhase(phase);

    if (!dayActive) {
      setMode("day");
    }
  }

  function onPhaseKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    let nextIndex: number;

    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        nextIndex = (index + 1) % PHASE_OPTIONS.length;
        break;
      case "ArrowLeft":
      case "ArrowUp":
        nextIndex = (index + PHASE_OPTIONS.length - 1) % PHASE_OPTIONS.length;
        break;
      case "Home":
        nextIndex = 0;
        break;
      case "End":
        nextIndex = PHASE_OPTIONS.length - 1;
        break;
      default:
        return;
    }

    event.preventDefault();
    chooseDayPhase(PHASE_OPTIONS[nextIndex].phase);
    event.currentTarget
      .closest('[role="radiogroup"]')
      ?.querySelectorAll<HTMLElement>('[role="radio"]')
      [nextIndex]?.focus();
  }

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>(
        '[role="menuitemradio"]',
      ) ?? [],
    );

    switch (event.key) {
      case "Home":
        event.preventDefault();
        items[0]?.focus();
        return;
      case "End":
        event.preventDefault();
        items[items.length - 1]?.focus();
        return;
      case "ArrowDown":
      case "ArrowUp": {
        event.preventDefault();

        const current = items.indexOf(document.activeElement as HTMLElement);

        if (current === -1) {
          return;
        }

        const step = event.key === "ArrowDown" ? 1 : -1;
        items[(current + step + items.length) % items.length]?.focus();
        return;
      }
      default:
        return;
    }
  }

  /** Tabbing out of the menu closes it; the trigger still counts as inside. */
  function onMenuBlur(event: FocusEvent<HTMLDivElement>) {
    const next = event.relatedTarget as Node | null;

    if (
      next &&
      (menuRef.current?.contains(next) || triggerRef.current?.contains(next))
    ) {
      return;
    }

    setMenuOpen(false);
  }

  /**
   * A leave swallowed during a crossfade gets no second event: if the pointer
   * really left mid-switch, it is already outside when hit testing returns, so
   * nothing fires again and the row would stay open. Once the switch ends,
   * read :hover directly and close if the pointer is out of the hover region.
   */
  function recheckHoverAfterSwitch() {
    if (switchObserver.current) {
      return;
    }

    const observer = new MutationObserver(() => {
      if (isPhaseSwitching()) {
        return;
      }

      observer.disconnect();
      switchObserver.current = null;
      // Hit testing (and :hover) come back a frame or two after the marker
      // clears; a real enter in the meantime cancels the close anyway.
      window.requestAnimationFrame(() =>
        window.requestAnimationFrame(() => {
          if (isPhaseSwitching()) {
            recheckHoverAfterSwitch();
            return;
          }

          const hovered = [dayRef.current, bridgeRef.current, rowRef.current]
            .filter((node): node is HTMLElement => node !== null)
            .some((node) => node.matches(":hover"));

          if (!hovered) {
            hoverRegion.current = false;

            if (canHover()) {
              scheduleClose();
            }
          }
        }),
      );
    });

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-phase-switching"],
    });
    switchObserver.current = observer;
  }

  /**
   * The desktop host only tracks the pointer for blur/leave bookkeeping. The
   * hover region that holds the row open is Day plus the gap bridge plus the
   * row; entering any other segment must not cancel a pending close.
   */
  function enterHoverRegion() {
    hoverRegion.current = true;
    clearCloseTimer();
  }

  function leaveHoverRegion() {
    // A crossfade hides the live page from hit tests for its length; the
    // pointer may not have really left, so keep the row and decide once hit
    // testing is back.
    if (isPhaseSwitching()) {
      recheckHoverAfterSwitch();
      return;
    }

    hoverRegion.current = false;
    scheduleClose();
  }

  function onDesktopPointerLeave() {
    if (isPhaseSwitching()) {
      recheckHoverAfterSwitch();
      return;
    }

    hoverRegion.current = false;

    if (canHover()) {
      scheduleClose();
    }
  }

  function onDesktopFocus() {
    focusInside.current = true;

    if (inputModality.current === "keyboard") {
      clearCloseTimer();
    }
  }

  function onDesktopBlur(event: FocusEvent<HTMLDivElement>) {
    const next = event.relatedTarget as Node | null;

    if (next && desktopRef.current?.contains(next)) {
      return;
    }

    focusInside.current = false;

    if (!hoverRegion.current) {
      scheduleClose();
    }
  }

  return (
    <>
      {/* 768px and up: icon-only 3-segment pill, 104x32, 2px inset. */}
      <div
        ref={desktopRef}
        className="relative hidden md:block"
        onPointerLeave={onDesktopPointerLeave}
        onFocus={onDesktopFocus}
        onBlur={onDesktopBlur}
      >
        <SegmentTrack
          label="Theme"
          segments={OPTIONS.length}
          selectedIndex={modeIndex}
          hydrated={hydrated}
          className="relative"
          data-mode-track="true"
        >
          {OPTIONS.map((option, index) => {
            const selected = option.mode === mode;

            return (
              <Segment
                key={option.mode}
                selected={selected}
                label={option.label}
                tooltip={option.tooltip}
                glyph={option.mode}
                hitArea="finger"
                buttonRef={option.mode === "day" ? dayRef : undefined}
                onClick={() => {
                  setMode(option.mode);

                  if (option.mode === "day") {
                    openRow();
                  } else {
                    closeRow();
                  }
                }}
                onPointerEnter={() => {
                  if (option.mode !== "day") {
                    return;
                  }

                  enterHoverRegion();
                  openRow();
                }}
                onPointerLeave={
                  option.mode === "day" ? leaveHoverRegion : undefined
                }
                onFocus={() => {
                  if (suppressFocusOpen.current) {
                    return;
                  }

                  if (
                    option.mode === "day" &&
                    inputModality.current === "keyboard"
                  ) {
                    openRow();
                  }
                }}
                onKeyDown={(event) => onSegmentKeyDown(event, index)}
              />
            );
          })}
        </SegmentTrack>

        {/* Bridges the 4px gap so moving from the toggle to the row keeps
            hovering, and keeps the whole journey one hover target. */}
        {rowOpen ? (
          <span
            ref={bridgeRef}
            aria-hidden="true"
            className="absolute inset-x-0 -top-1 h-1"
            onPointerEnter={enterHoverRegion}
            onPointerLeave={leaveHoverRegion}
          />
        ) : null}

        {/*
         * Phase row, shared by every mode. It opens above the toggle in the
         * gap below the cards; absolute positioning keeps the page from moving.
         */}
        <SegmentTrack
          label="Day phase"
          segments={PHASE_OPTIONS.length}
          selectedIndex={phaseIndex}
          active={rowOpen}
          trackRef={setRowRef}
          aria-hidden={!rowOpen}
          inert={!rowOpen}
          data-phase-row="true"
          data-visible={rowOpen}
          data-exiting={rowExiting}
          data-entering={rowEntering}
          onPointerEnter={enterHoverRegion}
          onPointerLeave={leaveHoverRegion}
          onTransitionEnd={(event) => {
            if (event.target !== event.currentTarget) {
              return;
            }

            if (event.propertyName === "opacity" && !rowOpen) {
              clearExit();
            }
          }}
          className="phase-row absolute right-0 bottom-full shadow-card"
        >
          {PHASE_OPTIONS.map((option, index) => {
            const selected = option.phase === dayPhase;

            return (
              <Segment
                key={option.phase}
                selected={selected}
                label={option.label}
                tooltip={option.tooltip}
                glyph={dayPhaseGlyph(option.phase)}
                hitArea="track"
                onClick={() => chooseDayPhase(option.phase)}
                onKeyDown={(event) => onPhaseKeyDown(event, index)}
              />
            );
          })}
        </SegmentTrack>
      </div>

      {/* Below 768px: a 32x32 button that opens the menu above it. */}
      <div className="relative md:hidden">
        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-label={`Choose theme, currently ${currentMode.label}`}
          onClick={() => setMenuOpen((open) => !open)}
          className="relative flex size-8 items-center justify-center rounded-md bg-toggle-track text-on-surface shadow-card outline-hidden before:absolute before:-inset-1.5 before:content-[''] focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <GlyphIcon glyph={mode} />
        </button>

        {menuOpen ? (
          <div
            ref={menuRef}
            role="menu"
            aria-label="Theme"
            onKeyDown={onMenuKeyDown}
            onBlur={onMenuBlur}
            className="absolute right-0 bottom-full z-[3] mb-2 flex max-h-[calc(100dvh-4rem)] w-[168px] flex-col gap-0.5 overflow-y-auto overscroll-contain rounded-lg bg-surface-container-low p-1 shadow-card"
          >
            {OPTIONS.map((option) => {
              const selected = option.mode === mode;

              return (
                <div key={option.mode} role="none">
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={selected}
                    onClick={() => {
                      setMode(option.mode);
                      setMenuOpen(false);
                      triggerRef.current?.focus();
                    }}
                    className={[
                      // 44px rows, the same as the phase options below: the
                      // menu is a touch surface, and a 40px row sat under the
                      // tap-target floor.
                      "flex h-11 w-full items-center gap-2 rounded-md px-3 text-left text-base leading-5 font-medium outline-hidden",
                      "focus-visible:outline-solid focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary",
                      selected
                        ? "bg-surface-container-high text-on-surface"
                        : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface",
                    ].join(" ")}
                  >
                    <GlyphIcon glyph={option.mode} />
                    <span className="flex-1">{option.label}</span>
                    {selected ? <CheckIcon /> : null}
                  </button>

                  {option.mode === "day" ? (
                    <div role="group" aria-label="Day phase">
                      {PHASE_OPTIONS.map((phaseOption) => {
                        const phaseSelected = phaseOption.phase === dayPhase;

                        return (
                          <button
                            key={phaseOption.phase}
                            type="button"
                            role="menuitemradio"
                            aria-checked={phaseSelected}
                            onClick={() => {
                              chooseDayPhase(phaseOption.phase);
                              setMenuOpen(false);
                              triggerRef.current?.focus();
                            }}
                            className={[
                              "flex h-11 w-full items-center gap-2 rounded-md pr-3 pl-8 text-left text-base leading-5 font-medium outline-hidden",
                              "focus-visible:outline-solid focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary",
                              phaseSelected
                                ? "bg-surface-container-high text-on-surface"
                                : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface",
                            ].join(" ")}
                          >
                            <GlyphIcon
                              glyph={dayPhaseGlyph(phaseOption.phase)}
                            />
                            <span className="flex-1">{phaseOption.label}</span>
                            {phaseSelected ? <CheckIcon /> : null}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : null}
      </div>
    </>
  );
}

function CheckIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M3.5 8.5 6.5 11.5 12.5 5" />
    </svg>
  );
}
