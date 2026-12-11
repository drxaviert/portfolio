"use client";

import { useCallback, useEffect, useState } from "react";
import { Isolate } from "./isolate";
import type { TimeWarpApi } from "./time-warp";

const KEY = "motion-debug:scale";
const ON_KEY = "motion-debug:on";
const COLLAPSE_KEY = "motion-debug:collapsed";
const warp = () =>
  (window as unknown as { __timeWarp?: TimeWarpApi }).__timeWarp;
const MIN = 0.05;
const MAX = 2;
const STEPS = [0.05, 0.1, 0.15, 0.2, 0.25, 0.35, 0.5, 0.7, 1, 1.5, 2];
const PRESETS = [0.1, 0.25, 0.5, 1, 2];

function readSaved(): number {
  try {
    const v = Number(window.localStorage.getItem(KEY));
    if (v >= MIN && v <= MAX) return v;
  } catch {
    /* storage can be blocked */
  }
  return 1;
}

function save(v: number) {
  try {
    window.localStorage.setItem(KEY, String(v));
  } catch {
    /* ignore */
  }
}

const toPos = (s: number) => (Math.log(s / MIN) / Math.log(MAX / MIN)) * 1000;
const fromPos = (p: number) => {
  const raw = MIN * Math.pow(MAX / MIN, p / 1000);
  return Math.round(raw * 1000) / 1000;
};
const fmt = (s: number) => `${s < 0.1 ? s.toFixed(3) : s.toFixed(2)}×`;

export function MotionDebugPanel() {
  const [scale, setScaleState] = useState(1);
  const [paused, setPaused] = useState(false);
  const [video, setVideo] = useState(true);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    // Read after mount so the server and first client render match.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setScaleState(readSaved());
    try {
      setCollapsed(window.localStorage.getItem(COLLAPSE_KEY) === "1");
    } catch {
      /* storage blocked */
    }
  }, []);

  useEffect(() => {
    warp()?.setScale(paused ? 0 : scale);
  }, [scale, paused]);

  useEffect(() => {
    warp()?.setScaleVideo(video);
  }, [video]);

  const choose = useCallback((v: number) => {
    const c = Math.min(MAX, Math.max(MIN, v));
    setScaleState(c);
    save(c);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (
        t &&
        (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))
      ) {
        if (!(t instanceof HTMLInputElement) || t.type !== "range") return;
      }
      const cur = scale;
      if (e.key === "[") {
        const lower = [...STEPS].reverse().find((s) => s < cur - 1e-6);
        choose(lower ?? MIN);
      } else if (e.key === "]") {
        choose(STEPS.find((s) => s > cur + 1e-6) ?? MAX);
      } else if (e.key === "\\") {
        choose(1);
      } else if (e.key === "p" || e.key === "P") {
        setPaused((p) => !p);
      } else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [scale, paused, choose]);

  const btn: React.CSSProperties = {
    font: "inherit",
    color: "inherit",
    background: "rgba(255,255,255,0.08)",
    border: "1px solid rgba(255,255,255,0.18)",
    borderRadius: 6,
    padding: "3px 8px",
    cursor: "pointer",
  };

  return (
    <div
      data-speed-panel
      style={{
        position: "fixed",
        left: 12,
        bottom: 64,
        zIndex: 2147483000,
        width: collapsed ? 190 : 248,
        padding: 10,
        borderRadius: 10,
        background: "rgba(14,14,16,0.88)",
        color: "#f3f3f3",
        font: "12px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace",
        border: "1px solid rgba(255,255,255,0.14)",
        display: "grid",
        gap: 8,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          cursor: "pointer",
        }}
        title="Collapse or expand the panel"
        onClick={() => {
          const next = !collapsed;
          setCollapsed(next);
          try {
            window.localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0");
          } catch {
            /* ignore */
          }
        }}
      >
        <strong>{collapsed ? "▸" : "▾"} motion speed</strong>
        <span data-speed-value>{paused ? "paused" : fmt(scale)}</span>
      </div>
      {!collapsed && (
        <input
          type="range"
          min={0}
          max={1000}
          step={1}
          value={toPos(scale)}
          aria-label="Time scale"
          onChange={(e) => choose(fromPos(Number(e.target.value)))}
          onPointerUp={(e) => e.currentTarget.blur()}
        />
      )}
      <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
        {PRESETS.map((p) => (
          <button
            key={p}
            type="button"
            style={{
              ...btn,
              outline: p === scale ? "1px solid #fff" : undefined,
            }}
            onClick={() => choose(p)}
          >
            {p}×
          </button>
        ))}
      </div>
      <div style={{ display: "flex", gap: 4 }}>
        <button type="button" style={btn} onClick={() => setPaused((p) => !p)}>
          {paused ? "resume (p)" : "pause (p)"}
        </button>
        <button type="button" style={btn} onClick={() => choose(1)}>
          reset 1× (\)
        </button>
      </div>
      {!collapsed && (
        <>
          <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <input
              type="checkbox"
              checked={video}
              onChange={(e) => setVideo(e.target.checked)}
            />
            scale video
          </label>
          <button
            type="button"
            style={btn}
            onClick={() => {
              try {
                window.localStorage.setItem(ON_KEY, "0");
              } catch {
                /* ignore */
              }
              window.location.href = window.location.href.replace(
                /([?&])speed(=[^&#]*)?(&|(?=#)|$)/,
                "$1",
              );
            }}
          >
            turn off (Alt+Shift+S)
          </button>
          <Isolate />
          <div style={{ opacity: 0.55 }}>
            [ slower · ] faster · \ reset · p pause
          </div>
        </>
      )}
    </div>
  );
}
