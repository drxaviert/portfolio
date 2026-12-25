"use client";

import dynamic from "next/dynamic";
import { guardHome } from "@/components/home/home-cover";
import Link from "next/link";
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { CSSProperties, KeyboardEvent, MouseEvent } from "react";
import { flushSync } from "react-dom";
import { EntranceCell } from "../entrance-cell";
import type { EntranceVariant } from "../entrance-cell";
import { RingLayers } from "../ring-hover";
import { BlurStack } from "@/components/work/blur-stack";
import { FaceFallback, posterNear } from "../feature-cards/face";
import { rectZoom } from "../layout-zoom";
import { restStyle, playEntity } from "./carousel-dom";
import {
  AXIS,
  EMPTY_GEOMETRY,
  GAP,
  advance,
  clickAction,
  bezierSpec,
  easeSpec,
  crossesRight,
  edgeLeftKeys,
  edgeRightKeys,
  entityKey,
  keyStep,
  maxStep,
  leadRate,
  leftMaskKeys,
  restEntities,
  restPlan,
  retargetSpec,
  planIsClean,
  planStep,
  retarget,
  stepDuration,
  sampleEntities,
  slotCount,
  slotOf,
  slotOrder,
  slotPose,
  stepMode,
} from "./carousel-math";
import type {
  Bezier,
  Ease,
  EaseSpec,
  Entity,
  Geometry,
  Orientation,
} from "./carousel-math";
import {
  SWIPE,
  bindSwipe,
  claimsAxis,
  dragEase,
  dragTravel,
} from "./carousel-swipe";
import { DEFAULT_SETTINGS } from "./carousel-settings";
import {
  cardPoses,
  closeSnap,
  openSnap,
  read,
  tweenPeek,
} from "./hover-peek-dom";
import type { PeekCard, PeekEls } from "./hover-peek-dom";
import {
  HOVER_INTENT_MS,
  inZone,
  movedItems,
  peekItem as peekOf,
  peekLayout,
  useHoverCapable,
} from "./hover-peek";
import type { PeekLayout } from "./hover-peek";
import {
  OVERLAY_CLOSING_EVENT,
  OVERLAY_OPENED_EVENT,
} from "@/components/work/overlay-exit";
import { announceStep } from "../step-events";
import { useReducedMotion } from "../use-reduced-motion";
import "./home-carousel.css";
import { mq } from "@/lib/breakpoints";
import { DRAWER_NAV } from "@/lib/drawer-routes";
import { isHoverPointer } from "@/lib/hover-capable";
import type { MediaFocal } from "@/lib/media-types";

export type CarouselItem =
  | {
      kind: "work";
      slug: string;
      title: string;
      /** Poster for the server-rendered face shown until the covers mount. */
      poster?: string;
      /** Which part of the poster the crop keeps; absent means the centre. */
      focal?: MediaFocal;
    }
  | { kind: "placeholder"; title: string };

/** A slide in flight: its paused plan, and where a release continues from. */
type DragRun = {
  run: Tween;
  prev: number;
  next: number;
  /** Finger distance (px) that is the whole step. */
  travel: number;
  /** The plan began from cards that were already moving (not from rest). */
  grabbed: boolean;
};

type Tween = {
  entities: Entity[];
  t0: number;
  duration: number;
  ease: Ease;
  animations: Animation[];
  /** True for a released run gliding to rest (see settle). */
  settling?: boolean;
  /** True when this run lands in the hover peek's arrangement, not at rest. */
  peek?: boolean;
  /** True for a peek opening or closing under a main card already landed. */
  landed?: boolean;
};

/**
 * How far into its run a tween is drawn. The run's own clock animation is what
 * the cards are painted from; under main-thread load its timeline lags
 * `performance.now()` by a frame or more, so planning from the wall clock would
 * start the next run from poses ahead of the ones on screen (a visible jump).
 */
function elapsedOf(run: Tween, now: number): number {
  const time = run.animations[run.animations.length - 1]?.currentTime;
  return typeof time === "number" && Number.isFinite(time)
    ? time
    : now - run.t0;
}

/** A run's motion, as `leadRate` reads the drawn speed off it. */
type Motion = NonNullable<Parameters<typeof leadRate>[0]>;

function motionOf(run: Tween, now = performance.now()): Motion {
  return {
    entities: run.entities,
    elapsed: elapsedOf(run, now),
    duration: run.duration,
    ease: run.ease,
  };
}

/**
 * A held slide's motion: the finger scrubs its plan on a straight line, so at
 * `along` px/ms it is a run that covers the slide's travel at that speed,
 * played backwards when the finger is coming back.
 */
function fingerMotion(drag: DragRun, p: number, along: number): Motion | null {
  if (along === 0) return null;
  const duration = drag.travel / Math.abs(along);
  const back = along < 0;
  return {
    entities: drag.run.entities,
    elapsed: (back ? 1 - p : p) * duration,
    duration,
    ease: back ? (t) => 1 - t : (t) => t,
  };
}

/** Whether a run leaves this card exactly where it is. */
function isStill({ from, to }: Entity): boolean {
  return from.x === to.x && from.w === to.w;
}

/** One run's clock: every animation of it shares these two. */
type Timing = { duration: number; easing: string };

type PeekState = {
  open: boolean;
  anims: Animation[];
  timer: number | null;
  /** Hover-intent timer: the pointer must rest in the zone before it opens. */
  intent: number | null;
  els: PeekEls | null;
  layout: PeekLayout | null;
  /** Held at its drawn pose while the reader opens over it. */
  frozen: boolean;
};

function idlePeek(): PeekState {
  return {
    open: false,
    anims: [],
    timer: null,
    intent: null,
    els: null,
    layout: null,
    frozen: false,
  };
}

const FALLBACK_EASE = bezierSpec([0.16, 1, 0.3, 1]);
const CROSSFADE_MS = 120;
/** How long a released step waits for a slow navigation before it lets go. */
const HELD_GRACE_MS = 1500;
/** How long a step that is released mid-flight takes to glide to rest. */
const SETTLE_MS = 350;
const NO_ITEMS: readonly number[] = [];
/**
 * Dev only (motion-debug overlay, docs/motion-debugging.md): move a keyboard
 * step's focus to the arriving card at settle instead of at step start. The
 * NODE_ENV test folds to false in a production build.
 */
function deferKeyFocus(): boolean {
  return (
    process.env.NODE_ENV === "development" &&
    document.documentElement.hasAttribute("data-md-defer-focus")
  );
}
/**
 * A held arrow key glides: each repeat step runs this long, at a steady rate,
 * and the next one starts only once the run in flight is this far through, so a
 * 30 Hz key repeat never re-plans a step 30 times a second (pf-3x9.54).
 */
const HELD_MS = 360;
const HELD_PROGRESS = 0.6;
/** The shortest gap between held steps when the cards cross-fade instead. */
const HELD_FADE_GAP_MS = 160;
const LINEAR_BEZIER: Bezier = [0, 0, 1, 1];

/**
 * The dev tuner, kept out of the shipped bundle: the `NODE_ENV` test folds to
 * false in a production build, so the dynamic import never survives it.
 */
const CarouselTuner =
  process.env.NODE_ENV !== "production"
    ? dynamic(() => import("./carousel-tuner").then((m) => m.CarouselTuner))
    : null;

/** Whether the reader is open (or about to be) over the page. */
function overlayPresent(): boolean {
  return (
    window.location.pathname.startsWith("/work/") ||
    document.querySelector(".wd-expand-layer") !== null
  );
}
const CROSSFADE_FROM = 0.6;

/**
 * Where the reader last left the carousel. The page mounts both orientations
 * and shows one; when the other one comes into view (the window or a phone's
 * orientation crosses 768) it adopts this, so the same work is in front.
 */
let sharedOffset = 0;

function subscribeToLocation(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  return () => window.removeEventListener("popstate", onChange);
}

/** The query string, read on the client only so the page stays static. */
function useLocationSearch(): string {
  return useSyncExternalStore(
    subscribeToLocation,
    () => window.location.search,
    () => "",
  );
}

function supportsLinearEasing(): boolean {
  return (
    typeof CSS !== "undefined" &&
    typeof CSS.supports === "function" &&
    CSS.supports("animation-timing-function", "linear(0, 1)")
  );
}

/** A curve as this browser can play it: what it draws and what we plan from. */
function playable(spec: EaseSpec): EaseSpec {
  return spec.css.startsWith("linear(") && !supportsLinearEasing()
    ? FALLBACK_EASE
    : spec;
}

/**
 * Puts the row's left edge on a whole device pixel. The column is centred, so
 * at an odd viewport width it starts half a pixel in, and every edge anchored
 * to it (the clip, the cards' column-edge masks, the hover band) then splits a
 * pixel. There the right edge's blur copy - its own layer, which the compositor
 * snaps to whole pixels apart from the card's mask - showed through as a 1px
 * line. Shifting the row by that fraction (`left`: it is relative) keeps every
 * card, mask and anchor where it was relative to the row.
 */
function snapRow(row: HTMLElement) {
  row.style.left = "";
  const rect = row.getBoundingClientRect();
  const left = rect.left;
  const ratio = window.devicePixelRatio || 1;
  const shift = Math.round(left * ratio) / ratio - left;
  if (Math.abs(shift) > 0.001) {
    row.style.left = `${shift / rectZoom(row, rect)}px`;
  }
}

/**
 * Reads the slot boxes off the unseen guide, as poses along the orientation's
 * axis: x from the row's left edge and w the width on the horizontal row; x from
 * the stack's bottom edge and w the height on the vertical one.
 */
function measureGeometry(
  row: HTMLElement,
  guide: HTMLElement,
  orientation: Orientation,
): Geometry | null {
  const rowRect = row.getBoundingClientRect();
  const vertical = orientation === "vertical";
  const rowLength = vertical ? rowRect.height : rowRect.width;
  // Not laid out (display: none, or no size yet): nothing to measure.
  if (rowRect.width === 0 || rowRect.height === 0) return null;

  // The home frame is zoomed to fit short viewports; every measured value is
  // painted px, while slot widths and positions are written back inside the
  // zoomed frame. Convert once, at the measurement boundary, or the cards end
  // up narrower than their slots and drift left.
  const zoom = rectZoom(row, rowRect);
  const cells = Array.from(guide.children).map((cell) => {
    const rect = cell.getBoundingClientRect();
    return vertical
      ? { x: (rowRect.bottom - rect.bottom) / zoom, w: rect.height / zoom }
      : { x: (rect.left - rowRect.left) / zoom, w: rect.width / zoom };
  });
  // A run with fewer items than slots has fewer guide cells. The unused slots
  // wait off the row, where no item is ever placed, so every pose still has a
  // full set and nothing else has to know the run is short.
  const offRow = {
    x: rowLength / zoom + GAP,
    w: cells[cells.length - 1]?.w ?? 0,
  };
  const slots = Array.from(
    { length: AXIS[orientation].slots },
    (_, slot) => cells[slot] ?? offRow,
  );

  return { slots, rowWidth: rowLength / zoom, gap: GAP };
}

function isModified(event: MouseEvent<HTMLElement>): boolean {
  return (
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  );
}

type SlideProps = {
  item: CarouselItem;
  index: number;
  slot: number;
  total: number;
  ghost: boolean;
  /** The run's slot count and orientation (AXIS in carousel-math). */
  slots: number;
  orientation: Orientation;
  /** The hover peek's strip: the previous item, as a plain inert copy. */
  peek?: boolean;
  /**
   * The card that was the peek's right edge before this step and is leaving:
   * it keeps the edge treatment for the run, fading out with it.
   */
  peekOut?: boolean;
  /**
   * The featured card this step pushes out through the left end: it slides out
   * at its own width with the peek's left edge (fade + blur copy) on the run.
   */
  edgeLeft?: boolean;
  /**
   * A card whose drawn end crosses the column's right edge on this run: it
   * carries the peek's right edge (fade + blur copy), strength `--car-re`.
   */
  edgeRight?: boolean;
  /**
   * The homepage entrance (entrance-cell.tsx), for the four cards visible at
   * first paint only: the item number they rise as, 3-6 in reading order.
   */
  entrance?: { variant?: EntranceVariant; item: number };
  register: (key: string, element: HTMLElement | null) => void;
  onActivate: (event: MouseEvent<HTMLElement>, index: number) => void;
};

/**
 * One card. The ghost is the same card as plain DOM (no link, no focus, hidden
 * from assistive tech) that stands in at the far end of a wrap.
 */
function Slide({
  item,
  index,
  slot,
  total,
  ghost,
  slots,
  orientation,
  peek = false,
  peekOut = false,
  edgeLeft = false,
  edgeRight = false,
  entrance,
  register,
  onActivate,
}: SlideProps) {
  const first = slot === 0 && !ghost;
  const offscreen = slot >= slots;
  const key = peek ? "peekL" : `${ghost ? "g" : "m"}${index}`;
  // The featured slot carries `.ring-card` as a marker only; every ring host
  // grows its ring by `inset` (ring-hover.css).
  const hostClass = `car-host ring-host rounded-lg${first ? " ring-card" : ""}`;
  // The peek's outer edges carry the blur: the copy's left edge, and the
  // right-most visible card's right edge (slot 2, once the 4th has been pushed
  // out). The layer rides the card, so the row's hold mask fades it with the
  // card, its ring and its shadow. The card that held the right edge before a
  // step keeps it while it leaves, so the two hand it over on one run, and a
  // card leaving through the left end takes the peek's left edge for its run.
  // The far end is the row's right end and the stack's top: one mechanism, the
  // axis table says which slot holds it. The near end (left / bottom) is the
  // row's alone: the stack has no peek and no left-edge card, so only its step
  // mask fades what leaves through the bottom.
  const rightEdge =
    !ghost && (slot === AXIS[orientation].edgeSlot || peekOut || edgeRight);
  // A card leaving through the left end is not the right edge this run, even
  // when its slot after the wrap is the right-most one (a short ring).
  const edgeBlur = peek || edgeLeft ? "left" : rightEdge ? "right" : null;
  // A card that steps the carousel is a button to assistive tech, one that opens
  // its study is a link. `clickAction` decides both this and what a click does
  // (onActivate), in every layout, so the two cannot disagree (pf-3x9.155). It
  // stays the one link element the main card is (a role, not a swap): the card
  // keeps its DOM node, so the face mounted in it, focus and the running step
  // are not disturbed when it becomes the main card. Space: onPressKey.
  const stepper = !ghost && clickAction(slot, item.kind).type === "step";
  const label = stepper ? `Show ${item.title}` : item.title;

  // The blurred face an edge-blur layer masks (the filter is on this copy, the
  // mask on its wrapper: Chromium paints neither if one element has both). The
  // cards are empty, so the card's own surface is all there is to melt.
  const blurCopy = (
    <span className="car-peek-blur-copy">
      <span className="car-content">
        <span
          data-peek-surface=""
          className="bg-surface-container-low absolute inset-0"
        />
      </span>
    </span>
  );

  const body = (
    <>
      <RingLayers fill="bg-surface-container-low" />
      <div className="car-clip rounded-lg">
        <div className="car-content">
          {item.kind === "work" ? (
            <FaceFallback
              title={item.title}
              poster={item.poster}
              focal={item.focal}
              main={first}
              near={ghost || posterNear(slot, total, slots)}
            />
          ) : null}
        </div>
        {edgeBlur ? (
          <span
            aria-hidden="true"
            data-peek-blur=""
            data-edge={edgeBlur}
            className="car-peek-blur"
          >
            {blurCopy}
          </span>
        ) : null}
      </div>
    </>
  );

  let host;

  if (ghost) {
    host = <div className={hostClass}>{body}</div>;
  } else if (item.kind === "work") {
    host = (
      <Link
        href={`/work/${item.slug}`}
        {...DRAWER_NAV}
        prefetch={first ? true : undefined}
        aria-label={label}
        role={stepper ? "button" : undefined}
        data-work-card={first ? item.slug : undefined}
        data-work-slug={item.slug}
        className={hostClass}
        onClick={(event) => onActivate(event, index)}
      >
        {body}
      </Link>
    );
  } else {
    host = (
      <button
        type="button"
        aria-label={label}
        aria-disabled={first || undefined}
        className={hostClass}
        onClick={(event) => onActivate(event, index)}
      >
        {body}
      </button>
    );
  }

  return (
    <div
      ref={(element) => register(key, element)}
      role="group"
      aria-roledescription="slide"
      aria-label={`${slot + 1} of ${total}: ${item.title}`}
      aria-hidden={ghost || undefined}
      inert={(ghost || offscreen) && !peek}
      data-slot={slot}
      data-item={item.kind === "work" ? item.slug : undefined}
      data-ghost={ghost ? "" : undefined}
      data-offscreen={offscreen ? "" : undefined}
      data-side={peek ? "left" : undefined}
      data-peek-out={peekOut ? "" : undefined}
      data-edge-left={edgeLeft ? "" : undefined}
      data-edge-right={edgeRight ? "" : undefined}
      className={peek ? "car-slide car-peek car-peek-edge" : "car-slide"}
    >
      {/* The masked box for the peek's edge fade: at rest it is the card's box,
          and while peeking it grows by the shadow's reach so the mask can paint
          the shadow as well (see home-carousel.css). */}
      <div className="car-frame">
        {/* The entrance rides inside the slide, never on it: the slide and the
            row keep their boxes still, so the row snap, the guide and the
            hover band measure a row that is not moving. */}
        {entrance ? (
          <EntranceCell
            variant={entrance.variant}
            item={entrance.item}
            row={2}
            className="car-entrance"
          >
            {host}
          </EntranceCell>
        ) : (
          host
        )}
      </div>
    </div>
  );
}

/**
 * The home page's middle row from md up: a stepped, endless carousel of
 * `items`, four slots wide. Nothing moves on its own; a step is a click on a
 * card or an arrow key.
 *
 * A card is laid out at the wide slot's width and only cropped to its slot, so
 * its content never reflows while a step runs (see carousel-dom.ts). Item
 * motion is planned in carousel-math.ts; this component wires it to the DOM.
 *
 * `entrance` is the homepage's page-load entrance: the four items visible at
 * first paint rise as items 3-6 (the featured card and the three slivers on
 * main's stacked row). It is tied to the item, not the slot, so a step never
 * re-parents a card, and the animation only ever plays once, on mount.
 */
export function HomeCarousel({
  items,
  entrance,
  orientation = "horizontal",
}: {
  items: CarouselItem[];
  entrance?: EntranceVariant;
  /**
   * horizontal: the four-slot row from md up. vertical: the three-slot phone
   * stack (main at the bottom). Both are the one engine; the page mounts one of
   * each and css shows the one that fits, so only that one is laid out,
   * measured and animated (a hidden row measures nothing and holds still).
   */
  orientation?: Orientation;
}) {
  const axis = AXIS[orientation];
  const slotsN: number = axis.slots;
  const vertical = orientation === "vertical";
  const n = items.length;
  const reduce = useReducedMotion() ?? false;
  const search = useLocationSearch();
  const hoverCapable = useHoverCapable();
  const tune =
    process.env.NODE_ENV !== "production" &&
    new URLSearchParams(search).get("tune") === "1";

  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  // `offset` is the target: labels, slots and the announcement follow it at
  // once. `domOffset` is the order the DOM is in, which only changes between
  // steps so a moving card is never re-parented mid-tween.
  const [offset, setOffset] = useState(0);
  const [domOffset, setDomOffset] = useState(0);
  const [ghosts, setGhosts] = useState<number[]>([]);
  /**
   * The item that was the peek's right edge when the running step started: it
   * keeps the edge treatment while it leaves. It has to be state rather than a
   * function of `domOffset`, because a click during a glide re-aims the run at
   * another arrangement before the DOM order has caught up.
   */
  const [peekOut, setPeekOut] = useState<number | null>(null);
  /**
   * The cards the running step pushes out through the left end (the feature,
   * and the cards after it on a step of two or three): each carries the peek's
   * left edge (fade + blur copy) while it leaves.
   */
  const [edgeLeft, setEdgeLeft] = useState<readonly number[]>(NO_ITEMS);
  const [edgeRight, setEdgeRight] = useState<readonly number[]>(NO_ITEMS);
  const [announcement, setAnnouncement] = useState("");
  const [settled, setSettled] = useState(0);
  // A resize that arrived while a run was playing, held until it lands.
  const resizePending = useRef(false);
  // The row's width at the last measure: a stack that only changed LENGTH is a
  // phone toolbar sliding, not a new layout.
  const measuredWidth = useRef(0);
  /** Measured slot widths, so the edge-blur layers can size their ramps. */
  const [slotWidths, setSlotWidths] = useState<number[] | null>(null);

  const rowRef = useRef<HTMLDivElement>(null);
  const guideRef = useRef<HTMLDivElement>(null);
  const elements = useRef(new Map<string, HTMLElement>());
  const geometry = useRef<Geometry>(EMPTY_GEOMETRY);
  const offsetRef = useRef(0);
  const tween = useRef<Tween | null>(null);
  const focusFirst = useRef(false);
  /** The Space being held down pressed a card (see onPressKey). */
  const spacePressed = useRef(false);
  const deferredFocus = useRef(false);
  const sectionRef = useRef<HTMLElement>(null);
  /** True while the row is not laid out (the other orientation is showing). */
  const hidden = useRef(false);
  const swipe = useRef<{ cancel: () => void; dispose: () => void } | null>(
    null,
  );
  const stepRef = useRef<(by: -1 | 1) => void>(() => {});
  const dragRun = useRef<DragRun | null>(null);
  // A press landed while a step or a spring-back was in flight (pf-h2p.32.1).
  const caughtMoving = useRef(false);
  const dragApi = useRef({
    begin: (() => null) as (k: -1 | 1) => number | null,
    scrub: (() => {}) as (p: number) => void,
    end: (() => {}) as (
      outcome: "commit" | "cancel",
      p: number,
      along: number,
    ) => void,
  });
  /** A step that could not be planned from the drawn poses: it waits for the run in flight to glide home, then plays from rest. */
  const pendingStep = useRef<{ k: number; viaKeyboard: boolean } | null>(null);
  const latest = useRef({ settings, reduce });
  const peek = useRef<PeekState>(idlePeek());
  const pointer = useRef<{ x: number; y: number } | null>(null);
  // The row's box for the hover zone. It is read lazily, once, after anything
  // that can move it (a scroll, a resize, a step ending, a peek changing state),
  // never once per pointer move.
  // Set while motion is held for the reader (see freezeMotion). If the reader
  // never reports back (a hard back navigation unmounts it), this is how the
  // carousel finds out and lets go.
  const held = useRef<{ at: number } | null>(null);
  const zone = useRef<{ rect: DOMRect | null; dirty: boolean }>({
    rect: null,
    dirty: true,
  });
  const hoverApi = useRef({
    evaluate: () => {},
    close: () => {},
    release: () => {},
    opened: () => {},
    letGo: () => {},
    click: (() => {}) as (event: globalThis.MouseEvent) => void,
  });

  useEffect(() => {
    latest.current = { settings, reduce };
    hoverApi.current = {
      evaluate: evaluateHover,
      close: closePeeks,
      release: releaseMotion,
      opened: releaseOpened,
      letGo: releaseGently,
      click: onRowClick,
    };
    stepRef.current = (by) => step(by, false);
    dragApi.current = { begin: dragBegin, scrub: dragScrub, end: dragEnd };
  });

  function register(key: string, element: HTMLElement | null) {
    if (element) elements.current.set(key, element);
    else elements.current.delete(key);
  }

  function applyRest(at: number) {
    // At rest the row's faces are their `data-main` again (see scrubsFaces).
    if (!vertical) delete rowRef.current?.dataset.scrub;
    const g = geometry.current;

    items.forEach((_, index) => {
      const element = elements.current.get(`m${index}`);
      if (!element) return;

      const slot = slotOf(index, at, n);
      restStyle(element, slotPose(g, slot), slot < slotsN, axis.size);
    });
  }

  // Tells the page a step started or ended, and marks the row for the length of
  // it: the hover ring drops at once instead of retracting over the card's edge
  // (`data-ring-quench`, home-carousel.css).
  function announce(kind: "start" | "end", runMs = 0) {
    const row = rowRef.current;
    if (row) {
      if (kind === "start") row.dataset.ringQuench = "";
      else delete row.dataset.ringQuench;
    }
    announceStep(kind, runMs);
  }

  function cancelTween() {
    zone.current.dirty = true;
    held.current = null;
    const current = tween.current;
    if (tween.current) announce("end");
    tween.current = null;
    delete rowRef.current?.dataset.stepping;
    delete rowRef.current?.dataset.dragging;
    dragRun.current = null;
    delete rowRef.current?.dataset.mask;
    rowRef.current?.style.removeProperty("--car-fade");
    rowRef.current?.style.removeProperty("--car-rm");
    // A copy that slid out with the step is finished with.
    const copy = elements.current.get("peekL");
    if (copy && !peek.current.els) copy.style.visibility = "hidden";
    current?.animations.forEach((animation) => animation.cancel());
  }

  function peekEls(): PeekEls | null {
    const row = rowRef.current;
    const prev = elements.current.get("peekL");
    if (!row || !prev) return null;

    const g = geometry.current;
    const cards: PeekCard[] = [];

    for (const [slot, item] of movedItems(n, offsetRef.current).entries()) {
      const el = elements.current.get(`m${item}`);
      if (!el) return null;

      cards.push({ item, el, restX: g.slots[slot].x });
    }

    // The edge-blur layers live inside the edge cards, so the row's hold mask
    // fades them with the cards themselves. The card that is leaving the right
    // edge keeps its layer for the step and is faded out by the step itself.
    const blurs = [
      ...row.querySelectorAll<HTMLElement>("[data-peek-blur]"),
    ].filter((layer) => !layer.closest("[data-peek-out]"));

    return { row, prev, cards, blurs };
  }

  function setPeek(open: boolean) {
    const state = peek.current;
    const row = rowRef.current;
    const g = geometry.current;
    if (!row || g.rowWidth === 0 || state.open === open) return;
    zone.current.dirty = true;

    const els = open ? peekEls() : state.els;
    if (!els) return;

    const { settings: s, reduce: reduced } = latest.current;
    const layout = peekLayout(g);

    state.open = open;
    state.els = els;
    state.layout = layout;
    row.dataset.peeking = "";
    state.anims = tweenPeek(
      els,
      layout,
      open,
      {
        reveal: s.revealMs,
        retract: s.retractMs,
        reduce: reduced,
        fade: s.hoverFade,
      },
      state.anims,
      () => {
        if (state.open) return;
        state.anims = [];
        state.els = null;
        state.layout = null;
        delete row.dataset.peeking;
      },
    );
  }

  function clearIntent(state: PeekState) {
    if (state.intent !== null) window.clearTimeout(state.intent);
    state.intent = null;
  }

  /** Puts the hover peek away at once (a step, a resize, a click). */
  function closePeeks() {
    const state = peek.current;
    zone.current.dirty = true;
    held.current = null;

    if (state.timer !== null) window.clearTimeout(state.timer);
    clearIntent(state);
    if (state.els) closeSnap(state.els, state.anims);
    state.timer = null;
    state.open = false;
    state.frozen = false;
    state.anims = [];
    state.els = null;
    state.layout = null;

    const row = rowRef.current;
    if (row) {
      row.style.removeProperty("--car-fade");
      row.style.removeProperty("--car-rm");
      delete row.dataset.peeking;
      delete row.dataset.mask;
    }
    setPeekOut(null);
    setEdgeLeft(NO_ITEMS);
    setEdgeRight(NO_ITEMS);
  }

  /** Whether the pointer, where it is now, asks for the peek. */
  function hoverWant(): boolean {
    const row = rowRef.current;
    const at = pointer.current;
    if (!row || !at || n < slotsN) return false;
    if (geometry.current.rowWidth === 0) return false;

    const { settings: s } = latest.current;
    const state = peek.current;
    const cached = zone.current;
    if (cached.dirty || !cached.rect) {
      cached.rect = row.getBoundingClientRect();
      cached.dirty = false;
    }

    // Wider only while open (and not while retracting), so the pointer can
    // reach the previous card; a retract is not undone by a pointer that is
    // outside the rest zone. The band never reaches far into the page gutter.
    return inZone(
      at.x,
      at.y,
      cached.rect,
      state.open ? (state.layout?.shift ?? s.hoverZone) : s.hoverZone,
      s.hoverOutside,
    );
  }

  /**
   * Drives only the copy, the edge fade and the blur on a run the step owns:
   * the same reveal or retract as `setPeek`, but on the step's duration and
   * curve, and never touching the cards.
   */
  function drivePeek(open: boolean, duration: number, easing: string) {
    const state = peek.current;
    const row = rowRef.current;
    const g = geometry.current;
    if (!row || g.rowWidth === 0) return;

    const els = open ? (state.els ?? peekEls()) : state.els;
    if (!els) return;

    const layout = peekLayout(g);
    const { settings: s } = latest.current;

    state.open = open;
    state.els = els;
    state.layout = layout;
    state.timer = null;
    clearIntent(state);
    zone.current.dirty = true;
    row.dataset.peeking = "";
    state.anims = tweenPeek(
      els,
      layout,
      open,
      {
        reveal: s.revealMs,
        retract: s.retractMs,
        reduce: false,
        fade: s.hoverFade,
        run: { duration, easing },
        cards: false,
      },
      state.anims,
      () => {
        if (state.open) return;
        state.anims = [];
        state.els = null;
        state.layout = null;
        delete row.dataset.peeking;
      },
    );
  }

  /**
   * Lands a step in the peek arrangement it was aimed at, with no animation of
   * its own: the run's last frame already shows exactly this.
   */
  function landPeeked() {
    const state = peek.current;
    const row = rowRef.current;
    const g = geometry.current;
    if (!row || g.rowWidth === 0) return;

    const els = state.els ?? peekEls();
    if (!els) return;

    const layout = peekLayout(g);
    const { settings: s } = latest.current;

    state.open = true;
    state.els = els;
    state.layout = layout;
    state.timer = null;
    clearIntent(state);
    zone.current.dirty = true;
    row.dataset.peeking = "";
    openSnap(els, layout, s.hoverFade);
  }

  /**
   * Re-aims the step that is running at the rest arrangement or at the peek
   * arrangement, from the poses it is drawn at this instant. A pointer that
   * changes its mind mid-glide turns the one run round on the retarget curve
   * instead of waiting to replay a peek after it lands.
   */
  function glideTo(peekAfter: boolean) {
    const running = tween.current;
    if (!running || running.settling || geometry.current.rowWidth === 0) return;
    if (typeof rowRef.current?.animate !== "function") return;

    // The pointer reaching for a card that has landed moves the peek, and the
    // card with it: that is not a step still under way (onPressCapture).
    const landed = running.landed || mainAway(running) <= SWIPE.CATCH_PX;
    glideToRest(peekAfter, motionOf(running));
    if (tween.current && tween.current !== running)
      tween.current.landed = landed;
  }

  /**
   * Every card of a run as it is drawn this instant, off the run's own clock
   * (`elapsedOf`), the same reading a step retargets from. Not off the computed
   * `--car-x`: inside the home's fit zoom Firefox gives that length zoomed, so
   * writing it back moved every card.
   */
  function drawnEntities(running: Tween): Entity[] {
    const { entities, elapsed, duration, ease } = motionOf(running);
    return sampleEntities(entities, elapsed, duration, ease).map((entity) => {
      const element = elements.current.get(entityKey(entity));
      return {
        ...entity,
        edgeBlurFrom: undefined,
        // A card still losing the peek's left fade carries on from there.
        peekFrom:
          entity.peekFrom && element
            ? { fade: read(element, "--car-lf") }
            : undefined,
      };
    });
  }

  /**
   * The one way a run is cut short (pf-3x9.144): the cards go from where they
   * are drawn to the rest (or peek) arrangement of the current offset, on the
   * plan every such run shares (`restPlan`: nobody changes places, a card on its
   * way out keeps going, a seam copy lands where it is), at the speed of
   * `moving` (null: they are held still). The faces, the stack's blur and the
   * edge treatments ride the same run, as they do on a step.
   */
  function glideToRest(peekAfter: boolean, moving: Motion | null) {
    const running = tween.current;
    const row = rowRef.current;
    if (!running || !row) return;

    const at = offsetRef.current;
    const g = geometry.current;
    const shift = peekAfter ? peekLayout(g).shift : 0;
    const planned = restPlan(g, n, at, drawnEntities(running), shift);
    const spec = playable(
      retargetSpec(leadRate(moving, planned, SETTLE_MS, g.rowWidth)),
    );
    const timing = { duration: SETTLE_MS, easing: spec.css };

    // What is drawn now, read before the run is cancelled.
    const fadeNow = read(row, "--car-fade");
    const maskNow = read(row, "--car-rm");
    const facesNow = scrubsFaces() ? drawnFaces() : null;
    const blurFrom = vertical ? blurNow() : 0;
    // The peek's right edge is the run's own only when it was landing peeking.
    const rightEl = elements.current.get(`m${slotOrder(n, at)[slotsN - 2]}`);
    const rightNow = rightEl && running.peek ? read(rightEl, "--car-rf") : 0;
    const keepPeek = peekAfter || peek.current.open;
    // The peek's own cards carry its right edge.
    const edges = edgesOf(planned, g.rowWidth, keepPeek);

    cancelTween();
    flushSync(() => {
      setGhosts(planned.filter((e) => e.ghost).map((e) => e.item));
      setEdgeLeft(edges.left.map((e) => e.item));
      setEdgeRight(edges.right.map((e) => e.item));
    });

    const animations = [
      ...playCards(restStill(planned, isStill), timing, 0),
      ...playEdges(edges, timing),
    ];

    if (facesNow) {
      animations.push(
        ...playFaces(planned, timing, (key) => facesNow.get(key) ?? 0),
      );
      if (blurFrom > 0) animations.push(...playBlur(blurFrom, timing, false));
    }

    if (keepPeek) {
      // It lands peeking, or the peek is still on while the row glides to rest:
      // keep the peek's own edge treatment and let the copy finish its move on
      // this glide instead of a step mask that would have to be swapped for it.
      row.dataset.peeking = "";
      row.dataset.mask = "";
      row.style.setProperty("--car-fade", String(fadeNow));
      if (peekAfter && !running.peek) {
        // Turning onto the peek keeps the row's own edge mask for the glide and
        // fades it out as the cards' masks take over, so the ends never switch
        // treatment in one frame.
        row.dataset.stepping = "";
        row.style.setProperty("--car-rm", String(maskNow));
        animations.push(
          row.animate(
            { "--car-rm": [maskNow, 0] },
            { ...timing, fill: "both" },
          ),
        );
      }
      // The right edge follows too: in from nothing, on from where it is drawn,
      // or out as the peek goes.
      if (rightEl) {
        animations.push(
          rightEl.animate(
            { "--car-rf": [rightNow, peekAfter ? 1 : 0] },
            { ...timing, fill: "both" },
          ),
        );
      }
      if (peekAfter || peek.current.els)
        drivePeek(peekAfter, timing.duration, timing.easing);
    } else {
      row.dataset.stepping = "";
      animations.push(playMask(row, planned, timing, maskNow, fadeNow));
    }

    const clock = row.animate(
      { opacity: [1, 1] },
      { duration: timing.duration },
    );
    const started: Tween = {
      entities: planned,
      t0: performance.now(),
      duration: timing.duration,
      ease: spec.fn,
      animations: [...animations, clock],
      settling: true,
      peek: peekAfter,
    };

    tween.current = started;
    announce("start", started.duration);
    clock.onfinish = () => {
      if (tween.current === started) settle(true);
    };
  }

  /**
   * Opens or retracts the peek from where the pointer is. Nothing runs while a
   * step does; the end of the step calls this again.
   */
  function evaluateHover() {
    const row = rowRef.current;
    if (!row || geometry.current.rowWidth === 0) return;

    const { settings: s } = latest.current;
    const state = peek.current;

    // Held for a reader that is not there: let go (a navigation that is merely
    // slow gets a grace period first).
    if (held.current && Date.now() - held.current.at > HELD_GRACE_MS) {
      if (!overlayPresent()) {
        releaseGently();
        return;
      }
    }
    if (state.frozen) return;

    // A step is in flight: it decides where the row lands, so a pointer that
    // changes its mind mid-glide re-aims that one run instead of starting a
    // peek of its own (see glideTo).
    if (tween.current) {
      const want = hoverWant();
      if (!tween.current.settling && want !== !!tween.current.peek)
        glideTo(want);
      return;
    }

    const want = hoverWant();

    if (want) {
      if (state.timer !== null) window.clearTimeout(state.timer);
      state.timer = null;
      if (state.open) {
        setPeek(true);
      } else if (state.intent === null) {
        // Hover intent: a pointer just passing through never opens the peek; it
        // has to rest in the zone for HOVER_INTENT_MS, and still be there.
        state.intent = window.setTimeout(() => {
          state.intent = null;
          if (hoverWant() && !tween.current && !state.frozen) setPeek(true);
        }, HOVER_INTENT_MS);
      }
    } else if (!state.open) {
      clearIntent(state);
    } else if (state.open && state.timer === null) {
      state.timer = window.setTimeout(() => {
        state.timer = null;
        setPeek(false);
      }, s.leaveMs);
    }
  }

  /** A click on the previous card steps back one from the shifted pose. */
  function onRowClick(event: globalThis.MouseEvent) {
    const row = rowRef.current;
    const target = event.target;
    if (!row || !peek.current.open) return;
    if (!(target instanceof Element) || !target.closest(".car-peek-edge"))
      return;

    // A click while a step is still gliding is another step, not a dropped one:
    // `step` retargets the running plan from the cards' drawn poses, the same
    // path an arrow pressed mid-run takes.
    event.preventDefault();
    step(-1, false);
  }

  /**
   * Writes the cards of a plan that are `still` at rest where they are (their
   * inline pose is the start of the run just cancelled) and returns the others,
   * the ones worth an animation: an animation costs a card a style pass every
   * frame whether it moves or not, and most of the ring is parked (pf-3x9.159).
   */
  function restStill(
    planned: Entity[],
    still: (entity: Entity) => boolean,
  ): Entity[] {
    const { rowWidth } = geometry.current;
    return planned.filter((entity) => {
      if (!still(entity)) return true;
      const element = elements.current.get(entityKey(entity));
      if (element)
        restStyle(element, entity.to, entity.to.x < rowWidth, axis.size);
      return false;
    });
  }

  /** Plays every card of a plan on one timing (see playEntity). */
  function playCards(
    planned: Entity[],
    timing: Timing,
    edgeBlur: number,
  ): Animation[] {
    return planned.flatMap((entity) => {
      const element = elements.current.get(entityKey(entity));
      if (!element) return [];

      return playEntity(element, entity, {
        ...timing,
        blur: { edgeBlur, rowWidth: geometry.current.rowWidth },
        size: axis.size,
      });
    });
  }

  /** The cards a plan takes past the row's ends, which carry its edges. */
  function edgesOf(
    planned: Entity[],
    rowWidth: number,
    peeking: boolean,
  ): { left: Entity[]; right: Entity[] } {
    return {
      // Every card the run pushes out through the left end takes the peek's
      // left edge for the run (a step of two or three pushes out more than one).
      // (The stack's bottom end has no such card: its step mask, which fades the
      // cards leaving through the bottom, is all it takes there.)
      left: vertical ? [] : planned.filter((e) => e.edgeLeft && !e.ghost),
      // Every card whose drawn far end (right; the stack's top) crosses the
      // column's far edge takes the peek's right edge for the run (the same fade
      // and blur copy the peek gives its right-most card), unless this run lands
      // in the peek, whose own cards carry it.
      right: planned.filter(
        (e) =>
          !e.ghost &&
          !e.edgeLeft &&
          !peeking &&
          // A card that stays wholly past the edge is cut by the row's clip.
          Math.min(e.from.x, e.to.x) < rowWidth &&
          crossesRight(e, rowWidth),
      ),
    };
  }

  /** Plays the edge treatment of the cards a run takes past the row's ends. */
  function playEdges(
    edges: { left: Entity[]; right: Entity[] },
    timing: Timing,
  ): Animation[] {
    // A card the run pushes out through the left end carries the peek's left
    // edge for the run: its own fade (the frame mask, on `--car-le`) and the
    // progressive blur copy, anchored to the column's edge. Their strength is
    // how far the card has crossed that edge (edgeLeftKeys), on the run's own
    // easing, so it is nothing while the card still rests on the edge and the
    // full Peek fade width once it is that far past: the edge never shows a
    // hard cut on the first frames, nor pops at the click.
    const g = geometry.current;
    const s = latest.current.settings;
    const animations: Animation[] = [];
    const fadeWidth = Math.max(
      8,
      Math.round((Math.round(g.slots[slotsN - 1].w) * s.peekFade) / 100),
    );
    for (const entity of edges.left) {
      const el = elements.current.get(`m${entity.item}`);
      if (!el) continue;
      const keys = edgeLeftKeys(entity.from.x, entity.to.x, fadeWidth);
      animations.push(
        el.animate(
          keys.map((k) => ({ offset: k.offset, "--car-le": k.value })),
          { ...timing, fill: "both" },
        ),
      );
      const layer = el.querySelector<HTMLElement>("[data-peek-blur]");
      if (layer) {
        animations.push(
          layer.animate(
            keys.map((k) => ({ offset: k.offset, opacity: k.value })),
            { ...timing, fill: "both" },
          ),
        );
      }
    }

    // The right edge: the peek's own fade (`--car-fade` times `--car-rf`) and
    // blur copy on every card crossing it, their strength how far the card's
    // drawn right end is past the column's edge (edgeRightKeys), on the run's
    // easing. The mask stays on the card for the whole run and its strength
    // reaches 0 as the card lands, so nothing is switched at the settle.
    const rightFade = Math.max(
      8,
      Math.round((Math.round(g.slots[axis.edgeSlot].w) * s.peekFade) / 100),
    );
    for (const entity of edges.right) {
      const el = elements.current.get(`m${entity.item}`);
      if (!el) continue;
      // The box the card is laid out in for the run (its wider end), which the
      // column anchor measures the drawn end from.
      el.style.setProperty(
        "--car-box",
        `${Math.max(entity.from.w, entity.to.w)}px`,
      );
      const keys = edgeRightKeys(
        entity.from.x + entity.from.w,
        entity.to.x + entity.to.w,
        g.rowWidth,
        rightFade,
      );
      animations.push(
        el.animate(
          keys.map((k) => ({ offset: k.offset, "--car-re": k.value })),
          { ...timing, fill: "both" },
        ),
      );
      const layer = el.querySelector<HTMLElement>("[data-peek-blur]");
      if (layer) {
        animations.push(
          layer.animate(
            keys.map((k) => ({ offset: k.offset, opacity: k.value })),
            { ...timing, fill: "both" },
          ),
        );
      }
    }

    return animations;
  }

  /**
   * The step mask's strength over a run: how far past the column's left edge the
   * furthest card is (leftMaskKeys), on while a card is cut by the edge and off
   * the moment the arriving card is home. It carries on from the strength drawn
   * now, the peek's included, so it never pops.
   */
  function playMask(
    row: HTMLElement,
    planned: Entity[],
    timing: Timing,
    maskNow: number,
    fadeNow: number,
  ): Animation {
    return row.animate(
      leftMaskKeys(planned, latest.current.settings.edgeWidth).map(
        (k, index) => ({
          offset: k.offset,
          "--car-rm":
            index === 0 ? Math.max(maskNow, fadeNow, k.value) : k.value,
        }),
      ),
      { ...timing, fill: "both" },
    );
  }

  /**
   * The stack's faces: every property of a card's face that differs between the
   * card being the main one and not (the media inset, the caption strip, the
   * corner radius and the title's opacity) is derived in css from the one number
   * `--fc-m` (feature-cards.css). It rides the run like the card's pose: same
   * duration, same easing, so the finger scrubs it and a cancel returns it. The
   * card that lands in the main slot, real or seam copy, ends as the main one.
   */
  function playFaces(
    planned: Entity[],
    timing: Timing,
    from: (key: string, entity: Entity) => number,
  ): Animation[] {
    const main = slotPose(geometry.current, 0);
    const lead = slotOrder(n, offsetRef.current)[0];
    // Of an item drawn twice, the copy that ends in the main slot.
    const landing = planned.filter(
      (e) => e.item === lead && e.to.x === main.x && e.to.w === main.w,
    );
    const lands = landing.find((e) => e.ghost) ?? landing[0];
    return planned.flatMap((entity) => {
      const key = entityKey(entity);
      const face = mainOf(key);
      if (!face) return [];
      const to = entity === lands ? 1 : 0;
      return playFace(face, from(key, entity), to, timing) ?? [];
    });
  }

  /**
   * Ends the running step.
   *
   * A run that reached its end (the clock's own finish) lands at once: the
   * cards are already there. A run that is cut short (a hard back, a reader
   * that never reported) glides to rest on the retarget curve instead of
   * jumping (`glideToRest`), and further soft releases while it glides are
   * ignored. `moving` hands over the speed the cards are drawn at; without it
   * they are held still and start from a standstill. Reduced motion lands at
   * once, since it never moves anything.
   */
  /**
   * Where a card's main-ness (0 small, 1 main) lives, by entity key (a row that
   * scrubsFaces). A real card's is its face's `--fc-m`. A seam copy (ghost) is the card
   * that ENTERS on a backward step, and its face is mounted by the feature
   * cards after the step has started, so there is no face to animate when the
   * run is built (pf-ay5.28): its main-ness lives on its slide, `--fc-sm`, which
   * exists from the first commit and which its face follows (feature-cards.css).
   * One lookup, so every run treats every card the same way.
   */
  function mainOf(key: string): { el: HTMLElement; prop: string } | null {
    const slide = elements.current.get(key);
    if (!slide) return null;
    if (key.startsWith("g")) return { el: slide, prop: "--fc-sm" };
    const face = slide.querySelector<HTMLElement>(".fc-face");
    return face ? { el: face, prop: "--fc-m" } : null;
  }

  /**
   * Whether the faces are on the run (`data-scrub`, feature-cards.css): always
   * on the stack; on the row only from a finger's slide until it is back at
   * rest, so a tap, a click and a key keep the row's own face transitions.
   */
  function scrubsFaces(): boolean {
    return vertical || rowRef.current?.dataset.scrub !== undefined;
  }

  /** Every real card's drawn `--fc-m` (0 small, 1 main) right now. */
  function drawnFaces(): Map<string, number> {
    const drawn = new Map<string, number>();
    for (const key of elements.current.keys()) {
      const main = mainOf(key);
      if (main) drawn.set(key, read(main.el, main.prop));
    }
    return drawn;
  }

  /**
   * One face's main-ness from `from` to `to` on a run's own timing (see the
   * phone-stack block in feature-cards.css): every run that moves the cards,
   * a step or the glide home, moves the faces with them.
   */
  function playFace(
    host: { el: HTMLElement; prop: string },
    from: number,
    to: number,
    timing: { duration: number; easing: string },
  ): Animation | null {
    if (from === to) return null;
    return host.el.animate(
      { [host.prop]: [String(from), String(to)] },
      { ...timing, fill: "both" },
    );
  }

  /**
   * The phone stack's bottom-edge blur (pf-ay5.31). Its strength is the six
   * bands' own opacity over a blur radius held at its peak: a radius animated
   * per frame is costly on Android, and opacity on an ANCESTOR of a
   * backdrop-filter would switch the blur off. It rides the run like the faces
   * do: same duration and easing, in the run's `animations`, so the finger
   * scrubs it, a cancel returns it and a grab carries on from what is drawn. A
   * distance-from-rest shape, not on/off: 0 at rest, 1 half way through the
   * run's progress, 0 again exactly where the cards land.
   */
  function blurBands(): HTMLElement[] {
    return Array.from(
      sectionRef.current?.querySelectorAll<HTMLElement>(
        ".car-stack-blur .wd-blur-band",
      ) ?? [],
    );
  }

  /** The blur's drawn strength right now (0 at rest). */
  function blurNow(): number {
    const band = blurBands()[0];
    return band ? Number.parseFloat(getComputedStyle(band).opacity) || 0 : 0;
  }

  function playBlur(
    from: number,
    timing: { duration: number; easing: string },
    through: boolean,
  ): Animation[] {
    const frames = through
      ? [
          { opacity: String(from), offset: 0 },
          { opacity: "1", offset: 0.5 },
          { opacity: "0", offset: 1 },
        ]
      : [{ opacity: String(from) }, { opacity: "0" }];
    return blurBands().map((band) =>
      band.animate(frames, { ...timing, fill: "both" }),
    );
  }

  function settle(
    instant = false,
    peekTo?: boolean,
    moving: Motion | null = null,
  ) {
    const running = tween.current;
    if (!running) return;
    if (running.settling && !instant && !moving) return;

    const row = rowRef.current;
    const at = offsetRef.current;
    const g = geometry.current;
    const { reduce: reduced } = latest.current;
    // A run aimed at the peek arrangement lands there, so the peek is already
    // showing when the step ends and nothing replays it.
    const peekAfter = peekTo ?? !!running.peek;

    const land = () => {
      // The seam copies go in the next commit, but their animations are already
      // cancelled: until then each is drawn at the pose its run began from. After
      // an interrupt that is somewhere inside the row, and for one frame it sat
      // on top of the cards that had just landed (pf-3x9.54).
      for (const [key, element] of elements.current) {
        if (key.startsWith("g")) element.style.visibility = "hidden";
      }
      applyRest(at);
      if (peekAfter) landPeeked();
      else if (peek.current.open || peek.current.els) closePeeks();
      setGhosts([]);
      setPeekOut(null);
      setEdgeLeft(NO_ITEMS);
      setEdgeRight(NO_ITEMS);
      sharedOffset = at;
      setDomOffset(at);
      setSettled((count) => count + 1);

      const queued = pendingStep.current;
      pendingStep.current = null;
      if (queued) step(queued.k, queued.viaKeyboard);
    };

    if (
      instant ||
      reduced ||
      !row ||
      typeof row.animate !== "function" ||
      g.rowWidth === 0
    ) {
      cancelTween();
      land();
      return;
    }

    glideToRest(peekAfter, moving);
  }

  function firstCard(at: number): HTMLElement | null {
    return (
      elements.current.get(`m${at}`)?.querySelector<HTMLElement>(".car-host") ??
      null
    );
  }

  const lastHeld = useRef(0);

  /**
   * A repeating arrow keydown: a continuous glide, not a stream of interrupts.
   * It is taken only when the run in flight is far enough along and the plan from
   * where the cards are drawn is clean; otherwise this repeat is skipped and the
   * next one (33 ms later) asks again. A held key never snaps cards to rest.
   */
  function holdStep(k: number) {
    if (n < 2) return;
    const now = performance.now();
    const { reduce: reduced } = latest.current;

    if (stepMode(reduced) === "crossfade") {
      if (now - lastHeld.current < HELD_FADE_GAP_MS) return;
      lastHeld.current = now;
      step(k, true);
      return;
    }

    const running = tween.current;
    if (running) {
      if (elapsedOf(running, now) / running.duration < HELD_PROGRESS) return;
      const drawn = sampleEntities(
        running.entities,
        elapsedOf(running, now),
        running.duration,
        running.ease,
      );
      const plan = retarget(geometry.current, n, offsetRef.current, k, drawn);
      if (!planIsClean(geometry.current, plan)) return;
    }

    lastHeld.current = now;
    step(k, true, true);
  }

  function step(k: number, viaKeyboard = false, held = false, drag = false) {
    if (n < 2) return;
    // A slide is only ever planned from a clean slate: not while a press waits
    // on a glide home, and never as a crossfade (the caller falls back to the
    // threshold step).
    if (
      drag &&
      (pendingStep.current || stepMode(latest.current.reduce) === "crossfade")
    )
      return;

    // A press while a queued step waits for the run to glide home joins it, so
    // no press is dropped: two forwards are one step of two.
    const queued = pendingStep.current;
    pendingStep.current = null;
    if (queued && tween.current?.settling) {
      const most = maxStep(slotsN);
      k = Math.max(-most, Math.min(most, queued.k + k));
      viaKeyboard = viaKeyboard || queued.viaKeyboard;
    }

    const prev = offsetRef.current;
    const next = advance(prev, k, n);
    if (next === prev) return;

    const { settings: s, reduce: reduced } = latest.current;
    const g = geometry.current;
    // A far step covers more ground, so it runs longer on the same curve.
    const duration = held ? HELD_MS : stepDuration(s.duration, k);

    focusFirst.current = viaKeyboard;
    offsetRef.current = next;
    sharedOffset = next;

    if (stepMode(reduced) === "crossfade") {
      cancelTween();
      closePeeks();
      flushSync(() => {
        setOffset(next);
        setDomOffset(next);
        setGhosts([]);
        if (!viaKeyboard) setAnnouncement(`Showing ${items[next].title}`);
      });
      applyRest(next);

      // Only the slots whose item changed fade, and only part of the way, so
      // what stays put stays put.
      const was = slotOrder(n, prev);
      const now = slotOrder(n, next);
      for (let slot = 0; slot < slotsN; slot++) {
        if (was[slot] === now[slot]) continue;

        const card = elements.current.get(`m${now[slot]}`);
        if (card && typeof card.animate === "function") {
          card.animate(
            { opacity: [CROSSFADE_FROM, 1] },
            { duration: CROSSFADE_MS, easing: "ease-out" },
          );
        }
      }
      if (viaKeyboard) firstCard(next)?.focus({ preventScroll: true });
      evaluateHover();
      return;
    }

    const running = tween.current;

    // The hover peek is hidden while a step runs. Cards leave it from the
    // pose they are drawn at now, and a step back brings the peeking item in
    // from the strip.
    const hover = peek.current;
    const drawn = hover.els ? cardPoses(hover.els) : null;
    // A card that stepped out of the peek on an earlier run is still losing its
    // left fade; a click mid-glide re-plans it, so its drawn strength is carried
    // on rather than restarted from the pin.
    const drawnFades = new Map<number, number>();
    if (hover.els) {
      for (const card of hover.els.cards) {
        if (!card.el.hasAttribute("data-peek-fade")) continue;
        drawnFades.set(card.item, read(card.el, "--car-lf"));
      }
    }
    const wasOpen = hover.open;
    const prevEl = hover.els?.prev ?? null;
    const prevDrawn =
      prevEl && hover.layout
        ? {
            x: read(prevEl, "--car-x"),
            w: hover.layout.prevW,
            outX: hover.layout.prev.fromX,
          }
        : null;
    const rowNow = rowRef.current;
    const fadeNow = rowNow ? read(rowNow, "--car-fade") : 0;
    const maskNow = rowNow ? read(rowNow, "--car-rm") : 0;
    // The card that holds the right edge now (this arrangement's slot 2) is the
    // one that has to hand it over; while a run is in flight its fade and blur
    // are part-way, so their drawn values carry on from there.
    const outItem = slotOrder(n, prev)[slotsN - 2];
    const outDrawn = (() => {
      const el = elements.current.get(`m${outItem}`);
      if (!el) return null;
      const layer = el.querySelector<HTMLElement>("[data-peek-blur]");
      const rf = Number.parseFloat(
        getComputedStyle(el).getPropertyValue("--car-rf"),
      );
      const blur = layer
        ? Number.parseFloat(getComputedStyle(layer).opacity)
        : Number.NaN;
      // A settled peek's right edge is at full strength (and a run in flight is
      // part-way, so its drawn value carries on from there).
      return {
        rf: Number.isFinite(rf) ? rf : 1,
        blur: Number.isFinite(blur) ? blur : 1,
      };
    })();
    // The pointer decides where this step lands. If it is in the hover area the
    // run goes straight to the new arrangement's peek poses, so the peek is
    // part of the glide instead of a second animation after it.
    const peekAfter = !drag && hoverWant();
    const now = performance.now();

    // An interrupt plans from the cards as they are drawn this instant, so
    // the new step continues the motion instead of snapping or queueing.
    const restNow = restEntities(g, n, prev);
    const current = running
      ? sampleEntities(
          running.entities,
          elapsedOf(running, now),
          running.duration,
          running.ease,
        )
      : restNow;
    const withPeek = (entities: Entity[]) =>
      drawn
        ? entities.map((e) => {
            const pose = drawn.get(e.item);
            if (pose === undefined || e.ghost) return e;

            const el = elements.current.get(entityKey(e));
            // A card already blurred by the previous run (leaving past an end)
            // keeps its blur and ramps from there.
            const filterNow = el ? getComputedStyle(el).filter : "none";

            return {
              ...e,
              from: pose,
              to: pose,
              edgeBlurFrom:
                filterNow && filterNow !== "none" ? filterNow : undefined,
            };
          })
        : entities;
    // A retarget that would draw two cards on top of each other (or sweep one
    // across the row) is not played: the run in flight is finished where it was
    // heading and the step starts from rest, so a burst of presses always keeps
    // every card in its own place (pf-3x9.54).
    const { planned: firstPlan, snapped } = planStep(
      g,
      n,
      prev,
      k,
      withPeek(current),
      running && !held ? withPeek(restNow) : null,
    );
    let planned = firstPlan;
    if (snapped && drag) {
      // A slide does not queue: it declines and the release steps by threshold.
      offsetRef.current = prev;
      sharedOffset = prev;
      return;
    }
    if (snapped) {
      // The drawn cards cannot be re-aimed without stacking: let the run in
      // flight glide home from where it is drawn, at the speed it is drawn at,
      // then play this step from rest. Cards never jump.
      offsetRef.current = prev;
      pendingStep.current = { k, viaKeyboard };
      const before = tween.current;
      settle(false, undefined, before ? motionOf(before) : null);
      if (tween.current !== before) return;
      pendingStep.current = null;
      offsetRef.current = next;
      applyRest(prev);
    }

    // The peeked item, when this step brings it in as a seam copy. If its own
    // card is still on screen (a step off the peek turned straight round), that
    // card simply comes back and there is nothing to hand over (pf-3x9.144).
    const peeked = wasOpen && k < 0 && prevDrawn ? peekOf(n, prev) : -1;
    const handoff = planned.some((e) => e.ghost && e.item === peeked)
      ? peeked
      : -1;
    if (handoff >= 0 && prevDrawn) {
      // Stepping back off the peek: the peeked card is already drawn at the
      // left, so it must not wrap round (the plan would send the card off the
      // right and animate a seam copy in from the left, leaving the real card
      // sitting in the right-hand slot). The card itself takes over the copy's
      // pose in this same frame - the copy hides as the card appears there -
      // and runs to the wide slot with every other card.
      const pose = { x: prevDrawn.x, w: prevDrawn.w };
      planned = planned.flatMap((e) => {
        if (e.item !== handoff) return [e];
        if (!e.ghost) return [];
        return [
          { ...e, ghost: false, from: pose, peekFrom: { fade: s.hoverFade } },
        ];
      });
    }

    // A card that was already leaving the peek keeps losing its left fade on
    // this run, from the strength it is drawn at (planned entities arrive with
    // the fade of the run they came from, which may be stale).
    planned = planned.map((e) => {
      if (e.ghost) return e;
      const fade = drawnFades.get(e.item);
      if (fade !== undefined) return { ...e, peekFrom: { fade } };
      // The card taking the copy's pose keeps the copy's own fade.
      if (e.item === handoff) return e;
      return e.peekFrom ? { ...e, peekFrom: undefined } : e;
    });

    if (peekAfter) {
      // Every card lands where the peek's own shift would have put it, so the
      // step's end frame is the peek state itself (the copy is part of the same
      // run, see drivePeek below).
      const shift = peekLayout(g).shift;
      planned = planned.map((e) =>
        slotOf(e.item, next, n) < slotsN
          ? { ...e, to: { x: e.to.x + shift, w: e.to.w } }
          : e,
      );
    }

    // An interrupt starts on cards that are already moving, so it plays the
    // retarget curve at the lead card's drawn speed: no velocity jump at the
    // click (a plan that snapped to rest has nothing moving). A step from rest
    // takes the configured ease, a held key a straight line.
    const spec = playable(
      held || drag
        ? bezierSpec(LINEAR_BEZIER)
        : running
          ? retargetSpec(
              snapped
                ? 0
                : leadRate(
                    motionOf(running, now),
                    planned,
                    duration,
                    g.rowWidth,
                  ),
            )
          : easeSpec(s.ease, s.custom),
    );
    const ease = spec.fn;
    const easing = spec.css;

    const edges = edgesOf(planned, g.rowWidth, peekAfter);

    // The stack's faces (pf-ay5.26): how far each card is drawn into the main
    // slot right now (`--fc-m`, 0 to 1), read before the run in flight is
    // cancelled so a retarget carries on from what is on screen.
    // A row starting a slide has nothing drawn to read: its faces are (all but)
    // where their transition was taking them, the arrangement being left.
    const faces = scrubsFaces() || drag;
    const leadWas = faces ? slotOrder(n, prev)[0] : -1;
    const faceFrom = scrubsFaces() ? drawnFaces() : new Map<string, number>();
    const blurFrom = vertical ? blurNow() : 0;

    closePeeks();

    cancelTween();
    // Before the slots change, so no face starts a transition of its own.
    if (faces && rowRef.current) rowRef.current.dataset.scrub = "";
    flushSync(() => {
      setEdgeRight(edges.right.map((e) => e.item));
      setOffset(next);
      setGhosts(planned.filter((e) => e.ghost).map((e) => e.item));
      // The right edge of the arrangement the run is leaving keeps the treatment
      // for the length of the run, fading out with it (see the peek block below).
      setPeekOut(peekAfter && wasOpen ? outItem : null);
      setEdgeLeft(edges.left.map((e) => e.item));
      // A slide announces when it commits (dragEnd), not while it is held.
      if (!viaKeyboard && !drag)
        setAnnouncement(`Showing ${items[next].title}`);
    });

    const row = rowRef.current;
    if (!row || typeof row.animate !== "function") {
      applyRest(next);
      setGhosts([]);
      setDomOffset(next);
      if (viaKeyboard) firstCard(next)?.focus({ preventScroll: true });
      return;
    }

    const animations: Animation[] = [];

    // One loop, one frame, no per-slot delay: every card's run below is created
    // in this task, so the whole row shares one start time and one curve. The
    // wide featured card still covers far more ground than the narrow slots in
    // the same 900ms, so it reads louder early; that is travel, not sequencing.
    // The whole-card filter is for a card past the near end that carries no edge
    // layer; the stack has none, and its far end is the edge layer's (edgesOf),
    // same as the row's right end. A card that is parked before and
    // after the run stays at rest there. (One that a seam copy stands in for is
    // the main card already, to a screen reader too: it is played, unseen.)
    const moving = restStill(
      planned,
      (e) => isStill(e) && slotOf(e.item, next, n) >= slotsN,
    );
    animations.push(
      ...playCards(moving, { duration, easing }, vertical ? 0 : s.edgeBlur),
    );

    if (faces) {
      animations.push(
        ...playFaces(
          planned,
          { duration, easing },
          (key, e) =>
            faceFrom.get(key) ?? (!e.ghost && e.item === leadWas ? 1 : 0),
        ),
      );
    }
    if (vertical)
      animations.push(...playBlur(blurFrom, { duration, easing }, true));

    if (peekAfter) {
      // The peek stays on through the step: its own edge masks stand in for the
      // step's row mask, so nothing has to be swapped when the run lands.
      row.dataset.peeking = "";
      row.dataset.mask = "";
      row.style.setProperty("--car-fade", String(fadeNow));
      drivePeek(true, duration, easing);

      // The right edge changes hands on this same run: the arriving card ramps
      // its fade and blur in from nothing, the leaving one ramps its own out
      // from where it is drawn (a click mid-glide hands over a fade that is
      // already part-way), with the blur copy that stood in for it.
      const inItem = slotOrder(n, next)[slotsN - 2];
      const inEl = elements.current.get(`m${inItem}`);
      if (inEl) {
        animations.push(
          inEl.animate(
            { "--car-rf": [0, 1] },
            { duration: duration, easing, fill: "both" },
          ),
        );
      }

      const outEl =
        wasOpen && outItem !== inItem
          ? elements.current.get(`m${outItem}`)
          : null;
      if (outEl) {
        animations.push(
          outEl.animate(
            { "--car-rf": [outDrawn?.rf ?? 1, 0] },
            { duration: duration, easing, fill: "both" },
          ),
        );
        const layer = outEl.querySelector<HTMLElement>("[data-peek-blur]");
        if (layer) {
          animations.push(
            layer.animate(
              { opacity: [outDrawn?.blur ?? 1, 0] },
              { duration: duration, easing, fill: "both" },
            ),
          );
        }
      }
    } else {
      row.dataset.stepping = "";

      // Same duration, start and curve as the cards.
      animations.push(
        playMask(row, planned, { duration, easing }, maskNow, fadeNow),
      );
    }

    animations.push(...playEdges(edges, { duration, easing }));

    // Stepping forward with the peek open: the previous card slides back out to
    // the left with the row instead of vanishing. (A step that lands peeking
    // gives the copy to drivePeek, which brings in the new previous card.)
    if (!peekAfter && wasOpen && k > 0 && prevEl && prevDrawn) {
      prevEl.style.visibility = "visible";
      prevEl.style.setProperty("--car-x", `${prevDrawn.x}px`);
      animations.push(
        prevEl.animate(
          { "--car-x": [`${prevDrawn.x}px`, `${prevDrawn.outX}px`] },
          { duration: duration, easing, fill: "both" },
        ),
      );
    }

    // One clock ends the step.
    const clock = row.animate({ opacity: [1, 1] }, { duration });
    const started: Tween = {
      entities: planned,
      t0: now,
      duration,
      ease,
      animations: [...animations, clock],
      peek: peekAfter,
    };

    tween.current = started;
    announce("start", started.duration);
    clock.onfinish = () => {
      if (tween.current === started) settle(true);
    };

    if (drag) {
      // Held at progress 0 for the finger to scrub (dragScrub). Every edge
      // treatment (the top mask, the blur copies, --car-re) is a keyframe on
      // these same animations, so they follow the drawn poses for free.
      for (const animation of started.animations) {
        animation.pause();
        animation.currentTime = 0;
      }
      row.dataset.dragging = "";
      dragRun.current = {
        run: started,
        prev,
        next,
        // In the finger's px: the plan is in the frame's own, which the home's
        // fit zoom (a landscape phone) paints smaller.
        travel:
          dragTravel(planned, g.rowWidth) *
          rectZoom(row, row.getBoundingClientRect()),
        grabbed: !!running,
      };
    }

    // Keyboard focus follows the arriving card, but only while that card is
    // the one on screen. A wrap runs the item twice: a ghost enters slot 0 and
    // the real card leaves to the parked right-hand pose, so focusing the real
    // card now would put the ring on a card nobody can see while the visible
    // one has none. Focus parks on the section, which is stable and still takes
    // the arrow keys, and lands on the real first card at settle (pf-3x9.136).
    deferredFocus.current = false;
    if (viaKeyboard) {
      const ghosted = planned.some((e) => e.ghost && e.item === next);
      if (ghosted || deferKeyFocus()) {
        deferredFocus.current = true;
        const holder = sectionRef.current;
        if (holder && holder.contains(document.activeElement))
          holder.focus({ preventScroll: true });
      } else firstCard(next)?.focus({ preventScroll: true });
    }
  }

  /**
   * Slide (carousel-swipe.ts). The step the finger asks for is planned by
   * step() like any other, on a straight line, then held paused: the finger
   * scrubs every animation of it to one shared progress (dragScrub), so the
   * cards, the top mask and the blur copies all follow the drawn poses. A
   * release re-times those same animations from where they are drawn
   * (dragEnd): no second plan, no jump.
   */
  function dragBegin(k: -1 | 1): number | null {
    const old = dragRun.current;
    // Turning round re-plans from the cards as drawn now, against the offset
    // the slide started from.
    if (old) {
      offsetRef.current = old.prev;
      sharedOffset = old.prev;
    }
    dragRun.current = null;
    step(k, false, false, true);

    const started = dragRun.current as DragRun | null;
    if (!started) {
      if (old) {
        offsetRef.current = old.next;
        sharedOffset = old.next;
        dragRun.current = old;
      }
      return null;
    }
    // The cards are not at rest after a turn (or after a catch): a cancel ends
    // by gliding home from where it stops.
    if (old) started.grabbed = true;
    return started.travel;
  }

  function dragScrub(p: number) {
    const drag = dragRun.current;
    if (!drag || tween.current !== drag.run) return;

    const time = p * drag.run.duration;
    for (const animation of drag.run.animations) animation.currentTime = time;
  }

  function dragEnd(outcome: "commit" | "cancel", p: number, along: number) {
    const drag = dragRun.current;
    dragRun.current = null;
    if (rowRef.current) delete rowRef.current.dataset.dragging;
    if (!drag || tween.current !== drag.run) return;

    const { run } = drag;
    const commit = outcome === "commit";
    const to = commit ? 1 : 0;
    if (commit) setAnnouncement(`Showing ${items[drag.next].title}`);
    else {
      offsetRef.current = drag.prev;
      sharedOffset = drag.prev;
      flushSync(() => setOffset(drag.prev));
    }

    // Released before it commits: a slide that began at rest runs its own plan
    // back to where it began. One that caught the cards moving did not begin at
    // rest, so it goes home from here, at the finger's speed, instead of
    // backing up to the catch first.
    if (!commit && drag.grabbed) {
      settle(false, undefined, fingerMotion(drag, p, along));
      return;
    }

    const remaining = Math.abs(to - p);
    if (remaining < 0.002) {
      settle(true);
      return;
    }
    if (!supportsLinearEasing()) {
      settle(false, undefined, motionOf(run));
      return;
    }

    // The release speed as the retarget spring wants it: travel per run, the
    // run being the share of the usual duration that is left to cover.
    const toward = commit ? along : -along;
    const curve = dragEase(
      p,
      to,
      (Math.max(toward, 0) / drag.travel) * run.duration,
    );
    const clock = run.animations[run.animations.length - 1];
    const time = curve.start * run.duration;

    for (const animation of run.animations) {
      if (animation !== clock)
        animation.effect?.updateTiming({ easing: curve.css });
      animation.currentTime = time;
    }
    run.ease = curve.fn;
    for (const animation of run.animations) animation.play();
  }

  const sync = useEffectEvent(() => {
    const row = rowRef.current;
    const guide = guideRef.current;
    if (!row || !guide) return;

    snapRow(row);
    const measured = measureGeometry(row, guide, orientation);
    if (!measured) {
      // Not laid out: this is the orientation the page is not showing, or the
      // row has just been hidden. Nothing is measured; whatever was running
      // lands where it was heading, unseen, so nothing is left mid-step (a
      // hidden row has no clock worth waiting for) and the next time the row
      // is shown it starts from rest.
      if (!hidden.current) {
        hidden.current = true;
        swipe.current?.cancel();
        pendingStep.current = null;
        cancelTween();
        closePeeks();
        setGhosts([]);
        setDomOffset(offsetRef.current);
        if (geometry.current.rowWidth > 0) applyRest(offsetRef.current);
      }
      return;
    }

    if (hidden.current) {
      // Shown again: take the position the other orientation left.
      hidden.current = false;
      if (sharedOffset !== offsetRef.current) {
        offsetRef.current = sharedOffset;
        setOffset(sharedOffset);
      }
    }

    measuredWidth.current = row.getBoundingClientRect().width;

    // A slide in flight is let go first, so the offset it was holding is the
    // one the row lands on.
    swipe.current?.cancel();
    // A step waiting on a glide home dies with the run it waited for.
    pendingStep.current = null;
    cancelTween();
    closePeeks();
    setGhosts([]);
    setDomOffset(offsetRef.current);

    geometry.current = measured;
    zone.current.dirty = true;
    // The wide slot's length: the width a card's content is laid out at on the
    // row, the height on the stack (home-carousel.css).
    row.style.setProperty("--car-wide", `${measured.slots[0].w}px`);
    // The column's width, so a card can find the column's right edge in its own
    // box (`--car-row-w - --car-x`) for the right edge's fade.
    row.style.setProperty("--car-row-w", `${measured.rowWidth}px`);
    row.dataset.ready = "true";
    applyRest(offsetRef.current);
    setSlotWidths((previous) => {
      const next = measured.slots.map((slot) => Math.round(slot.w));
      return previous &&
        previous.length === next.length &&
        previous.every((width, index) => width === next[index])
        ? previous
        : next;
    });
  });

  useLayoutEffect(() => {
    sync();

    const row = rowRef.current;
    if (!row) return;

    // Covered, nothing here is seen or measured: the uncover runs both once.
    // The stack's length follows 100dvh, so a phone's toolbar sliding in or out
    // resizes it in the middle of a step or a slide. Re-measuring then cancels
    // the run and snaps every card to rest at once (pf-3x9.139: a visible cut
    // of ~240ms of travel on a 54px toolbar change). A length-only change that
    // arrives mid-run waits for the run to land, then re-measures once; the
    // cards are anchored to the stack's bottom edge, so they play on undisturbed.
    const onSize = guardHome(() => {
      const width = row.getBoundingClientRect().width;
      if (
        orientation === "vertical" &&
        tween.current &&
        width > 0 &&
        width === measuredWidth.current
      ) {
        resizePending.current = true;
        return;
      }
      sync();
    });
    const observer = new ResizeObserver(() => onSize());
    observer.observe(row);
    // A centred column can move by half a pixel without changing size (an odd
    // viewport width), which the observer does not see.
    const snap = guardHome(() => snapRow(row));
    window.addEventListener("resize", snap);

    return () => {
      onSize.dispose();
      snap.dispose();
      observer.disconnect();
      window.removeEventListener("resize", snap);
    };
  }, [orientation]);

  // After a step the peek is re-evaluated: if the pointer is still in the zone
  // it comes back, showing the new previous item.
  useLayoutEffect(() => {
    if (settled === 0) return;

    // The length changed while the run played: measure the stack as it is now,
    // unless a queued step already started (it lands, and comes back here).
    if (resizePending.current && !tween.current) {
      resizePending.current = false;
      sync();
    }

    if (deferredFocus.current) {
      deferredFocus.current = false;
      firstCard(offsetRef.current)?.focus({ preventScroll: true });
    }
    hoverApi.current.evaluate();
  }, [settled]);

  // The DOM only reorders between steps, which can drop focus; put it back on
  // the first card if the step came from the keyboard.
  useLayoutEffect(() => {
    if (!focusFirst.current) return;

    focusFirst.current = false;
    if (!tween.current)
      firstCard(offsetRef.current)?.focus({ preventScroll: true });
  }, [domOffset]);

  // The reader reports when it has landed and when it starts to close; the row
  // goes back to rest then, while the reader covers it.
  useEffect(() => {
    const opened = () => hoverApi.current.opened();
    const closing = () => hoverApi.current.release();

    // A hard back navigation takes the reader away without a closing event. The
    // layer can still be in the DOM for the transition, so the URL decides: back
    // on the home page means the reader is gone.
    const popped = () => {
      window.setTimeout(() => {
        if (!held.current) return;
        if (!window.location.pathname.startsWith("/work/")) {
          hoverApi.current.letGo();
        }
      }, 0);
    };

    window.addEventListener(OVERLAY_OPENED_EVENT, opened);
    window.addEventListener(OVERLAY_CLOSING_EVENT, closing);
    window.addEventListener("popstate", popped);

    return () => {
      window.removeEventListener("popstate", popped);
      window.removeEventListener(OVERLAY_OPENED_EVENT, opened);
      window.removeEventListener(OVERLAY_CLOSING_EVENT, closing);
    };
  }, []);

  // A step still running when the row goes away must tell the page it is over:
  // the ring glow follows START/END and would otherwise schedule frames forever.
  useEffect(
    () => () => {
      if (tween.current) announce("end");
    },
    [],
  );

  // The hover peek is the pointer's, on the horizontal row; the stack is for
  // fingers and has none.
  const hoverOn = hoverCapable && !vertical && n >= slotsN;

  useEffect(() => {
    if (!hoverOn) return;

    const row = rowRef.current;
    const move = (event: PointerEvent) => {
      // A finger on a hybrid screen is not a hover.
      if (!isHoverPointer(event)) return;
      pointer.current = { x: event.clientX, y: event.clientY };
      hoverApi.current.evaluate();
    };
    const leave = () => {
      pointer.current = null;
      hoverApi.current.evaluate();
    };
    const click = (event: globalThis.MouseEvent) =>
      hoverApi.current.click(event);

    const stale = () => {
      zone.current.dirty = true;
    };

    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("scroll", stale, { passive: true, capture: true });
    window.addEventListener("resize", stale);
    document.documentElement.addEventListener("mouseleave", leave);
    row?.addEventListener("click", click);

    // The row's own box can move or change size without a window resize (a font
    // swap, the column reflowing), so watch the row as well.
    const observer = new ResizeObserver(stale);
    if (row) observer.observe(row);

    return () => {
      observer.disconnect();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("scroll", stale, true);
      window.removeEventListener("resize", stale);
      document.documentElement.removeEventListener("mouseleave", leave);
      row?.removeEventListener("click", click);
      hoverApi.current.close();
    };
  }, [hoverOn]);

  // The swipe (carousel-swipe.ts): the same step() as a tap or a key. The
  // stack steps on up/down only; the row (a landscape phone, pf-h2p.29.4) on a
  // sideways touch swipe only, never a mouse drag (pf-h2p.32).
  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;

    // A live MediaQueryList, read per gesture: a resize or rotation changes the
    // rule with no re-bind.
    const short =
      typeof window.matchMedia === "function"
        ? window.matchMedia(mq.shortStack)
        : null;
    const bound = bindSwipe(row, {
      step: (by) => stepRef.current(by),
      stepAxis: vertical ? "y" : "x",
      leftIsForward: !vertical,
      touchOnly: !vertical,
      drag: AXIS[orientation].drag
        ? {
            begin: (k) => dragApi.current.begin(k),
            scrub: (p) => dragApi.current.scrub(p),
            end: (outcome, p, along) => dragApi.current.end(outcome, p, along),
          }
        : undefined,
      // One rule (claimsAxis), the same query as the css touch-action: the
      // whole stack claims a vertical drag unless the page really scrolls.
      claimsVertical: (target) => {
        const slide =
          target instanceof Element
            ? target.closest<HTMLElement>(".car-slide")
            : null;
        const slot = slide?.dataset.slot;
        return claimsAxis(
          slot === undefined ? null : Number(slot),
          short?.matches ?? false,
        );
      },
      log: (line) => {
        if (process.env.NODE_ENV !== "production") row.dataset.swipeLog = line;
      },
    });
    swipe.current = bound;

    return () => {
      bound.dispose();
      swipe.current = null;
    };
  }, [vertical, orientation]);

  /** Stops an animation where it is: its drawn values stay, nothing jumps. */
  function freezeAnimation(animation: Animation) {
    try {
      animation.commitStyles?.();
    } catch {
      // An element that is not rendered has nothing to commit.
    }
    animation.cancel();
  }

  /**
   * The reader is about to open over the row, so whatever motion is running (a
   * peek, a reveal or retract, a step) is held exactly where it is drawn:
   * a step is paused, a peek's animations are cancelled with their current values
   * written down, and the clicked card does not move. The row goes back to rest only once the reader
   * covers it (releaseMotion).
   */
  function freezeMotion() {
    const hover = peek.current;

    if (hover.timer !== null) window.clearTimeout(hover.timer);
    hover.timer = null;
    clearIntent(hover);

    const row = rowRef.current;
    const poses = [...elements.current.values()].map((el) => ({
      el,
      x: read(el, "--car-x"),
      r: read(el, "--car-r"),
    }));
    const fade = row ? read(row, "--car-fade") : 0;
    const mask = row ? read(row, "--car-rm") : 0;

    if (hover.anims.length === 0 && !tween.current && !hover.els) return;

    hover.anims.forEach(freezeAnimation);
    // A step is paused, not cancelled: its cards, faces and edges stay drawn as
    // they are, and nothing is written onto elements the landing would have to
    // clean up (a face left with its half-way `--fc-m` stays half main).
    // Setting the time pins it now instead of at the next frame.
    for (const animation of tween.current?.animations ?? []) {
      const time = animation.currentTime;
      animation.pause();
      animation.currentTime = time;
    }
    for (const { el, x, r } of poses) {
      el.style.setProperty("--car-x", `${x}px`);
      el.style.setProperty("--car-r", `${r}px`);
    }
    row?.style.setProperty("--car-fade", String(fade));
    row?.style.setProperty("--car-rm", String(mask));

    hover.anims = [];
    if (hover.els) {
      hover.open = false;
      hover.frozen = true;
    }
    held.current = { at: Date.now() };
  }

  /**
   * Lets go of held motion with the row in view: a peek retracts on its own
   * curve from where it is drawn (no snap); a held step is settled.
   */
  function releaseGently() {
    held.current = null;

    const state = peek.current;
    if (state.frozen && state.els) {
      state.frozen = false;
      state.open = true;
      setPeek(false);
    }
    const run = tween.current;
    // A glide already on its way to rest was only paused: let it finish
    // (`settle` leaves a settling run alone).
    if (run?.settling) run.animations.forEach((animation) => animation.play());
    else if (run) settle(false, false);
  }

  /** The reader has landed. Whoever held motion can let go. */
  function releaseOpened() {
    // Under the reader this is unseen, so it can land at once. If the reader is
    // not there (its opened event can arrive after a hard back took it away),
    // the row is in view and glides to rest instead.
    if (tween.current) settle(overlayPresent(), false);
    closePeeks();
  }

  /** Back to rest, unseen: the reader is about to close and will measure. */
  function releaseMotion() {
    // Instant: the close morph measures the card right after this, so it has to
    // already be at its rest box.
    if (tween.current) settle(true, false);
    closePeeks();
  }

  /**
   * How far (px) the card this run brings to the main slot is still drawn from
   * where the run lands it (beside the peek, if it lands peeking), the edge with
   * the furthest to go. The run's curve spends its last
   * quarter on the final few pixels, so the card has landed to the eye well
   * before the clock says so.
   */
  function mainAway(running: Tween): number {
    const lead = slotOrder(n, offsetRef.current)[0];
    const rest = slotPose(geometry.current, 0);
    const shift = running.peek ? peekLayout(geometry.current).shift : 0;
    const home = { x: rest.x + shift, w: rest.w };
    const away = drawnEntities(running)
      .filter((e) => e.item === lead)
      .map(({ from }) =>
        Math.max(
          Math.abs(from.x - home.x),
          Math.abs(from.x + from.w - home.x - home.w),
        ),
      );
    return Math.min(...away);
  }

  /**
   * Pressing a moving carousel catches it (pf-h2p.32.1), by finger or mouse,
   * until the main card has landed to the eye (SWIPE.CATCH_PX): from there a
   * tap or a click on it is one (pf-3x9.145). Read at the press, not at the
   * click: by the click the step may have landed.
   */
  function onPressCapture() {
    const run = tween.current;
    caughtMoving.current =
      run !== null && !run.landed && mainAway(run) > SWIPE.CATCH_PX;
  }

  function onActivate(event: MouseEvent<HTMLElement>, index: number) {
    const slot = slotOf(index, offsetRef.current, n);
    const action = clickAction(slot, items[index].kind);
    // Two ways a press on the main card is not a request to open it, for any
    // pointer: it caught the cards moving (a step running, or the spring-back
    // after a cancelled swipe), so the card under it was not the one aimed at;
    // or it is the second click of a double-click (the browser's own count, so
    // the reader's OS speed), whose first one brought this card here
    // (pf-3x9.149). A double-click on the main card at rest has opened it on
    // the first. A key (detail 0) is neither.
    const caught =
      event.detail !== 0 && (event.detail > 1 || caughtMoving.current);
    caughtMoving.current = false;

    if (action.type === "open") {
      // A modified click opens a tab or a window, as anywhere.
      if (isModified(event)) return;
      if (caught) {
        event.preventDefault();
        return;
      }
      // The morph measures the card where it is drawn, so hold it there.
      freezeMotion();
      return;
    }

    if (isModified(event)) return;

    event.preventDefault();
    if (action.type === "step") step(action.by, event.detail === 0);
  }

  /**
   * Enter and Space, one activation per press. A link answers Enter by itself;
   * a card with the button role has to answer Space too, without scrolling the
   * page. The step turns the pressed card into the main one, a link, while the
   * key is still down, so this lives on the section and not on the card: the
   * key's repeats must neither open that link nor scroll the page.
   */
  function onPressKey(event: KeyboardEvent<HTMLElement>) {
    if (event.repeat) {
      if (event.key === "Enter" || spacePressed.current) event.preventDefault();
      return;
    }

    spacePressed.current = false;
    if (event.key !== " " || !(event.target instanceof Element)) return;

    const card = event.target.closest<HTMLElement>('a[role="button"]');
    if (!card) return;

    event.preventDefault();
    spacePressed.current = true;
    card.click();
  }

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Enter" || event.key === " ") {
      onPressKey(event);
      return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
      return;

    const by = keyStep(event.key, orientation);
    if (by === 0) return;

    event.preventDefault();
    // A key during a slide lets the slide go (it springs back) and steps from
    // wherever the cards are drawn.
    if (dragRun.current) swipe.current?.cancel();
    if (event.repeat) holdStep(by);
    else step(by, true);
  }

  const domOrder = slotOrder(n, domOffset);
  const usedSlots = slotCount(n, slotsN);
  // The card that held the peek's right edge when the running step started
  // keeps the treatment for the run and hands it over (set per step).
  const peekOutItem = peekOut ?? -1;
  // The featured card the running step pushes out through the left end.
  const peekFadeWidth = (cardWidth: number) =>
    Math.max(8, Math.round((cardWidth * settings.peekFade) / 100));
  // The peek's outer fade widths are a share of those two cards, so they need
  // the measured slot widths; the blur radius and ramp are plain settings.
  const rowStyle = {
    "--car-edge-w": `${settings.edgeWidth}px`,
    "--car-peek-blur": `${settings.peekBlurMax}px`,
    "--car-peek-ramp": `${settings.peekBlurRamp}`,
    ...(slotWidths
      ? {
          "--peek-fade-left": `${peekFadeWidth(slotWidths[slotsN - 1])}px`,
          "--peek-fade-right": `${peekFadeWidth(slotWidths[axis.edgeSlot])}px`,
        }
      : {}),
  } as CSSProperties;

  return (
    <>
      <section
        ref={sectionRef}
        tabIndex={-1}
        style={{ outline: "none" }}
        aria-roledescription="carousel"
        aria-label="Selected work"
        onKeyDown={onKeyDown}
        data-orientation={orientation}
        className={vertical ? "relative md:hidden" : "relative hidden md:block"}
      >
        <div
          ref={rowRef}
          onPointerDownCapture={onPressCapture}
          className="car-row"
          style={rowStyle}
          data-orientation={orientation}
          data-scrub={vertical ? "" : undefined}
          data-slots={usedSlots < slotsN ? usedSlots : undefined}
        >
          <div ref={guideRef} aria-hidden="true" className="car-guide">
            {Array.from({ length: usedSlots }, (_, slot) => (
              <div key={slot} />
            ))}
          </div>

          {domOrder.map((index) => {
            const slot = slotOf(index, offset, n);

            return (
              <Slide
                key={`m${index}`}
                item={items[index]}
                index={index}
                slot={slot}
                total={n}
                ghost={false}
                slots={slotsN}
                orientation={orientation}
                peekOut={index === peekOutItem && slot !== axis.edgeSlot}
                edgeLeft={edgeLeft.includes(index)}
                edgeRight={edgeRight.includes(index)}
                entrance={
                  entrance && index < slotsN
                    ? { variant: entrance, item: 3 + index }
                    : undefined
                }
                register={register}
                onActivate={onActivate}
              />
            );
          })}

          {hoverOn ? (
            <Slide
              item={items[peekOf(n, offset)]}
              index={peekOf(n, offset)}
              slot={slotsN}
              total={n}
              ghost
              slots={slotsN}
              orientation={orientation}
              peek
              register={register}
              onActivate={onActivate}
            />
          ) : null}

          {ghosts.map((index) => (
            <Slide
              key={`g${index}`}
              item={items[index]}
              index={index}
              slot={slotOf(index, offset, n)}
              total={n}
              ghost
              slots={slotsN}
              orientation={orientation}
              register={register}
              onActivate={onActivate}
            />
          ))}
        </div>

        {vertical ? (
          <>
            {(["top", "bottom"] as const).map((edge) => (
              <div
                key={edge}
                aria-hidden="true"
                className="car-stack-blur"
                data-edge={edge}
              >
                <BlurStack edge={edge} tint={false} />
              </div>
            ))}
          </>
        ) : null}

        <p className="sr-only" aria-live="polite">
          {announcement}
        </p>
      </section>

      {tune && CarouselTuner && !vertical ? (
        <CarouselTuner
          settings={settings}
          onChange={(patch) =>
            setSettings((previous) => ({ ...previous, ...patch }))
          }
        />
      ) : null}
    </>
  );
}
