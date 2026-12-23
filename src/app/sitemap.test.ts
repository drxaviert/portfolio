import { describe, expect, it } from "vitest";
import { SITE_URL } from "@/lib/site";
import { listWork } from "@/lib/work";
import sitemap from "./sitemap";

describe("sitemap", () => {
  const urls = sitemap().map((entry) => entry.url);

  it("lists the homepage, the drawer sections and the visible studies", () => {
    expect(urls).toEqual([
      new URL("/", SITE_URL).toString(),
      new URL("/work", SITE_URL).toString(),
      new URL("/about", SITE_URL).toString(),
      new URL("/play", SITE_URL).toString(),
      ...listWork().map((work) =>
        new URL(`/work/${work.slug}`, SITE_URL).toString(),
      ),
    ]);
    expect(urls).toContain(
      new URL("/work/work-playground", SITE_URL).toString(),
    );
  });
});
