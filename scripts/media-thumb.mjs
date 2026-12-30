/**
 * Writes the three stills an index page shows (docs/design-system/media.md,
 * Thumbnails): 384px wide for a phone's row, 672px and 1344px for a grid tile
 * on a 1x and a 2x screen. Whole frame (the crop is CSS, on the manifest's focal
 * point), to `public/thumbs/<id>.webp`, `<id>-672.webp` and `<id>-1344.webp`,
 * recorded as `thumb`, `thumb.large` and `thumb.wide` in
 * `content/media/<id>.json`. A smaller source is not enlarged.
 *
 *   pnpm media:thumb <media-id> [original file] [--at <seconds>] [--tiles-only]
 *
 * The original defaults to the one `pnpm post` archived, media/archive/<id>.<ext>.
 *
 * `--tiles-only` leaves the 384 file alone and writes the other two.
 *
 * `--at` picks the frame of a clip. The poster is always frame 0 (it has to
 * match the clip's start), which for several pieces is a blank or black frame,
 * so a thumbnail needs a frame of its own. It is recorded as `thumb.at`: a
 * tile's clip starts on it, so the picture comes alive instead of cutting. A
 * clip that begins or ends on blank frames gets `thumb.loop`, where it does not.
 *
 * Local files only: it never reads or writes the media bucket.
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const THUMB_WIDTH = 384;
/** A tile draws its picture 643px wide at most (index-grid.css). */
const LARGE_WIDTH = 672;
const WIDE_WIDTH = 2 * LARGE_WIDTH;
const QUALITY = 72;

const root = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const atFlag = args.indexOf("--at");
const at = atFlag > -1 ? Number(args.splice(atFlag, 2)[1]) : 0;
const tilesFlag = args.indexOf("--tiles-only");
const tilesOnly = tilesFlag > -1;
if (tilesOnly) args.splice(tilesFlag, 1);
const [id, given] = args;

if (!id || !(at >= 0)) {
  console.error(
    "usage: pnpm media:thumb <media-id> [original file] [--at <seconds>] [--tiles-only]",
  );
  process.exit(1);
}

const manifestPath = path.join(root, "content", "media", `${id}.json`);
if (!existsSync(manifestPath)) {
  console.error(`no manifest at content/media/${id}.json`);
  process.exit(1);
}

const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
const archived = `media/archive/${id}${path.extname(manifest.original).toLowerCase()}`;
const source = given ?? path.join(root, archived);
if (!existsSync(source)) {
  console.error(
    given
      ? `no file at ${given}`
      : `no original at ${archived} (it stays on the machine that ran pnpm post): name the file, pnpm media:thumb ${id} <original file>`,
  );
  process.exit(1);
}
const isClip =
  manifest.kind === "video" && /\.(mp4|mov|webm|m4v)$/i.test(source);
const input = isClip
  ? execFileSync(
      "ffmpeg",
      [
        ...["-v", "error", "-ss", String(at), "-i", source],
        ...["-frames:v", "1", "-f", "image2pipe", "-c:v", "png", "-"],
      ],
      { maxBuffer: 1 << 28 },
    )
  : source;

/**
 * Where the clip has something to see, when it begins or ends on frames of one
 * flat tone for 0.2s or more: `thumb.loop`, else nothing.
 */
function visiblePart() {
  const [fps, w, h, tones] = [10, 32, 18, 16];
  const frames = execFileSync(
    "ffmpeg",
    [
      ...["-v", "error", "-i", source, "-an"],
      ...["-vf", `fps=${fps},scale=${w}:${h},format=gray`],
      ...["-f", "rawvideo", "-"],
    ],
    { maxBuffer: 1 << 28 },
  );
  const count = Math.floor(frames.length / (w * h));
  const seen = (n) => {
    const frame = frames.subarray(n * w * h, (n + 1) * w * h);
    return Math.max(...frame) - Math.min(...frame) >= tones;
  };
  let first = 0;
  let last = count;
  while (first < count && !seen(first)) first += 1;
  while (last > first && !seen(last - 1)) last -= 1;
  if (first === last || (first < 2 && count - last < 2)) return undefined;

  return { from: first < 2 ? 0 : first / fps, to: last / fps };
}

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

const small = tilesOnly ? manifest.thumb : await still(id, THUMB_WIDTH);
if (!small) {
  console.error(`${id} has no thumb yet: run without --tiles-only first`);
  process.exit(1);
}

const loop = isClip ? visiblePart() : undefined;
manifest.thumb = {
  url: small.url,
  width: small.width,
  height: small.height,
  ...(at > 0 ? { at } : {}),
  ...(loop ? { loop } : {}),
  ...(manifest.thumb?.tileFocal === undefined
    ? {}
    : { tileFocal: manifest.thumb.tileFocal }),
  large: await still(`${id}-${LARGE_WIDTH}`, LARGE_WIDTH),
  wide: await still(`${id}-${WIDE_WIDTH}`, WIDE_WIDTH),
};
await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
