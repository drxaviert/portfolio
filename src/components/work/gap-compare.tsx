"use client";

// TEMP pf-3x9.61 gap compare: remove this file and its use in the drawer layout before the PR.
import { useEffect, useState } from "react";

const GAPS = [24, 32, 40, 48, 56, 64];

export function GapCompare() {
  const [gap, setGap] = useState(40);

  useEffect(() => {
    const v = Number(new URLSearchParams(window.location.search).get("gap"));
    if (GAPS.includes(v)) setGap(v);
  }, []);

  function pick(g: number) {
    setGap(g);
    const url = new URL(window.location.href);
    if (g === 40) url.searchParams.delete("gap");
    else url.searchParams.set("gap", String(g));
    window.history.replaceState(window.history.state, "", url);
  }

  if (process.env.NODE_ENV !== "development") return null;
  return (
    <>
      <style>{`.wd-reader-column,.wd-index-column,.wd-rail{--reader-note-gap:${gap}px !important}`}</style>
      <div
        style={{
          position: "fixed",
          left: 72, // clear of the Next dev indicator
          bottom: 12,
          zIndex: 9999,
          display: "flex",
          gap: 4,
          padding: 4,
          borderRadius: 999,
          background: "rgba(0,0,0,.75)",
          font: "12px/1 system-ui",
        }}
      >
        {GAPS.map((g) => (
          <button
            key={g}
            type="button"
            onClick={() => pick(g)}
            style={{
              padding: "6px 9px",
              borderRadius: 999,
              border: 0,
              cursor: "pointer",
              color: g === gap ? "#000" : "#fff",
              background: g === gap ? "#fff" : "transparent",
            }}
          >
            {g}
          </button>
        ))}
      </div>
    </>
  );
}
