import { animate, releaseElement } from "motion/react";
import { moveNav } from "@/components/nav/nav-flight";
import type { NavFlightTiming } from "@/components/nav/nav-flight";
import { CAROUSEL_EASE, CAROUSEL_OPEN_S } from "./carousel-step";

/**
 * The camera-pan primitive (pf-3x9.119, prototype).
 *
 * Opening the drawer is one camera move: the homepage and the nav slide up by
 * the nav's own travel (home row to the drawer's row) while the drawer panel
 * rises into place on the same clock. Closing is the same move reversed. The
 * pan distance is never a number here: it is measured live from where the nav
 * dock paints in each state, so a resize or a different --fit needs no case.
 *
 * Every part runs through `panFlight`: three targets (home content, nav, panel),
 * one timing, one measured distance. A reversal reads each target's live
 * translate and continues from there.
 */

export type PanVariant = "capsule" | "below" | "grow";

export const PAN_VARIANTS: readonly PanVariant[] = ["capsule", "below", "grow"];
const STORAGE_KEY = "work-pan";

/**
 * The timing of a variant, open and close. `below` keeps the drawer's own
 * carousel step. `grow` reads the standard motion tokens (globals.css, see
 * docs/design-system/motion-tokens.md) from :root at run time, so a token
 * change flows through with no copied number:
 *   open   --duration-medium-8 (700ms) on --ease-emphasized-decelerate
 *   close  --duration-long-1 (400ms) on --ease-default
 * (Continuity on a large surface: medium-* to long-*, an entrance within 700ms,
 * the drawer's close on --ease-default.) The content entrance reads the same
 * open pair through CSS (drawer-shell.css, html[data-pan="grow"]).
 */
export const GROW_CLOSE_TOKENS = {
  duration: "--duration-long-1",
  ease: "--ease-default",
} as const;

/**
 * The grow open's three candidate token pairs (?growt=A|B|C), one source for
 * the JS flights and the CSS content entrance (setGrowTokens writes them to
 * :root as var() references).
 *   A  --duration-long-4 (1000ms) on --ease-emphasized-decelerate
 *   B  --duration-long-4 (1000ms) on --ease-emphasized-standard
 *   C  --duration-long-3 (800ms)  on --ease-calm
 * C is the pick: --ease-calm leaves at zero velocity and does not front-load
 * the 730px travel (the doc's curve for the long entrances), and 800ms keeps
 * the pan readable without the drag of 1000ms.
 */
export type GrowOption = "A" | "B" | "C";
export const GROW_OPTIONS: readonly GrowOption[] = ["A", "B", "C"];
export const GROW_OPEN_TOKENS: Record<
  GrowOption,
  { duration: string; ease: string }
> = {
  A: { duration: "--duration-long-4", ease: "--ease-emphasized-decelerate" },
  B: { duration: "--duration-long-4", ease: "--ease-emphasized-standard" },
  C: { duration: "--duration-long-3", ease: "--ease-calm" },
};
const GROWT_KEY = "work-growt";

export function readGrowOption(): GrowOption {
  if (typeof window === "undefined") return "C";

  const param = new URLSearchParams(window.location.search).get("growt");
  const upper = param?.toUpperCase();

  if (upper && (GROW_OPTIONS as readonly string[]).includes(upper)) {
    window.localStorage.setItem(GROWT_KEY, upper);
    return upper as GrowOption;
  }

  const stored = window.localStorage.getItem(GROWT_KEY);

  return (GROW_OPTIONS as readonly string[]).includes(stored ?? "")
    ? (stored as GrowOption)
    : "C";
}

export function writeGrowOption(option: GrowOption): void {
  window.localStorage.setItem(GROWT_KEY, option);
  setGrowTokens();
  window.dispatchEvent(new Event("work-pan-change"));
}

/** Point the open's CSS custom properties at the chosen token pair. */
export function setGrowTokens(): void {
  const tokens = GROW_OPEN_TOKENS[readGrowOption()];
  const root = document.documentElement.style;

  root.setProperty("--wd-pan-duration", `var(${tokens.duration})`);
  root.setProperty("--wd-pan-ease", `var(${tokens.ease})`);
}

/**
 * The scale the grow starts from and the close returns to (?gscale=, persisted
 * like the other switches). Default 0.85.
 */
export const GROW_SCALES = [0.8, 0.85, 0.9] as const;
const GSCALE_KEY = "work-gscale";

export function readGrowScale(): number {
  if (typeof window === "undefined") return 0.85;

  const param = Number.parseFloat(
    new URLSearchParams(window.location.search).get("gscale") ?? "",
  );

  if ((GROW_SCALES as readonly number[]).includes(param)) {
    window.localStorage.setItem(GSCALE_KEY, String(param));
    return param;
  }

  const stored = Number.parseFloat(
    window.localStorage.getItem(GSCALE_KEY) ?? "",
  );

  return (GROW_SCALES as readonly number[]).includes(stored) ? stored : 0.85;
}

export function writeGrowScale(scale: number): void {
  window.localStorage.setItem(GSCALE_KEY, String(scale));
  window.dispatchEvent(new Event("work-pan-change"));
}

/**
 * The share of the open (and of the close, mirrored) in which the panel's
 * opacity changes: 1 within the first 30% of the open, 0 in the last 30% of
 * the close, so the panel reads as growing, not fading. A fraction of the
 * pan's own duration, never a time of its own.
 */
const OPACITY_SHARE = 0.3;

/** The panel's rest corner radius, read once while nothing animates it. */
let restRadius: number | null = null;

function panelRestRadius(panel: HTMLElement): number {
  if (restRadius === null) {
    const r = Number.parseFloat(getComputedStyle(panel).borderTopLeftRadius);
    restRadius = Number.isFinite(r) ? r : 0;
  }

  return restRadius;
}

/**
 * Where the grow scales from: the nav's centre, in the panel's own css px.
 * The nav sits at the top centre of the panel, so the panel grows out of it.
 */
let originCache: { w: number; h: number; value: string } | null = null;

function navOrigin(panel: HTMLElement): string {
  // A running nav flight overrides the inline reset below, so a measure taken
  // mid-flight reads a moving nav. The origin only changes with the viewport.
  if (
    originCache &&
    originCache.w === window.innerWidth &&
    originCache.h === window.innerHeight
  ) {
    return originCache.value;
  }

  const nav = dock();
  const layer = panel.closest<HTMLElement>(".wd-expand-layer");
  if (!nav || !layer) return "50% 0";

  const zoom = layerZoom(panel);
  const state = nav.dataset.navState;
  const transform = nav.style.transform;

  nav.style.transform = "none";
  nav.dataset.navState = "reader";
  const rect = nav.getBoundingClientRect();
  if (state) nav.dataset.navState = state;
  nav.style.transform = transform;

  const layerRect = layer.getBoundingClientRect();
  const x =
    (rect.left + rect.width / 2 - layerRect.left) / zoom - panel.offsetLeft;
  const y =
    (rect.top + rect.height / 2 - layerRect.top) / zoom - panel.offsetTop;

  const value = `${x}px ${y}px`;
  originCache = { w: window.innerWidth, h: window.innerHeight, value };

  return value;
}

const KEYWORD_EASE: Record<string, NavFlightTiming["ease"]> = {
  ease: [0.25, 0.1, 0.25, 1],
  "ease-out": [0, 0, 0.58, 1],
  "ease-in": [0.42, 0, 1, 1],
  "ease-in-out": [0.42, 0, 0.58, 1],
};

function readToken(name: string): string {
  return getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
}

/** A CSS time token ("700ms" or "0.7s") in seconds. */
export function parseTime(value: string): number {
  const n = Number.parseFloat(value);

  return value.endsWith("ms") ? n / 1000 : n;
}

/** A CSS easing token as motion takes it: a bezier, or a keyword's bezier. */
export function parseEase(value: string): NavFlightTiming["ease"] {
  const match = /^cubic-bezier\(([^)]+)\)$/.exec(value);

  if (match) {
    const n = match[1].split(",").map((part) => Number.parseFloat(part));
    if (n.length === 4 && n.every(Number.isFinite)) {
      return n as [number, number, number, number];
    }
  }

  return KEYWORD_EASE[value] ?? [0.25, 0.1, 0.25, 1];
}

export function panTiming(
  variant: PanVariant,
  dir: "open" | "close",
): NavFlightTiming {
  if (variant !== "grow") {
    return { duration: CAROUSEL_OPEN_S, ease: CAROUSEL_EASE };
  }

  if (dir === "open") {
    setGrowTokens();

    return {
      duration: parseTime(readToken("--wd-pan-duration")),
      ease: parseEase(readToken("--wd-pan-ease")),
    };
  }

  return {
    duration: parseTime(readToken(GROW_CLOSE_TOKENS.duration)),
    ease: parseEase(readToken(GROW_CLOSE_TOKENS.ease)),
  };
}

/** The panel's pose at the moment a reopen interrupts a close (grow). */
let resumePose: { opacity: number; scale: number; radius: number } | null =
  null;

export function rememberResumePose(panel: HTMLElement | null): void {
  if (!panel || typeof DOMMatrix === "undefined") {
    resumePose = null;
    return;
  }

  const style = getComputedStyle(panel);
  const t = style.transform;

  resumePose = {
    opacity: Number.parseFloat(style.opacity),
    scale: t && t !== "none" ? new DOMMatrix(t).a : 1,
    radius: Number.parseFloat(style.borderTopLeftRadius),
  };
}

/** The variant: `?pan=` wins and is remembered; otherwise the remembered one. */
export function readPanVariant(): PanVariant {
  if (typeof window === "undefined") return "capsule";

  const param = new URLSearchParams(window.location.search).get("pan");

  if (param && (PAN_VARIANTS as readonly string[]).includes(param)) {
    window.localStorage.setItem(STORAGE_KEY, param);
    return param as PanVariant;
  }

  const stored = window.localStorage.getItem(STORAGE_KEY);

  return (PAN_VARIANTS as readonly string[]).includes(stored ?? "")
    ? (stored as PanVariant)
    : "capsule";
}

export function writePanVariant(variant: PanVariant): void {
  window.localStorage.setItem(STORAGE_KEY, variant);
  window.dispatchEvent(new Event("work-pan-change"));
}

/** The pan only exists on the desktop composition (the mobile gate covers <768). */
export function panActive(reduce: boolean): PanVariant | null {
  if (reduce || typeof window === "undefined") return null;
  if (window.innerWidth < 768) return null;

  const variant = readPanVariant();

  return variant === "capsule" ? null : variant;
}

function dock(): HTMLElement | null {
  return document.querySelector<HTMLElement>("[data-nav-dock]");
}

function homeContent(): HTMLElement | null {
  return (
    document
      .querySelector<HTMLElement>("[data-home-frame]")
      ?.closest<HTMLElement>("main") ?? null
  );
}

/**
 * Painted px the nav travels moving into `to`, positive when it moves up.
 * Read by switching the state with no paint between, then putting it back.
 */
export function navTravel(to: "home" | "reader"): number {
  const el = dock();
  if (!el) return 0;

  const state = el.dataset.navState;
  const transform = el.style.transform;
  const from = el.getBoundingClientRect().top;

  el.style.transform = "none";
  el.dataset.navState = to;
  const target = el.getBoundingClientRect().top;
  if (state) el.dataset.navState = state;
  el.style.transform = transform;

  return from - target;
}

/** The live translateY of an element, in its own css px. */
function liveY(el: HTMLElement | null): number {
  if (!el) return 0;
  const transform = getComputedStyle(el).transform;

  return transform && transform !== "none" ? new DOMMatrix(transform).m42 : 0;
}

/** Layer scale (--fit): the panel's css px are this fraction of painted px. */
function layerZoom(panel: HTMLElement): number {
  const layer = panel.closest<HTMLElement>(".wd-expand-layer");

  return layer && layer.offsetWidth > 0
    ? layer.getBoundingClientRect().width / layer.offsetWidth
    : 1;
}

/** Home content's running pan, cleared on settle. */
let homeFlight: ReturnType<typeof animate> | null = null;

export function releaseHome(): void {
  homeFlight?.stop();
  homeFlight = null;

  const el = homeContent();
  if (!el) return;

  releaseElement(el);
  el.style.removeProperty("transform");
}

/** Releases the home content once its own flight lands, never a newer one. */
function settleHome(flight: ReturnType<typeof animate> | null): void {
  void flight?.finished.then(
    () => {
      if (homeFlight === flight) releaseHome();
    },
    () => undefined,
  );
}

/**
 * Home content rides motion's own pipeline, like the panel and the nav, so
 * the three share one clock and one curve to the frame.
 */
function panHome(
  from: number,
  to: number,
  timing: NavFlightTiming,
): ReturnType<typeof animate> | null {
  const el = homeContent();
  releaseHome();
  if (!el) return null;

  releaseElement(el);
  const flight = animate(el, { y: [from, to] }, timing);
  homeFlight = flight;

  return flight;
}

export type PanFlight = {
  /** The panel's animation: what the drawer machine stops, completes, awaits. */
  flight: ReturnType<typeof animate>;
  nav: Promise<void>;
};

/**
 * Open: home and nav go up by the nav's travel, the panel arrives.
 *  below  the panel starts that far down (rest + travel) and rises with them.
 *  grow   the panel starts at the rest place and grows in about the nav row.
 */
export function openPan(
  panel: HTMLElement,
  variant: PanVariant,
): PanFlight | null {
  const travel = navTravel("reader");
  if (travel < 1) return null;

  const zoom = layerZoom(panel);
  const radius = panelRestRadius(panel);
  const origin = variant === "grow" ? navOrigin(panel) : "left top";
  releaseElement(panel);
  panel.style.transformOrigin = origin;

  // Home rides up with the nav; it starts where the visitor left it.
  const timing = panTiming(variant, "open");
  const flight = panHome(liveY(homeContent()), -travel, timing);
  settleHome(flight);

  // A reopen during a close starts the grow from the pose the close reached.
  const start = readGrowScale();
  const from = resumePose ?? {
    opacity: 0,
    scale: start,
    radius: radius / start,
  };
  resumePose = null;
  let panelFlight: ReturnType<typeof animate>;

  if (variant === "grow") {
    // Opacity is in by the first 30% of the open; the scale and the counter-
    // scaled corner radius ride the whole pan, on its timing.
    void animate(
      panel,
      { opacity: [from.opacity, 1] },
      {
        ...timing,
        duration: timing.duration * OPACITY_SHARE,
      },
    );
    panelFlight = animate(
      panel,
      {
        scale: [from.scale, 1],
        borderRadius: [`${from.radius}px`, `${radius}px`],
      },
      timing,
    );
  } else {
    panelFlight = animate(panel, { y: [travel / zoom, 0] }, timing);
  }

  return {
    flight: panelFlight,
    nav: moveNav("reader", "flip", timing),
  };
}

/**
 * Close: the reverse. Targets continue from their live translate, so a close
 * during the open reverses from where each one is, over the share of the
 * distance that is left.
 */
export function closePan(
  panel: HTMLElement,
  variant: PanVariant,
): PanFlight | null {
  const travel = -navTravel("home");
  if (travel < 1) return null;

  const zoom = layerZoom(panel);
  const homeNow = liveY(homeContent());
  // At rest the home content is untransformed: the close starts one travel up.
  const home = homeFlight ? homeNow : -travel;
  const panelNow = liveY(panel) * zoom;
  // The share of the distance still to cover: a close during the open is short.
  const share = Math.min(1, Math.max(0.35, -home / travel));
  const base = panTiming(variant, "close");
  const timing = { ...base, duration: base.duration * share };
  rememberResumePose(panel);
  const radius = panelRestRadius(panel);
  const live = resumePose ?? { opacity: 1, scale: 1, radius };
  resumePose = null;

  releaseElement(panel);
  panel.style.transformOrigin =
    variant === "grow" ? navOrigin(panel) : "left top";

  const flight = panHome(home, 0, timing);
  settleHome(flight);

  let panelFlight: ReturnType<typeof animate>;

  if (variant === "grow") {
    // The mirror of the open: opacity holds, then goes in the last 30%.
    const end = readGrowScale();
    void animate(
      panel,
      { opacity: [live.opacity, 0] },
      {
        ...timing,
        delay: timing.duration * (1 - OPACITY_SHARE),
        duration: timing.duration * OPACITY_SHARE,
      },
    );
    panelFlight = animate(
      panel,
      {
        scale: [live.scale, end],
        borderRadius: [`${live.radius}px`, `${radius / end}px`],
      },
      timing,
    );
  } else {
    panelFlight = animate(
      panel,
      { y: [panelNow / zoom, travel / zoom] },
      timing,
    );
  }

  return { flight: panelFlight, nav: moveNav("home", "flip", timing) };
}
