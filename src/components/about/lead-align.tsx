"use client";

import { useEffect } from "react";
import { mq } from "@/lib/breakpoints";
import { registerResizeStep } from "@/lib/resize-step";

/**
 * Lines the first line's cap height up with the grid row top in engines that
 * do not implement `text-box-trim` (the CSS in about-reader.css handles the
 * rest). The line box carries half-leading plus the gap between the font's
 * ascent and its cap height; the right offset depends on the metrics of
 * whatever font the engine actually draws, so it is measured from the element's
 * own computed font on a canvas, not hard-coded. Below 768 the title sits above
 * the portrait, not beside it, so there is nothing to line up.
 */
export function LeadAlign({ targetId }: { targetId: string }) {
  useEffect(() => {
    if (CSS.supports("text-box-trim", "trim-start")) return;
    const el = document.getElementById(targetId);
    const ctx = document.createElement("canvas").getContext("2d");
    if (!el || !ctx) return;

    // Reader resize step (lib/resize-step.ts): the metrics are read, then the
    // margin is written. Margin does not change the font or line height, so
    // no reset write is needed before the read.
    const step = registerResizeStep({
      targets: [el],
      read() {
        if (window.matchMedia(mq.belowMd).matches) return "";

        const cs = getComputedStyle(el);
        const lineHeight = parseFloat(cs.lineHeight);
        ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        const m = ctx.measureText("H");
        if (!Number.isFinite(lineHeight) || !m.fontBoundingBoxAscent) {
          return "";
        }
        const ascent = m.fontBoundingBoxAscent;
        const content = ascent + m.fontBoundingBoxDescent;
        const gap =
          (lineHeight - content) / 2 + (ascent - m.actualBoundingBoxAscent);

        return `${-gap}px`;
      },
      write(marginTop) {
        el.style.marginTop = marginTop;
      },
    });

    step.runInitial();

    return () => {
      step.destroy();
      el.style.marginTop = "";
    };
  }, [targetId]);

  return null;
}
