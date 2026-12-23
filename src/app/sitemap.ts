import type { MetadataRoute } from "next";
import { canonicalUrl } from "@/lib/site";
import { listWork } from "@/lib/work";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    "/",
    "/work",
    "/about",
    "/play",
    ...listWork().map(({ slug }) => `/work/${slug}`),
  ].map((path) => ({ url: canonicalUrl(path) }));
}
