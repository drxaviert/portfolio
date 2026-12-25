import type { MediaManifest } from "@/lib/media-types";
import "./parallax.css";

/**
 * The two classes of the media parallax (parallax.css, and "Media parallax" in
 * docs/design-system/motion.md). The frame is the window, the layer is the
 * picture and must be its direct child; anything that has to hold still over the
 * picture (a transport bar, a button) is the layer's sibling.
 */
export const PARALLAX_FRAME = "parallax-frame";
export const PARALLAX_LAYER = "parallax-layer";

/**
 * Whether a manifest may drift. `"parallax": false` opts a piece out by hand:
 * the drift crops the edges, and some pieces have something to read there. A
 * clip on the browser's own controls opts itself out, because the controls are
 * drawn inside the video and would drift and crop with it.
 */
export function canDrift(media: MediaManifest): boolean {
  if (media.parallax === false) return false;

  return !(media.kind === "video" && media.hls);
}
