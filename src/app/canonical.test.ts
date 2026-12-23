import { readdirSync } from "node:fs";
import path from "node:path";
import type { Metadata, ResolvingMetadata } from "next";
import { describe, expect, it, vi } from "vitest";
import { listPlay } from "@/lib/play";
import { canonicalUrl } from "@/lib/site";
import { listWork } from "@/lib/work";
import sitemap from "./sitemap";

// next/font is a build-time transform.
vi.mock("next/font/google", () => ({
  Permanent_Marker: () => ({ className: "", style: {} }),
}));

type PageModule = {
  generateMetadata?: (
    props: { params: Promise<Record<string, string>> },
    parent: ResolvingMetadata,
  ) => Promise<Metadata>;
};

/** Pages with no public address: dev tools, and a 404 in production. */
const PRIVATE = [/^\/dev(\/|$)/, /^\/design-system$/];

const PAGES = import.meta.glob<PageModule>("./**/page.{ts,tsx,md,mdx}");

/** Every public page file, as `[route pattern, module key]`. */
const PUBLIC_ROUTES = readdirSync(__dirname, { recursive: true })
  .map((file) => String(file).split(path.sep).join("/"))
  .filter((file) => /(^|\/)page\.(tsx?|mdx?)$/.test(file))
  .map((file) => {
    const segments = file.split("/").slice(0, -1);
    const route = `/${segments.filter((s) => !s.startsWith("(")).join("/")}`;

    return [route, `./${file}`] as const;
  })
  .filter(([route]) => !PRIVATE.some((pattern) => pattern.test(route)));

/** The addresses a route serves. A new dynamic route must be listed here. */
const SLUGS: Record<string, () => string[]> = {
  "/work/[slug]": () => listWork().map(({ slug }) => slug),
  "/play/[slug]": () => listPlay().map(({ slug }) => slug),
};

const parent = Promise.resolve({
  openGraph: { siteName: "inherited" },
}) as unknown as ResolvingMetadata;

async function metadataFor(key: string, slug = "") {
  const page = await PAGES[key]();

  return page.generateMetadata?.({ params: Promise.resolve({ slug }) }, parent);
}

const addresses = PUBLIC_ROUTES.flatMap(([route, key]) =>
  route.includes("[")
    ? (SLUGS[route]?.() ?? [""]).map(
        (slug) =>
          [route.replace("[slug]", slug), key, slug] as [
            string,
            string,
            string,
          ],
      )
    : [[route, key, ""] as [string, string, string]],
);

describe("canonical URLs", () => {
  it("finds the public routes", () => {
    expect(PUBLIC_ROUTES.map(([route]) => route).sort()).toEqual(
      expect.arrayContaining(["/", "/about", "/play", "/work"]),
    );
  });

  // The guard: a new public page without pageMetadata fails here.
  it.each(addresses)(
    "%s claims itself as canonical and og:url",
    async (route, key, slug) => {
      const metadata = await metadataFor(key, slug);
      const url = canonicalUrl(route);

      expect(metadata?.alternates?.canonical).toBe(url);
      expect(metadata?.openGraph?.url).toBe(url);
    },
  );

  it("covers every sitemap URL with a page", () => {
    const urls = addresses.map(([route]) => canonicalUrl(route));

    for (const { url } of sitemap()) expect(urls).toContain(url);
  });

  it.each(Object.keys(SLUGS))(
    "%s claims nothing for an unknown slug",
    async (route) => {
      const key = PUBLIC_ROUTES.find(([r]) => r === route)![1];

      expect(await metadataFor(key, "nope")).toEqual({});
    },
  );
});
