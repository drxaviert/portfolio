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
