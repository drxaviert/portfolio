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

  it("has the grid tile's larger file, the same frame, still light", async () => {
    for (const work of listWork()) {
      // Its source clips are only in the bucket: until they are fetched at ship
      // time the tile draws the small still (docs/design-system/media.md).
      if (work.slug === "work-playground") continue;

      const { large, width, height } = rowStill(work)!;
      expect(large, `${work.slug}: run pnpm media:thumb`).toBeDefined();
      const file = path.join(process.cwd(), "public", large!.url);
      const size = await sharp(file).metadata();
      expect([size.width, size.height], large!.url).toEqual([
        large!.width,
        large!.height,
      ]);
      expect(large!.width).toBe(672);
      expect(large!.width / large!.height).toBeCloseTo(width / height, 1);
      expect(fs.statSync(file).size, large!.url).toBeLessThan(40_000);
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
