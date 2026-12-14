"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  cycleOpenMode,
  cycleRiseVariant,
  readOpenMode,
  readOpenPath,
  readRmOff,
  readRiseVariant,
  subscribeRiseConfig,
} from "./rise";
import type { OpenMode, RiseVariant } from "./rise";

/**
 * Prototype switches for the rise open (pf-3x9.124). Two always-visible labels,
 * bottom right: `open: capsule|rise` and `rise timing: A|B|C`. A click cycles
 * and persists (localStorage, mirrored into `?open=` / `?rt=`); the next open
 * reads it, so nothing reloads.
 */
const label = {
  all: "unset",
  boxSizing: "border-box",
  cursor: "pointer",
  font: "500 11px/1 ui-monospace, SFMono-Regular, Menlo, monospace",
  padding: "7px 10px",
  borderRadius: 6,
  color: "#fff",
  background: "rgb(20 20 20 / 0.82)",
} as const;

/** The live state Dat can read out: OS reduce-motion, rm override, time scale. */
function liveState(): string {
  const os = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const off = readRmOff();
  const warp = (window as unknown as { __timeWarp?: { getScale(): number } })
    .__timeWarp;
  const ts = warp ? warp.getScale() : 1;
  const motion = os ? (off ? "OS reduce (ignored, rm=off)" : "OS REDUCE") : "full";

  return `motion: ${motion} · timescale: ${ts}x`;
}

export function RiseLabels() {
  const [live, setLive] = useState("");
  const path = useSyncExternalStore(
    subscribeRiseConfig,
    readOpenPath,
    () => ({ path: "none yet", reason: "" }),
  );
  useEffect(() => {
    const tick = () => setLive(liveState());
    tick();
    const id = window.setInterval(tick, 500);

    return () => window.clearInterval(id);
  }, []);

  const mode = useSyncExternalStore<OpenMode>(
    subscribeRiseConfig,
    readOpenMode,
    () => "capsule",
  );
  const variant = useSyncExternalStore<RiseVariant>(
    subscribeRiseConfig,
    readRiseVariant,
    () => "A",
  );

  return (
    <div
      data-rise-labels
      style={{
        position: "fixed",
        right: 12,
        bottom: 12,
        zIndex: 2147483000,
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "flex-end",
        maxWidth: "calc(100vw - 24px)",
        gap: 6,
      }}
    >
      <button
        type="button"
        data-rise-mode={mode}
        style={label}
        onClick={() => cycleRiseVariant()}
      >
        rise timing: {variant}
      </button>
      <button
        type="button"
        data-rise-open={mode}
        style={label}
        onClick={() => cycleOpenMode()}
      >
        open: {mode}
      </button>
      <span data-rise-live style={{ ...label, cursor: "default" }}>
        {live} · last open: {path.path}
        {path.reason ? ` (${path.reason})` : ""}
      </span>
    </div>
  );
}
