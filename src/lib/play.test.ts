import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { listPlay } from "./play";

describe("listPlay", () => {
  it("has an entry for every file in content/play, and a file for every entry", () => {
    const files = readdirSync("content/play").map((file) =>
      file.replace(/\.mdx$/, ""),
    );

    expect(
      listPlay()
        .map(({ slug }) => slug)
        .sort(),
      "PLAY in src/lib/play.ts and the files in content/play must match",
    ).toEqual(files.sort());
  });

  it("names stills that exist, at their real size", async () => {
    for (const { slug, thumb } of listPlay()) {
      if (!thumb || thumb === "orb") continue;

      for (const still of [thumb, thumb.large, thumb.wide]) {
        if (!still) continue;
        const file = path.join("public", still.url);
        expect(existsSync(file), `${slug}: no file at ${file}`).toBe(true);
        const { width, height } = await sharp(file).metadata();
        expect([still.width, still.height], still.url).toEqual([width, height]);
      }
    }
  });
});
