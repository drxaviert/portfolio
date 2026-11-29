"use client";

import dynamic from "next/dynamic";

/**
 * The listening and sky tuner, kept out of the shipped bundle: the `NODE_ENV`
 * test folds to false in a production build, so the dynamic import (and the
 * tuner, sky controls and their stores it pulls in) never survives it.
 */
const ListeningTuner =
  process.env.NODE_ENV !== "production"
    ? dynamic(() =>
        import("./listening-tuner").then((m) => m.ListeningTuner),
      )
    : null;

export function ListeningTunerDev() {
  return ListeningTuner ? <ListeningTuner /> : null;
}
