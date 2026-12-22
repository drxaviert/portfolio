import fs from "node:fs";
import path from "node:path";
import { coverImageFor, getMedia, thumbVideoFor } from "./media";
import type { CoverImage, MediaFocal, ThumbVideo } from "./media";
import type { ThumbVideoByPhase } from "./thumb-phase";
import { FEATURED_SLUG } from "./work-order";

export type CoverScene = "tiles" | "window" | "phone";

/** A drawn scene, or a media id that resolves to a manifest picture. */
export type Cover = CoverScene | `media:${string}`;

export type WorkLayout = "reader" | "canvas";

export { FEATURED_SLUG };

/** Reading order for the list and for the wrap-around next-study link. */
const WORK_ORDER = [
  // 3D work, in the live site's order.
  "ai-agents-google",
  "klaris",
  "shapes-in-motion",
  "growth-factors-deciem",
  "cellixir",
  "tribeca-film-festival-deciem",
  "niod-deciem",
  "cash-app-cash-flow",
  "urban-decay",
  "linksys",
  "london-public-library",
  "infiniti",
  "attitude",
  "eroxon",
  "good-form-rebrand",
  "xylo-audio",
  "lullavibes",
  // 2D work.
  "metaview",
  // Studies built for this site.
  "work-playground",
  // The personal page.
  "personal",
] as const;

export type WorkSlug = (typeof WORK_ORDER)[number];

export type WorkMeta = {
  slug: WorkSlug;
  title: string;
  subtitle: string;
  /** Optional: the personal study has no year on the live site. */
  year?: string;
  /** The label a row and the reader show. */
  role: string;
  /** Filter memberships (`tags: A, B` in frontmatter); defaults to [role]. */
  tags: string[];
  summary: string;
  cover: Cover;
  /** How the study renders; omitted means the Margin reader. */
  layout?: WorkLayout;
  /** Set when `cover` is a media id: the picture the cover slots draw. */
  coverImage?: CoverImage;
  /**
   * `thumb: media:<id>` in frontmatter: what the /work hover shows instead of
   * the cover. A video id plays its canvas encode; an image id is a still.
   */
  thumbVideo?: ThumbVideo;
  thumbImage?: CoverImage;
  /**
   * `thumb-dawn`, `thumb-day`, `thumb-dusk` and `thumb-night` in frontmatter:
   * one hover video per site phase (60 fps), each with an optional
   * `thumb-<phase>-30` half-rate fallback. All four or none; `thumbVideo` is
   * the day one.
   */
  thumbVideoByPhase?: ThumbVideoByPhase;
  /**
   * `hidden: true` in the file's frontmatter: the study stays in the repo and
   * in `WORK_BODIES`, but every listing filters it out and its routes 404.
   */
  hidden: boolean;
};

const WORK_SLUGS: readonly string[] = WORK_ORDER;
const COVERS: readonly string[] = ["tiles", "window", "phone"];
const MEDIA_COVER = /^media:([a-z0-9][a-z0-9-]*)$/;

const CONTENT_DIR = path.join(process.cwd(), "content", "work");

function isWorkSlug(value: string): value is WorkSlug {
  return WORK_SLUGS.includes(value);
}

function isCover(value: string | undefined): value is Cover {
  return (
    value !== undefined && (COVERS.includes(value) || MEDIA_COVER.test(value))
  );
}

/**
 * Flat `key: value` frontmatter, split at the first colon so a value may
 * contain one. The content files are ours, so this stays deliberately small.
 * A saved-with-BOM file is still frontmatter: the editor's mark is not content.
 */
export function parseFrontmatter(source: string): Record<string, string> {
  const block = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(source);
  if (!block) return {};

  const fields: Record<string, string> = {};

  for (const line of block[1].split(/\r?\n/)) {
    const colon = line.indexOf(":");
    if (colon === -1) continue;
    const key = line.slice(0, colon).trim();
    if (!key) continue;
    fields[key] = line.slice(colon + 1).trim();
  }

  const layout = fields.layout ?? "reader";

  if (layout !== "reader" && layout !== "canvas") {
    throw new Error(
      `Unknown layout "${layout}" in frontmatter; expected reader or canvas`,
    );
  }

  fields.layout = layout;

  return fields;
}

const THUMB_PHASES = ["dawn", "day", "dusk", "night"] as const;

/** `thumb-<phase>: media:<id>` for all four phases, or none. */
function phaseThumbs(
  slug: string,
  fields: Record<string, string>,
): ThumbVideoByPhase | undefined {
  const given = THUMB_PHASES.filter((phase) => fields[`thumb-${phase}`]);

  if (given.length === 0) return undefined;

  if (given.length !== THUMB_PHASES.length) {
    throw new Error(
      `content/work/${slug}.mdx sets thumb-${given.join(", thumb-")}; set all four phases or none`,
    );
  }

  const clips = {} as ThumbVideoByPhase;

  for (const phase of THUMB_PHASES) {
    const id = MEDIA_COVER.exec(fields[`thumb-${phase}`])?.[1];

    if (!id) {
      throw new Error(
        `content/work/${slug}.mdx has thumb-${phase} "${fields[`thumb-${phase}`]}"; expected media:<id>`,
      );
    }

    const lowId = MEDIA_COVER.exec(fields[`thumb-${phase}-30`] ?? "")?.[1];

    clips[phase] = {
      ...thumbVideoFor(id),
      ...(lowId ? { fallback: thumbVideoFor(lowId) } : {}),
    };
  }

  return clips;
}

function readWork(slug: WorkSlug): WorkMeta {
  const file = path.join(CONTENT_DIR, `${slug}.mdx`);
  const fields = parseFrontmatter(fs.readFileSync(file, "utf8"));
  const { title, subtitle, year, role, summary, cover, thumb, layout, hidden } =
    fields;
  const missing = [
    ["title", title],
    ["subtitle", subtitle],
    ["role", role],
    ["summary", summary],
  ]
    .filter(([, value]) => !value)
    .map(([key]) => key);

  if (missing.length > 0) {
    throw new Error(
      `content/work/${slug}.mdx is missing frontmatter: ${missing.join(", ")}`,
    );
  }

  if (!isCover(cover)) {
    throw new Error(
      `content/work/${slug}.mdx has cover "${cover ?? ""}"; expected tiles, window, phone or media:<id>`,
    );
  }

  const thumbId = thumb ? MEDIA_COVER.exec(thumb)?.[1] : undefined;

  if (thumb && !thumbId) {
    throw new Error(
      `content/work/${slug}.mdx has thumb "${thumb}"; expected media:<id>`,
    );
  }

  const thumbVideoByPhase = phaseThumbs(slug, fields);

  return {
    slug,
    title,
    subtitle,
    ...(year ? { year } : {}),
    role,
    tags: fields.tags
      ? fields.tags
          .split(",")
          .map((tag) => tag.trim())
          .filter(Boolean)
      : [role],
    summary,
    cover,
    layout: layout === "canvas" ? "canvas" : "reader",
    hidden: hidden === "true",
    ...(cover.startsWith("media:")
      ? { coverImage: coverImageFor(cover.slice("media:".length)) }
      : {}),
    ...(thumbVideoByPhase
      ? { thumbVideo: thumbVideoByPhase.day, thumbVideoByPhase }
      : {}),
    ...(thumbId && !thumbVideoByPhase
      ? getMedia(thumbId).kind === "video"
        ? { thumbVideo: thumbVideoFor(thumbId) }
        : { thumbImage: coverImageFor(thumbId) }
      : {}),
  };
}

/** The studies on the site: every file in reading order that is not sunset. */
export function listWork(): WorkMeta[] {
  return WORK_ORDER.map(readWork).filter((work) => !work.hidden);
}

/** One visible study; a hidden or unknown slug resolves to null (a 404). */
export function getWork(slug: string): WorkMeta | null {
  if (!isWorkSlug(slug)) return null;

  const work = readWork(slug);
  return work.hidden ? null : work;
}

/**
 * The picture a study's card shows: a poster, plus the hover video for a clip.
 * One rule for every surface that draws a study as a card. The /work drawer's
 * rows and the homepage carousel both resolve it here, so they cannot drift:
 * the `thumb` (video, else still) wins over `cover`, as the drawer always drew.
 * A drawn-scene cover has no picture and returns null.
 *
 * `size` picks the clip: "row" is the small canvas encode (480px tall, sized
 * for a drawer row); "card" is the full encode, for the homepage carousel,
 * whose main card is several times larger than a row and would show the
 * 480p clip soft over its sharp poster.
 */
export function workCardMedia(
  work: Pick<WorkMeta, "thumbVideo" | "thumbImage" | "coverImage">,
  size: "row" | "card" = "row",
): { poster: string; video?: string; focal?: MediaFocal } | null {
  if (work.thumbVideo) {
    return {
      poster: work.thumbVideo.poster,
      video:
        size === "card"
          ? (work.thumbVideo.full ?? work.thumbVideo.src)
          : work.thumbVideo.src,
      ...(work.thumbVideo.focal ? { focal: work.thumbVideo.focal } : {}),
    };
  }

  const still = work.thumbImage ?? work.coverImage;

  return still
    ? { poster: still.fallback, ...(still.focal ? { focal: still.focal } : {}) }
    : null;
}

/** The visible study after `slug`; the last one wraps to the first. */
export function nextWork(slug: string): WorkMeta {
  const works = listWork();
  const index = works.findIndex((work) => work.slug === slug);
  return works[(index + 1) % works.length]!;
}

/** The visible study before `slug`; the first wraps to the last. A hidden slug sits past the end. */
export function prevWork(slug: string): WorkMeta {
  const works = listWork();
  const index = works.findIndex((work) => work.slug === slug);
  if (index < 0) return works[works.length - 1]!;
  return works[(index - 1 + works.length) % works.length]!;
}
