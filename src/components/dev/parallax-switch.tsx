"use client";

import { useEffect, useState, type CSSProperties } from "react";
import {
  applyParallax,
  PARALLAX_KEY,
  PARALLAX_OPTIONS,
} from "./parallax-script";
import { useParallaxTrial } from "./parallax-trial";

const LABELS = { off: "Off", current: "Current", a: "A", b: "B" } as const;

const button: CSSProperties = {
  font: "inherit",
  color: "inherit",
  minHeight: 32,
  padding: "4px 10px",
  border: 0,
  borderRadius: 6,
  cursor: "pointer",
};

/**
 * Dev-only: compare the parallax options in place, at the same scroll position.
 * Up only on a tab that opened a page with `?parallax` (parallax-script.ts).
 */
export function ParallaxSwitch() {
  const [choice, setChoice] = useState<string | null>(null);

  useEffect(() => {
    // Read after mount so the server and first client render match.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setChoice(window.sessionStorage.getItem(PARALLAX_KEY));
  }, []);

  useParallaxTrial(choice);

  if (choice === null) return null;

  const pick = (next: string | null) => {
    if (next === null) window.sessionStorage.removeItem(PARALLAX_KEY);
    else window.sessionStorage.setItem(PARALLAX_KEY, next);
    applyParallax(next, PARALLAX_OPTIONS);
    setChoice(next);
  };

  return (
    <div
      role="group"
      aria-label="Parallax option (dev)"
      data-parallax-switch
      style={{
        position: "fixed",
        top: "calc(8px + env(safe-area-inset-top, 0px))",
        right: 8,
        zIndex: 2147483000,
        display: "flex",
        gap: 2,
        padding: 4,
        borderRadius: 10,
        background: "rgba(14,14,16,0.88)",
        color: "#f3f3f3",
        font: "12px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace",
      }}
    >
      {Object.entries(LABELS).map(([id, label]) => (
        <button
          key={id}
          type="button"
          aria-pressed={choice === id}
          style={{
            ...button,
            background: choice === id ? "rgba(255,255,255,0.22)" : "none",
          }}
          onClick={() => pick(id)}
        >
          {label}
        </button>
      ))}
      <button
        type="button"
        aria-label="Hide the parallax switch and use the shipped value"
        style={{ ...button, background: "none" }}
        onClick={() => pick(null)}
      >
        ×
      </button>
    </div>
  );
}
