"use client";

import { useEffect, useState } from "react";
import { createEdge, stepEdge } from "@/components/home/glide-spring";
import {
  createEdgePull,
  critical,
  EDGE_PULL,
} from "@/components/motion/edge-pull";
import type { PullEngine } from "@/components/motion/edge-pull";

/**
 * Dev only (pf-3x9.166): compare how the homepage's edge pull feels on a real
 * trackpad. All three travel about as far. Open `/?pull`, `/?pull=before` or
 * `/?pull=tight`, then switch with the buttons or the keys 1, 2 and 3.
 * home-pull.tsx loads it behind a NODE_ENV test, so a production build has none
 * of this.
 */
const FEELS: { id: string; label: string; create: () => PullEngine }[] = [
  { id: "before", label: "Before", create: createRoundTwoPull },
  { id: "new", label: "New", create: createEdgePull },
  {
    id: "tight",
    label: "Tighter",
    create: () =>
      createEdgePull({
        ...EDGE_PULL,
        release: 18,
        track: critical(0.12),
        inertia: { ...EDGE_PULL.inertia, speedS: 0.022, wholeFrom: 0.85 },
      }),
  },
];

/**
 * The model of round 2, kept only to compare against: input adds velocity to a
 * soft, slightly bouncy spring (response 0.51s, ratio 0.85) whose target is home.
 */
function createRoundTwoPull(): PullEngine {
  const maxPx = 115;
  const spring = { stiffness: 150, dampingRatio: 0.85 };
  let edge = createEdge(0);
  let drive = 0;
  let direction = 0;
  let peak = 0;
  let lastMs = Number.NEGATIVE_INFINITY;

  return {
    feed(px, ms) {
      const size = Math.min(Math.abs(px), 120);
      const way = Math.sign(px);
      const carriesOn = way === direction && ms - lastMs <= 200;
      peak = Math.max(
        size,
        carriesOn ? peak * Math.exp(-(ms - lastMs) / 2000) : 0,
      );
      const weight = Math.min(1, Math.max(0, (size / peak - 0.35) / 0.4));
      const resisted =
        way * edge.position > 0
          ? 1 / (1 + Math.abs(edge.position) / maxPx) ** 2
          : 1;
      drive += way * size * 15 * weight * resisted;
      direction = way;
      lastMs = ms;
    },
    step(seconds) {
      for (let left = Math.min(seconds, 0.25); left > 0; left -= 1 / 120) {
        const slice = Math.min(left, 1 / 120);
        const letIn = drive * (1 - Math.exp(-slice / 0.06));
        drive -= letIn;
        edge = stepEdge(
          createEdge(edge.position, edge.velocity + letIn),
          0,
          slice,
          spring,
        );
      }
    },
    offset: () => edge.position / (1 + Math.abs(edge.position) / maxPx),
    atRest: () =>
      Math.abs(drive) <= 4 &&
      Math.abs(edge.position) <= 0.1 &&
      Math.abs(edge.velocity) <= 4,
    settle() {
      edge = createEdge(0);
      drive = 0;
    },
  };
}

export function PullCompare({
  onPick,
}: {
  onPick: (create: () => PullEngine) => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);

  useEffect(() => {
    const asked = new URLSearchParams(window.location.search).get("pull");
    if (asked === null) return;

    // Read after mount so the server and the first client render match.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPicked(FEELS.some(({ id }) => id === asked) ? asked : "new");
  }, []);

  useEffect(() => {
    const feel = FEELS.find(({ id }) => id === picked);
    if (feel) onPick(feel.create);
  }, [picked, onPick]);

  const on = picked !== null;
  useEffect(() => {
    if (!on) return;

    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const feel = FEELS[Number(event.key) - 1];
      if (feel) setPicked(feel.id);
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
      Edge pull feel
      {FEELS.map(({ id, label }, index) => (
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
