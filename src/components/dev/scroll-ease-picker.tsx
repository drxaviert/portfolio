"use client";

/**
 * TEMPORARY, development only: a floating picker to A/B the scroll easing on
 * back-to-top and the About "Show less" collapse. Remove before the PR: delete
 * this file and its <ScrollEasePicker /> in app/layout.tsx.
 *
 * Choice: the ?scrollEase=<key> query param, else localStorage, else "current".
 */
import { useEffect, useState } from "react";
import { setScrollEaseSettings } from "@/components/motion/scroll-tween";

const OPTIONS = {
  current: {
    curve: "cubic-bezier(0.77, 0, 0.175, 1)",
    duration: "clamp(600 + 0.1d, 600, 1000)ms, collapse 700ms",
    ease: [0.77, 0, 0.175, 1],
    min: 600,
    max: 1000,
    collapse: 700,
  },
  gentle: {
    curve: "cubic-bezier(0.65, 0, 0.35, 1)",
    duration: "clamp(600 + 0.1d, 600, 1000)ms, collapse 700ms",
    ease: [0.65, 0, 0.35, 1],
    min: 600,
    max: 1000,
    collapse: 700,
  },
  sine: {
    curve: "cubic-bezier(0.37, 0, 0.63, 1)",
    duration: "clamp(600 + 0.1d, 600, 1000)ms, collapse 700ms",
    ease: [0.37, 0, 0.63, 1],
    min: 600,
    max: 1000,
    collapse: 700,
  },
  long: {
    curve: "cubic-bezier(0.77, 0, 0.175, 1)",
    duration: "clamp(900 + 0.1d, 900, 1200)ms, collapse 1000ms",
    ease: [0.77, 0, 0.175, 1],
    min: 900,
    max: 1200,
    collapse: 1000,
  },
} as const;

type Key = keyof typeof OPTIONS;
const STORAGE_KEY = "scrollEase";
const STYLE_ID = "scroll-ease-picker-style";

function isKey(value: string | null): value is Key {
  return value !== null && value in OPTIONS;
}

/** Applies a choice to the shared tween and to the collapse's CSS. */
function apply(key: Key) {
  const o = OPTIONS[key];
  setScrollEaseSettings({ ease: o.ease, min: o.min, max: o.max, perPx: 0.1 });
  let style = document.getElementById(STYLE_ID);
  if (!style) {
    style = document.createElement("style");
    style.id = STYLE_ID;
    document.head.append(style);
  }
  style.textContent = `.read-more{--rm-collapse-duration:${o.collapse}ms !important;--rm-collapse-ease:cubic-bezier(${o.ease.join(",")}) !important}`;
}

function useScrollEasePick(): [Key, (key: Key) => void] {
  const [key, setKey] = useState<Key>("current");

  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;
    let initial: Key = "current";
    try {
      const fromUrl = new URLSearchParams(window.location.search).get(
        "scrollEase",
      );
      const fromStore = window.localStorage.getItem(STORAGE_KEY);
      if (isKey(fromUrl)) initial = fromUrl;
      else if (isKey(fromStore)) initial = fromStore;
    } catch {}
    apply(initial);
    // Reads the URL and localStorage, which the server render cannot see.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setKey(initial);
    return () => {
      setScrollEaseSettings(null);
      document.getElementById(STYLE_ID)?.remove();
    };
  }, []);

  const choose = (next: Key) => {
    apply(next);
    setKey(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {}
  };

  return [key, choose];
}

export function ScrollEasePicker() {
  const [key, choose] = useScrollEasePick();
  if (process.env.NODE_ENV !== "development") return null;

  return (
    <fieldset
      data-lenis-prevent
      aria-label="Scroll easing (dev)"
      style={{
        position: "fixed",
        left: 12,
        bottom: 12,
        zIndex: 90,
        margin: 0,
        padding: "8px 10px",
        maxWidth: 300,
        font: "12px/1.35 system-ui, sans-serif",
        color: "#eee",
        background: "rgba(20,20,20,0.92)",
        border: "1px solid rgba(255,255,255,0.2)",
        borderRadius: 10,
      }}
    >
      <legend style={{ padding: "0 4px" }}>Scroll ease (dev, remove)</legend>
      {(Object.keys(OPTIONS) as Key[]).map((k) => (
        <label
          key={k}
          style={{ display: "block", cursor: "pointer", padding: "2px 0" }}
        >
          <input
            type="radio"
            name="scroll-ease"
            checked={key === k}
            onChange={() => choose(k)}
          />{" "}
          <strong>{k}</strong> {OPTIONS[k].curve}
          <br />
          <span style={{ opacity: 0.7, marginLeft: 20 }}>
            {OPTIONS[k].duration}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
