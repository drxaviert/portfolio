"use client";

import { useEffect, useRef, useState } from "react";
import { GazeOrb } from "@/components/home/gaze-orb";
import { HomeNav } from "@/components/home/home-nav";
import {
  createPhaseDriver,
  ORB_EXPRESSIONS,
  ORB_PHASE_MAPS,
  OrbExpressiveContext,
  setOrbExpression,
} from "@/components/home/orb-expression";
import type {
  OrbExpression,
  PhaseMapId,
} from "@/components/home/orb-expression";
import { HeadSlingshot } from "@/components/nav/head-slingshot-host";
import { EnableSpeed } from "../carousel-speed/enable-speed";
import "@/components/home/orb-expression.css";

/** How long a trigger holds the scared pose, and how long a loop rests between. */
const HOLD_MS = 1800;
const REST_MS = 900;

type Pick = PhaseMapId | "none";

const PICKS: { id: Pick; label: string }[] = [
  { id: "combo", label: "Combo (Dat): pull D, flight B" },
  { id: "none", label: "None" },
  { id: "wide", label: "A. Wide-eyed" },
  { id: "wince", label: "B. Wince" },
  { id: "dart", label: "C. Darting" },
  { id: "cower", label: "D. Cower" },
];

export function OrbScared() {
  return (
    <OrbExpressiveContext.Provider value>
      <div className="min-h-[160vh] bg-surface text-on-surface">
        <EnableSpeed />
        <Live />
        <Grid />
      </div>
    </OrbExpressiveContext.Provider>
  );
}

function Grid() {
  return (
    <section className="mx-auto mt-10 max-w-[1100px] px-4 pb-24">
      <h2 className="text-sm font-medium">Variations</h2>
      <p className="mt-1 max-w-[520px] text-xs text-on-surface-variant">
        Each at the real 36px nav size and at 4x. Trigger holds the pose for a
        beat, then relaxes. Loop alternates scared and neutral. Move the pointer
        near an orb: the gaze still follows. Use the speed slider to slow it.
      </p>
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {ORB_EXPRESSIONS.map((entry) => (
          <Card key={entry.id} {...entry} />
        ))}
      </div>
      <div className="mt-4 max-w-[520px] text-xs text-on-surface-variant">
        Neutral reference
        <div className="mt-2 flex items-end gap-6">
          <GazeOrb />
          <GazeOrb size={144} />
        </div>
      </div>
    </section>
  );
}

function Card({
  id,
  label,
  note,
}: {
  id: OrbExpression;
  label: string;
  note: string;
}) {
  const [on, setOn] = useState(false);
  const [loop, setLoop] = useState(false);
  const timer = useRef(0);

  // One timer chain at a time; it always ends with the pose relaxed.
  useEffect(() => {
    if (!loop) return;

    let next = true;
    const step = () => {
      setOn(next);
      timer.current = window.setTimeout(step, next ? HOLD_MS : REST_MS);
      next = !next;
    };
    step();

    return () => {
      window.clearTimeout(timer.current);
      setOn(false);
    };
  }, [loop]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const trigger = () => {
    if (loop) return;
    window.clearTimeout(timer.current);
    setOn(true);
    timer.current = window.setTimeout(() => setOn(false), HOLD_MS);
  };

  const expression = on ? id : undefined;

  return (
    <div className="rounded-lg bg-surface-container-low p-4">
      <div className="text-sm font-medium">{label}</div>
      <div className="mt-1 min-h-8 text-xs text-on-surface-variant">{note}</div>
      <div className="mt-4 flex items-end justify-between gap-4">
        <GazeOrb expression={expression} />
        <GazeOrb size={144} expression={expression} />
      </div>
      <div className="mt-4 flex items-center gap-3 text-xs">
        <button
          type="button"
          className="rounded bg-on-surface px-2 py-1 text-surface disabled:opacity-40"
          onClick={trigger}
          disabled={loop}
        >
          Trigger
        </button>
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={loop}
            onChange={(event) => setLoop(event.target.checked)}
          />
          Loop
        </label>
      </div>
    </div>
  );
}

/**
 * The real slingshot host. The picked expression plays on the flying head
 * while it is pulled back and in flight, and relaxes once it comes to rest.
 * Phase changes arrive as a data attribute from the host, so this writes one
 * attribute straight to the head's orb: no React state per frame.
 */
function Live() {
  const hostRef = useRef<HTMLDivElement>(null);
  const [pick, setPick] = useState<Pick>("combo");

  // One driver per pick, fed by the host's phase and speed attributes.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const map = pick === "none" ? {} : ORB_PHASE_MAPS[pick];
    const drive = createPhaseDriver(map);
    let shown: OrbExpression | undefined;

    const apply = () => {
      const orb = document.querySelector<HTMLElement>(
        ".head-sling-clone .gaze-orb",
      );
      if (!orb) return;

      const next = drive(
        host.dataset.slingPhase ?? "idle",
        Number(host.dataset.slingSpeed ?? 0),
      );
      if (next === shown) return;

      shown = next;
      setOrbExpression(orb, next);
    };

    const observer = new MutationObserver(apply);
    observer.observe(host, {
      attributes: true,
      attributeFilter: ["data-sling-phase", "data-sling-speed"],
    });
    apply();

    return () => {
      observer.disconnect();
      const orb = document.querySelector<HTMLElement>(
        ".head-sling-clone .gaze-orb",
      );
      if (orb) setOrbExpression(orb, undefined);
    };
  }, [pick]);

  return (
    <section className="mx-auto w-full max-w-[720px] px-4">
      <div className="sticky top-4 z-10">
        <HeadSlingshot hostRef={hostRef}>
          <HomeNav />
        </HeadSlingshot>
      </div>
      <div className="mt-10 rounded-lg bg-surface-container-low p-4 text-xs">
        <div className="text-sm font-medium">Try it live</div>
        <p className="mt-1 text-on-surface-variant">
          Pull the head back from its slot and release. The combo is the
          cower look while pulled, hands off to the wince on release, and eases
          to neutral once the head is rolling slowly or at rest. Singles play
          the same expression through pull and flight.
        </p>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2" role="radiogroup">
          {PICKS.map((entry) => (
            <label key={entry.id} className="flex items-center gap-1">
              <input
                type="radio"
                name="orb-scared-pick"
                checked={pick === entry.id}
                onChange={() => setPick(entry.id)}
              />
              {entry.label}
            </label>
          ))}
        </div>
      </div>
    </section>
  );
}
