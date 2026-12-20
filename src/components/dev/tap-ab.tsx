"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

/**
 * Dev-only A/B switches for the phone carousel's tap flash (pf-3x9.142).
 *
 *   /?tapab=base|video|face|clip|defer|all
 *
 * The variant is kept in sessionStorage for the tab (`?tapab=reset` clears it).
 * Every read is gated by NODE_ENV === "development", so a production build folds
 * all of it to `base` and nothing here ships. `TapAbBadge` shows the active
 * variant and links to the others, for testing on a phone with no URL typing.
 *
 *   video  the arriving main card's <video> mounts after the step settles
 *   face   no new face subtree is created at the step's first commit (the edge
 *          blur copy's face waits for the settle)
 *   clip   `data-clipped` is only set on cards whose crop actually changes
 *   defer  the tap's step() runs one animation frame after the click
 *   all    video + face + clip + defer
 *
 * Round 2 (every variant above still flashed on a tap, a slide did not; the
 * per-frame diff showed a slide promotes every clipped slide to a layer from
 * drag start, `will-change: clip-path`, and a tap never promotes anything):
 *
 *   dragpath    the tap steps through dragBegin + an immediate dragEnd commit
 *               (the exact slide path, no finger)
 *   holdraf     like dragpath, but the release is one frame after the begin
 *               (the held-then-played shape of a slide)
 *   nomask      no row mask-image / clip-path for tap steps
 *   nowill      no will-change anywhere during tap steps
 *   promote     slides on the phone stack carry will-change at rest too
 *   promotestep slides carry will-change: clip-path for the length of a tap step
 *   noblur      no edge-blur filter and no blur-copy keyframes on tap steps
 *   noquench    no data-ring-quench on tap steps
 *   bare        nomask + nowill + noblur + noquench
 *
 * Round 3 (dragpath flashed too, so the motion is not it; what a TOUCH TAP does
 * that a slide and a mouse click do not: compat mouse events + focus + click):
 *
 *   nohoverfx    RingHoverPointer ignores every pointer that is not a mouse, and
 *                every compat mouse event within 800ms of a touch is swallowed
 *                in the capture phase before any listener sees it
 *   noprefetch   the carousel's work links use prefetch={false}
 *   noblurfocus  a tap does not focus the card (mousedown default prevented) and
 *                `.car-slide:focus-within` no longer raises z-index
 *   notouchclick a tap steps from touchend with preventDefault, so the browser
 *                makes no compat mouse events, no focus and no click
 *   touchall     all four
 *
 * Round 4 (owner: "try one version where the content is a plain color"). The
 * one switch point is Face (feature-cards/face.tsx): a plain face mounts no
 * <video>, <img> or <canvas> (so the blur copy, ghost and seam copies, and the
 * server fallback face are all plain too), only a flat colour per title. The
 * title text overlay is kept.
 *
 *   plain       every face is a flat colour block, no media in the carousel
 *   plainbare   plain + no ring frame/glow/surface layers, no box-shadow, no
 *               edge-blur layer, no row/frame/content masks: flat rectangles
 *   plaintouch  plain + notouchclick
 *
 * Round 5 (plainbare did not flash, plain and plaintouch did / did not: the
 * flashing thing is a card decoration). REAL media, normal tap, one decoration
 * removed per variant. A `no*` below is also a feature of plainbare.
 *
 *   nodeco       noring + noblurlayer + noshadow + nomasks (plainbare, real faces)
 *   noring       no RingLayers (ring frame / glow / surface) on the stack cards
 *   noblurlayer  no edge-blur layer (nor its copy) element on the stack
 *   noshadow     box-shadow none on the card hosts
 *   nomasks      mask-image / clip-path none on row, frame, content and clip
 *   ringtouch    ring layers kept; nohoverfx + noblurfocus + notouchclick
 *
 * Round 6 (every single-cause variant flashed; only removing ALL decorations
 * stopped it, so the theory is total compositing/raster cost at the tap). Pure
 * CSS under `(hover: none), (pointer: coarse)` (home-carousel.css tail):
 *
 *   touchlite   phone stack: no ring frame/glow/surface layers (host gets the
 *               fill instead; keyboard focus keeps an outline), no will-change at
 *               rest, the edge-blur layer is only displayed during a step/drag
 *   touchlite2  touchlite + no edge-blur layer at all (mask fade only)
 *   touchlite3  touchlite2 + no per-card box-shadow
 *   prewarm     everything kept; on pointerdown (touch) the row is promoted the
 *               way a drag start does it (will-change on slides, blur layer) so
 *               the tap's first step frames find rastered layers
 */
export const TAP_AB_VARIANTS = [
  "base",
  "video",
  "face",
  "clip",
  "defer",
  "all",
  "dragpath",
  "holdraf",
  "nomask",
  "nowill",
  "promote",
  "promotestep",
  "noblur",
  "noquench",
  "bare",
  "nohoverfx",
  "noprefetch",
  "noblurfocus",
  "notouchclick",
  "touchall",
  "plain",
  "plainbare",
  "plaintouch",
  "nodeco",
  "noring",
  "noblurlayer",
  "noshadow",
  "nomasks",
  "ringtouch",
  "touchlite",
  "touchlite2",
  "touchlite3",
  "prewarm",
] as const;
export type TapAbVariant = (typeof TAP_AB_VARIANTS)[number];
type TapAbFeature =
  | "video"
  | "face"
  | "clip"
  | "defer"
  | "dragpath"
  | "holdraf"
  | "nomask"
  | "nowill"
  | "noblur"
  | "noquench"
  | "nohoverfx"
  | "noprefetch"
  | "noblurfocus"
  | "notouchclick"
  | "plain"
  | "plainbare"
  | "noring"
  | "noblurlayer"
  | "noshadow"
  | "nomasks";

const KEY = "dev:tapab";
const DEV = process.env.NODE_ENV === "development";

export function tapAbVariant(): TapAbVariant {
  if (!DEV || typeof window === "undefined") return "base";
  try {
    const q = new URLSearchParams(window.location.search).get("tapab");
    if (q === "reset" || q === "base") window.sessionStorage.removeItem(KEY);
    else if (q && (TAP_AB_VARIANTS as readonly string[]).includes(q))
      window.sessionStorage.setItem(KEY, q);
    const v = window.sessionStorage.getItem(KEY);
    if (v && (TAP_AB_VARIANTS as readonly string[]).includes(v))
      return v as TapAbVariant;
  } catch {
    // storage blocked: base
  }
  return "base";
}

/** True when `feature` is switched on by the active variant. */
export function tapAbOn(feature: TapAbFeature): boolean {
  if (!DEV) return false;
  const v = tapAbVariant();
  if (v === feature) return true;
  if (v === "all") return ["video", "face", "clip", "defer"].includes(feature);
  if (v === "bare")
    return ["nomask", "nowill", "noblur", "noquench"].includes(feature);
  if (v === "touchall")
    return ["nohoverfx", "noprefetch", "noblurfocus", "notouchclick"].includes(
      feature,
    );
  if (v === "plainbare")
    return (
      feature === "plain" ||
      feature === "plainbare" ||
      ["noring", "noblurlayer", "noshadow", "nomasks"].includes(feature)
    );
  if (v === "nodeco")
    return ["noring", "noblurlayer", "noshadow", "nomasks"].includes(feature);
  if (v === "ringtouch")
    return ["nohoverfx", "noblurfocus", "notouchclick"].includes(feature);
  if (v === "plaintouch")
    return feature === "plain" || feature === "notouchclick";
  return false;
}

const PALETTE = [
  "#e63946",
  "#f4a261",
  "#e9c46a",
  "#2a9d8f",
  "#264653",
  "#457b9d",
  "#8338ec",
  "#ff006e",
  "#6a994e",
  "#8d99ae",
];
const seen = new Map<string, string>();

/** A fixed flat colour per title (first seen, first colour), for the plain variants. */
export function plainColor(title: string): string {
  let c = seen.get(title);
  if (!c) {
    c = PALETTE[seen.size % PALETTE.length];
    seen.set(title, c);
  }
  return c;
}

const noop = () => () => {};
/** Hydration-safe tapAbOn("plain"): false on the server and the first client render. */
export function useTapAbPlain(): boolean {
  return useSyncExternalStore(
    noop,
    () => tapAbOn("plain"),
    () => false,
  );
}
/** Hydration-safe tapAbOn(feature): false on the server and the first client render. */
export function useTapAbFlag(feature: TapAbFeature): boolean {
  return useSyncExternalStore(
    noop,
    () => tapAbOn(feature),
    () => false,
  );
}

export function TapAbBadge() {
  const [variant, setVariant] = useState<TapAbVariant | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setVariant(tapAbVariant());
  }, []);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!(e.target as Element | null)?.closest("[data-tap-ab-badge]"))
        setOpen(false);
    };
    document.addEventListener("pointerdown", away, true);
    return () => document.removeEventListener("pointerdown", away, true);
  }, [open]);
  if (!DEV || !variant) return null;
  return (
    <div
      data-tap-ab-badge=""
      style={{
        position: "fixed",
        left: 6,
        bottom: 4,
        zIndex: 2147483000,
        font: "600 11px/1 system-ui, sans-serif",
        pointerEvents: "auto",
      }}
    >
      {open && (
        <div
          style={{
            position: "absolute",
            left: 0,
            bottom: 34,
            width: 150,
            maxHeight: "40vh",
            overflowY: "auto",
            display: "flex",
            flexDirection: "column",
            gap: 2,
            padding: 4,
            borderRadius: 8,
            background: "rgba(0,0,0,0.9)",
          }}
        >
          {TAP_AB_VARIANTS.map((name) => (
            <a
              key={name}
              href={`/?tapab=${name}`}
              onClick={() => setOpen(false)}
              style={{
                padding: "10px 8px",
                borderRadius: 6,
                color: name === variant ? "#000" : "#fff",
                background: name === variant ? "#ffd400" : "transparent",
                textDecoration: "none",
              }}
            >
              {name}
            </a>
          ))}
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        style={{
          height: 28,
          padding: "0 10px",
          borderRadius: 14,
          border: "1px solid #fff6",
          color: "#000",
          background: "#ffd400",
          font: "inherit",
        }}
      >
        ab: {variant} {open ? "\u25b4" : "\u25be"}
      </button>
    </div>
  );
}

/**
 * tapab=nohoverfx: swallows compat mouse events that follow a touch (capture,
 * document level, before every other listener). Returns a disposer.
 */
export function installCompatMouseGuard(): () => void {
  if (!DEV || !tapAbOn("nohoverfx")) return () => {};
  let lastTouch = -1e9;
  const touch = () => {
    lastTouch = performance.now();
  };
  const swallow = (event: Event) => {
    if (performance.now() - lastTouch < 800) event.stopImmediatePropagation();
  };
  const types = [
    "mouseover",
    "mouseenter",
    "mousemove",
    "mousedown",
    "mouseup",
  ];
  document.addEventListener("touchstart", touch, true);
  document.addEventListener("touchend", touch, true);
  for (const t of types) document.addEventListener(t, swallow, true);
  return () => {
    document.removeEventListener("touchstart", touch, true);
    document.removeEventListener("touchend", touch, true);
    for (const t of types) document.removeEventListener(t, swallow, true);
  };
}
