"use client";

import { useEffect, useState } from "react";

/**
 * DEV-ONLY (pf-5lp.53, remove before merge): tunes the dusk orb nudge live.
 * `--dusk-nudge` (0 = original stops, 1 = lightness x0.88 / chroma x1.12) is
 * the one parameter the dusk orb tokens in globals.css read, so the nav orb and
 * the flying head change together. `?duskNudge=0.5` is read once at load.
 * Mounted only when NODE_ENV is "development".
 */
const DEFAULT_T = 0.5;

function initial(): number {
  if (typeof window === "undefined") return DEFAULT_T;

  const asked = Number(new URLSearchParams(window.location.search).get("duskNudge"));

  return Number.isFinite(asked) && asked >= 0 && asked <= 1
    ? asked
    : DEFAULT_T;
}

export function DuskOrbSwitcher() {
  const [t, setT] = useState(initial);

  useEffect(() => {
    document.documentElement.style.setProperty("--dusk-nudge", String(t));

    return () => {
      document.documentElement.style.removeProperty("--dusk-nudge");
    };
  }, [t]);

  return (
    <label
      style={{
        position: "fixed",
        right: 8,
        top: "50%",
        zIndex: 200,
        display: "flex",
        alignItems: "center",
        gap: 6,
        padding: "6px 8px",
        borderRadius: 8,
        color: "#fff",
        background: "rgb(0 0 0 / 0.7)",
        font: "11px/1 system-ui, sans-serif",
      }}
    >
      dusk nudge
      <input
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={t}
        onChange={(event) => setT(Number(event.target.value))}
        aria-label="Dusk orb nudge"
      />
      <output>{t.toFixed(2)}</output>
    </label>
  );
}
