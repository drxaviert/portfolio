/**
 * Order, wrap and motion maths for the home carousel. Pure: no DOM, no React.
 *
 * Items sit in a ring of `n`. The first four (from `offset`) fill the four
 * visible slots; the rest wait offscreen to the right, in ring order. A step
 * moves the offset by `k`, so every item travels `k` slots toward the front.
 * An item that would pass slot 0 wraps to the back of the ring.
 */

/**
 * The one axis table. The carousel is one dimensional: a card is a pose
 * `{ x, w }` along a single axis, and everything below (planning, retargeting,
 * seam copies, sampling) works on that pair. The orientation only says which
 * screen axis the pair lives on and how many slots the run has.
 *
 *   horizontal  x from the row's left edge, w the card's width, 4 slots.
 *   vertical    x from the stack's BOTTOM edge, w the card's height, 3 slots
 *               (the main card at the bottom, the others stacked above it).
 *
 * `size` is the style property a card's length is written to; the DOM layer
 * (carousel-dom.ts) and the measuring in home-carousel.tsx read nothing else.
 */
export type Orientation = "horizontal" | "vertical";

export const AXIS = {
  // `edgeSlot`: the narrow slot that sets the far end's edge treatment (the
  // right end of the row, the top of the stack): its length is what the fade and
  // blur width is a share of, and it is the card that holds the edge layer.
  // `drag`: the swipe slides (the cards follow the finger, carousel-swipe.ts)
  // instead of stepping on release. The row's is touch only (a landscape phone
  // or a tablet; bindSwipe touchOnly).
  horizontal: { slots: 4, size: "width", edgeSlot: 2, drag: true },
  vertical: { slots: 3, size: "height", edgeSlot: 2, drag: true },
} as const satisfies Record<
  Orientation,
  { slots: number; size: "width" | "height"; edgeSlot: number; drag: boolean }
>;

export const VISIBLE_SLOTS = AXIS.horizontal.slots;
/** Slot gap in px. Mirrors `calc(var(--spacing) * 3)` in home-carousel.css. */
export const GAP = 12;

/**
 * The furthest one step travels, in slots: a click on the last visible card.
 * step() clamps joined presses to it, and the posters are fetched ahead by it
 * (feature-cards/face.tsx posterAhead).
 */
export function maxStep(slots: number): number {
  return slots - 1;
}

export function mod(a: number, n: number): number {
  return ((a % n) + n) % n;
}

/** The slot an item occupies when the first slot shows `offset`. */
export function slotOf(item: number, offset: number, n: number): number {
  return mod(item - offset, n);
}

/** Item index at every slot, front to back. */
export function slotOrder(n: number, offset: number): number[] {
  return Array.from({ length: n }, (_, slot) => mod(offset + slot, n));
}

/** The items that fill the visible slots. */
export function visibleItems(
  n: number,
  offset: number,
  slots: number = VISIBLE_SLOTS,
): number[] {
  return slotOrder(n, offset).slice(0, slots);
}

/**
 * The columns a run lays out: one per item, never more than the four slots. A
 * list with fewer items than slots keeps its cards at the Figma widths and
 * centres them instead of leaving the unused columns empty.
 */
export function slotCount(n: number, slots: number = VISIBLE_SLOTS): number {
  return Math.min(Math.max(n, 0), slots);
}

export function advance(offset: number, k: number, n: number): number {
  return mod(offset + k, n);
}

export type ItemKind = "work" | "placeholder";

export type ClickAction =
  { type: "step"; by: number } | { type: "open" } | { type: "none" };

/**
 * A card in slot k steps the row by k so it lands first. The first card is the
 * entry point: a work opens, the placeholder does nothing.
 */
export function clickAction(slot: number, kind: ItemKind): ClickAction {
  if (slot > 0) return { type: "step", by: slot };
  return kind === "work" ? { type: "open" } : { type: "none" };
}

/**
 * Arrow keys: Right steps forward and Left back on both axes. The vertical
 * stack also answers Up (forward) and Down (back); the horizontal row does not,
 * so an arrow that scrolls the page there still scrolls it.
 */
export function keyStep(
  key: string,
  orientation: Orientation = "horizontal",
): -1 | 0 | 1 {
  if (key === "ArrowRight") return 1;
  if (key === "ArrowLeft") return -1;
  if (orientation === "vertical") {
    if (key === "ArrowUp") return 1;
    if (key === "ArrowDown") return -1;
  }
  return 0;
}

export type StepMode = "tween" | "crossfade";

/** Reduced motion never moves anything: the row crossfades instead. */
export function stepMode(reduceMotion: boolean): StepMode {
  return reduceMotion ? "crossfade" : "tween";
}

// ---------------------------------------------------------------- easing

export type EaseKey =
  "quick" | "smooth" | "glide" | "quint-out" | "sheet" | "expo-out" | "custom";
export type Ease = (t: number) => number;
export type Bezier = [number, number, number, number];

/**
 * The step's curve, "quick". CSS twin: `--ease-step-quick` (globals.css);
 * step-ease.test.ts keeps the two equal.
 */
export const STEP_QUICK_BEZIER: Bezier = [0.25, 0.8, 0.25, 1];

/**
 * Default is "quick": a fast, decelerating start (about 18% of the travel by
 * 50ms, 36% by 100ms of a 900ms step), so the whole row is visibly moving from
 * the first frames instead of holding still for ~150ms. "smooth" is the old
 * gentle-start-and-long-glide curve, kept as a preset; easeOutExpo covers about
 * half the distance in its first ~70ms, so a step starting on it snaps â€” it
 * stays as "expo-out" for comparison.
 */
export const EASE_OPTIONS: { value: EaseKey; label: string }[] = [
  { value: "quick", label: `quick (${STEP_QUICK_BEZIER.join(", ")})` },
  { value: "smooth", label: "smooth (0.5, 0, 0.1, 1)" },
  { value: "glide", label: "glide (0.65, 0, 0.35, 1)" },
  { value: "quint-out", label: "quint-out (0.22, 1, 0.36, 1)" },
  { value: "sheet", label: "sheet (0.32, 0.72, 0, 1)" },
  { value: "expo-out", label: "expo-out, exact (1 - 2^-10t)" },
  { value: "custom", label: "custom cubic-bezier" },
];

const BEZIERS: Record<
  "quick" | "smooth" | "glide" | "quint-out" | "sheet",
  Bezier
> = {
  quick: STEP_QUICK_BEZIER,
  smooth: [0.5, 0, 0.1, 1],
  glide: [0.65, 0, 0.35, 1],
  "quint-out": [0.22, 1, 0.36, 1],
  sheet: [0.32, 0.72, 0, 1],
};

/**
 * quint-out. No longer the retarget curve (see `retargetEase`); the drawer's
 * close compares itself against it (`work/carousel-step.ts`).
 */
export const RETARGET_BEZIER: Bezier = BEZIERS["quint-out"];

/**
 * The one retarget model (pf-3x9.65). Every path that re-aims a run in flight
 * (an arrow, a click, a held key, the peek turning round) plays a critically
 * damped spring from the cards' drawn poses at the speed they are drawn at:
 *
 *   progress(x) = 1 - (1 + (w - v) x) e^(-w x),  x = elapsed / duration
 *
 * `v` is the lead card's drawn speed toward its new target, in travel per
 * run-duration; `w` is the spring's stiffness. At x = 0 the speed is exactly
 * `v` (no velocity jump at the click), and from a standstill it builds up as a
 * smooth bell instead of a fixed ease-out that opens at ~4.5x the average speed
 * (the old quint-out). The cards share this one curve, so they still never
 * cross (planIsClean).
 */
export const RETARGET_STIFFNESS = 8;

/**
 * Speed beyond this multiple of the average (travel / duration) is not carried
 * into the next run: a card caught almost at its target would otherwise set
 * the whole row off at that speed.
 */
export const RETARGET_MAX_RATE = 6;

export function retargetEase(rate: number): Ease {
  const v = Math.min(
    Math.max(Number.isFinite(rate) ? rate : 0, 0),
    RETARGET_MAX_RATE,
  );
  // Past the stiffness the spring would overshoot; hold the speed and decay.
  const w = Math.max(RETARGET_STIFFNESS, v);
  const raw = (x: number) => 1 - (1 + (w - v) * x) * Math.exp(-w * x);
  const end = raw(1);

  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    return raw(x) / end;
  };
}

/** The retarget curve for a lead card moving at `rate`, as function and CSS. */
export function retargetSpec(rate: number): EaseSpec {
  const fn = retargetEase(rate);
  return { fn, css: linearEasing(fn, 96) };
}

/** "0.5, 0, 0.1, 1" -> the four numbers, or null if not a valid curve. */
export function parseBezier(text: string): Bezier | null {
  const parts = text
    .replace(/cubic-bezier\(|\)/g, "")
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(Number);

  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return null;
  if (parts[0] < 0 || parts[0] > 1 || parts[2] < 0 || parts[2] > 1) return null;

  return parts as Bezier;
}

export function cubicBezier(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): Ease {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t;
  const slopeX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;

  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;

    let t = x;
    for (let i = 0; i < 8; i++) {
      const error = sampleX(t) - x;
      if (Math.abs(error) < 1e-6) return sampleY(t);
      const slope = slopeX(t);
      if (Math.abs(slope) < 1e-6) break;
      t -= error / slope;
    }

    let lo = 0;
    let hi = 1;
    t = x;
    for (let i = 0; i < 40; i++) {
      const value = sampleX(t);
      if (Math.abs(value - x) < 1e-6) break;
      if (x > value) lo = t;
      else hi = t;
      t = (hi - lo) / 2 + lo;
    }
    return sampleY(t);
  };
}

const clamp01 = (t: number) => Math.min(Math.max(t, 0), 1);

const expoOut: Ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - 2 ** (-10 * t));

/** One curve, both as a function (for sampling) and as CSS (for WAAPI). */
export type EaseSpec = { fn: Ease; css: string };

export function bezierSpec(b: Bezier): EaseSpec {
  return { fn: cubicBezier(...b), css: `cubic-bezier(${b.join(", ")})` };
}

export function easeSpec(key: EaseKey, custom: Bezier): EaseSpec {
  if (key === "expo-out") return { fn: expoOut, css: linearEasing(expoOut) };
  if (key === "custom") return bezierSpec(custom);
  return bezierSpec(BEZIERS[key]);
}

function round(value: number, places: number): number {
  const scale = 10 ** places;
  return Math.round(value * scale) / scale;
}

/**
 * The exact easing as a CSS `linear()` list, so WAAPI can run the real curve on
 * the compositor. Samples are denser at the start, where the curve moves most.
 */
export function linearEasing(ease: Ease, points = 72): string {
  const stops: string[] = [];

  for (let i = 0; i <= points; i++) {
    const t = (i / points) ** 1.8;
    stops.push(`${round(ease(t), 4)} ${round(t * 100, 3)}%`);
  }

  return `linear(${stops.join(", ")})`;
}

// -------------------------------------------------------------- geometry

export type Pose = { x: number; w: number };

export type Geometry = {
  /** Rest boxes of slots 0..3, relative to the row. */
  slots: Pose[];
  rowWidth: number;
  gap: number;
};

export const EMPTY_GEOMETRY: Geometry = {
  slots: Array.from({ length: VISIBLE_SLOTS }, () => ({ x: 0, w: 0 })),
  rowWidth: 0,
  gap: GAP,
};

/** Waiting place for items beyond the visible slots, and the seam's origin. */
export function offRight(g: Geometry): Pose {
  return {
    x: g.rowWidth + g.gap,
    w: g.slots[g.slots.length - 1].w,
  };
}

/** Where a card leaving slot 0 ends up: one narrow slot to the left of it. */
export function exitLeft(g: Geometry): Pose {
  const w = g.slots[g.slots.length - 1].w;
  return { x: -(w + g.gap), w };
}

export function slotPose(g: Geometry, slot: number): Pose {
  return slot < g.slots.length ? g.slots[slot] : offRight(g);
}

function nearestExit(g: Geometry, pose: Pose): Pose {
  return pose.x + pose.w / 2 < g.rowWidth / 2 ? exitLeft(g) : offRight(g);
}

/**
 * The copy of an item that lands it on its new slot when an interrupt catches
 * two of them drawn. A copy already leaving through the left end has given up
 * its place in the ring (a seam copy is standing in for it), so it cannot lead
 * even when its old pose happens to be nearer the destination: pulling it back
 * in would drag it across the cards still in the row. The copy that is not
 * leaving leads; otherwise the nearest one does. On a backward step the copy
 * drawn inside the row leads over one parked past it (pf-3x9.51).
 */
function landingEntity(
  a: Entity,
  b: Entity,
  destPose: Pose,
  k: number,
  rowWidth: number,
): Entity {
  if (k < 0) {
    // A backward step brings the card in from the left. If one copy is parked
    // past the row (the main waiting at the right end) and the other is drawn
    // inside it (the seam copy entering), the drawn one leads: the parked one
    // is nearer in raw x for the slots at the far end, but sending it would fly
    // it back across the whole row over the cards between.
    const aParked = a.from.x >= rowWidth;
    const bParked = b.from.x >= rowWidth;
    if (aParked && !bParked) return b;
    if (bParked && !aParked) return a;
  }
  if (k > 0) {
    if (a.edgeLeft && !b.edgeLeft) return b;
    if (b.edgeLeft && !a.edgeLeft) return a;
  }
  return Math.abs(a.from.x - destPose.x) <= Math.abs(b.from.x - destPose.x)
    ? a
    : b;
}

// -------------------------------------------------------------- entities

/**
 * One drawn card. Every item has a main entity; an item that wraps also has a
 * ghost, the plain copy that enters at the far end while the main one leaves.
 */
export type Entity = {
  item: number;
  ghost: boolean;
  from: Pose;
  to: Pose;
  /** A card stepping in from the hover peek: the left fade it had. */
  peekFrom?: { fade: number };
  /** A card already blurred by the previous run: the filter it is drawn at. */
  edgeBlurFrom?: string;
  /** Leaves through the left end: it carries the peek's left-edge treatment. */
  edgeLeft?: boolean;
};

export function entityKey(e: Pick<Entity, "item" | "ghost">): string {
  return `${e.ghost ? "g" : "m"}${e.item}`;
}

export function restEntities(g: Geometry, n: number, offset: number): Entity[] {
  return Array.from({ length: n }, (_, item) => {
    const slot = slotOf(item, offset, n);
    const pose = slotPose(g, slot);

    return {
      item,
      ghost: false,
      from: pose,
      to: pose,
    };
  });
}

/** True while any part of the card is drawn inside the row. */
function drawnInRow(g: Geometry, e: Entity): boolean {
  return e.from.x < g.rowWidth && e.from.x + e.from.w > 0;
}

function retargetTo(e: Entity, to: Pose): Entity {
  return { ...e, to };
}

/**
 * Plans a step of `k` from whatever is on screen now. `current` carries every
 * entity with its present pose in `from`; the result keeps those starts and
 * assigns new ends, so an interrupt continues from where the cards are instead
 * of snapping or queueing. Only the offset moves; nothing is replayed.
 */
export function retarget(
  g: Geometry,
  n: number,
  prevOffset: number,
  k: number,
  current: Entity[],
): Entity[] {
  const out: Entity[] = [];
  /** The run's slot count: 4 on the horizontal row, 3 on the vertical stack. */
  const slots = g.slots.length;
  const exit = k > 0 ? exitLeft(g) : offRight(g);
  const entry = k > 0 ? offRight(g) : exitLeft(g);

  // Cards that enter from the right line up behind the card that lands in the
  // slot before them, from where that card is drawn at this instant. On a fresh
  // step that is the rest queue (one entry column plus a gap apart). On an
  // interrupt the card ahead can be mid-flight, and the old fixed rest column
  // started the copy inside it (pf-bw7). The lead card's growth matches its
  // extra travel, so the gap stays 12px on every frame.
  const chainFrom = new Map<number, Pose>();
  if (k > 0) {
    const slotFrom: (Pose | null)[] = Array.from({ length: slots }, () => null);
    const slotEntry = new Map<
      number,
      { item: number; w: number; current: Pose | null }
    >();

    for (let item = 0; item < n; item++) {
      const prevSlot = slotOf(item, prevOffset, n);
      const unwrapped = prevSlot - k;
      const dest = mod(unwrapped, n);
      if (dest >= slots) continue;

      const ents = current.filter((e) => e.item === item);
      const destPose = slotPose(g, dest);
      if (ents.length >= 2) {
        const [a, b] = ents;
        const lead = landingEntity(a, b, destPose, k, g.rowWidth);
        // A seam copy taking the slot joins the entry chain from where it is
        // drawn; the card it came from leaves through an end. The lead of the
        // whole chain keeps its drawn pose even when it is already inside the
        // row (a far step's clicked card starts where it is drawn, not in the
        // waiting column past the last slot).
        if (lead.ghost) {
          if (dest === 0 && lead.from.x < g.rowWidth) {
            slotFrom[dest] = lead.from;
          } else {
            slotEntry.set(dest, {
              item,
              w: lead.from.w,
              current: lead.from,
            });
          }
        } else {
          slotFrom[dest] = lead.from;
        }
        continue;
      }

      const main = ents[0];
      if (!main) continue;
      const wraps = unwrapped < 0 || unwrapped >= n;

      if (!wraps) {
        if (prevSlot < slots) {
          slotFrom[dest] = main.from;
        } else if (main.edgeLeft || main.from.x < g.rowWidth / 2) {
          // A card already leaving left cannot come back in from the right;
          // the slot gets a fresh seam copy instead.
          slotEntry.set(dest, { item, w: entry.w, current: null });
        } else if (main.from.x >= g.rowWidth) {
          // A waiting card parked past the row: queue it behind the card ahead.
          slotEntry.set(dest, {
            item,
            w: main.from.w,
            current: main.from,
          });
        } else {
          // Already entering from a previous run: keep its drawn start.
          slotFrom[dest] = main.from;
        }
      } else {
        slotEntry.set(dest, { item, w: entry.w, current: null });
      }
    }

    let ahead: Pose | null = null;
    for (let dest = 0; dest < slots; dest++) {
      const entrySlot = slotEntry.get(dest);
      if (entrySlot) {
        const proposed: Pose = ahead
          ? { x: ahead.x + ahead.w + g.gap, w: entrySlot.w }
          : { ...entry, w: entrySlot.w };
        // A copy or waiting card keeps its drawn pose when it is already at or
        // behind its place; only one drawn left of it moves right with the chain.
        // A brand-new copy still starts outside the row, never pops into view.
        const from: Pose = entrySlot.current
          ? entrySlot.current.x >= proposed.x
            ? entrySlot.current
            : proposed
          : { ...proposed, x: Math.max(proposed.x, entry.x) };
        chainFrom.set(entrySlot.item, from);
        ahead = from;
      } else if (slotFrom[dest]) {
        ahead = slotFrom[dest];
      }
    }
  }

  // A backward step brings cards in from the left, so the chain runs the other
  // way: a seam copy that enters lines up to the left of the card that lands in
  // the slot after it, from where that card is drawn now. Interrupted by a
  // second press, two copies used to start on the same spot left of the row and
  // the one bound for the further slot ran through the other (pf-3x9.54).
  const leftChainFrom = new Map<number, Pose>();
  if (k < 0) {
    const landing: (Pose | null)[] = Array.from({ length: slots }, () => null);
    const entrants = new Map<number, { item: number; w: number }>();

    for (let item = 0; item < n; item++) {
      const dest = mod(slotOf(item, prevOffset, n) - k, n);
      if (dest >= slots) continue;

      const ents = current.filter((e) => e.item === item);
      if (ents.length >= 2) {
        const [a, b] = ents;
        landing[dest] = landingEntity(
          a,
          b,
          slotPose(g, dest),
          k,
          g.rowWidth,
        ).from;
        continue;
      }

      const main = ents[0];
      if (!main) continue;
      const unwrapped = slotOf(item, prevOffset, n) - k;
      const wraps = unwrapped < 0 || unwrapped >= n;
      if (!wraps || main.from.x + main.from.w / 2 < g.rowWidth / 2) {
        landing[dest] = main.from;
      } else {
        entrants.set(dest, { item, w: entry.w });
      }
    }

    let ahead: Pose | null = null;
    for (let dest = slots - 1; dest >= 0; dest--) {
      const entrant = entrants.get(dest);
      if (entrant) {
        // Never inside the row: a brand-new copy starts past the left end.
        const x: number = ahead
          ? Math.min(ahead.x - g.gap - entrant.w, entry.x)
          : entry.x;
        const from: Pose = { x, w: entrant.w };
        leftChainFrom.set(entrant.item, from);
        ahead = from;
      } else if (landing[dest]) {
        ahead = landing[dest];
      }
    }
  }

  // The cards a rightward step pushes out through the left end leave as one
  // group: each moves by the same distance, the one that takes the last of them
  // just past the edge. Sent each to just past the edge on its own, a wide card
  // and the slim ones behind it travelled different distances in the same time,
  // so the slim ones caught up and slid over the wide one, which read as cards
  // cut off midway. A step of one has one leaving card, so it is unchanged.
  // An item interrupted mid-wrap has two copies: the one already leaving keeps
  // its width and joins this group too, so the copy that is landing can come
  // past it without either sliding over the other.
  const pushOut =
    k > 0
      ? Math.max(
          0,
          ...current
            .filter((e) => {
              if (e.edgeLeft) return true;
              const unwrapped = slotOf(e.item, prevOffset, n) - k;
              if (current.filter((o) => o.item === e.item).length !== 1)
                return (
                  e.ghost && drawnInRow(g, e) && mod(unwrapped, n) >= slots
                );
              return unwrapped < 0 || unwrapped >= n;
            })
            .map((e) => e.from.x + e.from.w + g.gap),
        )
      : 0;

  for (let item = 0; item < n; item++) {
    const ents = current.filter((e) => e.item === item);
    const prevSlot = slotOf(item, prevOffset, n);
    const unwrapped = prevSlot - k;
    const dest = mod(unwrapped, n);
    const wraps = unwrapped < 0 || unwrapped >= n;
    const destPose = slotPose(g, dest);
    const visible = dest < slots;

    if (ents.length >= 2) {
      const [a, b] = ents;
      if (!visible) {
        // Neither copy lands in a slot: the one already leaving keeps leaving
        // with its width (no shrink across the row). A seam copy is a stand-in
        // and has no slot to stand in for now, so it retires at once instead of
        // being driven back across the card that lands in front of it.
        for (const e of [a, b]) {
          if (k > 0 && e.edgeLeft) {
            out.push({
              ...retargetTo(e, { x: e.from.x - pushOut, w: e.from.w }),
              edgeLeft: true,
            });
          } else if (k > 0 && e.ghost) {
            // A seam copy still waiting past the row has nothing to stand in for
            // and retires. One already drawn in the row is a card on screen: it
            // leaves through the left end with the group, it does not vanish (a
            // held key hands the lead slot to a copy on every step, pf-3x9.64).
            if (!drawnInRow(g, e)) continue;
            out.push({
              ...retargetTo(e, { x: e.from.x - pushOut, w: e.from.w }),
              edgeLeft: true,
            });
          } else {
            const exitPose = nearestExit(g, e.from);
            out.push(
              retargetTo(
                { ...e, edgeLeft: exitPose.x < 0 ? true : undefined },
                exitPose,
              ),
            );
          }
        }
      } else {
        const lead = landingEntity(a, b, destPose, k, g.rowWidth);
        const other = lead === a ? b : a;
        const chained = chainFrom.get(item);
        // Only move a copy that is drawn left of its place in the chain; one
        // already at or behind it keeps its exact pose (no snap).
        const from =
          chained && chained.x > lead.from.x + 0.01 ? chained : undefined;
        out.push(
          retargetTo(
            {
              ...lead,
              edgeLeft: undefined,
              ...(from ? { from } : {}),
            },
            destPose,
          ),
        );
        if (k > 0 && other.edgeLeft) {
          // The copy that was already leaving finishes with the leaving group
          // instead of being pulled back across the cards still in the row.
          out.push({
            ...retargetTo(other, {
              x: other.from.x - pushOut,
              w: other.from.w,
            }),
            edgeLeft: true,
          });
        } else {
          const exitPose = nearestExit(g, other.from);
          out.push(
            retargetTo(
              { ...other, edgeLeft: exitPose.x < 0 ? true : undefined },
              exitPose,
            ),
          );
        }
      }
      continue;
    }

    const main = ents[0];

    if (!wraps) {
      // A card already leaving through the left end cannot come back in
      // through the right: it teleports across the row at its old (wide)
      // width, and the queue's narrow entry column puts the next copy inside
      // it. Keep the card leaving and give the slot a fresh seam copy.
      if (k > 0 && prevSlot >= slots && main.edgeLeft) {
        out.push({
          ...retargetTo(main, { x: main.from.x - pushOut, w: main.from.w }),
          edgeLeft: true,
        });
        if (visible) {
          out.push({
            item,
            ghost: true,
            from: chainFrom.get(item) ?? entry,
            to: destPose,
          });
        }
        continue;
      }

      // Backing out of a run while a card is still leaving through the left end:
      // its slot is parked past the row, and the plain retarget would carry it
      // from the left end to the right end, a sweep across every card. It keeps
      // leaving left instead; the settle puts it at its parked place unseen.
      if (k < 0 && !visible && main.from.x + main.from.w / 2 < g.rowWidth / 2) {
        out.push({
          ...retargetTo(main, {
            x: Math.min(main.from.x, -(main.from.w + g.gap)),
            w: main.from.w,
          }),
          edgeLeft: true,
        });
        continue;
      }

      // A main card waiting past the last slot enters from its place in the
      // right-hand chain (see `chainFrom`), not from the raw offRight point.
      const chained = chainFrom.get(item);
      if (k > 0 && chained && prevSlot >= slots) {
        out.push(
          retargetTo({ ...main, edgeLeft: undefined, from: chained }, destPose),
        );
      } else {
        out.push(retargetTo({ ...main, edgeLeft: undefined }, destPose));
      }
      continue;
    }

    if (k > 0) {
      // A card leaving through the left end slides out at its own width, with
      // the rest of the leaving group (pushOut) - a push, not a shrink. It keeps
      // the left-edge treatment for the run (see playEntity), so its edge fades
      // and blurs as it goes.
      out.push({
        ...retargetTo(main, { x: main.from.x - pushOut, w: main.from.w }),
        edgeLeft: true,
      });
    } else if (visible && main.from.x + main.from.w / 2 < g.rowWidth / 2) {
      // Backing out of a step that was pushing this card out the left end: it
      // is drawn left of the row, so it just returns to its slot. Sending it
      // to the far right instead (the wrap) flew it across the whole row while
      // a seam copy did the real arrival (pf-3x9.51).
      out.push(retargetTo({ ...main, edgeLeft: undefined }, destPose));
      continue;
    } else {
      out.push(retargetTo({ ...main, edgeLeft: undefined }, exit));
    }

    if (visible) {
      out.push({
        item,
        ghost: true,
        from: (k < 0 ? leftChainFrom : chainFrom).get(item) ?? entry,
        to: destPose,
      });
    }
  }

  if (k < 0) {
    // Mirror of `pushOut`: cards a backward step sends out through the right
    // end leave as one group, each moving the same distance, the last of them
    // just past the edge. Every one aimed at the one waiting place collapsed to
    // the same x, so two cards leaving together (an interrupted run) drew on top
    // of each other for the length of the exit (pf-3x9.54). A single leaving
    // card lands exactly on the waiting place, so one step is unchanged.
    //
    // The group is a chain: each card ends one gap after the end of the one
    // before it, from the left. Giving each the same travel kept the start gaps
    // only while the widths matched; a card still narrowing from an interrupted
    // run (95px going to 84px) moved its right end less than the card behind it
    // moved its left, and the gap between them grew to ~24px by the end of the
    // run, visible inside the row while a left arrow was held. Ends one gap
    // apart and starts one gap apart keep the gap at 12px on every frame.
    const wait = offRight(g);
    const leaving = out.filter(
      (e) => e.to.x === wait.x && e.to.w === wait.w && e.from.x < wait.x,
    );
    if (leaving.length > 1) {
      const ends = new Map<Entity, number>();
      let x = wait.x;
      for (const e of [...leaving].sort((a, b) => a.from.x - b.from.x)) {
        ends.set(e, x);
        x += e.to.w + g.gap;
      }
      return out.map((e) =>
        ends.has(e) ? { ...e, to: { x: ends.get(e)!, w: e.to.w } } : e,
      );
    }
  }

  return out;
}

// ---------------------------------------------------------- plan to rest

/** True while any part of a card is nearer than the waiting places past the ends. */
function inView(g: Geometry, { x, w }: Pose): boolean {
  return x < g.rowWidth + g.gap - 0.5 && x + w > -g.gap + 0.5;
}

/**
 * The one plan to rest (pf-3x9.144). Every run that ends a step early (a caught
 * slide let go, a reversal that has to finish the run it is in, a frozen step
 * released, the peek turning round) gets its ends from here, on either axis:
 * from the cards as `drawn` (each entity's pose in `from`, seam copies
 * included) to the rest arrangement of `offset`, moved by the peek's `shift`.
 *
 * The cards on screen are a strip in a fixed order, and the plan never changes
 * that order. It finds the run of neighbours in the strip that are also
 * neighbours in the arrangement and lands them; what is left of them leaves
 * through the left end, what is right of them through the right, and slots
 * nobody on screen can take are filled by cards queued up past the ends. An
 * item drawn twice (a wrap) lands whichever copy is in that place, so a card on
 * its way out is never flown back over the others.
 *
 * Why it cannot cross: every pair of neighbours starts in order and ends in
 * order, at least one gap apart where the plan chose the place, and all cards
 * share one progress, so they are in order on every frame between.
 *
 * Returns every item's real card once (`from` equals `to` when it only waits
 * past the end) plus the seam copies that take part.
 */
export function restPlan(
  g: Geometry,
  n: number,
  offset: number,
  drawn: Entity[],
  shift = 0,
): Entity[] {
  const wait = offRight(g);
  const exit = exitLeft(g);
  const landing = g.slots
    .slice(0, slotCount(n, g.slots.length))
    .map((pose, slot): { item: number; to: Pose } => ({
      item: mod(offset + slot, n),
      to: { x: pose.x + shift, w: pose.w },
    }));
  const last = landing[landing.length - 1].to;
  const strip = drawn
    .filter((e) => inView(g, e.from))
    .sort((a, b) => a.from.x - b.from.x);
  const taken = new Set(strip.map(entityKey));

  /** Lands strip[at, at + count) on the slots from `slot` on; null if it cannot. */
  const build = (slot: number, at: number, count: number): Entity[] | null => {
    const after = slot + count;
    const out: Entity[] = [];

    const enter = (index: number, from: Pose): boolean => {
      const { item, to } = landing[index];
      const ghost = taken.has(entityKey({ item, ghost: false }));
      if (ghost && taken.has(entityKey({ item, ghost: true }))) return false;
      out.push({ item, ghost, from, to });
      return true;
    };

    // What the landing cards push out. Through the left end a card keeps its
    // width (a push, not a shrink); through the right it narrows to the waiting
    // width, both as a step does.
    let x = -g.gap;
    for (let i = at - 1; i >= 0; i--) {
      const { from } = strip[i];
      x -= from.w;
      out.push({ ...strip[i], to: { x, w: from.w }, edgeLeft: true });
      x -= g.gap;
    }
    x = Math.max(wait.x, last.x + last.w + g.gap);
    for (let i = at + count; i < strip.length; i++) {
      out.push({ ...strip[i], to: { x, w: wait.w }, edgeLeft: undefined });
      x += wait.w + g.gap;
    }

    for (let i = 0; i < count; i++) {
      out.push({
        ...strip[at + i],
        to: landing[slot + i].to,
        edgeLeft: undefined,
      });
    }

    // Cards that come in queue up behind the strip, out of sight.
    let left = strip.length > 0 ? strip[0].from.x : last.x;
    for (let i = slot - 1; i >= 0; i--) {
      left = Math.min(left - g.gap - exit.w, exit.x);
      if (!enter(i, { x: left, w: exit.w })) return null;
    }
    const end = strip[strip.length - 1]?.from;
    let right = end ? end.x + end.w + g.gap : wait.x;
    for (let i = after; i < landing.length; i++) {
      right = Math.max(right, wait.x);
      if (!enter(i, { x: right, w: wait.w })) return null;
      right += wait.w + g.gap;
    }

    return out;
  };

  let best: { plan: Entity[]; count: number; travel: number } | null = null;
  const consider = (slot: number, at: number, count: number) => {
    const plan = build(slot, at, count);
    if (!plan) return;
    const travel = plan.reduce(
      (sum, e) => (inView(g, e.from) ? sum + Math.abs(e.to.x - e.from.x) : sum),
      0,
    );
    if (
      !best ||
      count > best.count ||
      (count === best.count && travel < best.travel)
    )
      best = { plan, count, travel };
  };

  for (let slot = 0; slot < landing.length; slot++) {
    for (let at = 0; at < strip.length; at++) {
      let count = 0;
      while (
        slot + count < landing.length &&
        strip[at + count]?.item === landing[slot + count].item
      )
        count++;
      // A card between the ones that land and the ones that enter could only
      // leave by crossing one of them.
      const leftBlocked = at > 0 && slot > 0;
      const rightBlocked =
        at + count < strip.length && slot + count < landing.length;
      if (count > 0 && !leftBlocked && !rightBlocked) consider(slot, at, count);
    }
  }
  // Nothing on screen can stay: the whole strip leaves through one end and the
  // arrangement follows it in from the other.
  if (!best) {
    consider(0, strip.length, 0);
    consider(landing.length, 0, 0);
  }

  const chosen = best as { plan: Entity[] } | null;
  if (!chosen) return restEntities(g, n, offset);

  const placed = new Set(chosen.plan.map(entityKey));
  const parked = Array.from({ length: n }, (_, item) => item)
    .filter((item) => !placed.has(entityKey({ item, ghost: false })))
    .map((item): Entity => ({ item, ghost: false, from: wait, to: wait }));

  return [...chosen.plan, ...parked];
}

/**
 * The left edge's strength over a run, for a card leaving through the left
 * end: how far its left edge has crossed the column's edge (x = 0), over the
 * fade width, clamped to 0..1. Offsets are in eased progress, so the keyframes
 * go on an animation with the step's own easing and the strength follows the
 * card's position exactly: no ramp before the card reaches the edge (it would
 * fade a card still resting there), a full ramp as soon as it is one fade width
 * past it (a ramp that rose on the run's clock left a hard cut at the edge for
 * the first frames, when the card has already travelled furthest).
 */
export function edgeLeftKeys(
  fromX: number,
  toX: number,
  fadeWidth: number,
): { offset: number; value: number }[] {
  const at = (x: number) =>
    fadeWidth > 0 ? Math.min(1, Math.max(0, -x / fadeWidth)) : x < 0 ? 1 : 0;
  const keys = [{ offset: 0, value: at(fromX) }];
  if (toX !== fromX) {
    const crossings = [0, -fadeWidth]
      .map((x) => ({ offset: (x - fromX) / (toX - fromX), value: at(x) }))
      .filter((k) => k.offset > 0 && k.offset < 1)
      .sort((a, b) => a.offset - b.offset);
    keys.push(...crossings);
  }
  keys.push({ offset: 1, value: at(toX) });
  return keys;
}

/**
 * The right edge's strength over a run, for a card whose drawn right end
 * (`x + w`) crosses the column's right edge (x = rowWidth) at either end: how
 * far that end is past the edge, over the fade width, clamped to 0..1. The
 * mirror of `edgeLeftKeys`: nothing while the card rests on the edge, full once
 * it is a fade width past, on the run's own easing so it follows the card.
 */
export function edgeRightKeys(
  fromRight: number,
  toRight: number,
  rowWidth: number,
  fadeWidth: number,
): { offset: number; value: number }[] {
  const at = (r: number) =>
    fadeWidth > 0
      ? Math.min(1, Math.max(0, (r - rowWidth) / fadeWidth))
      : r > rowWidth
        ? 1
        : 0;
  const keys = [{ offset: 0, value: at(fromRight) }];
  if (toRight !== fromRight) {
    const crossings = [rowWidth, rowWidth + fadeWidth]
      .map((r) => ({
        offset: (r - fromRight) / (toRight - fromRight),
        value: at(r),
      }))
      .filter((k) => k.offset > 0 && k.offset < 1)
      .sort((a, b) => a.offset - b.offset);
    keys.push(...crossings);
  }
  keys.push({ offset: 1, value: at(toRight) });
  return keys;
}

/**
 * Whether a run takes the card's drawn right edge past the column's right edge
 * (x = rowWidth) at either end: it crosses that edge, so it carries the right
 * edge's column-anchored fade and progressive blur (home-carousel.css) instead
 * of a blur over the whole card. The drawn edge is `x + w` (the pose's width,
 * not the wider box a moving card is laid out in).
 */
export function crossesRight(
  e: Pick<Entity, "from" | "to">,
  rowWidth: number,
): boolean {
  return Math.max(e.from.x + e.from.w, e.to.x + e.to.w) > rowWidth + 0.5;
}

/**
 * How much longer a step runs for each slot past the first. A step of two or
 * three moves the incoming card 1.25x / 1.38x as far as a step of one in the
 * same time, so its peak speed was that much higher and read as a lurch. At
 * +15% per extra slot the far steps peak within ~10% of a one-slot step.
 */
export const FAR_STEP_STRETCH = 0.15;

/** The run time of a step of `k` slots: one slot (either way) keeps `base`. */
export function stepDuration(base: number, k: number): number {
  const extra = Math.max(0, Math.abs(k) - 1);
  return Math.round(base * (1 + FAR_STEP_STRETCH * extra));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * The most two drawn cards overlap, in px, counting only what is inside the row
 * (a card parked past an end is clipped away, so it cannot stack on anything).
 */
export function worstOverlap(g: Geometry, entities: Entity[]): number {
  let worst = 0;

  for (let i = 0; i < entities.length; i++) {
    const a = entities[i].from;
    const a0 = Math.max(0, a.x);
    const a1 = Math.min(g.rowWidth, a.x + a.w);
    if (a1 <= a0) continue;

    for (let j = i + 1; j < entities.length; j++) {
      const b = entities[j].from;
      const b0 = Math.max(0, b.x);
      const b1 = Math.min(g.rowWidth, b.x + b.w);
      if (b1 <= b0) continue;

      worst = Math.max(worst, Math.min(a1, b1) - Math.max(a0, b0));
    }
  }

  return worst;
}

/** Overlap (px) tolerated between two cards before a plan counts as stacked. */
export const STACK_TOLERANCE = 1;

/**
 * Whether a plan keeps every visible card in its own place on every frame.
 * Both ends of every card are a fixed pose and all cards share one progress, so
 * a card's edge is a straight line in that progress; sampling it finely is
 * enough to catch any crossing. A retarget from a card caught mid-flight can
 * send two copies of the same card, or a card and a seam copy, through each
 * other (the cards "stack"); the caller then finishes the run it is in and
 * plans from rest instead (pf-3x9.54).
 */
export function planIsClean(g: Geometry, planned: Entity[]): boolean {
  const frames = 48;

  // No card sweeps the whole row: the furthest a card ever travels is from the
  // waiting place at one end to the slot at the other.
  const longest = g.rowWidth + g.gap + 0.5;
  if (planned.some((e) => Math.abs(e.to.x - e.from.x) > longest)) return false;

  for (let i = 0; i <= frames; i++) {
    const p = i / frames;
    const sample = planned.map((e) => ({
      ...e,
      from: { x: lerp(e.from.x, e.to.x, p), w: lerp(e.from.w, e.to.w, p) },
    }));
    if (worstOverlap(g, sample) > STACK_TOLERANCE) return false;
  }

  return true;
}

/**
 * Plans a step of `k` from the cards as drawn (`current`). If that plan would
 * stack cards, the run in flight is finished instead (`rest`: the cards where
 * the run was taking them; null when `current` already is rest) and the step
 * starts from there; `snapped` says so.
 * A step from rest never stacks, so any sequence of presses stays clean.
 */
export function planStep(
  g: Geometry,
  n: number,
  prevOffset: number,
  k: number,
  current: Entity[],
  rest: Entity[] | null,
): { planned: Entity[]; snapped: boolean } {
  const planned = retarget(g, n, prevOffset, k, current);
  if (!rest || planIsClean(g, planned)) {
    return { planned, snapped: false };
  }

  return { planned: retarget(g, n, prevOffset, k, rest), snapped: true };
}

/** Every entity as it looks `elapsed` ms into a run of `duration`. */
export function sampleEntities(
  entities: Entity[],
  elapsed: number,
  duration: number,
  ease: Ease,
): Entity[] {
  const p = ease(clamp01(elapsed / duration));

  return entities.map((e) => ({
    ...e,
    from: { x: lerp(e.from.x, e.to.x, p), w: lerp(e.from.w, e.to.w, p) },
  }));
}

/**
 * How fast the lead card of a retarget is drawn moving toward where the new
 * plan sends it, as a multiple of travel per run-duration (`retargetEase`'s
 * `rate`). The lead card is the visible one with the furthest to go: it carries
 * the eye, and the one shared curve can match only one speed. (A fit
 * across every card was tried: it settles between them and leaves the lead card
 * 25-65% off its drawn speed at the click.) `running` is the run in flight (null
 * at rest: nothing moves, so 0). A card moving away from its new target gives
 * 0: it cannot be continued without overshooting.
 */
export function leadRate(
  running: {
    entities: Entity[];
    elapsed: number;
    duration: number;
    ease: Ease;
  } | null,
  planned: Entity[],
  nextDuration: number,
  rowWidth: number,
): number {
  if (!running || running.elapsed >= running.duration) return 0;

  const at = (elapsed: number) =>
    sampleEntities(running.entities, elapsed, running.duration, running.ease);
  const now = at(running.elapsed);
  const soon = at(Math.min(running.elapsed + 1, running.duration));
  const inside = (p: Pose) => p.x < rowWidth && p.x + p.w > 0;

  let lead = 0;
  let rate = 0;

  for (const e of planned) {
    // A card out of sight at both ends has nothing to continue.
    if (!inside(e.from) && !inside(e.to)) continue;

    const was = now.find((o) => entityKey(o) === entityKey(e));
    const next = soon.find((o) => entityKey(o) === entityKey(e));
    if (!was || !next) continue;

    // The card's two edges are what the eye follows, and a card that grows
    // moves them at different speeds: take whichever edge has furthest to go.
    const vx = next.from.x - was.from.x;
    const vr = vx + (next.from.w - was.from.w);
    const edges = [
      { travel: e.to.x - e.from.x, speed: vx },
      { travel: e.to.x + e.to.w - (e.from.x + e.from.w), speed: vr },
    ];

    for (const { travel, speed } of edges) {
      if (Math.abs(travel) <= lead) continue;
      lead = Math.abs(travel);
      // Drawn speed toward the new target, per new run-duration.
      rate = (speed * Math.sign(travel) * nextDuration) / lead;
    }
  }

  return rate > 0 ? rate : 0;
}

/**
 * The row mask's strength over a run, from where the cards are: how far the
 * card most past the column's left edge is, over the fade width, so it is 0
 * while every card sits inside the column and full once one is a fade width
 * past it. The strength follows the position, not the clock, so it is never
 * held on over a card that has already arrived (pf-3x9.65: the mask used to
 * hold full for 30% of the run and melted the arriving card's first letters).
 * Keyframes are in progress units: put them on an animation with the run's own
 * easing. Only a card with something still drawn inside the column counts.
 */
export const MASK_SLIVER = 16;

export function leftMaskKeys(
  entities: Entity[],
  fadeWidth: number,
  samples = 32,
): { offset: number; value: number }[] {
  const keys: { offset: number; value: number }[] = [];

  // Where a card's edges cross the fade's own marks are where the strength
  // changes slope: key them exactly, so a run that spends its last few percent
  // easing in (most of its time) is not left to the sample spacing.
  const marks = new Set<number>();
  for (let i = 0; i <= samples; i++) marks.add(i / samples);
  const cross = (a: number, b: number, at: number) => {
    const p = (at - a) / (b - a);
    if (b !== a && p > 0 && p < 1) marks.add(p);
  };
  for (const e of entities) {
    const r0 = e.from.x + e.from.w;
    const r1 = e.to.x + e.to.w;
    cross(e.from.x, e.to.x, 0);
    cross(e.from.x, e.to.x, -fadeWidth);
    cross(r0, r1, 0);
    cross(r0, r1, MASK_SLIVER);
  }

  for (const p of [...marks].sort((a, b) => a - b)) {
    let strength = 0;

    for (const e of entities) {
      const x = lerp(e.from.x, e.to.x, p);
      const w = lerp(e.from.w, e.to.w, p);
      if (x >= 0 || x + w <= 0) continue;
      // How far past the edge it is, times how much of it is still drawn: the
      // last sliver of a card that has all but left must not keep the mask on,
      // or the card arriving right behind it is dimmed for nothing.
      const past = fadeWidth > 0 ? Math.min(1, -x / fadeWidth) : 1;
      const drawn = Math.min(1, (x + w) / MASK_SLIVER);
      strength = Math.max(strength, past * drawn);
    }

    keys.push({ offset: p, value: Math.round(strength * 1000) / 1000 });
  }

  return keys;
}
