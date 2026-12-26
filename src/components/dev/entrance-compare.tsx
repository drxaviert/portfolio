"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BEAT_MS,
  runEntranceGate,
  TOTAL_BEATS,
} from "@/components/home/home-entrance";
import { isHomeCovered } from "@/components/home/home-cover";
import { useReducedMotion } from "@/components/home/use-reduced-motion";
import {
  ENTRANCE_BEATS,
  ENTRANCE_KEY,
  ENTRANCE_QUIET_ID,
} from "./entrance-beat-script";

/**
 * Dev only (pf-5lp.66): the home entrance at four speeds, to replay and pick
 * from. Open `/?entrance`; keys 1 to 4 or the buttons choose a beat and replay,
 * R replays. The beat is the only thing that changes (entrance-beat-script.ts).
 * home-entrance.tsx loads this behind a NODE_ENV test, so a production build has
 * none of it.
 *
 * It sits where the page has room: the left margin on a desktop, under the nav
 * on a tablet. A phone has none, so there it lies over the top card and is gone
 * while the entrance plays.
 */
const CSS = `
.entrance-compare {
  position: fixed; z-index: 9999; display: flex; align-items: stretch; gap: 4px;
  padding: 4px; border-radius: 10px; background: rgb(20 20 24 / 0.9); color: #fff;
  font: 12px/1.25 system-ui, sans-serif; touch-action: manipulation;
  bottom: 3px; left: 50%; translate: -50% 0;
}
.entrance-compare button {
  min-width: 48px; min-height: 40px; padding: 2px 6px; border-radius: 7px;
  background: rgb(255 255 255 / 0.12); color: inherit; font: inherit;
  font-variant-numeric: tabular-nums; white-space: nowrap; cursor: pointer;
}
.entrance-compare button:hover { background: rgb(255 255 255 / 0.22); }
.entrance-compare button:focus-visible { outline: 2px solid #fff; outline-offset: 1px; }
.entrance-compare button[aria-pressed="true"] { background: #fff; color: #111; }
.entrance-compare b { display: block; font-weight: 600; font-size: 13px; }
.entrance-compare small { font-size: 10px; opacity: 0.8; }
.entrance-compare p { display: none; margin: 0; text-align: center; }
@media (max-width: 767.98px) {
  .entrance-compare { top: max(18px, env(safe-area-inset-top)); bottom: auto; max-width: calc(100vw - 20px); }
  .entrance-compare button { min-width: 44px; min-height: 48px; padding: 2px 5px; }
  .entrance-compare[data-playing] { visibility: hidden; }
}
@media (min-width: 1280px) {
  .entrance-compare { top: 64px; bottom: auto; left: 8px; translate: none; width: 90px; flex-direction: column; }
  .entrance-compare p { display: block; }
}
`;

/** Restarts the entrance from its first frame, in one task: no frame in between. */
function replayInPlace(beat: number) {
  const root = document.documentElement;

  // Marked as played, every entrance animation is cancelled; unmarked, all are
  // made again together at 0, as at first paint. getAnimations() flushes style.
  root.dataset.entrancePlayed = "true";
  root.style.setProperty("--entrance-beat", `${beat}ms`);
  document.getAnimations();
  delete root.dataset.entrancePlayed;
  document.getAnimations();
  root.dataset.entranceStart = String(performance.now());
  runEntranceGate(root);
}

/** Only the four cards on screen at load carry the entrance (home-carousel.tsx). */
function carouselHasMoved() {
  return Array.from(document.querySelectorAll<HTMLElement>(".car-frame")).some(
    (frame) =>
      frame.offsetWidth > 0 &&
      getComputedStyle(frame).visibility !== "hidden" &&
      !frame.querySelector(":scope > .car-entrance"),
  );
}

function stored(): number | null {
  try {
    const beat = Number(window.localStorage.getItem(ENTRANCE_KEY));
    return ENTRANCE_BEATS.find((known) => known === beat) ?? null;
  } catch {
    return null;
  }
}

/** The address keeps a bare `?entrance`, so a reload plays the choice, not the link's. */
function writeAddress(on: boolean) {
  const url = new URL(window.location.href);
  url.searchParams.delete("entrance");
  const rest = url.searchParams.toString();
  const query = [on ? "entrance" : "", rest].filter(Boolean).join("&");
  window.history.replaceState(
    window.history.state,
    "",
    `${url.pathname}${query ? `?${query}` : ""}${url.hash}`,
  );
}

const isPlaying = () =>
  document.documentElement.dataset.entrancePlayed !== "true";

export function EntranceCompare() {
  // Loaded without SSR, so the first render may read the browser.
  const [beat, setBeat] = useState(stored);
  const [playing, setPlaying] = useState(isPlaying);
  const reduced = useReducedMotion();
  const on = beat !== null;

  const play = useCallback((next: number) => {
    if (
      window.location.pathname !== "/" ||
      isHomeCovered() ||
      document.body.style.overflow === "hidden"
    ) {
      return;
    }
    window.localStorage.setItem(ENTRANCE_KEY, String(next));
    setBeat(next);
    if (carouselHasMoved()) window.location.reload();
    else replayInPlace(next);
  }, []);

  useEffect(() => {
    if (!on) return;

    if (window.location.pathname === "/") writeAddress(true);
    const observer = new MutationObserver(() => setPlaying(isPlaying()));
    observer.observe(document.documentElement, {
      attributeFilter: ["data-entrance-played"],
    });

    return () => observer.disconnect();
  }, [on]);

  useEffect(() => {
    if (beat === null) return;

    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat)
        return;
      const next = ENTRANCE_BEATS[Number(event.key) - 1];
      if (next) play(next);
      else if (event.key.toLowerCase() === "r") play(beat);
    };
    window.addEventListener("keydown", onKey);

    return () => window.removeEventListener("keydown", onKey);
  }, [beat, play]);

  if (beat === null) return null;

  const turnOff = () => {
    window.localStorage.removeItem(ENTRANCE_KEY);
    document.documentElement.style.removeProperty("--entrance-beat");
    document.getElementById(ENTRANCE_QUIET_ID)?.remove();
    writeAddress(false);
    setBeat(null);
  };

  return (
    <div
      className="entrance-compare"
      data-playing={playing ? "" : undefined}
      role="group"
      aria-label="Entrance speed"
    >
      <style>{CSS}</style>
      <p>
        {reduced ? (
          "Reduced motion: one 120ms fade"
        ) : (
          <>
            <b>{beat}ms beat</b>
            {beat * TOTAL_BEATS}ms total
          </>
        )}
      </p>
      {ENTRANCE_BEATS.map((option, index) => (
        <button
          key={option}
          type="button"
          aria-pressed={beat === option}
          aria-label={`${option}ms beat, ${option * TOTAL_BEATS}ms in total`}
          title={`Key ${index + 1}${option === BEAT_MS ? ", the live speed" : ""}`}
          onClick={() => play(option)}
        >
          <b>{option}</b>
          <small>{option * TOTAL_BEATS}ms</small>
        </button>
      ))}
      <button type="button" title="Key R" onClick={() => play(beat)}>
        Replay
      </button>
      <button
        type="button"
        title="A real load of the page at this speed"
        onClick={() => window.location.reload()}
      >
        Load
      </button>
      <button
        type="button"
        aria-label="Turn the comparison off"
        title="Turn off"
        onClick={turnOff}
      >
        ×
      </button>
    </div>
  );
}
