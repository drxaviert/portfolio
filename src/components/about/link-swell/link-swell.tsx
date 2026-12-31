"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { runLinkSwell } from "./runner";
import "./link-swell.css";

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

  useEffect(() => {
    if (!hostRef.current || !layerRef.current) return;
    return runLinkSwell({
      host: hostRef.current,
      layer: layerRef.current,
      links,
    });
  }, [links]);

  return (
    <>
      <div ref={hostRef} className={className}>
        {children}
      </div>
      <div ref={layerRef} className="link-swell-layer" aria-hidden="true" />
    </>
  );
}
