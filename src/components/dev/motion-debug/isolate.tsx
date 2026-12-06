"use client";

import { useEffect, useState } from "react";

/**
 * Bisect switches for the carousel (pf-3x9.66). Each is a data attribute on
 * <html>, applied live (also while paused) and remembered in localStorage.
 * "Defer key focus" is read by home-carousel.tsx (development only).
 */
const OPTIONS = [
  {
    id: "no-ring",
    label: "Hide focus ring",
    css: `html[data-md-no-ring] .car-host .ring-surface,
html[data-md-no-ring] .car-host .ring-frame,
html[data-md-no-ring] .car-host .ring-glow { visibility: hidden !important; }
html[data-md-no-ring] .car-host { outline: none !important; }`,
  },
  { id: "defer-focus", label: "Defer key focus to settle", css: "" },
  {
    id: "no-mask",
    label: "Hide edge mask",
    css: `html[data-md-no-mask] .car-row,
html[data-md-no-mask] .car-row .car-slide,
html[data-md-no-mask] .car-row .car-frame {
  -webkit-mask-image: none !important;
  mask-image: none !important;
}`,
  },
  {
    id: "no-ghost",
    label: "Hide ghost cards",
    css: `html[data-md-no-ghost] [data-ghost] { visibility: hidden !important; }`,
  },
] as const;

const key = (id: string) => `motion-debug:isolate:${id}`;
const attr = (id: string) => `data-md-${id}`;

function readOn(id: string): boolean {
  try {
    return window.localStorage.getItem(key(id)) === "1";
  } catch {
    return false;
  }
}

export function Isolate() {
  const [on, setOn] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(OPTIONS.map((o) => [o.id, readOn(o.id)])),
  );

  useEffect(() => {
    const style = document.createElement("style");
    style.setAttribute("data-md-isolate", "");
    style.textContent = OPTIONS.map((o) => o.css).join("\n");
    document.head.append(style);
    return () => style.remove();
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    for (const o of OPTIONS) {
      if (on[o.id]) root.setAttribute(attr(o.id), "");
      else root.removeAttribute(attr(o.id));
    }
  }, [on]);

  const toggle = (id: string, next: boolean) => {
    setOn((s) => ({ ...s, [id]: next }));
    try {
      window.localStorage.setItem(key(id), next ? "1" : "0");
    } catch {
      /* ignore */
    }
  };

  return (
    <div style={{ display: "grid", gap: 4 }}>
      <strong>isolate</strong>
      {OPTIONS.map((o) => (
        <label
          key={o.id}
          style={{ display: "flex", gap: 6, alignItems: "center" }}
        >
          <input
            type="checkbox"
            checked={on[o.id]}
            onChange={(e) => toggle(o.id, e.target.checked)}
          />
          {o.label}
        </label>
      ))}
    </div>
  );
}
