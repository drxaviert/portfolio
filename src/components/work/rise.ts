import { animate } from "motion/react";
import { cubicBezier, parseBezier } from "@/components/home/carousel/carousel-math";
import type { Bezier } from "@/components/home/carousel/carousel-math";
import { DOCK_SELECTOR, SLOT_SELECTOR } from "@/components/nav/nav-flight";

/**
 * The rise open (prototype, pf-3x9.124): the drawer rises from below the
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

export type OpenMode = "capsule" | "rise";
export type RiseVariant = "A" | "B" | "C";

export const OPEN_MODES: OpenMode[] = ["capsule", "rise"];
export const RISE_VARIANTS: RiseVariant[] = ["A", "B", "C"];

/** The panel's scale at its start: about 85% of its rest size. */
export const RISE_SCALE = 0.97;
/** The air kept between the nav's ends and the panel's edges at the start, css px. */
const NAV_MARGIN = 12;
/** The grow begins this far into the rise (0..1) and ends with it. */
export const GROW_START = 0;
/** Sampled keyframes for the counter-scaled radius. */
const GROW_STEPS = 24;

/** Each variant is a duration token and an ease token, resolved at run time. */
const VARIANT_TOKENS: Record<RiseVariant, { duration: string; ease: string }> =
  {
    /* The reference (cathydolle.com) settles over ~1.0-1.4s on an expo-like
       curve: fast start, long soft tail. A = the closest token pair: the
       longest duration token with the expo-out curve. */
    A: { duration: "--duration-long-4", ease: "--ease-expo-out" },
    B: { duration: "--duration-long-4", ease: "--ease-emphasized-decelerate" },
    C: { duration: "--duration-long-3", ease: "--ease-emphasized-decelerate" },
  };

const MODE_KEY = "work-open-mode";
const VARIANT_KEY = "work-rise-timing";
const CHANGE_EVENT = "work-rise-config";

function readStored<T extends string>(
  key: string,
  param: string,
  allowed: readonly T[],
  fallback: T,
): T {
  if (typeof window === "undefined") return fallback;

  try {
    const fromUrl = new URLSearchParams(window.location.search).get(param);
    if (fromUrl && (allowed as readonly string[]).includes(fromUrl)) {
      // The URL wins and is remembered; later cycling rewrites the URL.
      if (window.localStorage.getItem(`${key}:url`) !== fromUrl) {
        window.localStorage.setItem(key, fromUrl);
        window.localStorage.setItem(`${key}:url`, fromUrl);
      }
      return fromUrl as T;
    }

    const stored = window.localStorage.getItem(key);
    if (stored && (allowed as readonly string[]).includes(stored)) {
      return stored as T;
    }
  } catch {
    // Storage blocked: the default stands.
  }

  return fallback;
}

export function readOpenMode(): OpenMode {
  return readStored(MODE_KEY, "open", OPEN_MODES, "capsule");
}

export function readRiseVariant(): RiseVariant {
  return readStored(VARIANT_KEY, "rt", RISE_VARIANTS, "A");
}

function write(key: string, param: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
    window.localStorage.setItem(`${key}:url`, value);
    const url = new URL(window.location.href);
    url.searchParams.set(param, value);
    window.history.replaceState(window.history.state, "", url);
  } catch {
    // Storage or history blocked: the in-memory read next time falls back.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function cycleOpenMode(): OpenMode {
  const next = OPEN_MODES[(OPEN_MODES.indexOf(readOpenMode()) + 1) % 2];
  write(MODE_KEY, "open", next);
  return next;
}

export function cycleRiseVariant(): RiseVariant {
  const next =
    RISE_VARIANTS[(RISE_VARIANTS.indexOf(readRiseVariant()) + 1) % 3];
  write(VARIANT_KEY, "rt", next);
  return next;
}

/* ------------------------- diagnostics + rm=off ---------------------------- */

const RM_KEY = "work-rm";

/**
 * Dev-only preview switch: `?rm=off` makes the drawer's own open/close ignore
 * the OS "reduce motion" setting (persisted; `?rm=on` clears it). It never
 * changes the OS setting and does nothing in production.
 */
export function readRmOff(): boolean {
  if (process.env.NODE_ENV === "production" || typeof window === "undefined") {
    return false;
  }
  try {
    const q = new URLSearchParams(window.location.search).get("rm");
    if (q === "off") window.localStorage.setItem(RM_KEY, "off");
    if (q === "on") window.localStorage.removeItem(RM_KEY);

    return window.localStorage.getItem(RM_KEY) === "off";
  } catch {
    return false;
  }
}

/** The OS reduced-motion value, as the drawer should act on it. */
export function drawerReduce(os: boolean | null | undefined): boolean {
  return Boolean(os) && !readRmOff();
}

export type OpenPath = { path: string; reason: string };
let lastOpen: OpenPath = { path: "none yet", reason: "" };

/** Which open actually ran (and why not the rise), for the label. */
export function noteOpenPath(path: string, reason = ""): void {
  lastOpen = { path, reason };
  if (typeof window !== "undefined") window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function readOpenPath(): OpenPath {
  return lastOpen;
}

export function subscribeRiseConfig(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => window.removeEventListener(CHANGE_EVENT, onChange);
}

export type RiseTiming = { seconds: number; ease: Bezier };

function token(name: string): string {
  return getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
}

/** The open's duration and curve for the chosen variant, from the CSS tokens. */
export function riseTiming(variant: RiseVariant = readRiseVariant()): RiseTiming {
  const tokens = VARIANT_TOKENS[variant];
  const raw = token(tokens.duration);
  const seconds = raw.endsWith("ms") ? parseFloat(raw) / 1000 : parseFloat(raw);

  return {
    seconds: Number.isFinite(seconds) && seconds > 0 ? seconds : 0.8,
    ease: parseBezier(token(tokens.ease)) ?? [0.4, 0, 0.2, 1],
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
  return span > 1
    ? Math.max(window.innerHeight / layerZoom(panel) + 2, span + 1)
    : null;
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

  const need = (slot.getBoundingClientRect().width + NAV_MARGIN * 2) / restWidth;

  return Math.min(Math.max(RISE_SCALE, need), 0.98);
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
 * The grow's frames, sampled over the whole flight (`total` seconds, the grow
 * itself starting `delay` seconds in). The individual `scale` property is
 * applied outside the panel's `transform`, so it also scales the flight's y
 * translation: the panel would sit (1 - s) * y short of where the nav is
 * carried. The `translate` property is applied outside `scale`, so each frame
 * adds that shortfall back and the panel's top is exactly rest + y, the number
 * the nav rides on. The radius is painted through the scale; dividing it keeps
 * the corner the rest radius at every frame.
 */
function growKeyframes(
  from: number,
  to: number,
  ease: Bezier,
  radius: number,
  delay: number,
  total: number,
  y: { from: number; to: number },
): Keyframe[] {
  const fn = cubicBezier(...ease);
  const lead = total > 0 ? Math.min(delay / total, 1) : 0;

  return Array.from({ length: GROW_STEPS + 1 }, (_, i) => {
    const t = i / GROW_STEPS;
    const g = t <= lead ? 0 : (t - lead) / Math.max(1 - lead, 1e-6);
    const s = from + (to - from) * fn(Math.min(g, 1));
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
 * Start the grow: `from` -> `to` over `seconds`, the scale starting `delay`
 * seconds in, alongside a flight that moves y `y.from` -> `y.to` on the same
 * timing. Web Animations only, so the speed slider's playbackRate reaches it.
 */
export function startGrow(
  panel: HTMLElement,
  from: number,
  to: number,
  timing: RiseTiming,
  delay: number,
  y: { from: number; to: number },
): Animation {
  const players_ = playersOf(panel);
  players_.grow?.cancel();

  const radius = restRadius(panel);
  const grow = panel.animate(
    growKeyframes(from, to, timing.ease, radius, delay, timing.seconds, y),
    { duration: timing.seconds * 1000, easing: "linear", fill: "both" },
  );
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
  const transform = getComputedStyle(panel).transform;
  if (!transform || transform === "none") return 0;

  try {
    return new DOMMatrixReadOnly(transform).m42;
  } catch {
    return 0;
  }
}
