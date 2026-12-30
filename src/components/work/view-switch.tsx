"use client";

import { useRef } from "react";
import {
  SegmentHighlight,
  useSegmentBoxes,
  useSegmentHover,
} from "@/components/motion/segment-highlight";
import { INDEX_VIEWS, setIndexView, useIndexView } from "@/lib/index-view";
import "./view-switch.css";

const LABELS = { list: "List", grid: "Grid" } as const;
const OPTION = ".wd-view-option";

/** The space round the capsule (view-switch.css `padding`). */
const INSET = 2;

/**
 * The List / Grid switch of an index page, on the breadcrumb's line at the end
 * of the rows' edge. One choice for every page that has it (index-view.ts).
 * Its first look follows <html>, not React, so a remembered grid is right on
 * the first paint; the theme picker's highlight then takes over in place. Below
 * 1024 there is no grid and no switch (view-switch.css).
 */
export function ViewSwitch() {
  const trackRef = useRef<HTMLDivElement>(null);
  const choice = useIndexView();
  const view = choice ?? "list";
  const measured = useSegmentBoxes(trackRef, OPTION, INDEX_VIEWS.length);
  const hover = useSegmentHover({ segment: OPTION });

  return (
    <div
      ref={trackRef}
      className="wd-view-switch"
      role="group"
      aria-label="View"
      onPointerOver={hover.onPointerOver}
      onPointerLeave={hover.onPointerLeave}
    >
      <SegmentHighlight
        boxes={measured?.boxes ?? null}
        frame={{
          width: measured?.width ?? 0,
          height: measured?.height ?? 0,
          inset: INSET,
          radius: Infinity,
        }}
        selectedIndex={INDEX_VIEWS.indexOf(view)}
        hover={hover}
        ready={choice !== null}
      />
      {INDEX_VIEWS.map((name) => (
        <button
          key={name}
          type="button"
          className="wd-view-option touch-hit"
          data-view={name}
          aria-pressed={view === name}
          onClick={() => setIndexView(name)}
        >
          {LABELS[name]}
        </button>
      ))}
    </div>
  );
}
