import { getMedia } from "./media";
import type { WorkMeta } from "./work";

/**
 * What a homepage card draws for a study, as plain data the server resolves so
 * the cards render with the page (no client fetch, no portal). A `media:<id>`
 * cover is its poster plus, for a video, the small canvas encode; the drawn
 * scenes (`tiles`, `window`, `phone`) stay a scene name the Cover component
 * draws; anything else is a neutral surface.
 */
export type HomeCover =
  | { kind: "media"; poster: string; avif?: string; video?: string }
  | { kind: "scene"; scene: WorkMeta["cover"] }
  | { kind: "neutral" };

export function homeCoverFor(
  work: Pick<WorkMeta, "cover" | "coverImage">,
): HomeCover {
  if (work.cover.startsWith("media:")) {
    const image = work.coverImage;

    if (!image) return { kind: "neutral" };

    const media = getMedia(work.cover.slice("media:".length));

    return {
      kind: "media",
      poster: image.fallback,
      avif: image.avif,
      video: media.kind === "video" ? media.canvas?.url : undefined,
    };
  }

  return { kind: "scene", scene: work.cover };
}
