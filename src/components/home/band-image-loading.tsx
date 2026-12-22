"use client";

import { createContext, useContext, type ReactNode } from "react";

/**
 * How a home-band image loads (pf-h2p.32.3). The top band (now-playing and the
 * daily painting) is `hidden md:flex`: phones never show it (Dat, 2026-12-12),
 * but an eager <img> is fetched whether or not it is displayed, at high
 * priority, competing with the stack's poster. A lazy image inside a
 * display:none box has no layout and is never fetched, so the band's images
 * load lazily: on a phone they cost nothing, from 768 the band is in the first
 * screen and they start at the first layout (fetchPriority still applies). A
 * resize from phone to desktop shows the band and fetches them then.
 *
 * Outside the band (the /play daily-art page, the full-screen dialog) nothing
 * provides this and images keep loading eagerly.
 */
const BandImageLoadingContext = createContext<"eager" | "lazy">("eager");

export function HiddenBandImages({ children }: { children: ReactNode }) {
  return (
    <BandImageLoadingContext.Provider value="lazy">
      {children}
    </BandImageLoadingContext.Provider>
  );
}

export function useBandImageLoading() {
  return useContext(BandImageLoadingContext);
}
