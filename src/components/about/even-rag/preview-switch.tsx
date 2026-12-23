"use client";

/** Preview only (pf-h2p.51): flips every EvenRag off and on. Drop before shipping. */

import { useSyncExternalStore } from "react";

let on = true;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useEvenRagOn = () =>
  useSyncExternalStore(
    subscribe,
    () => on,
    () => true,
  );

export function EvenRagSwitch() {
  const state = useEvenRagOn();
  return (
    <button
      type="button"
      className="even-rag-switch"
      aria-pressed={state}
      onClick={() => {
        on = !on;
        listeners.forEach((listener) => listener());
      }}
    >
      Even lines: {state ? "on" : "off"}
    </button>
  );
}
