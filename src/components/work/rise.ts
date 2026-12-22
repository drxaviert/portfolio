import { animate } from "motion/react";
import {
  cubicBezier,
  parseBezier,
} from "@/components/home/carousel/carousel-math";
import type { Bezier } from "@/components/home/carousel/carousel-math";
import { mq } from "@/lib/breakpoints";
import { DOCK_SELECTOR, SLOT_SELECTOR } from "@/components/nav/nav-flight";

/**
 * The rise open (pf-3x9.124), the drawer's only desktop open and close: the drawer rises from below the
 * viewport carrying the nav, and grows to rest while it rises.
 *
 * One primitive, driven by config. The panel's pose is two numbers, `y` (its
 * offset from rest, which is also the nav's carry clock: nav-dock.tsx
 * startCarry) and `s` (uniform scale about the top-centre, with the radius
 * counter-scaled so the corners stay the rest radius). Open and close are the
 * same move in two directions; a reversal starts from the live pose.
 *
 * Every number is derived at run time (the nav's two rows, the rest box, the
 * layer's fit), and the timing is read from the design tokens (motion-tokens.md).
 */

/**
 * The panel's scale at its start. A pose a hair under rest, so the drawer settles
 * into place as it rises (the reference's inner settle) instead of sliding as a
 * flat sheet.
 */
export const RISE_SCALE = 0.97;
/** The air kept between the nav's ends and the panel's edges at the start, css px. */
const NAV_MARGIN = 12;
/** The widest start scale, so the panel still visibly grows. */
const MAX_START_SCALE = 0.98;
/** Sampled keyframes for the counter-scaled radius. */
const GROW_STEPS = 24;

export type RiseTiming = { seconds: number; ease: Bezier };

/**
 * The open's timing, as the two design tokens it is built from (timing B):
 * motion-tokens.md "drawer curves as built". Read at run time, so a token edit
 * moves the drawer with no code change.
 */
const OPEN_DURATION_TOKEN = "--duration-long-4";
const OPEN_EASE_TOKEN = "--ease-emphasized-decelerate";
/** The values used if a token cannot be read (a detached document, a test). */
const FALLBACK: RiseTiming = { seconds: 1, ease: [0.23, 1, 0.32, 1] };

function token(name: string): string {
  return getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
}

/** A CSS time ("1000ms", "1s") in seconds, or null when it is not one. */
export function parseSeconds(raw: string): number | null {
  const value = parseFloat(raw);
  if (!Number.isFinite(value) || value <= 0) return null;

  return raw.trim().endsWith("ms") ? value / 1000 : value;
}

/**
 * The open's length when the stylesheet sets one for this viewport, or null: the
 * phone entrance (entrance.css) shortens the panel's flight and the content's
 * arrival in one place. Both opens read it, this one and the capsule's.
 */
export function panelOpenSeconds(panel: HTMLElement): number | null {
  return parseSeconds(
    getComputedStyle(panel).getPropertyValue("--wd-open-duration"),
  );
}

/** The open's duration and curve, from the CSS tokens. */
export function riseTiming(panel?: HTMLElement): RiseTiming {
  return {
    seconds:
      (panel ? panelOpenSeconds(panel) : null) ??
      parseSeconds(token(OPEN_DURATION_TOKEN)) ??
      FALLBACK.seconds,
    ease: parseBezier(token(OPEN_EASE_TOKEN)) ?? FALLBACK.ease,
  };
}

/* -------------------------------- geometry -------------------------------- */

/** The painted-to-layout zoom of the drawer layer (its --fit). */
function layerZoom(panel: HTMLElement): number {
  const layer = panel.closest<HTMLElement>(".wd-expand-layer");
  if (!layer || !layer.offsetWidth) return 1;

  return layer.getBoundingClientRect().width / layer.offsetWidth || 1;
}

/**
 * The distance, in the panel's own css px, between the nav's home row and its
 * row in the drawer: the panel's start offset, because the panel starts with the
 * nav in its top row at the same offset as at rest. Null where the rise cannot
 * run (no home slot, the dock is not at home, no distance): the caller falls
 * back to the capsule open.
 */
export function riseOffset(panel: HTMLElement): number | null {
  const dock = document.querySelector<HTMLElement>(DOCK_SELECTOR);
  const slot = document.querySelector<HTMLElement>(SLOT_SELECTOR);
  if (!dock || !slot) return null;

  // The phone dock is in one place on both sides, over the panel (nav-dock.css):
  // there is nothing to carry. The panel still rises from below the viewport.
  if (window.matchMedia(mq.phoneNav).matches) {
    return window.innerHeight / (layerZoom(panel) || 1) + 2;
  }

  // The dock is aligned to its slot at home (nav-dock.tsx), so the slot is the
  // home row whatever the dock is doing right now.
  const home = slot.getBoundingClientRect();

  const probe = dock.cloneNode(true) as HTMLElement;
  probe.removeAttribute("data-nav-dock");
  probe.removeAttribute("style");
  probe.dataset.navState = "reader";
  probe.style.visibility = "hidden";
  probe.inert = true;
  dock.after(probe);
  const reader = probe.getBoundingClientRect();
  probe.remove();

  const span = (home.top - reader.top) / layerZoom(panel);

  // The panel starts fully below the viewport (its top at or just under the
  // bottom edge), so the travel is longer than the nav's span: the nav sits on
  // the home page until the panel's top reaches its row, then rides up with it
  // (nav-dock startCarry clamps the carry to the span).
  return riseStartOffset(window.innerHeight, layerZoom(panel), span);
}

/**
 * The panel's start offset from rest, css px in its own space: just below the
 * viewport's bottom edge (so the whole panel starts off screen), and never less
 * than the nav's span (so the carry has room to run). Null with no span.
 */
export function riseStartOffset(
  viewportHeight: number,
  zoom: number,
  span: number,
): number | null {
  if (!(span > 1)) return null;

  return Math.max(viewportHeight / (zoom || 1) + 2, span + 1);
}

/**
 * Whether the nav is carried by the panel from this start. The carry rule puts
 * the nav at `min(span, panel edge)` below its drawer row; it is taken only
 * when the nav is already there (within `tolerance` px), so a rise, and a
 * reopen mid-close, are carried from frame one and anything else flies free.
 */
export function carryFromStart(args: {
  span: number;
  edge: number;
  k: number;
  zoom: number;
  delta: number;
  tolerance?: number;
}): boolean {
  const { span, edge, k, zoom, delta, tolerance = 1.5 } = args;
  if (!(span > 0)) return false;

  return Math.abs(Math.min(span, edge * k) * zoom - delta) <= tolerance;
}

/**
 * The scale the rise starts from: RISE_SCALE, raised just enough that the
 * panel, scaled, is still wider than the home nav it carries (the nav is
 * a fixed-width row, the panel shrinks with the viewport, so at narrow widths
 * 0.85 of the panel is narrower than the nav). Below 1 always.
 */
export function riseStartScale(panel: HTMLElement): number {
  const slot = document.querySelector<HTMLElement>(SLOT_SELECTOR);
  if (!slot) return RISE_SCALE;

  const restWidth = panel.offsetWidth * layerZoom(panel);
  if (!restWidth) return RISE_SCALE;

  return startScaleFor(slot.getBoundingClientRect().width, restWidth);
}

/** `riseStartScale` from the two widths (the home nav's, the panel's at rest). */
export function startScaleFor(navWidth: number, restWidth: number): number {
  if (!(restWidth > 0)) return RISE_SCALE;
  const need = (navWidth + NAV_MARGIN * 2) / restWidth;

  return Math.min(Math.max(RISE_SCALE, need), MAX_START_SCALE);
}

/* --------------------------------- players -------------------------------- */

type Players = { grow: Animation | null; cards: Animation[] };
const players = new WeakMap<HTMLElement, Players>();
const cardAnims = new Set<Animation>();

function playersOf(panel: HTMLElement): Players {
  let found = players.get(panel);
  if (!found) {
    found = { grow: null, cards: [] };
    players.set(panel, found);
  }
  return found;
}

function restRadius(panel: HTMLElement): number {
  const held = panel.style.borderRadius;
  panel.style.borderRadius = "";
  const radius = parseFloat(getComputedStyle(panel).borderTopLeftRadius) || 0;
  panel.style.borderRadius = held;
  return radius;
}

/** The scale the panel shows right now (1 when it carries none). */
export function liveScale(panel: HTMLElement): number {
  const value = parseFloat(getComputedStyle(panel).scale);
  return Number.isFinite(value) && value > 0 ? value : 1;
}

/**
 * The grow's frames, sampled over the whole flight (the grow and the flight share one clock). The individual `scale` property is
 * applied outside the panel's `transform`, so it also scales the flight's y
 * translation: the panel would sit (1 - s) * y short of where the nav is
 * carried. The `translate` property is applied outside `scale`, so each frame
 * adds that shortfall back and the panel's top is exactly rest + y, the number
 * the nav rides on. The radius is painted through the scale; dividing it keeps
 * the corner the rest radius at every frame.
 */
export function growKeyframes(
  from: number,
  to: number,
  ease: Bezier,
  radius: number,
  y: { from: number; to: number },
): Keyframe[] {
  const fn = cubicBezier(...ease);
  return Array.from({ length: GROW_STEPS + 1 }, (_, i) => {
    const t = i / GROW_STEPS;
    const s = from + (to - from) * fn(t);
    const offset = y.from + (y.to - y.from) * fn(t);

    return {
      offset: t,
      scale: String(s),
      translate: `0px ${offset * (1 - s)}px`,
      borderRadius: `${radius / s}px`,
    };
  });
}

/**
 * Start the grow: `from` -> `to` over `timing.seconds`, alongside a flight that moves y `y.from` -> `y.to` on the same
 * timing. Web Animations only, so the speed slider's playbackRate reaches it.
 */
export function startGrow(
  panel: HTMLElement,
  from: number,
  to: number,
  timing: RiseTiming,
  y: { from: number; to: number },
): Animation {
  const players_ = playersOf(panel);
  players_.grow?.cancel();

  const radius = restRadius(panel);
  const grow = panel.animate(growKeyframes(from, to, timing.ease, radius, y), {
    duration: timing.seconds * 1000,
    easing: "linear",
    fill: "both",
  });
  players_.grow = grow;
  // The start pose is held by fill: both.
  panel.style.scale = String(to);
  panel.style.translate = `0px ${y.to * (1 - to)}px`;
  panel.style.borderRadius = `${radius / to}px`;

  return grow;
}

/** Freeze the grow where it is and let go of it: the next flight reads the pose. */
export function freezeGrow(panel: HTMLElement): void {
  const state = players.get(panel);
  if (!state?.grow) return;

  const scale = getComputedStyle(panel).scale;
  const radius = getComputedStyle(panel).borderTopLeftRadius;
  const translate = getComputedStyle(panel).translate;
  state.grow.cancel();
  state.grow = null;
  panel.style.scale = scale;
  panel.style.translate = translate;
  panel.style.borderRadius = radius;
}

/** The panel is at rest (or gone): no rise styling is left on it. */
export function clearRise(panel: HTMLElement | null): void {
  if (!panel) return;

  const state = players.get(panel);
  state?.grow?.cancel();
  if (state) state.grow = null;
  panel.style.removeProperty("scale");
  panel.style.removeProperty("translate");
  panel.style.removeProperty("border-radius");
  panel.style.removeProperty("transform-origin");
}

/* ---------------------------------- cards --------------------------------- */

/** The homepage cards under the drawer: the carousel's slots and stacked cards. */
function homeCards(): HTMLElement[] {
  const slots = [...document.querySelectorAll<HTMLElement>("[data-slot]")];
  const stacked = [
    ...document.querySelectorAll<HTMLElement>("[data-work-card]"),
  ].filter((card) => !card.closest("[data-slot]"));

  return [...slots, ...stacked].filter((el) => el.getClientRects().length > 0);
}

function liveOpacity(el: HTMLElement): number {
  const value = parseFloat(getComputedStyle(el).opacity);
  return Number.isFinite(value) ? value : 1;
}

/** Fade the cards to `to` from wherever they are, on the panel's clock. */
export function fadeCards(
  to: 0 | 1,
  seconds: number,
  ease: Bezier,
): Promise<unknown> {
  const css = `cubic-bezier(${ease.join(",")})`;
  const run: Promise<unknown>[] = [];

  for (const el of homeCards()) {
    const from = liveOpacity(el);
    for (const old of [...el.getAnimations()]) {
      if (cardAnims.has(old)) {
        cardAnims.delete(old);
        old.cancel();
      }
    }
    el.style.opacity = String(to);
    if (from === to) continue;

    const fade = el.animate([{ opacity: from }, { opacity: to }], {
      duration: seconds * 1000,
      easing: css,
      fill: "both",
    });
    cardAnims.add(fade);
    run.push(fade.finished.catch(() => undefined));
  }

  return Promise.all(run);
}

/** Put the cards back with no animation (the close landed, or a mode change). */
export function restoreCards(): void {
  for (const a of cardAnims) a.cancel();
  cardAnims.clear();
  for (const el of document.querySelectorAll<HTMLElement>(
    "[data-slot], [data-work-card]",
  )) {
    el.style.removeProperty("opacity");
  }
}

/* ---------------------------------- flight -------------------------------- */

/** The rise's panel flight: `y` is the nav's carry clock, so it stays a plain animation. */
export function riseFlight(
  panel: HTMLElement,
  from: number,
  to: number,
  timing: { seconds: number; ease: Bezier },
): ReturnType<typeof animate> {
  const anim = panel.animate(
    [
      { transform: `translate(0px, ${from}px)` },
      { transform: `translate(0px, ${to}px)` },
    ],
    {
      duration: timing.seconds * 1000,
      easing: `cubic-bezier(${timing.ease.join(", ")})`,
      fill: "both",
    },
  );
  panel.style.transform = `translate(0px, ${to}px)`;

  // The surface the callers use from a Motion animation: `finished`, `stop`
  // (keep the live pose) and `complete`.
  const controls = {
    // Released on finish: the inline transform holds the landing pose until the
    // caller commits it, and no filled animation is left to keep the panel a
    // containing block.
    finished: anim.finished.then(
      () => anim.cancel(),
      () => undefined,
    ),
    then(resolve: () => void) {
      return controls.finished.then(resolve);
    },
    stop() {
      const live = getComputedStyle(panel).transform;
      anim.cancel();
      if (live && live !== "none") panel.style.transform = live;
    },
    complete() {
      anim.finish();
    },
    cancel() {
      anim.cancel();
    },
  };

  return controls as unknown as ReturnType<typeof animate>;
}

/** The panel's live y offset (m42 of its computed transform), 0 when it has none. */
export function liveOffset(panel: HTMLElement): number {
  return matrixOffsetY(getComputedStyle(panel).transform);
}

/** The y translation of a computed `matrix(...)` / `matrix3d(...)`, 0 for none. */
export function matrixOffsetY(transform: string | null | undefined): number {
  if (!transform || transform === "none") return 0;

  const inner = transform.slice(transform.indexOf("(") + 1);
  const numbers = inner.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi)?.map(Number);
  if (!numbers) return 0;
  if (transform.startsWith("matrix3d")) return numbers[13] ?? 0;
  if (transform.startsWith("matrix")) return numbers[5] ?? 0;

  return 0;
}
