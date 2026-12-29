import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { rowStill } from "./thumb-phase";
import { listWork } from "./work";

describe("rowStill", () => {
  it("has a small file for every listed study, in every phase", async () => {
    for (const work of listWork()) {
      for (const phase of ["dawn", "day", "dusk", "night"] as const) {
        const still = rowStill(work, phase);
        expect(still?.url, `${work.slug}: run pnpm media:thumb`).toMatch(
          /^\/thumbs\/.+\.webp$/,
        );

        const file = path.join(process.cwd(), "public", still!.url);
        const { width, height } = await sharp(file).metadata();
        expect([width, height], still!.url).toEqual([
          still!.width,
          still!.height,
        ]);
        // The reason these files exist: a phone index stays light.
        expect(fs.statSync(file).size, still!.url).toBeLessThan(20_000);
      }
    }
  });

  it("has the grid tile's two files, in every phase, still light", async () => {
    for (const work of listWork()) {
      for (const phase of ["dawn", "day", "dusk", "night"] as const) {
        const { large, wide, width, height } = rowStill(work, phase)!;
        // The Work Playground's loops are 960px wide: not enlarged
        // (docs/design-system/media.md, Thumbnails).
        const widest = work.slug === "work-playground" ? 960 : 1344;
        for (const [still, wants, bytes] of [
          [large, 672, 40_000],
          [wide, widest, 90_000],
        ] as const) {
          expect(still, `${work.slug}: run pnpm media:thumb`).toBeDefined();
          const file = path.join(process.cwd(), "public", still!.url);
          const size = await sharp(file).metadata();
          expect([size.width, size.height], still!.url).toEqual([
            still!.width,
            still!.height,
          ]);
          expect(still!.width).toBe(wants);
          expect(still!.width / still!.height).toBeCloseTo(width / height, 1);
          expect(fs.statSync(file).size, still!.url).toBeLessThan(bytes);
        }
      }
    }
  });

  it("falls back to the poster or the cover, and to nothing for a drawn scene", () => {
    const focal = { x: 0, y: 50 };
    const clip = { src: "c.mp4", poster: "p.jpg", width: 16, height: 9, focal };
    const cover = {
      avif: "c.avif",
      fallback: "c.webp",
      fallbackType: "image/webp" as const,
      width: 4,
      height: 5,
    };

    expect(rowStill({ thumbVideo: clip, coverImage: cover })).toEqual({
      url: "p.jpg",
      width: 16,
      height: 9,
      focal,
    });
    expect(rowStill({ coverImage: cover })?.url).toBe("c.webp");
    expect(rowStill({})).toBeNull();
  });
});
