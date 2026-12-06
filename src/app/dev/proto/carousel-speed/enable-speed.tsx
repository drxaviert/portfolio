"use client";

import { useEffect } from "react";

/** Turns the motion-debug overlay on (docs/motion-debugging.md) and reloads once. */
export function EnableSpeed() {
  useEffect(() => {
    if ("__timeWarp" in window) return;
    try {
      window.localStorage.setItem("motion-debug:on", "1");
    } catch {
      return;
    }
    window.location.reload();
  }, []);
  return null;
}
