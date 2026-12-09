"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { drawerVariant } from "@/components/work/drawer-variant";

/**
 * Dev-only motion-debug overlay (docs/motion-debugging.md). The NODE_ENV test
 * folds to false in a production build, so the dynamic import below, and with it
 * the panel and the time warp, never reach the bundle. The root layout also
 * mounts this only in development.
 */
const Panel =
  process.env.NODE_ENV === "development"
    ? dynamic(() => import("./panel").then((m) => m.MotionDebugPanel), {
        ssr: false,
      })
    : null;

const ON_KEY = "motion-debug:on";

export function MotionDebugLoader() {
  const [on, setOn] = useState(false);

  // Remember `?drawer=` from the landing URL before a card click replaces it.
  useEffect(() => {
    drawerVariant();
  }, []);

  useEffect(() => {
    // The warp boots from a head script that only runs when the flag is set.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOn("__timeWarp" in window);
    const onKey = (e: KeyboardEvent) => {
      if (!(e.altKey && e.shiftKey && e.code === "KeyS")) return;
      e.preventDefault();
      try {
        const next = window.localStorage.getItem(ON_KEY) === "1" ? "0" : "1";
        window.localStorage.setItem(ON_KEY, next);
      } catch {
        /* ignore */
      }
      // The clock must exist before the page's own code runs: reload to (un)install.
      const url = window.location.href.replace(
        /([?&])speed(=[^&#]*)?(&|(?=#)|$)/,
        "$1",
      );
      if (url === window.location.href) window.location.reload();
      else window.location.href = url;
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!Panel || !on) return null;
  return <Panel />;
}
