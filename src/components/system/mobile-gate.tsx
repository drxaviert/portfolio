"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { HorizonLive } from "@/components/horizon/horizon-live";
import {
  GATE_DEV_ON_KEY,
  GATE_OFF_ATTR,
  GATE_REVIEW_KEY,
  gateApplies,
  isRelaxedGate,
  resolveGate,
  type GateMode,
} from "./mobile-gate-routes";
import { MESSAGE_LINK, MessageColumn } from "./message-screen";
import "./mobile-gate.css";

const DESKTOP_VIEW_KEY = "mobile-gate:desktop";
const DESKTOP_VIEWPORT = "width=1280";
const DEVICE_VIEWPORT = "width=device-width, initial-scale=1";
const SMALL_VIEWPORT = "(max-width: 767.98px)";

/**
 * The `?gate=` switch (rule in mobile-gate-routes.ts, shared with the pre-paint
 * script). The gate is down for everyone on every route (GATE_DEFAULT_ON =
 * false); `?gate=on` puts it back for the tab, `?gate=off` clears that. With
 * GATE_DEFAULT_ON true: dev and preview stay ungated, production follows
 * PHONE_READY and the owner's `?gate=off` review flag.
 */
const RELAXED = isRelaxedGate(
  process.env.NODE_ENV,
  process.env.NEXT_PUBLIC_VERCEL_ENV,
);

function gateState(): GateMode {
  return resolveGate(
    RELAXED,
    new URLSearchParams(window.location.search).get("gate"),
    window.sessionStorage,
    GATE_DEV_ON_KEY,
    GATE_REVIEW_KEY,
  );
}

function subscribeGate(onChange: () => void) {
  window.addEventListener("popstate", onChange);

  return () => window.removeEventListener("popstate", onChange);
}

function applyDesktopViewport() {
  document.documentElement.dataset.desktopView = "";

  document
    .querySelector<HTMLMetaElement>('meta[name="viewport"]')
    ?.setAttribute("content", DESKTOP_VIEWPORT);
}

/**
 * Desktop browsers ignore the viewport meta, so a narrow window keeps the
 * narrow layout after the bypass. Leave neither the marker nor the session flag
 * behind; the gate's own CSS follows the viewport, so it stays up.
 */
function clearBypass() {
  document.documentElement.removeAttribute("data-desktop-view");

  try {
    window.sessionStorage.removeItem(DESKTOP_VIEW_KEY);
  } catch {}
}

/**
 * The under-768 screen: the one message the site shows instead of the pages
 * while the mobile layouts are still being built. It copies the boundary
 * screens' column, sits above the dock and drawer, and only asks the horizon
 * to boot once the browser has confirmed the viewport is narrow — desktop
 * loads never create its extra canvas.
 *
 * "View the desktop version anyway" writes a session flag, so a reload stays in
 * desktop layout, and widens the layout viewport to 1280px, which is the same
 * render a phone's "Request desktop site" gets. A desktop browser ignores that
 * meta, so the click is only kept if the next frame really is wider than 768.
 */
export function MobileGate() {
  const pathname = usePathname();
  const mode = useSyncExternalStore(subscribeGate, gateState, (): GateMode =>
    RELAXED ? "off" : "default",
  );
  // Server and first client render use that snapshot, so no gate DOM is ever
  // sent while the gate is off (the default); with GATE_DEFAULT_ON the
  // pathname alone decides, and no gate DOM is sent for a phone-ready route.
  const active = mode !== "off" && gateApplies(pathname, mode === "on");
  const [narrow, setNarrow] = useState(false);
  const [tooNarrow, setTooNarrow] = useState(false);

  useEffect(() => {
    const query = window.matchMedia(SMALL_VIEWPORT);
    const sync = () => setNarrow(query.matches);

    sync();
    query.addEventListener("change", sync);

    return () => query.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    // Keep the pre-paint marker in step with the state (client navigation,
    // `?gate=` on a later URL): it hides the SSR gate and releases its lock.
    document.documentElement.toggleAttribute(GATE_OFF_ATTR, mode === "off");
  }, [mode]);

  useEffect(() => {
    // The bypass belongs to the gate: on a route the gate does not cover, undo
    // its viewport and marker (the session flag stays, so a gated route the
    // visitor goes back to keeps their choice).
    if (!active) {
      if (document.documentElement.hasAttribute("data-desktop-view")) {
        document.documentElement.removeAttribute("data-desktop-view");
        document
          .querySelector<HTMLMetaElement>('meta[name="viewport"]')
          ?.setAttribute("content", DEVICE_VIEWPORT);
      }

      return;
    }

    let bypassed = false;

    try {
      bypassed = window.sessionStorage.getItem(DESKTOP_VIEW_KEY) === "1";
    } catch {}

    if (!bypassed) return;

    applyDesktopViewport();

    const frame = requestAnimationFrame(() => {
      if (window.matchMedia(SMALL_VIEWPORT).matches) {
        clearBypass();
        setTooNarrow(true);
      }
    });

    return () => cancelAnimationFrame(frame);
  }, [active]);

  // /dev pieces are full-screen and own their touch interaction, and phone-ready
  // routes (PHONE_READY) have their own layout: no gate DOM, no horizon boot.
  if (!active) return null;

  function viewDesktop() {
    try {
      window.sessionStorage.setItem(DESKTOP_VIEW_KEY, "1");
    } catch {}

    applyDesktopViewport();

    requestAnimationFrame(() => {
      if (window.matchMedia(SMALL_VIEWPORT).matches) {
        clearBypass();
        setTooNarrow(true);
      }
    });
  }

  return (
    <div
      data-mobile-gate=""
      role="dialog"
      aria-modal="true"
      aria-labelledby="mobile-gate-title"
      className="flex-col overflow-y-auto bg-surface text-on-surface"
    >
      {narrow ? <HorizonLive /> : null}

      <MessageColumn
        kicker="Mobile · WIP"
        title="Best viewed on a computer."
        titleId="mobile-gate-title"
        centered
      >
        <p>
          The mobile version is still being built. For the full experience, open
          this site on a laptop or desktop.
        </p>

        {tooNarrow ? (
          <p role="status">
            This window is too narrow for the desktop version. Widen it, or open
            the site on a computer.
          </p>
        ) : (
          <p>
            <button
              type="button"
              onClick={viewDesktop}
              className={`${MESSAGE_LINK} inline-flex min-h-11 items-center text-left`}
            >
              View the desktop version anyway
            </button>
          </p>
        )}
      </MessageColumn>
    </div>
  );
}
