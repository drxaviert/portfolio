"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { HorizonLive } from "@/components/horizon/horizon-live";
import { gateApplies } from "./mobile-gate-routes";
import { MESSAGE_LINK, MessageColumn } from "./message-screen";
import "./mobile-gate.css";

const DESKTOP_VIEW_KEY = "mobile-gate:desktop";
const DESKTOP_VIEWPORT = "width=1280";
const DEVICE_VIEWPORT = "width=device-width, initial-scale=1";
const SMALL_VIEWPORT = "(max-width: 767.98px)";

/**
 * Development only: the gate is down by default, so the phone layouts being
 * built under 768 can be previewed on a phone or a narrow window without a
 * query. `?gate=on` puts it back for the tab (kept in sessionStorage) and
 * `?gate=off` clears that. The NODE_ENV test folds to false in a production
 * build, so nothing here ships: production visitors still get the gate.
 */
const GATE_ON_KEY = "mobile-gate:dev-on";

type DevGate = "default" | "off" | "on";

function devGateState(): DevGate {
  if (process.env.NODE_ENV !== "development") return "default";

  const param = new URLSearchParams(window.location.search).get("gate");
  try {
    if (param === "on") window.sessionStorage.setItem(GATE_ON_KEY, "1");
    if (param === "off") window.sessionStorage.removeItem(GATE_ON_KEY);

    if (param === "off") return "off";
    if (param === "on" || window.sessionStorage.getItem(GATE_ON_KEY) === "1") {
      return "on";
    }

    return "off";
  } catch {
    return param === "on" ? "on" : "off";
  }
}

function subscribeDevGate(onChange: () => void) {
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
  const devGate = useSyncExternalStore(
    subscribeDevGate,
    devGateState,
    (): DevGate => "default",
  );
  // Server and first client render use "default", so the pathname alone decides
  // the SSR markup: no gate DOM is ever sent for a phone-ready route.
  const active = devGate !== "off" && gateApplies(pathname, devGate === "on");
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
