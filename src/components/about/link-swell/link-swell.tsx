"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, type ReactNode } from "react";
import { LINK_SWELL, type LinkSwellConfig } from "./config";
import { runLinkSwell } from "./runner";
import "./link-swell.css";

export type LinkSwellTuning = LinkSwellConfig & { timeScale: number };

/**
 * Dev only: the sliders. The NODE_ENV test folds to false in a production build,
 * so the import, and with it the panel, never reaches the bundle.
 */
const Tuner =
  process.env.NODE_ENV === "development"
    ? dynamic(() => import("./tuner").then((m) => m.LinkSwellTuner), {
        ssr: false,
      })
    : null;

/**
 * A block of copy whose links swell under the cursor (runner.ts). The children
 * are rendered as they are: every link matching `links` gets the behaviour, with
 * nothing to add per link, and without JavaScript they are plain links.
 *
 * The host needs a positioned parent that scrolls with it.
 */
export function LinkSwell({
  links,
  className,
  children,
}: {
  /** Selector for the links, inside this block. */
  links: string;
  className?: string;
  children: ReactNode;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const tuning = useRef<LinkSwellTuning>({ ...LINK_SWELL, timeScale: 1 });
  const tune = useCallback((next: LinkSwellTuning) => {
    tuning.current = next;
  }, []);

  useEffect(() => {
    if (!hostRef.current || !layerRef.current) return;
    return runLinkSwell({
      host: hostRef.current,
      layer: layerRef.current,
      links,
      config: () => tuning.current,
      timeScale: () => tuning.current.timeScale,
    });
  }, [links]);

  return (
    <>
      <div ref={hostRef} className={className}>
        {children}
      </div>
      <div ref={layerRef} className="link-swell-layer" aria-hidden="true" />
      {Tuner ? <Tuner onTune={tune} /> : null}
    </>
  );
}
