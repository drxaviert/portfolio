/**
 * Same-origin proxy for The Met's open-access images.
 *
 * The id is `<dir>~<file>` (see `metImageId` in daily-art), rebuilt here into
 * `https://images.metmuseum.org/CRDImages/<dir>/web-large/<file>`. The host is
 * fixed in this file and the dir and file are matched against a strict pattern
 * (no slashes, no `..`, jpg only), so the route cannot be used as an open
 * proxy. Serving through our origin keeps the browser off the Met CDN and lets
 * the bytes be cached immutably.
 *
 * The width param is kept so card and dialog URLs stay distinct, but the Met
 * has no resizing service: both sizes serve the `web-large` rendition (about
 * 250 KB), not `original`, which is routinely 8 MB or more. Anything else is
 * rejected before the network. A genuine upstream failure is logged in dev and
 * reported as 502; the card shows an explicit unavailable state.
 */

const MET_IMAGE_BASE = "https://images.metmuseum.org/CRDImages";
const MET_IMAGE_ID = /^([a-z]{2,6})~([A-Za-z0-9_-][A-Za-z0-9_.-]*\.jpe?g)$/i;
const WIDTHS = new Set([843, 1686]);
const FALLBACK_WIDTH = 843;
const TIMEOUT_MS = 15_000;

export async function GET(
  request: Request,
  context: { params: Promise<{ imageId: string }> },
) {
  const { imageId } = await context.params;
  const match = MET_IMAGE_ID.exec(imageId);

  if (!match || match[2].includes("..")) {
    return new Response("Unknown painting image", { status: 400 });
  }

  const widthParam = new URL(request.url).searchParams.get("width");
  const width = widthParam === null ? FALLBACK_WIDTH : Number(widthParam);

  if (!WIDTHS.has(width)) {
    return new Response("Unsupported image width", { status: 400 });
  }

  const url = `${MET_IMAGE_BASE}/${match[1].toLowerCase()}/web-large/${match[2]}`;

  try {
    const upstream = await fetch(url, {
      headers: { Accept: "image/jpeg" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!upstream.ok || !upstream.body) {
      if (process.env.NODE_ENV === "development") {
        console.warn(
          `[art-image] Met ${width} ${imageId} failed with ${upstream.status}`,
        );
      }

      return new Response("Painting image unavailable", { status: 502 });
    }

    return new Response(upstream.body, {
      headers: {
        "Content-Type": upstream.headers.get("content-type") ?? "image/jpeg",
        "Cache-Control":
          "public, max-age=31536000, s-maxage=31536000, immutable",
      },
    });
  } catch (error) {
    if (process.env.NODE_ENV === "development") {
      console.warn(
        `[art-image] Met ${width} ${imageId} could not be reached:`,
        error instanceof Error ? error.message : error,
      );
    }

    return new Response("Painting image unavailable", { status: 502 });
  }
}
