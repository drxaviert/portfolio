import type { CSSProperties } from "react";
import type { MediaFocal } from "./media-types";

/**
 * The one path from a manifest's `focal` to the screen.
 *
 * A frame that may crop its media puts `focalStyle(focal)` on itself, and the
 * poster, clip, held canvas and blur inside it all read the same inherited
 * property: `object-position: var(--media-focal, center)` (or
 * `background-position` for a background). With no focal point nothing is set,
 * so the crop is the browser's own centre, exactly as before the field existed.
 *
 * The values are CSS object-position percentages: `x: 30` lines the point 30%
 * across the picture up with the point 30% across the frame. 0 and 100 are the
 * picture's own edges, so no value can leave a gap.
 */
export function focalStyle(focal: MediaFocal | undefined): CSSProperties {
  return focal
    ? ({ "--media-focal": `${focal.x}% ${focal.y}%` } as CSSProperties)
    : {};
}

/**
 * The same point as texture coordinates, for the WebGL canvas, whose shader
 * does its own cover crop. v runs up, the picture's y runs down.
 */
export function focalUv(focal: MediaFocal | undefined): [number, number] {
  return focal ? [focal.x / 100, 1 - focal.y / 100] : [0.5, 0.5];
}
