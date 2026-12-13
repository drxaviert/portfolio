"use client";

import { useEffect, useState } from "react";
import {
  GROW_OPTIONS,
  GROW_SCALES,
  readGrowScale,
  writeGrowScale,
  PAN_VARIANTS,
  readGrowOption,
  readPanVariant,
  setGrowTokens,
  writeGrowOption,
  writePanVariant,
} from "./pan";
import type { GrowOption, PanVariant } from "./pan";

/**
 * Prototype switch (pf-3x9.119): bottom-right label showing the drawer's open
 * motion. Click cycles capsule -> below -> grow; `?pan=` sets it too. Remove
 * with the prototype.
 */
export function PanLabel() {
  const [variant, setVariant] = useState<PanVariant>("capsule");
  const [growt, setGrowt] = useState<GrowOption>("C");
  const [gscale, setGscale] = useState<number>(0.85);

  useEffect(() => {
    const sync = () => {
      const next = readPanVariant();
      setVariant(next);
      setGrowt(readGrowOption());
      setGscale(readGrowScale());
      setGrowTokens();
    };
    sync();
    window.addEventListener("work-pan-change", sync);

    return () => window.removeEventListener("work-pan-change", sync);
  }, []);

  const base = {
    position: "fixed",
    bottom: 12,
    zIndex: 120,
    font: "500 11px/1 ui-monospace, monospace",
    padding: "6px 8px",
    borderRadius: 6,
    border: "1px solid currentColor",
    background: "rgba(0,0,0,0.55)",
    color: "#fff",
    opacity: 0.8,
    cursor: "pointer",
  } as const;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          const next =
            PAN_VARIANTS[
              (PAN_VARIANTS.indexOf(variant) + 1) % PAN_VARIANTS.length
            ];
          writePanVariant(next);
        }}
        style={{ ...base, right: 12 }}
      >
        pan: {variant}
      </button>
      {variant === "grow" ? (
        <button
          type="button"
          onClick={() =>
            writeGrowOption(
              GROW_OPTIONS[
                (GROW_OPTIONS.indexOf(growt) + 1) % GROW_OPTIONS.length
              ],
            )
          }
          style={{ ...base, left: 12 }}
        >
          grow timing: {growt}
        </button>
      ) : null}
      {variant === "grow" ? (
        <button
          type="button"
          onClick={() =>
            writeGrowScale(
              GROW_SCALES[
                (GROW_SCALES.indexOf(gscale as (typeof GROW_SCALES)[number]) +
                  1) %
                  GROW_SCALES.length
              ],
            )
          }
          style={{ ...base, left: 158 }}
        >
          grow scale: {gscale}
        </button>
      ) : null}
    </>
  );
}
