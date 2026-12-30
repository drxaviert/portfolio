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

/**
 * Reading order for the list and for the wrap-around next-study link. A study is
 * its file in content/work; this only says where it goes. One that is not named
 * here follows the ones that are, and a name with no file is passed over: both
 * say so in the server log.
 */
const WORK_ORDER: readonly string[] = [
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
];

export type WorkMeta = {
  slug: string;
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
};

const COVERS: readonly string[] = ["tiles", "window", "phone"];
const MEDIA_COVER = /^media:([a-z0-9][a-z0-9-]*)$/;
const THUMB_PHASES = ["dawn", "day", "dusk", "night"] as const;

const CONTENT_DIR = path.join(process.cwd(), "content", "work");

/** The slug of every study file, listed or not. */
function studySlugs(): string[] {
  return fs
    .readdirSync(CONTENT_DIR)
    .filter((file) => file.endsWith(".mdx"))
    .map((file) => file.slice(0, -".mdx".length));
}

const said = new Set<string>();

/** A content slip the site can live with: named in the server log, once. */
function warnOnce(message: string) {
  if (said.has(message)) return;
  said.add(message);
  console.warn(`[work] ${message}`);
}

/** "2025" is 2025; "Current" is newer than any year; no year is the oldest. */
function recency(year: string | undefined): number {
  if (!year) return -Infinity;
  const number = Number.parseInt(year, 10);
  return Number.isNaN(number) ? Infinity : number;
}

/** The studies `order` names, in that order, then the others, newest first. */
export function inReadingOrder<T extends { slug: string; year?: string }>(
  works: readonly T[],
  order: readonly string[] = WORK_ORDER,
): T[] {
  const place = (work: T) => {
    const at = order.indexOf(work.slug);
    return at < 0 ? order.length : at;
  };

  return [...works].sort((a, b) => {
    const byPlace = place(a) - place(b);
    if (byPlace !== 0) return byPlace;
    const [yearA, yearB] = [recency(a.year), recency(b.year)];
    if (yearA !== yearB) return yearA > yearB ? -1 : 1;
    return a.slug.localeCompare(b.slug);
  });
}

/**
 * The index draws a study's own small stills. Without them it still works, on a
 * soft or a needlessly heavy picture, so say what to run.
 */
function checkStills(slug: string, fields: Record<string, string>) {
  const shown = fields["thumb-day"]
    ? THUMB_PHASES.map((phase) => fields[`thumb-${phase}`])
    : [fields.thumb || fields.cover];

  for (const value of shown) {
    const id = MEDIA_COVER.exec(value)?.[1];
    if (!id) continue;
    const { kind, thumb } = getMedia(id);
    if (thumb?.large && thumb.wide) continue;

    warnOnce(
      `content/work/${slug}.mdx shows ${id}, which has ${
        thumb ? "no larger still, so its grid tile is soft" : "no index stills"
      }. Run: pnpm media:thumb ${id}${kind === "video" ? " --at <seconds>" : ""}`,
    );
  }
}

function isCover(value: string | undefined): value is Cover {
  return (
    value !== undefined && (COVERS.includes(value) || MEDIA_COVER.test(value))
  );
}

/** The lines between the two `---`, or null when there is no such block. */
function frontmatterLines(source: string): string[] | null {
  const block = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(source);

  return block ? block[1].split(/\r?\n/) : null;
}

const HIDDEN_LINE = /^\s*hidden\s*:(.*)$/i;

/**
 * Whether the file asks to be kept off the site, read on its own and before
 * anything else, so a draft may be in any state. It is lenient about how
 * `hidden: true` is written, and reads it even in a block nobody closed, up to
 * the first empty line. Any other value cannot be told apart from a slip, so it
 * throws: a study is never published on a guess, and never dropped on one.
 */
export function isHidden(source: string): boolean {
  const opened = /^\uFEFF?---\r?\n/.test(source);
  const lines =
    frontmatterLines(source) ??
    (opened ? source.split(/\r?\n\s*(?:\r?\n|$)/, 1)[0].split(/\r?\n/) : []);
  const values = lines.flatMap((line) => {
    const value = HIDDEN_LINE.exec(line)?.[1];
    if (value === undefined) return [];
    return value
      .replace(/\s#.*$/, "")
      .trim()
      .replace(/^(["'])(.*)\1$/, "$2")
      .toLowerCase();
  });

  if (values.includes("true")) return true;
  const unclear = values.find((value) => value !== "false");
  if (unclear !== undefined) {
    throw new Error(`hidden "${unclear}"; expected true or false`);
  }
  return false;
}

/**
 * Flat `key: value` frontmatter, split at the first colon so a value may
 * contain one. The content files are ours, so this stays deliberately small.
 * A saved-with-BOM file is still frontmatter: the editor's mark is not content.
 */
export function parseFrontmatter(source: string): Record<string, string> {
  const lines = frontmatterLines(source);
  if (!lines) return {};

  const fields: Record<string, string> = {};

  for (const line of lines) {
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
      ...named(slug, `thumb-${phase}`, () => thumbVideoFor(id)),
      ...(lowId
        ? {
            fallback: named(slug, `thumb-${phase}-30`, () =>
              thumbVideoFor(lowId),
            ),
          }
        : {}),
    };
  }

  return clips;
}

/** `read`, with the file (and the field) in front of whatever it throws. */
function named<T>(slug: string, field: string | null, read: () => T): T {
  try {
    return read();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      `content/work/${slug}.mdx${field ? ` (${field})` : ""}: ${message}`,
      { cause: error },
    );
  }
}

/** The study's file, unless it is a hidden draft: then null, whatever is in it. */
function readWork(slug: string): WorkMeta | null {
  const file = path.join(CONTENT_DIR, `${slug}.mdx`);
  const source = fs.readFileSync(file, "utf8");
  if (!named(slug, null, () => isHidden(source))) {
    const work = parseWork(slug, source);
    checkStills(slug, parseFrontmatter(source));
    return work;
  }

  try {
    parseWork(slug, source);
  } catch (error) {
    const problem = error instanceof Error ? error.message : String(error);
    warnOnce(
      `${problem.replace(/\.$/, "")}. It is hidden, so the site leaves it out; fix this before you publish it.`,
    );
  }
  return null;
}

/** A study's frontmatter, checked: anything missing or wrong throws. */
function parseWork(slug: string, source: string): WorkMeta {
  if (!frontmatterLines(source)) {
    throw new Error(
      `content/work/${slug}.mdx has no frontmatter: the fields go between two lines of ---`,
    );
  }
  const fields = named(slug, "layout", () => parseFrontmatter(source));
  const { title, subtitle, year, role, summary, cover, thumb, layout } = fields;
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
  const coverId = MEDIA_COVER.exec(cover)?.[1];
  const coverImage = coverId
    ? named(slug, "cover", () => coverImageFor(coverId))
    : undefined;
  const thumbMedia =
    thumbId && !thumbVideoByPhase
      ? named(slug, "thumb", () =>
          getMedia(thumbId).kind === "video"
            ? { thumbVideo: thumbVideoFor(thumbId) }
            : { thumbImage: coverImageFor(thumbId) },
        )
      : {};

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
    ...(coverImage ? { coverImage } : {}),
    ...(thumbVideoByPhase
      ? { thumbVideo: thumbVideoByPhase.day, thumbVideoByPhase }
      : {}),
    ...thumbMedia,
  };
}

/** The studies on the site: every file in reading order that is not hidden. */
export function listWork(): WorkMeta[] {
  const slugs = studySlugs();
  const works = slugs.map(readWork).filter((work) => work !== null);

  for (const slug of WORK_ORDER) {
    if (slugs.includes(slug)) continue;
    warnOnce(
      `WORK_ORDER in src/lib/work.ts names "${slug}", which has no content/work/${slug}.mdx. Remove the line, or fix the name.`,
    );
  }
  for (const { slug } of works) {
    if (WORK_ORDER.includes(slug)) continue;
    warnOnce(
      `content/work/${slug}.mdx is not in WORK_ORDER (src/lib/work.ts), so it is shown last. Add "${slug}" where it belongs.`,
    );
  }

  return inReadingOrder(works);
}

/** One visible study; a hidden or unknown slug resolves to null (a 404). */
export function getWork(slug: string): WorkMeta | null {
  return studySlugs().includes(slug) ? readWork(slug) : null;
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
