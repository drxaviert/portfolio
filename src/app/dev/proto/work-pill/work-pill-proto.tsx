"use client";

import { useSyncExternalStore, useState } from "react";
import { MOTION_3D } from "@/components/work/work-filter";
import { WorkIndex } from "@/components/work/work-index";
import { applyPhase } from "@/lib/theme";
import type { WorkMeta } from "@/lib/work";
import "@/components/work/work-index.css";
import "./work-pill-proto.css";

/**
 * The same X as work-index.tsx. Duplicated on purpose: this route is throwaway
 * and nothing here should reach a production bundle.
 */
function PillIcon() {
  return (
    <svg
      className="wd-work-pill-x"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" />
    </svg>
  );
}

/** A working specimen: the real pill classes, its own state. */
function SpecimenPill({
  initial = true,
  cue = true,
  className = "",
}: {
  initial?: boolean;
  cue?: boolean;
  className?: string;
}) {
  const [on, setOn] = useState(initial);

  return (
    <button
      type="button"
      className={`wd-work-pill ${className}`}
      aria-pressed={on}
      onClick={() => setOn((value) => !value)}
    >
      {MOTION_3D}
      {cue ? (
        <span className="wd-work-pill-x-slot">
          <PillIcon />
        </span>
      ) : null}
    </button>
  );
}

function Variant({
  name,
  note,
  className,
  cue = true,
}: {
  name: string;
  note: string;
  className?: string;
  cue?: boolean;
}) {
  return (
    <div className="wpv-variant">
      <div className="wpv-caption">
        <strong>{name}</strong>
        <span>{note}</span>
      </div>
      <SpecimenPill className={className} cue={cue} />
    </div>
  );
}

/**
 * Dev preview switch. `applyPhase` is the theme module's own dev-preview entry
 * (it pins the document, not storage), so leaving the route does not rewrite
 * the visitor's saved mode. The pressed segment follows the document, so a
 * change made anywhere (the nav on another route) stays in sync.
 */
function subscribePhase(callback: () => void) {
  const observer = new MutationObserver(callback);

  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-phase"],
  });

  return () => observer.disconnect();
}

function isNight() {
  return document.documentElement.dataset.phase === "night";
}

function ThemeSwitch() {
  const night = useSyncExternalStore(subscribePhase, isNight, () => false);

  return (
    <div className="wpv-theme" role="group" aria-label="Preview theme">
      <button
        type="button"
        aria-pressed={!night}
        onClick={() => applyPhase("day")}
      >
        Day
      </button>
      <button
        type="button"
        aria-pressed={night}
        onClick={() => applyPhase("night")}
      >
        Night
      </button>
    </div>
  );
}

/**
 * The prototype harness: the real index in a device-like frame, then the state
 * at 2x and four X treatments. Every pill on the page is the real component's
 * markup and CSS, so what is judged here is what ships.
 */
export function WorkPillProto({ works }: { works: WorkMeta[] }) {
  return (
    <main className="wpv-page">
      <div className="wpv-inner">
        <header className="wpv-head">
          <div className="wpv-head-copy">
            <p className="wpv-kicker">Prototype · work filter</p>
            <h1 className="wpv-title">Motion/3D, with a clear cue</h1>
            <p className="wpv-lede">
              On, the pill is a selected filter, so it carries an X: the same
              cue as a dismissible chip, and the whole pill still does the
              clearing. Hover it: the fill lifts and the X comes to full ink.
              Toggle it: the slot opens and closes over 160ms while the X turns
              a quarter turn, so the label slides rather than jumps. Tab to a
              pill for the focus ring. Switch the preview between Day and Night
              above.
            </p>
          </div>
          <ThemeSwitch />
        </header>

        <section className="wpv-section">
          <h2>In place</h2>
          <div className="wpv-frame wd-expand-layer" data-phase="open">
            <WorkIndex works={works} />
          </div>
          <p className="wpv-note">
            The real /work index in a frame. Toggle the pill: the slot opens as
            the rows leave, and they return with the shipped stagger.
          </p>
        </section>

        <section className="wpv-section">
          <h2>States · 2×</h2>
          <div className="wpv-grid">
            <div className="wpv-cell">
              <div className="wpv-stage">
                <SpecimenPill initial={false} />
              </div>
              <div className="wpv-caption">
                <strong>Off</strong>
                <span>
                  Outlined and quiet. No cue, and no space reserved for one.
                </span>
              </div>
            </div>

            <div className="wpv-cell">
              <div className="wpv-stage">
                <SpecimenPill />
              </div>
              <div className="wpv-caption">
                <strong>On</strong>
                <span>
                  Filled. Hover lifts the fill 8% toward the surface and brings
                  the 70% X to full ink.
                </span>
              </div>
            </div>
          </div>
        </section>

        <section className="wpv-section">
          <h2>Variants</h2>
          <div className="wpv-variants">
            <Variant
              name="Shipped"
              note="16px X at 70%, 8px gap, 10px right pad; 160ms slot."
            />
            <Variant
              name="Full ink"
              note="X at 100%: clearer, but reads closer to a second action."
              className="wpv-x-full"
            />
            <Variant
              name="Smaller"
              note="14px X: quieter, 2px narrower pill."
              className="wpv-x-small"
            />
            <Variant
              name="No cue"
              note="The previous state: nothing says the pill can be cleared."
              className="wpv-no-cue"
              cue={false}
            />
          </div>
          <p className="wpv-note">
            Dev-only route. It 404s in a production build and shares the real
            pill CSS, so a pick moves to work-index.tsx unchanged.
          </p>
        </section>
      </div>
    </main>
  );
}
