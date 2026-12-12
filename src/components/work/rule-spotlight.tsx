"use client";

import { useEffect } from "react";
import { mq } from "@/lib/breakpoints";
import { createScrollGeometry } from "@/lib/scroll-geometry";
import { READER_SCROLL_ID } from "./parts";

/**
 * The home page's frame-line spotlight (home/frame-line-spotlight.tsx), for a
 * case study's horizontal hairlines.
 *
 * Same behaviour and constants: a rule lights when the pointer is within 80px
 * of it (smoothstep weight), the light is a pool centred under the pointer
 * along the rule, and reduced motion swaps the pool for a whole-rule fade at
 * 0.4 strength. Rules are pseudo-elements (`::after`, reader.css), so the
 * script only writes `--rule-x` and `--rule-light` on the host. One rAF-batched
 * pointermove listener; fine pointers only, from 768 up, like the home lines.
 *
 * No layout reads per frame: rule positions and ::after widths are measured
 * once (lib/scroll-geometry.ts) and re-measured on resize / late media; each
 * frame combines scrollTop with those cached offsets.
 */

const PROXIMITY = 80;
const REDUCED_STRENGTH = 0.4;
const HOSTS =
  ".wd-cells, .wd-prose > .wd-h2, .wd-notes, .wd-projnav, .read-more__rule, .wd-copy-rule";

function smoothstep(value: number): number {
  const t = Math.min(1, Math.max(0, value));

  return t * t * (3 - 2 * t);
}

export function RuleSpotlight() {
  useEffect(() => {
    const scroll = document.getElementById(READER_SCROLL_ID);

    if (!scroll) return;

    const root = scroll;
    const hoverQuery = window.matchMedia("(hover: hover) and (pointer: fine)");

    if (!hoverQuery.matches) return;

    const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mdQuery = window.matchMedia(mq.md);
    let pointer: { x: number; y: number } | null = null;
    let frame = 0;
    let lit = new Set<HTMLElement>();
    let pointerDirty = false;
    const pseudoWidths = new Map<HTMLElement, number>();
    const geometry = createScrollGeometry(
      root,
      HOSTS,
      // Write phase: lines moved, relight against the new positions.
      () => {
        if (pointer) schedule();
      },
      // Read phase.
      (geometry) => {
        pseudoWidths.clear();
        for (const box of geometry.boxes) {
          pseudoWidths.set(
            box.el,
            parseFloat(getComputedStyle(box.el, "::after").width),
          );
        }
      },
    );

    function release(host: HTMLElement) {
      // Keep --rule-x: the pool fades out where it last was, like the home
      // lines, instead of jumping off the strip and cutting the 160ms fade.
      host.style.removeProperty("--rule-light");
    }

    function apply() {
      frame = 0;

      const next = new Set<HTMLElement>();

      if (pointer && mdQuery.matches) {
        const { x, y } = pointer;

        if (pointerDirty) {
          // Pointer-driven frame only: one root read, never on scroll frames.
          const r = root.getBoundingClientRect();

          geometry.rootTop = r.top;
          geometry.rootLeft = r.left;
          pointerDirty = false;
        }

        const scrollTop = root.scrollTop;

        for (const box of geometry.boxes) {
          const host = box.el;
          // scrollTop is in layout px; under a fit zoom the line moves zoom x as far.
          const top =
            geometry.rootTop +
            box.top -
            (scrollTop - geometry.scrollTop) * box.zoom;
          const left = geometry.rootLeft + box.left;
          const distance = Math.abs(y - top);

          if (distance > PROXIMITY || box.width === 0) continue;

          // The reader can sit under a fit zoom: boxes are in screen px, the
          // pseudo's width and --rule-x in layout px.
          const width = (pseudoWidths.get(host) ?? 0) * box.zoom;

          if (!(width > 0) || x < left || x > left + width) continue;

          const weight = smoothstep(1 - distance / PROXIMITY);

          host.style.setProperty(
            "--rule-light",
            (reducedQuery.matches ? weight * REDUCED_STRENGTH : weight).toFixed(
              4,
            ),
          );
          host.style.setProperty(
            "--rule-x",
            `${((x - left) / box.zoom).toFixed(1)}px`,
          );
          next.add(host);
        }
      }

      for (const host of lit) {
        if (!next.has(host)) release(host);
      }

      lit = next;
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(apply);
    }

    function onPointerMove(event: PointerEvent) {
      pointer = { x: event.clientX, y: event.clientY };
      pointerDirty = true;
      schedule();
    }

    function clearPointer() {
      pointer = null;
      schedule();
    }

    root.addEventListener("pointermove", onPointerMove, { passive: true });
    root.addEventListener("pointerleave", clearPointer);
    // The panel can finish a FLIP (transform scale) after the last measure;
    // one re-measure per hover entry picks up its settled geometry.
    root.addEventListener("pointerenter", geometry.measure, { passive: true });
    root.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("blur", clearPointer);

    return () => {
      if (frame) cancelAnimationFrame(frame);
      geometry.destroy();
      root.removeEventListener("pointermove", onPointerMove);
      root.removeEventListener("pointerleave", clearPointer);
      root.removeEventListener("pointerenter", geometry.measure);
      root.removeEventListener("scroll", schedule);
      window.removeEventListener("blur", clearPointer);
      for (const host of root.querySelectorAll<HTMLElement>(HOSTS)) {
        host.style.removeProperty("--rule-light");
        host.style.removeProperty("--rule-x");
      }
    };
  }, []);

  return null;
}
