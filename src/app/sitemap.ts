import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";
import { listWork } from "@/lib/work";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    "/",
    "/work",
    "/about",
    "/play",
    ...listWork().map(({ slug }) => `/work/${slug}`),
  ].map((path) => ({ url: new URL(path, SITE_URL).toString() }));
}
