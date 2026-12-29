/**
 * Shapes of the JSON manifests written by `pnpm post` to `content/media/<id>.json`.
 *
 * Every manifest is content-addressed: `id` is `<filename-slug>-<sha256 prefix>`, so a
 * re-run of the same file resolves to the same manifest and is skipped. Widths and
 * heights are the dimensions of the encoded media (post-rotation, post-downscale for
 * video), not the dimensions of the file in `media/archive/`.
 */

export type MediaKind = "image" | "video";
export type ImageFormat = "avif" | "webp";

/**
 * Which part of the picture a crop keeps, as object-position percentages from
 * the left and the top (0 to 100). See `media-focal.ts`.
 */
export interface MediaFocal {
  x: number;
  y: number;
}

/** One still file in `public/thumbs`. */
export interface ThumbFile {
  url: string;
  width: number;
  height: number;
}

/**
 * The still an index page draws, the whole frame at three widths: 384 for a
 * phone's row, and for a grid tile `large` (672) and `wide` (1344), the 1x and
 * the 2x screen's. Written by `pnpm media:thumb` into `public/thumbs`.
 */
export interface MediaThumb extends ThumbFile {
  /** The second of the clip the still was taken at; absent means its start. */
  at?: number;
  /**
   * The seconds between which the clip has something to see, when it begins or
   * ends on blank frames: a tile keeps the still up over the rest of the loop.
   */
  loop?: { from: number; to: number };
  /**
   * How far across the picture a resting grid tile's window sits (0 to 100),
   * where neither the centre nor `focal` is right. Edit the manifest by hand.
   */
  tileFocal?: number;
  large?: ThumbFile;
  wide?: ThumbFile;
}

/** One encoded image variant, e.g. 1280w WebP. */
export interface MediaSource {
  format: ImageFormat;
  width: number;
  url: string;
}

/** Poster stills for a video, both at the video's output size. */
export interface MediaPoster {
  avif: string;
  jpg: string;
}

export interface VideoFile {
  url: string;
  bytes: number;
}

/** One rung of an adaptive ladder, as the master playlist advertises it. */
export interface HlsLevel {
  height: number;
  bandwidth: number;
}

/** The adaptive ladder: a master playlist plus the bytes and rungs behind it. */
export interface VideoHls {
  url: string;
  bytes: number;
  levels: HlsLevel[];
}

interface MediaBase {
  id: string;
  kind: MediaKind;
  width: number;
  height: number;
  alt: string;
  caption: string;
  /** ISO 8601 timestamp of the ingest run. */
  createdAt: string;
  /** The archived original's filename, e.g. `clip.mov`. */
  original: string;
  /**
   * Set when `pnpm post --original` served the source file byte-for-byte as the
   * full-size asset; `sha256` is what R2 verified after the upload.
   */
  source?: { bytes: number; sha256: string };
  /**
   * The point a crop keeps in view; absent means the centre. Edit the manifest
   * by hand: the ingest never writes it, and a `--force` re-run keeps it.
   */
  focal?: MediaFocal;
  /** A `--force` re-run keeps it. */
  thumb?: MediaThumb;
  /**
   * `false` keeps the piece whole and still in a case study: the parallax crops
   * the edges, and this one has something to read there. Edit the manifest by
   * hand; a `--force` re-run keeps it. See `canDrift` (media/parallax.ts).
   */
  parallax?: false;
}

export interface ImageMedia extends MediaBase {
  kind: "image";
  /** Every variant, ascending by width. */
  sources: MediaSource[];
  /** Base64 WebP data URI of a 16px-wide placeholder. */
  lqip: string;
}

export interface VideoMedia extends MediaBase {
  kind: "video";
  mp4: VideoFile;
  webm?: VideoFile;
  /**
   * Small progressive rendition for the WebGL canvas (at most 480px tall, no
   * audio). Absent when the main MP4 is already that small.
   */
  canvas?: VideoFile;
  /** Present when the clip was long enough for an adaptive ladder. */
  hls?: VideoHls;
  poster: MediaPoster;
  /** Seconds. */
  duration: number;
  hasAudio: boolean;
  /**
   * Opt in to the case-study transport bar and sound-on playback. Edit the
   * manifest by hand; the ingest never writes it.
   */
  controls?: boolean;
}

export type MediaManifest = ImageMedia | VideoMedia;

export function isImageMedia(media: MediaManifest): media is ImageMedia {
  return media.kind === "image";
}

export function isVideoMedia(media: MediaManifest): media is VideoMedia {
  return media.kind === "video";
}

/**
 * The one variant a full-size view draws: the widest across both formats, so an
 * `--original` WebP beats the smaller AVIFs encoded beside it. On a tie AVIF
 * wins, being the smaller file at the same width.
 */
export function fullResSource(
  sources: readonly MediaSource[],
): MediaSource | undefined {
  return [...sources].sort(
    (a, b) =>
      b.width - a.width ||
      (a.format === b.format ? 0 : a.format === "avif" ? -1 : 1),
  )[0];
}
