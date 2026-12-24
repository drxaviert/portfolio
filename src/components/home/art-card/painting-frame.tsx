import type { CSSProperties, ReactNode } from "react";
import type { DailyArt } from "@/lib/daily-art";
import "./painting-frame.css";

/** Width over height; 4:3 when the record has no usable size. */
export function artRatio(art: Pick<DailyArt, "width" | "height">): number {
  const ratio = art.width / art.height;

  return Number.isFinite(ratio) && ratio > 0 ? ratio : 4 / 3;
}

/**
 * The painting's frame. Outer box = the artwork's aspect, so the frame itself
 * never stretches or crops the composition:
 *
 *   height = min(100cqh, frame-share / aspect)
 *   width  = height × aspect
 *
 * `cqh`/`cqw` come from the card (or the lab stage), which is a size container.
 * That keeps the sizing in CSS: a panorama is capped by the share of the
 * available width, a portrait is capped by the card height, and neither needs
 * a measure pass or a client re-render.
 *
 * The material follows the phase, not the artwork: ornate gilt on the light
 * surface and the same ornate gilt with the walnut palette at night. The
 * frame structure is shared; globals.css supplies only the phase colours.
 * Every painting uses the same frame.
 */

type PaintingFrameProps = {
  art: Pick<DailyArt, "width" | "height">;
  children: ReactNode;
  className?: string;
  /** Decorative strips rendered in the shred slot below the frame. */
  shred?: ReactNode;
};

export function PaintingFrame({
  art,
  children,
  className = "",
  shred,
}: PaintingFrameProps) {
  return (
    <div
      className={`painting-frame ${className}`.trim()}
      style={{ "--art-ratio": artRatio(art) } as CSSProperties}
    >
      <div className="painting-frame-mount">
        <div className="painting-frame-window">{children}</div>
      </div>
      {shred ? (
        <div className="painting-frame-shred" aria-hidden="true">
          {shred}
        </div>
      ) : null}
    </div>
  );
}
