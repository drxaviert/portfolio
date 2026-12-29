"use client";

import { INDEX_VIEWS, setIndexView, useIndexView } from "@/lib/index-view";
import "./view-switch.css";

const LABELS = { list: "List", grid: "Grid" } as const;

/**
 * The List / Grid switch of an index page, on the breadcrumb's line at the end
 * of the rows' edge. One choice for every page that has it (index-view.ts).
 * Its look follows <html>, not React, so a remembered grid is right on the
 * first paint; below 1024 there is no grid and no switch (view-switch.css).
 */
export function ViewSwitch() {
  const view = useIndexView();

  return (
    <div className="wd-view-switch" role="group" aria-label="View">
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
