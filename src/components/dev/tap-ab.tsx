"use client";

import { useEffect, useState } from "react";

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
  | "noquench";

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
  return false;
}

export function TapAbBadge() {
  const [variant, setVariant] = useState<TapAbVariant | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setVariant(tapAbVariant());
  }, []);
  if (!DEV || !variant) return null;
  return (
    <div
      data-tap-ab-badge=""
      style={{
        position: "fixed",
        left: 6,
        bottom: 6,
        zIndex: 2147483000,
        display: "flex",
        gap: 4,
        flexWrap: "wrap",
        maxWidth: "calc(100vw - 12px)",
        font: "600 11px/1 system-ui, sans-serif",
        pointerEvents: "auto",
      }}
    >
      {TAP_AB_VARIANTS.map((name) => (
        <a
          key={name}
          href={`/?tapab=${name === "base" ? "base" : name}`}
          style={{
            padding: "8px 9px",
            borderRadius: 6,
            color: name === variant ? "#000" : "#fff",
            background: name === variant ? "#ffd400" : "rgba(0,0,0,0.75)",
            textDecoration: "none",
          }}
        >
          {name}
        </a>
      ))}
    </div>
  );
}
