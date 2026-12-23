import type { Metadata, ResolvingMetadata } from "next";
import { canonicalUrl } from "./site";

/**
 * Metadata for one public page: rel=canonical and og:url from its own path.
 * Every public page returns this from `generateMetadata`; layouts never set
 * either, so nothing (the 404, dev pages) inherits another page's address.
 *
 * Next replaces the whole `openGraph` object when a child defines one, so a
 * page without its own card starts from the inherited one and keeps the site
 * name, title, description and the app/opengraph-image.png tags.
 */
export async function pageMetadata(
  path: string,
  parent: ResolvingMetadata,
  own: Metadata = {},
): Promise<Metadata> {
  const openGraph = own.openGraph ?? (await parent).openGraph ?? {};
  const url = canonicalUrl(path);

  return {
    ...own,
    alternates: { canonical: url },
    openGraph: { ...openGraph, url },
  };
}
