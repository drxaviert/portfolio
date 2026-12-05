"use client";

import { useEffect } from "react";

/**
 * Lines the first line's cap height up with the grid row top in engines that
 * do not implement `text-box-trim` (the CSS in about-reader.css handles the
 * rest). The line box carries half-leading plus the gap between the font's
 * ascent and its cap height; the right offset depends on the metrics of
 * whatever font the engine actually draws, so it is measured from the element's
 * own computed font on a canvas, not hard-coded.
 */
export function LeadAlign({ targetId }: { targetId: string }) {
  useEffect(() => {
    if (CSS.supports("text-box-trim", "trim-start")) return;
    const el = document.getElementById(targetId);
    const ctx = document.createElement("canvas").getContext("2d");
    if (!el || !ctx) return;

    const apply = () => {
      el.style.marginTop = "0px";
      const cs = getComputedStyle(el);
      const lineHeight = parseFloat(cs.lineHeight);
      ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const m = ctx.measureText("H");
      if (!Number.isFinite(lineHeight) || !m.fontBoundingBoxAscent) {
        el.style.marginTop = "";
        return;
      }
      const ascent = m.fontBoundingBoxAscent;
      const content = ascent + m.fontBoundingBoxDescent;
      const gap =
        (lineHeight - content) / 2 + (ascent - m.actualBoundingBoxAscent);
      el.style.marginTop = `${-gap}px`;
    };

    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    void document.fonts?.ready.then(apply);
    return () => {
      ro.disconnect();
      el.style.marginTop = "";
    };
  }, [targetId]);

  return null;
}
