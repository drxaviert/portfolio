"use client";

import { useCallback, useState, type ComponentPropsWithoutRef } from "react";

import "./media.css";

/**
 * An `<img>` that fades in over the blur placeholder behind it, the same 400ms
 * linear fade the home painting uses (art-card.css). The CSS hides it only when
 * scripting is on, so a no-JS page still shows the file.
 *
 * A cached image can finish before React attaches `onLoad`, so the ref checks
 * `complete` on mount. A failed load also reveals the img, so it never stays
 * hidden; the alt text shows instead.
 */
export function FadeInImg({
  className = "",
  onLoad,
  onError,
  ...props
}: ComponentPropsWithoutRef<"img">) {
  const [loaded, setLoaded] = useState(false);

  const attach = useCallback((image: HTMLImageElement | null) => {
    if (image?.complete) setLoaded(true);
  }, []);

  return (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- alt arrives through props
    <img
      {...props}
      ref={attach}
      className={["media-fade", className].filter(Boolean).join(" ")}
      data-loaded={loaded ? "true" : undefined}
      onLoad={(event) => {
        setLoaded(true);
        onLoad?.(event);
      }}
      onError={(event) => {
        setLoaded(true);
        onError?.(event);
      }}
    />
  );
}
