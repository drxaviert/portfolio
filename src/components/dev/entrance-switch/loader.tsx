"use client";

import dynamic from "next/dynamic";

/** Dev-only mount (pf-3x9.150); the NODE_ENV test folds away in production. */
const Switch =
  process.env.NODE_ENV === "development"
    ? dynamic(() => import("./entrance-switch").then((m) => m.EntranceSwitch), {
        ssr: false,
      })
    : null;

export function EntranceSwitchLoader() {
  return Switch ? <Switch /> : null;
}
