"use client";

import { useCallback, useEffect, useState } from "react";
import "./entrance-switch.css";
import {
  ENTRANCE_DEFAULT,
  ENTRANCE_KEY,
  ENTRANCE_VARIANTS,
  isVariant,
  type EntranceVariant,
} from "./variants";

/**
 * Corner control for the entrance preview (pf-3x9.150): switch the variant and
 * replay the entrance on the current page. Fixed bottom-left, outside the
 * drawer, so no entrance animates it and it covers no content. Alt+Shift+E
 * cycles the variant and Alt+Shift+R replays, because an open drawer's focus
 * trap cycles only skip link, panel and nav (use-overlay-behaviour.ts).
 */
function current(): EntranceVariant {
  const v = document.documentElement.getAttribute("data-entrance");
  return isVariant(v) ? v : ENTRANCE_DEFAULT;
}

function apply(v: EntranceVariant) {
  document.documentElement.setAttribute("data-entrance", v);
  try {
    window.localStorage.setItem(ENTRANCE_KEY, v);
  } catch {
    /* storage can be blocked */
  }
  // Keep ?entrance= honest so a refresh or a shared link agrees.
  const url = new URL(window.location.href);
  if (url.searchParams.has("entrance")) {
    url.searchParams.set("entrance", v);
    window.history.replaceState(window.history.state, "", url);
  }
}

/** Replays the current page's entrance by re-arming what plays it. */
export function replayEntrance() {
  const layer = document.querySelector<HTMLElement>(".wd-expand-layer");
  const about = document.querySelector<HTMLElement>(
    ".about-entrance[data-work-anim]",
  );
  const list = document.querySelector<HTMLElement>(
    ".wd-work-column[data-work-anim]",
  );
  const armed = [about, list].filter((n): n is HTMLElement => n !== null);

  if (layer) layer.setAttribute("data-reveal", "pending");
  for (const el of armed) delete el.dataset.workAnim;
  void document.body.offsetWidth;

  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (layer) layer.setAttribute("data-reveal", "on");
      for (const el of armed) el.dataset.workAnim = "on";
    }),
  );
}

const LABEL: Record<EntranceVariant, string> = {
  current: "Current",
  together: "Together",
  "with-panel": "With panel",
};

export function EntranceSwitch() {
  const [variant, setVariant] = useState<EntranceVariant>(ENTRANCE_DEFAULT);

  useEffect(() => {
    // Read after mount so the server and first client render match.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setVariant(current());
  }, []);

  const choose = useCallback((v: EntranceVariant) => {
    apply(v);
    setVariant(v);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.altKey && e.shiftKey)) return;
      if (e.code === "KeyE") {
        e.preventDefault();
        const i = ENTRANCE_VARIANTS.indexOf(current());
        choose(ENTRANCE_VARIANTS[(i + 1) % ENTRANCE_VARIANTS.length]);
      } else if (e.code === "KeyR") {
        e.preventDefault();
        replayEntrance();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [choose]);

  const btn = (on: boolean): React.CSSProperties => ({
    font: "inherit",
    color: on ? "#111" : "#f3f3f3",
    background: on ? "#f3f3f3" : "transparent",
    border: "1px solid rgba(255,255,255,0.3)",
    borderRadius: 6,
    padding: "3px 8px",
    cursor: "pointer",
  });

  return (
    <div
      data-entrance-switch
      role="group"
      aria-label="Entrance preview"
      style={{
        position: "fixed",
        left: 12,
        bottom: 12,
        zIndex: 2147483000,
        display: "flex",
        gap: 4,
        padding: 6,
        borderRadius: 10,
        background: "rgba(14,14,16,0.88)",
        font: "12px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace",
        border: "1px solid rgba(255,255,255,0.14)",
      }}
    >
      {ENTRANCE_VARIANTS.map((v) => (
        <button
          key={v}
          type="button"
          style={btn(v === variant)}
          aria-pressed={v === variant}
          onClick={() => choose(v)}
        >
          {LABEL[v]}
        </button>
      ))}
      <button type="button" style={btn(false)} onClick={replayEntrance}>
        Replay
      </button>
    </div>
  );
}
