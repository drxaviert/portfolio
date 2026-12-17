import { createContext } from "react";

/**
 * Orb expressions: one source of truth for the nav head's emotions.
 *
 * An expression is a name on the orb (`data-expression`); orb-expression.css
 * maps each name to a pose (custom-property tokens) plus an optional tiny
 * motion loop, and enter/exit timings shared by all. A new emotion is one
 * entry here and one token block there. Nothing runs per frame in JS: the
 * gaze spring keeps writing the eyes' own transform; expressions use the
 * independent `translate` / `scale` / `rotate` properties, so they compose.
 *
 * The face parts an expression needs (pupils, brows, sweat) only render when
 * `OrbExpressiveContext` is true, so the shipped nav DOM is unchanged until an
 * expression is adopted.
 */
export const ORB_EXPRESSIONS = [
  {
    id: "scared-wide",
    label: "A. Wide-eyed",
    note: "eyes grow, pupils shrink to pinpoints, quick tremble",
  },
  {
    id: "scared-wince",
    label: "B. Wince",
    note: "eyes squeeze into > <, orb squashes and shivers",
  },
  {
    id: "scared-dart",
    label: "C. Darting",
    note: "pupils dart, sweat bead, slight backward lean",
  },
  {
    id: "scared-cower",
    label: "D. Cower",
    note: "worried brows, eyes glance up, shrinks and pales",
  },
] as const;

export type OrbExpression = (typeof ORB_EXPRESSIONS)[number]["id"];

export const OrbExpressiveContext = createContext(false);

/**
 * Applying an expression to an orb from outside React (the slingshot host's
 * clone is driven by phase attributes, not props). `data-expression` is the
 * pose; `data-loop` is the tremor that rides on it, and it outlives the pose by
 * the exit duration so the loop's amplitude can ease to zero instead of the
 * animation being cut. Both CSS and GazeOrb go through here.
 */
export const ORB_EXIT_MS = 480;
const exitTimers = new WeakMap<HTMLElement, number>();

export function setOrbExpression(
  orb: HTMLElement,
  expression: OrbExpression | undefined,
) {
  const pending = exitTimers.get(orb);
  if (pending) window.clearTimeout(pending);
  exitTimers.delete(orb);

  if (expression) {
    orb.dataset.expression = expression;
    orb.dataset.loop = expression;
    return;
  }

  delete orb.dataset.expression;
  if (orb.dataset.loop) {
    exitTimers.set(
      orb,
      window.setTimeout(() => delete orb.dataset.loop, ORB_EXIT_MS),
    );
  }
}

/**
 * Slingshot phase to expression: one config for what the head feels when.
 * A phase with no entry (press, rest, return, idle) is neutral.
 */
export type PhaseMap = Partial<Record<string, OrbExpression>>;

export const ORB_PHASE_MAPS = {
  combo: { drag: "scared-cower", flight: "scared-wince" },
  wide: { drag: "scared-wide", flight: "scared-wide" },
  wince: { drag: "scared-wince", flight: "scared-wince" },
  dart: { drag: "scared-dart", flight: "scared-dart" },
  cower: { drag: "scared-cower", flight: "scared-cower" },
} satisfies Record<string, PhaseMap>;

export type PhaseMapId = keyof typeof ORB_PHASE_MAPS;

/** Flight speeds (px/s): below CALM a rolling head relaxes; it re-scares above WAKE (a bounce). */
export const CALM_SPEED = 60;
export const WAKE_SPEED = 140;

/**
 * Turns (phase, speed) into the expression to show. Stateful only for the calm
 * hysteresis: a flight starts scared whatever the stale speed reads, so release
 * hands the pull's expression straight to the flight's with no neutral frame
 * between; the head relaxes only once it has been fast and has since dropped
 * below CALM.
 */
export function createPhaseDriver(map: PhaseMap) {
  let phase = "idle";
  let scared = false;
  let armed = false;

  return (nextPhase: string, speed: number): OrbExpression | undefined => {
    if (nextPhase !== phase) {
      phase = nextPhase;
      scared = nextPhase === "flight";
      armed = false;
    }

    if (phase !== "flight") return map[phase];

    if (speed >= WAKE_SPEED) {
      armed = true;
      scared = true;
    } else if (scared && armed && speed < CALM_SPEED) {
      scared = false;
    }

    return scared ? map.flight : undefined;
  };
}
