"use client";

import { useState, type CSSProperties, type Ref } from "react";
import {
  DOT_BLEED,
  DOT_SLOTS,
  dotLook,
  moveRow,
  windowStart,
  type DotRow,
} from "./position-dots-model";
import "./position-dots.css";

/** `n` places along the row, in the row's own spacing token. */
const places = (n: number) => `calc(var(--pd-pitch) * ${n})`;

/**
 * Where you are in a set, as a row of dots: the current one bright, at most
 * seven on screen, tapering off on a side that has more. Nothing for a set of
 * one. The host places it and owns the index; the row asks it to step.
 *
 * Two buttons lie over the row and meet at the current dot: a press on the left
 * of it steps back, on the right of it forward, so pressing a dot again and
 * again walks to it and stops there. The current dot itself does nothing. No
 * press on the row reaches the host, which may close on one.
 *
 * The dots are a picture (`aria-hidden`): the host says the position in words.
 * The buttons are there for a screen reader or voice control on a phone, which
 * has no arrow keys, and are left out of the Tab order: a host that uses this
 * steps on ArrowLeft / ArrowRight.
 */
export function PositionDots({
  count,
  index,
  onStep,
  className = "",
  ref,
}: {
  count: number;
  index: number;
  onStep: (by: -1 | 1) => void;
  className?: string;
  ref?: Ref<HTMLDivElement>;
}) {
  const [row, setRow] = useState<DotRow>({ count, index, offset: 0 });

  // Derived while rendering, so the row never paints one step behind.
  if (row.count !== count || row.index !== index) {
    setRow(moveRow(row, count, index));
  }

  if (count < 2) return null;

  const slots = Math.min(count, DOT_SLOTS);
  const bleed = count > DOT_SLOTS ? DOT_BLEED : 0;
  const here = index - windowStart(count, index);

  return (
    <div
      ref={ref}
      className={["position-dots", className].filter(Boolean).join(" ")}
      style={{ "--pd-slots": slots } as CSSProperties}
      onClick={(event) => event.stopPropagation()}
      // A press leaves focus where the host put it.
      onMouseDown={(event) => event.preventDefault()}
    >
      <div
        className="position-dots-row"
        style={{ transform: `translateX(${places(-row.offset)})` }}
        aria-hidden="true"
      >
        {Array.from({ length: slots + 2 * bleed }, (_, i) => {
          const slot = i - bleed;
          const place = row.offset + slot;

          return (
            <span
              key={place}
              className="position-dot"
              data-look={dotLook(slot, count, index)}
              style={{ left: places(place) }}
            />
          );
        })}
      </div>
      {([-1, 1] as const).map((by) => (
        <button
          key={by}
          type="button"
          tabIndex={-1}
          className="position-dots-step"
          data-by={by}
          aria-label={by < 0 ? "Previous" : "Next"}
          style={
            {
              "--pd-reach": by < 0 ? here : slots - 1 - here,
            } as CSSProperties
          }
          onClick={() => onStep(by)}
        />
      ))}
    </div>
  );
}
