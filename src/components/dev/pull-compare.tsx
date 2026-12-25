"use client";

import { useEffect, useState } from "react";
import { EDGE_PULL } from "@/components/motion/edge-pull";
import type { EdgePullTuning } from "@/components/motion/edge-pull";

/**
 * Dev only (pf-3x9.166): compare the homepage's edge pull at three strengths on
 * a real trackpad. Open `/?pull`, `/?pull=old` or `/?pull=strong`, then switch
 * with the buttons or the keys 1, 2 and 3. home-pull.tsx loads it behind a
 * NODE_ENV test, so a production build has neither this file nor its numbers.
 */
const STRENGTHS: { id: string; label: string; tuning: EdgePullTuning }[] = [
  {
    id: "old",
    label: "Old",
    tuning: {
      ...EDGE_PULL,
      maxPx: 36,
      gain: 5,
      spring: { stiffness: 180, dampingRatio: 0.8 },
      easeInS: 0.04,
    },
  },
  { id: "new", label: "New", tuning: EDGE_PULL },
  {
    id: "strong",
    label: "Stronger",
    tuning: {
      ...EDGE_PULL,
      maxPx: 160,
      gain: 21,
      spring: { stiffness: 145, dampingRatio: 0.85 },
    },
  },
];

export function PullCompare({
  onPick,
}: {
  onPick: (tuning: EdgePullTuning) => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);

  useEffect(() => {
    const asked = new URLSearchParams(window.location.search).get("pull");
    if (asked === null) return;

    // Read after mount so the server and the first client render match.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPicked(STRENGTHS.some(({ id }) => id === asked) ? asked : "new");
  }, []);

  useEffect(() => {
    const strength = STRENGTHS.find(({ id }) => id === picked);
    if (!strength) return;

    onPick(strength.tuning);
    // The hairlines run on past the window by the most the pull can travel.
    document
      .querySelector<HTMLElement>("[data-home-frame]")
      ?.style.setProperty("--home-pull-max", `${strength.tuning.maxPx}px`);
  }, [picked, onPick]);

  const on = picked !== null;
  useEffect(() => {
    if (!on) return;

    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const strength = STRENGTHS[Number(event.key) - 1];
      if (strength) setPicked(strength.id);
    };
    window.addEventListener("keydown", onKey);

    return () => window.removeEventListener("keydown", onKey);
  }, [on]);

  if (!on) return null;

  return (
    <div
      data-pull-compare=""
      style={{
        position: "fixed",
        top: 12,
        left: 12,
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        gap: 6,
        padding: "6px 8px",
        borderRadius: 8,
        background: "rgb(20 20 24 / 0.88)",
        color: "#fff",
        font: "12px/1.4 system-ui, sans-serif",
      }}
    >
      Edge pull
      {STRENGTHS.map(({ id, label }, index) => (
        <button
          key={id}
          type="button"
          aria-pressed={picked === id}
          onClick={() => setPicked(id)}
          style={{
            padding: "2px 8px",
            borderRadius: 5,
            background: picked === id ? "#fff" : "rgb(255 255 255 / 0.14)",
            color: picked === id ? "#111" : "#fff",
          }}
        >
          {index + 1} {label}
        </button>
      ))}
    </div>
  );
}
