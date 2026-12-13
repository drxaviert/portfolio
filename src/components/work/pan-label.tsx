"use client";

import { useEffect, useState } from "react";
import { PAN_VARIANTS, readPanVariant, writePanVariant } from "./pan";
import type { PanVariant } from "./pan";

/**
 * Prototype switch (pf-3x9.119): bottom-right label showing the drawer's open
 * motion. Click cycles capsule -> below -> grow; `?pan=` sets it too. Remove
 * with the prototype.
 */
export function PanLabel() {
  const [variant, setVariant] = useState<PanVariant>("capsule");

  useEffect(() => {
    const sync = () => setVariant(readPanVariant());
    sync();
    window.addEventListener("work-pan-change", sync);

    return () => window.removeEventListener("work-pan-change", sync);
  }, []);

  return (
    <button
      type="button"
      onClick={() => {
        const next =
          PAN_VARIANTS[(PAN_VARIANTS.indexOf(variant) + 1) % PAN_VARIANTS.length];
        writePanVariant(next);
      }}
      style={{
        position: "fixed",
        right: 12,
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
      }}
    >
      pan: {variant}
    </button>
  );
}
