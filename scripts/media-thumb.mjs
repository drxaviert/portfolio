/**
 * Writes the two stills an index page shows (docs/design-system/media.md,
 * Thumbnails): 384px wide for a phone's row and 672px for a grid tile on a 2x
 * screen. Whole frame (the crop is CSS, on the manifest's focal point), to
 * `public/thumbs/<id>.webp` and `<id>-672.webp`, recorded as `thumb` and
 * `thumb.large` in `content/media/<id>.json`.
 *
 *   pnpm media:thumb <media-id> <original file> [--at <seconds>] [--large-only]
 *
 * `--large-only` leaves the 384 file alone and adds the other from the same
 * frame.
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
/** A tile is 325px at most (three columns of the 1024 grid), so 650 at 2x. */
const LARGE_WIDTH = 672;
const QUALITY = 72;

const root = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const atFlag = args.indexOf("--at");
const at = atFlag > -1 ? Number(args.splice(atFlag, 2)[1]) : 0;
const largeFlag = args.indexOf("--large-only");
const largeOnly = largeFlag > -1;
if (largeOnly) args.splice(largeFlag, 1);
const [id, source] = args;

if (!id || !source || !(at >= 0)) {
  console.error(
    "usage: pnpm media:thumb <media-id> <original file> [--at <seconds>] [--large-only]",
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

await mkdir(path.join(root, "public", "thumbs"), { recursive: true });

async function still(name, width) {
  const { data, info } = await sharp(input)
    .resize({ width, withoutEnlargement: true })
    .webp({ quality: QUALITY })
    .toBuffer({ resolveWithObject: true });
  await writeFile(path.join(root, "public", "thumbs", `${name}.webp`), data);
  console.log(
    `ok  ${name}  ${info.width}x${info.height}  ${(info.size / 1024).toFixed(1)} KB`,
  );

  return {
    url: `/thumbs/${name}.webp`,
    width: info.width,
    height: info.height,
  };
}

const small = largeOnly ? manifest.thumb : await still(id, THUMB_WIDTH);
if (!small) {
  console.error(`${id} has no thumb yet: run without --large-only first`);
  process.exit(1);
}

manifest.thumb = {
  url: small.url,
  width: small.width,
  height: small.height,
  large: await still(`${id}-${LARGE_WIDTH}`, LARGE_WIDTH),
};
await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
