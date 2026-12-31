"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { mq } from "@/lib/breakpoints";
import { LINK_SWELL } from "./config";
import type { LinkSwellTuning } from "./link-swell";

/**
 * Dev-only sliders for the link swell (link-swell.tsx loads it). On the left, over
 * the portrait: the links are on the right.
 */
const KEY = "link-swell:tuning-4";

const SLIDERS = [
  { key: "size", label: "Final size", min: 1, max: 1.8, step: 0.01, unit: "×" },
  { key: "weight", label: "Weight", min: 400, max: 700, step: 20, unit: "" },
  {
    key: "spread",
    label: "Spread time",
    min: 0.05,
    max: 0.8,
    step: 0.01,
    unit: "s",
  },
  {
    key: "softness",
    label: "Wave softness",
    min: 0.5,
    max: 8,
    step: 0.1,
    unit: "em",
  },
  {
    key: "stiffness",
    label: "Spring",
    min: 100,
    max: 2500,
    step: 50,
    unit: "",
  },
  {
    key: "timeScale",
    label: "Time",
    min: 0.05,
    max: 1,
    step: 0.05,
    unit: "×",
  },
] as const;

type Key = (typeof SLIDERS)[number]["key"];
type Values = Record<Key, number> & { newLine: boolean };

const DEFAULTS: Values = {
  size: LINK_SWELL.size,
  weight: LINK_SWELL.weight,
  spread: LINK_SWELL.spread,
  softness: LINK_SWELL.softness,
  stiffness: LINK_SWELL.spring.stiffness,
  timeScale: 1,
  newLine: LINK_SWELL.newLine,
};

function saved(): Partial<Values> {
  try {
    const found: unknown = JSON.parse(
      window.sessionStorage.getItem(KEY) ?? "{}",
    );
    return typeof found === "object" && found ? found : {};
  } catch {
    return {};
  }
}

export function LinkSwellTuner({
  onTune,
}: {
  onTune: (tuning: LinkSwellTuning) => void;
}) {
  // Loaded in the browser only (ssr: false), so storage can be read here.
  const [values, setValues] = useState<Values>(() => ({
    ...DEFAULTS,
    ...saved(),
  }));
  // Folded below md, where the copy is under it.
  const [open, setOpen] = useState(() => window.matchMedia(mq.md).matches);

  useEffect(() => {
    const { stiffness, ...rest } = values;
    onTune({
      ...LINK_SWELL,
      ...rest,
      spring: { ...LINK_SWELL.spring, stiffness },
    });
    try {
      window.sessionStorage.setItem(KEY, JSON.stringify(values));
    } catch {
      /* storage can be blocked */
    }
  }, [onTune, values]);

  const button =
    "cursor-pointer rounded border border-white/20 bg-white/10 px-2 py-0.5";

  return createPortal(
    <div
      data-link-swell-tuner
      className="fixed bottom-16 left-3 z-[2147483000] grid w-60 gap-2 rounded-lg border border-white/15 bg-neutral-950/90 p-2.5 font-mono text-xs text-neutral-100"
    >
      {/* The horizon panel is always open in dev and covers the links. */}
      <style>{`[aria-label="Horizon tuning"] { display: none; }`}</style>
      <button
        type="button"
        className="flex cursor-pointer justify-between"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <strong>link swell</strong>
        <span>{open ? "hide" : "show"}</span>
      </button>
      {open ? (
        <>
          {SLIDERS.map(({ key, label, min, max, step, unit }) => (
            <label key={key} className="grid gap-0.5">
              <span className="flex justify-between">
                <span>{label}</span>
                <span>
                  {values[key]}
                  {unit}
                </span>
              </span>
              <input
                type="range"
                min={min}
                max={max}
                step={step}
                value={values[key]}
                onChange={(event) =>
                  setValues({ ...values, [key]: Number(event.target.value) })
                }
              />
            </label>
          ))}
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={values.newLine}
              onChange={(event) =>
                setValues({ ...values, newLine: event.target.checked })
              }
            />
            New line for tight links
          </label>
          <button
            type="button"
            className={button}
            onClick={() => setValues(DEFAULTS)}
          >
            Reset to defaults
          </button>
        </>
      ) : null}
    </div>,
    document.body,
  );
}
