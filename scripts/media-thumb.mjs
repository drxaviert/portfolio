/**
 * Writes the small still an index row and the "Next project" link show on a
 * phone (docs/design-system/media.md, Thumbnails): 384px wide, whole frame (the
 * crop is CSS, on the manifest's focal point), to `public/thumbs/<id>.webp`,
 * and records it as `thumb` in `content/media/<id>.json`.
 *
 *   pnpm media:thumb <media-id> <original file> [--at <seconds>]
 *
 * `--at` picks the frame of a clip. The poster is always frame 0 (it has to
 * match the clip's start), which for several pieces is a blank or black frame,
 * so a thumbnail needs a frame of its own.
 *
 * Local files only: it never reads or writes the media bucket.
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const THUMB_WIDTH = 384;
const QUALITY = 72;

const root = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const atFlag = args.indexOf("--at");
const at = atFlag > -1 ? Number(args.splice(atFlag, 2)[1]) : 0;
const [id, source] = args;

if (!id || !source || !(at >= 0)) {
  console.error(
    "usage: pnpm media:thumb <media-id> <original file> [--at <seconds>]",
  );
  process.exit(1);
}

const manifestPath = path.join(root, "content", "media", `${id}.json`);
if (!existsSync(manifestPath)) {
  console.error(`no manifest at content/media/${id}.json`);
  process.exit(1);
}

const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
const input =
  manifest.kind === "video" && /\.(mp4|mov|webm|m4v)$/i.test(source)
    ? execFileSync(
        "ffmpeg",
        [
          ...["-v", "error", "-ss", String(at), "-i", source],
          ...["-frames:v", "1", "-f", "image2pipe", "-c:v", "png", "-"],
        ],
        { maxBuffer: 1 << 28 },
      )
    : source;

const { data, info } = await sharp(input)
  .resize({ width: THUMB_WIDTH, withoutEnlargement: true })
  .webp({ quality: QUALITY })
  .toBuffer({ resolveWithObject: true });

await mkdir(path.join(root, "public", "thumbs"), { recursive: true });
await writeFile(path.join(root, "public", "thumbs", `${id}.webp`), data);

manifest.thumb = {
  url: `/thumbs/${id}.webp`,
  width: info.width,
  height: info.height,
};
await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

console.log(
  `ok  ${id}  ${info.width}x${info.height}  ${(info.size / 1024).toFixed(1)} KB`,
);
