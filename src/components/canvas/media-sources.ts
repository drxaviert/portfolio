import type { ImageMedia, MediaManifest } from "@/lib/media-types";

/** Which file of a media item the canvas loads (pf-h2p.59). */

const TEXTURE_TARGET_WIDTH = 640;

/** The pool an image texture is picked from: WebP when present. */
function imageSources(media: ImageMedia) {
  const webp = media.sources.filter((source) => source.format === "webp");
  return webp.length > 0 ? webp : media.sources;
}

/** The source the tile texture is loaded from (nearest 640w). */
export function imageTextureSource(media: ImageMedia) {
  return imageSources(media).reduce((best, source) => {
    const currentDistance = Math.abs(source.width - TEXTURE_TARGET_WIDTH);
    const bestDistance = Math.abs(best.width - TEXTURE_TARGET_WIDTH);

    return currentDistance < bestDistance ? source : best;
  });
}

/**
 * The focus wants the smallest source that covers the device pixels, and the
 * old DOM used AVIF. Prefer AVIF at that width; keep a WebP variant for a
 * browser that cannot decode AVIF.
 */
export function pickFocusImage(media: ImageMedia, neededWidth: number) {
  const pick = (pool: ImageMedia["sources"]) => {
    const sorted = pool
      .filter((source) => source.width >= neededWidth)
      .sort(
        (a, b) =>
          a.width - b.width ||
          (a.format === "avif" ? -1 : 1) - (b.format === "avif" ? -1 : 1),
      );

    if (sorted.length > 0) return sorted[0];

    return [...pool].sort(
      (a, b) =>
        b.width - a.width ||
        (a.format === "avif" ? -1 : 1) - (b.format === "avif" ? -1 : 1),
    )[0];
  };

  const primary = pick(media.sources);
  if (!primary) return null;

  const webp = media.sources.filter((source) => source.format === "webp");
  const fallback =
    primary.format === "avif" && webp.length > 0 ? pick(webp) : null;

  return { primary, fallback };
}

/** The tile picks the WebP nearest 640w; videos use their JPG poster. */
export function textureUrl(media: MediaManifest): string {
  if (media.kind === "video") return media.poster.jpg;

  return imageTextureSource(media).url;
}
