"use client";

import { useSyncExternalStore } from "react";
import {
  cycleOpenMode,
  cycleRiseVariant,
  readOpenMode,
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

export function RiseLabels() {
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
    </div>
  );
}
