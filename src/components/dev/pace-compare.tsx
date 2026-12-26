"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { EXIT } from "@/components/canvas/exit";
import { INTRO, INTRO_MS } from "@/components/canvas/intro";

/**
 * Dev only (pf-9cv.33): compare how long the Work Playground takes to open, and
 * to leave. Open `/work/work-playground?pace`, then use the buttons or the keys:
 * 1 to 4 pick an entrance and play it, R plays it again, E switches the exit
 * (leave with Esc or Back to see it). The choice lasts for the browser tab, over
 * a reload and over leaving and coming back; `?pace=off` puts the panel away.
 *
 * It rescales the beats of intro.ts and exit.ts in place, each as a whole, and
 * plays an entrance by mounting the reader again. The study's page loads it
 * behind a NODE_ENV test, so a production build has none of this.
 */
const EXIT_MS = EXIT.tileDelayMs + EXIT.spreadMs + EXIT.fadeMs;

const ENTRANCES = [
  { ms: 1900, label: "1900 live" },
  { ms: 2300, label: "2300" },
  { ms: INTRO_MS, label: `${INTRO_MS}` },
  { ms: 3000, label: "3000" },
];
const EXITS = [
  { ms: EXIT_MS, label: `${EXIT_MS} live` },
  { ms: 550, label: "550" },
];

const setEntrance = scaler(INTRO, INTRO_MS, [
  "cameraDelayMs",
  "cameraDurationMs",
  "gapDelayMs",
  "gapDurationMs",
  "opacityDelayMinMs",
  "opacityDelayMaxMs",
  "opacityDurationMs",
  "grayDurationMs",
  "zoomDelayMs",
  "zoomDurationMs",
  "endMs",
]);
const setExit = scaler(EXIT, EXIT_MS, [
  "chromeDurationMs",
  "tileDelayMs",
  "spreadMs",
  "fadeMs",
]);

/** Scales the named beats from what they are in the source to a new total. */
function scaler<Beat extends string>(
  beats: Record<Beat, number>,
  totalMs: number,
  names: Beat[],
) {
  const source = { ...beats };

  return (ms: number) => {
    for (const name of names) {
      beats[name] = Math.round((source[name] * ms) / totalMs);
    }
  };
}

type Pace = { entrance: number; exit: number };

const KEY = "pace-compare";

/** The tab's choice, or null when the comparison is off. */
function readPace(): Pace | null {
  if (typeof window === "undefined") return null;

  const asked = new URLSearchParams(window.location.search).get("pace");
  if (asked === "off") window.sessionStorage.removeItem(KEY);

  const saved = window.sessionStorage.getItem(KEY);
  if (asked === "off" || (asked === null && saved === null)) return null;

  const [entrance, exit] = (saved ?? "").split(" ").map(Number);

  return {
    entrance: ENTRANCES.some(({ ms }) => ms === entrance) ? entrance : INTRO_MS,
    exit: EXITS.some(({ ms }) => ms === exit) ? exit : EXIT_MS,
  };
}

function applyPace(pace: Pace): void {
  window.sessionStorage.setItem(KEY, `${pace.entrance} ${pace.exit}`);
  setEntrance(pace.entrance);
  setExit(pace.exit);
}

// Here, not in an effect: the canvas reads its beats as it mounts.
const atLoad = readPace();
if (atLoad) applyPace(atLoad);

export function PaceCompare({ children }: { children: ReactNode }) {
  const [pace, setPace] = useState<Pace | null>(null);
  const [run, setRun] = useState(0);

  useEffect(() => {
    // Read after mount so the server and the first client render match.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPace(readPace());
  }, []);

  const pick = useCallback((next: Pace, replay: boolean) => {
    applyPace(next);
    setPace(next);
    if (replay) setRun((count) => count + 1);
  }, []);

  useEffect(() => {
    if (!pace) return;

    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) {
        return;
      }

      const entrance = ENTRANCES[Number(event.key) - 1];
      const key = event.key.toLowerCase();

      if (entrance) pick({ ...pace, entrance: entrance.ms }, true);
      else if (key === "r") pick(pace, true);
      else if (key === "e") pick({ ...pace, exit: otherExit(pace) }, false);
    };
    window.addEventListener("keydown", onKey);

    return () => window.removeEventListener("keydown", onKey);
  }, [pace, pick]);

  return (
    <>
      <Fragment key={run}>{children}</Fragment>
      {pace ? (
        <div
          className="pace-compare"
          // Focus stays where it was, so Esc and the arrow keys act as usual.
          onMouseDown={(event) => event.preventDefault()}
        >
          <style>{CSS}</style>
          <div>
            <span>In</span>
            {ENTRANCES.map(({ ms, label }, index) => (
              <button
                key={ms}
                type="button"
                aria-pressed={pace.entrance === ms}
                onClick={() => pick({ ...pace, entrance: ms }, true)}
              >
                <kbd>{index + 1}</kbd> {label}
              </button>
            ))}
            <button type="button" onClick={() => pick(pace, true)}>
              <kbd>R</kbd> replay
            </button>
          </div>
          <div>
            <span>Out</span>
            {EXITS.map(({ ms, label }) => (
              <button
                key={ms}
                type="button"
                aria-pressed={pace.exit === ms}
                onClick={() => pick({ ...pace, exit: ms }, false)}
              >
                {label}
              </button>
            ))}
            <small>E, then Esc or Back</small>
          </div>
        </div>
      ) : null}
    </>
  );
}

function otherExit(pace: Pace): number {
  return EXITS.find(({ ms }) => ms !== pace.exit)?.ms ?? EXIT_MS;
}

/*
 * Under the nav on a desktop. On a phone (mq.phoneNav) under the pill, which is
 * at the top there. It leaves with the reader, so it is not in the way of
 * judging the exit.
 */
const CSS = `
.pace-compare {
  position: absolute;
  top: var(--nav-top-space);
  left: 32px;
  z-index: 40;
  display: grid;
  gap: 6px;
  padding: 8px 10px;
  border-radius: 10px;
  background: rgb(20 20 24 / 0.88);
  color: #fff;
  font: 12px/1.4 system-ui, sans-serif;
  touch-action: manipulation;
}
.pace-compare div { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.pace-compare span { width: 22px; }
.pace-compare small { opacity: 0.7; }
.pace-compare button {
  min-height: 28px;
  padding: 0 9px;
  border-radius: 6px;
  background: rgb(255 255 255 / 0.14);
  color: #fff;
}
.pace-compare button[aria-pressed="true"] { background: #fff; color: #111; }
.pace-compare kbd { opacity: 0.6; font: inherit; }
.cv-reader[data-leaving] + .pace-compare {
  opacity: 0;
  pointer-events: none;
  transition: opacity 80ms;
}
@media (max-width: 767.98px), (orientation: landscape) and (max-height: 500px) {
  .pace-compare { top: calc(var(--nav-top-space) + 60px); left: 16px; right: 16px; }
  .pace-compare button { min-height: 40px; }
  .pace-compare kbd, .pace-compare small { display: none; }
}
`;
