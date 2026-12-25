"use client";

import { useEffect } from "react";
import { clearDrift, measureDrift, writeDrift } from "@/components/media/drift";
import "@/components/media/drift.css";
import { registerResizeStep } from "@/lib/resize-step";

/**
 * Pieces option A shows whole, on top of the ones that already opt out: at a 35%
 * travel the drift crops 13% off each side and up to 17% off the top or bottom of
 * a piece that is fully in view, and these have something to read there. If A is
 * picked they become `"parallax": false` in their manifests.
 */
const WHOLE_IN_A = [
  "attitude-oceanly", // titles 14% from the sides, so they would touch the frame
  "11242024-ordinary-growthfactors", // captions 10% from the bottom
  "metaview-keynote", // product UI and a logo wall
  "niod-deciem-good-form", // a line of type 12% from the left
  "lpl-main", // the mark 5% from the left
  "lpl-social", // social-post mock-ups 15% from the top and bottom
];

const READER =
  ".wd-expand-layer:not([data-exit-ghost]) .wd-drawer-view:not([data-leave]) .wd-reader-scroll";

/**
 * React has taken the server's markup over. This control hydrates before the page
 * does, and writing to a figure first would read as a mismatch.
 */
const hydrated = (element: Element | null) =>
  element !== null &&
  Object.keys(element).some((key) => key.startsWith("__reactFiber$"));

function showWhole(scroller: HTMLElement, on: boolean) {
  for (const frame of scroller.querySelectorAll<HTMLElement>(
    ".parallax-frame",
  )) {
    const asset = frame.querySelector<HTMLImageElement | HTMLVideoElement>(
      ".media-asset",
    );
    const url = asset?.getAttribute("poster") ?? asset?.getAttribute("src");

    if (on && WHOLE_IN_A.some((id) => url?.includes(`/${id}`))) {
      frame.style.setProperty("--parallax-travel", "0");
    } else {
      frame.style.removeProperty("--parallax-travel");
    }
  }
}

/** Binds an option to whichever page the drawer is showing. */
export function useParallaxTrial(choice: string | null) {
  useEffect(() => {
    if (choice !== "a" && choice !== "b") return;

    let scroller: HTMLElement | null = null;
    let release = () => {};
    let refresh = () => {};
    let retry = 0;

    const bind = () => {
      const next = document.querySelector<HTMLElement>(READER);
      if (next === scroller) return;
      const last = [...(next?.querySelectorAll(".wd-fig") ?? [])].at(-1);
      if (next && !hydrated(last ?? next)) {
        cancelAnimationFrame(retry);
        retry = requestAnimationFrame(bind);
        return;
      }
      release();
      release = () => {};
      refresh = () => {};
      scroller = next;
      if (!next) return;

      if (choice === "a") {
        showWhole(next, true);
        refresh = () => showWhole(next, true);
        release = () => showWhole(next, false);
        return;
      }

      // Measured before the page's first paint, then again on every resize, in
      // the reader's shared read-then-write step.
      const step = registerResizeStep({
        targets: [next, ...next.children],
        read: () => measureDrift(next),
        write: writeDrift,
      });
      step.runInitial();
      refresh = step.request;
      release = () => {
        step.destroy();
        clearDrift(next);
      };
    };

    bind();
    const observer = new MutationObserver((records) => {
      bind();
      // A masonry row was dealt again: its figures are new elements.
      const dealt = records.some(
        ({ type, target }) =>
          type === "childList" &&
          target instanceof Element &&
          target.closest(".wd-fig-row") &&
          scroller?.contains(target),
      );
      if (dealt) refresh();
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-leave", "data-exit-ghost"],
    });

    return () => {
      cancelAnimationFrame(retry);
      observer.disconnect();
      release();
    };
  }, [choice]);
}
