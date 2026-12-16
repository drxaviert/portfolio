"use client";

import { useState } from "react";
import { HomeNav } from "@/components/home/home-nav";
import { HeadSlingshot } from "@/components/nav/head-slingshot-host";
import { SLING_DEFAULTS } from "@/components/nav/head-slingshot";
import type { SlingConfig } from "@/components/nav/head-slingshot";
import { EnableSpeed } from "../carousel-speed/enable-speed";

type Knob = {
  key: keyof SlingConfig;
  label: string;
  min: number;
  max: number;
  step: number;
};

/** Every tunable the knobs edit; the defaults live in SLING_DEFAULTS. */
const KNOBS: Knob[] = [
  { key: "maxPull", label: "max pull (px)", min: 40, max: 400, step: 1 },
  { key: "launchPower", label: "launch power (/s)", min: 2, max: 30, step: 0.5 },
  { key: "gravity", label: "gravity (px/s²)", min: 0, max: 4000, step: 50 },
  { key: "restitution", label: "restitution", min: 0, max: 1, step: 0.01 },
  { key: "airDamping", label: "damping (air, /s)", min: 0, max: 3, step: 0.05 },
  { key: "floorDamping", label: "rolling drag (viscous, /s)", min: 0, max: 3, step: 0.05 },
  { key: "rollFriction", label: "rolling drag (constant, px/s²)", min: 0, max: 400, step: 5 },
  { key: "stretchAmount", label: "stretch amount", min: 0, max: 0.5, step: 0.01 },
  { key: "shapeStiffness", label: "shape spring stiffness", min: 100, max: 2000, step: 10 },
  { key: "shapeDamping", label: "shape spring damping", min: 0.15, max: 1.2, step: 0.01 },
  { key: "squashAmount", label: "squash amount", min: 0, max: 0.4, step: 0.01 },
  { key: "returnStiffness", label: "return spring stiffness", min: 40, max: 600, step: 5 },
  { key: "returnDamping", label: "return spring damping", min: 0.3, max: 1.2, step: 0.01 },
  { key: "minPull", label: "min pull (px)", min: 0, max: 60, step: 1 },
];

export function NavHeadLaunch() {
  const [config, setConfig] = useState<SlingConfig>(SLING_DEFAULTS);

  return (
    <div className="min-h-[220vh] bg-surface text-on-surface">
      <EnableSpeed />
      <div className="sticky top-4 z-10 mx-auto w-full max-w-[720px] px-4">
        <HeadSlingshot config={config}>
          <HomeNav />
        </HeadSlingshot>
      </div>

      <p className="mx-auto mt-24 max-w-[420px] px-4 text-sm text-on-surface-variant">
        Press the head and pull it away from its slot; release to fire it the
        other way. It keeps bouncing and rolling until you click it (no drag), which sends it home; or grab it, even at rest, to
        fire again. Esc also sends it home. A plain click on the head in its
        slot still goes Home. The page scrolls so the sticky nav can be tested.
      </p>

      <aside
        aria-label="Slingshot tuning"
        data-sling-panel
        className="fixed right-3 bottom-3 z-[90] w-60 rounded-lg bg-surface-container-low p-3 text-xs shadow-lg"
      >
        <div className="mb-2 flex items-center justify-between font-medium">
          Slingshot
          <button
            type="button"
            className="rounded px-2 py-0.5 underline"
            onClick={() => setConfig(SLING_DEFAULTS)}
          >
            reset
          </button>
        </div>
        {KNOBS.map((knob) => (
          <label key={knob.key} className="mb-1.5 block">
            <span className="flex justify-between">
              {knob.label}
              <output>{config[knob.key]}</output>
            </span>
            <input
              type="range"
              className="w-full"
              min={knob.min}
              max={knob.max}
              step={knob.step}
              value={config[knob.key]}
              onChange={(event) =>
                setConfig({ ...config, [knob.key]: Number(event.target.value) })
              }
            />
          </label>
        ))}
      </aside>
    </div>
  );
}
