"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { startRecorder, type Recorder } from "./flash-log-recorder";

/**
 * Dev-only on-device flash logger panel (pf-3x9.142). `?flashlog=1` turns it on
 * for the tab (sessionStorage; `?flashlog=0` turns it off). Portal to <body>,
 * position fixed, no will-change: it never joins the carousel's layering.
 */
const DEV = process.env.NODE_ENV === "development";

export function FlashLog() {
  const [on, setOn] = useState(false);
  const [status, setStatus] = useState("recording");
  const rec = useRef<Recorder | null>(null);
  const costRef = useRef<HTMLDivElement>(null);
  const downAt = useRef(0);

  useEffect(() => {
    if (!DEV) return;
    const q = new URLSearchParams(location.search).get("flashlog");
    if (q === "1") sessionStorage.setItem("flashlog", "1");
    if (q === "0") sessionStorage.removeItem("flashlog");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (sessionStorage.getItem("flashlog") === "1") setOn(true);
  }, []);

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
        font: `700 ${big ? 22 : 11}px/1 system-ui, sans-serif`,
        padding: big ? "16px 18px" : "8px 8px",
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
        top: 6,
        right: 6,
        zIndex: 2147483001,
        display: "flex",
        flexDirection: "column",
        gap: 4,
        width: 132,
        font: "10px/1.2 system-ui, sans-serif",
        color: "#fff",
        textShadow: "0 0 2px #000",
      }}
    >
      {btn("flash", "FLASH!", true)}
      {btn("noflash-tap", "no flash (tap)")}
      {btn("slide", "slide (no flash)")}
      <div>{status}</div>
      <div ref={costRef}>rec ...</div>
    </div>,
    document.body,
  );
}
