"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { startRecorder, type Recorder } from "./flash-log-recorder";

/**
 * Dev-only on-device flash logger panel (pf-3x9.142). `?flashlog=1` turns it on
 * for the tab (sessionStorage; `?flashlog=0` turns it off). Portal to <body>,
 * position fixed, no will-change: it never joins the carousel's layering.
 */
const DEV = process.env.NODE_ENV === "development";

/** `?flashlog=1` in the URL, or stored for the tab (session) / device (local). */
function flashLogOn(): boolean {
  if (!DEV) return false;
  // Diagnostic build: always on (the URL flag did not survive on the phone).
  return true;
  const q = new URLSearchParams(location.search).get("flashlog");
  try {
    if (q === "1") {
      sessionStorage.setItem("flashlog", "1");
      localStorage.setItem("flashlog", "1");
    }
    if (q === "0") {
      sessionStorage.removeItem("flashlog");
      localStorage.removeItem("flashlog");
    }
    return (
      q === "1" ||
      (q !== "0" &&
        (sessionStorage.getItem("flashlog") === "1" ||
          localStorage.getItem("flashlog") === "1"))
    );
  } catch {
    return q === "1";
  }
}
const noopSub = () => () => {};

export function FlashLog() {
  // Server snapshot false, client snapshot read at hydration: no effect gating.
  const on = useSyncExternalStore(noopSub, flashLogOn, () => false);
  const [status, setStatus] = useState("recording");
  const rec = useRef<Recorder | null>(null);
  const costRef = useRef<HTMLDivElement>(null);
  const downAt = useRef(0);

  useEffect(() => {
    if (!on) return;
    const r = startRecorder();
    rec.current = r;
    const id = window.setInterval(() => {
      const s = r.stats();
      if (costRef.current)
        costRef.current.textContent = `rec ${s.avg}ms avg / ${s.max}ms max, ${s.frames}f`;
    }, 1000);
    return () => {
      window.clearInterval(id);
      r.stop();
      rec.current = null;
    };
  }, [on]);

  if (!DEV || !on) return null;

  const fire = async (label: string) => {
    const mark = downAt.current || performance.now();
    downAt.current = 0;
    setStatus("sending " + label + "...");
    const res = await rec.current?.send(label, mark);
    setStatus(
      res?.ok ? `sent ✓ ${label} (${res.frames} frames)` : `FAILED ${label}: ${res?.error ?? "no recorder"}`,
    );
  };
  const btn = (label: string, text: string, big = false) => (
    <button
      type="button"
      onPointerDown={() => (downAt.current = performance.now())}
      onClick={() => void fire(label)}
      style={{
        flex: big ? "1.3 1 0" : "1 1 0",
        minWidth: 0,
        height: 40,
        font: `700 ${big ? 15 : 10}px/1.1 system-ui, sans-serif`,
        padding: "0 4px",
        background: big ? "#d11" : "#223",
        color: "#fff",
        border: "1px solid #fff6",
        borderRadius: 8,
        touchAction: "manipulation",
        userSelect: "none",
        WebkitTapHighlightColor: "transparent",
      }}
    >
      {text}
    </button>
  );
  return createPortal(
    <div
      data-flashlog-panel=""
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        height: 48,
        padding: "4px 6px",
        boxSizing: "border-box",
        zIndex: 2147483001,
        display: "flex",
        alignItems: "center",
        gap: 4,
        background: "rgba(0,0,0,0.82)",
        font: "9px/1.2 system-ui, sans-serif",
        color: "#fff",
      }}
    >
      {btn("flash", "FLASH!", true)}
      {btn("noflash-tap", "no flash (tap)")}
      {btn("slide", "slide")}
      <div style={{ flex: "1.2 1 0", minWidth: 0, overflow: "hidden" }}>
        <div>v4 · {status}</div>
        <div ref={costRef}>rec ...</div>
      </div>
    </div>,
    document.body,
  );
}
