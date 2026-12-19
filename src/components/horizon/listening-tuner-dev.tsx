"use client";

import dynamic from "next/dynamic";
import { useSyncExternalStore } from "react";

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

const PHONE = "(max-width: 767.98px)";

function subscribePhone(onChange: () => void) {
  const query = window.matchMedia(PHONE);

  query.addEventListener("change", onChange);

  return () => query.removeEventListener("change", onChange);
}

export function ListeningTunerDev() {
  // Under 768 the panel covers the phone layouts being previewed, so it stays
  // away there.
  const phone = useSyncExternalStore(
    subscribePhone,
    () => window.matchMedia(PHONE).matches,
    () => false,
  );

  return ListeningTuner && !phone ? <ListeningTuner /> : null;
}
