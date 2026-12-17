"use client";

import { useEffect, useState } from "react";

/**
 * DEV-ONLY (pf-5lp.53, remove before merge): switches the dusk orb treatment
 * live. `?duskOrb=shadow|nudge|shading|original` is read once at load; the
 * picker writes html[data-dusk-orb]. The CSS lives in globals.css and
 * head-slingshot.css. Mounted only when NODE_ENV is "development".
 */
const OPTIONS = ["original", "shadow", "nudge", "shading"] as const;

type Option = (typeof OPTIONS)[number];

export function DuskOrbSwitcher() {
  // Read once. The picker is dev-only and client-rendered after the page, so
  // a mismatch with the server's "original" only affects its own highlight.
  const [value, setValue] = useState<Option>(() => {
    if (typeof window === "undefined") return "original";

    const asked = new URLSearchParams(window.location.search).get("duskOrb");

    return OPTIONS.find((option) => option === asked) ?? "original";
  });

  useEffect(() => {
    document.documentElement.dataset.duskOrb = value;
  }, [value]);

  return (
    <div
      role="group"
      aria-label="Dusk orb treatment (dev)"
      style={{
        position: "fixed",
        right: 8,
        top: "50%",
        zIndex: 200,
        display: "flex",
        gap: 4,
        padding: 4,
        borderRadius: 8,
        background: "rgb(0 0 0 / 0.7)",
        font: "11px/1 system-ui, sans-serif",
      }}
    >
      {OPTIONS.map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => setValue(option)}
          aria-pressed={value === option}
          style={{
            padding: "5px 8px",
            borderRadius: 5,
            border: 0,
            color: value === option ? "#000" : "#fff",
            background: value === option ? "#fff" : "transparent",
            cursor: "pointer",
          }}
        >
          {option}
        </button>
      ))}
    </div>
  );
}
