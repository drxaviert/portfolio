import { cacheLife } from "next/cache";
import artLabels from "@/data/art-labels.json";
import artMetText from "@/data/art-met-text.json";
import artWrittenText from "@/data/art-written-text.json";
import { hashDateKey, isValidDateKey, utcDateKey } from "./art-shared";

export { hashDateKey, isValidDateKey, utcDateKey } from "./art-shared";

/**
 * One public-domain painting per UTC day, from The Metropolitan Museum of Art
 * Open Access API (CC0, no key).
 *
 * Server-only: the home card receives the plain `DailyArt` record as a prop.
 * The pick is cached per day with `"use cache"` + `cacheLife("days")`, so the
 * API sees a handful of requests per day while every visitor of that day gets
 * the same painting. The date key is the cache key, and the day boundary is UTC
 * so the server and every visitor agree on which painting is "today".
 *
 * Candidate pool: the Met's curated highlights classified as paintings that
 * have images (`/v1.1/search?isHighlight=true&medium=Paintings&hasImages=true`,
 * about 400 works). Highlights keep the card looking good; a single response
 * lists every ID, so the pool is fetched once and sorted ascending, which makes
 * the pick independent of the API's result order. FNV-1a of the date key picks
 * a starting index; if that object is not public domain, has no image or has
 * an unframable aspect, the pick steps by a prime stride (wrapping) for up to
 * MAX_PICK_ATTEMPTS objects. Any failure returns the bundled stand-in so the
 * card can never be empty.
 */

const MET_API = "https://collectionapi.metmuseum.org/public/collection/v1";
/**
 * The v1 `/search` was retired on 2026-10-01 (HTTP 410); v1.1 is Elastic-backed,
 * paginated with offset/limit, and returns the full ID list when the limit is
 * large enough for the pool.
 */
const MET_SEARCH_URL =
  "https://collectionapi.metmuseum.org/public/collection/v1.1/search";
const POOL_QUERY =
  "q=*&hasImages=true&isHighlight=true&medium=Paintings&limit=1000";
const REQUEST_TIMEOUT_MS = 8_000;
/** Objects fetched at most per day while stepping past unusable candidates. */
const MAX_PICK_ATTEMPTS = 12;
/**
 * Index stride between candidates. Sorted ids cluster by department (the 48xxxx
 * to 49xxxx modern runs are almost all still in copyright), so stepping by one
 * can burn every attempt inside one non-public-domain run. A prime stride
 * scatters the attempts across the pool, still deterministically.
 */
export const PICK_STRIDE = 97;
const MIN_ASPECT = 1 / 4;
const MAX_ASPECT = 4;

function gcd(a: number, b: number): number {
  while (b !== 0) {
    const remainder = a % b;

    a = b;
    b = remainder;
  }

  return a;
}

/**
 * The stride must be coprime with the pool size, or the walk stays inside one
 * short orbit and the 12 attempts can only ever see a handful of ids. That is
 * only possible when the pool length is a multiple of 97, so ordinary days keep
 * the scattered prime stride.
 */
function coprimeStride(poolSize: number): number {
  let stride = PICK_STRIDE;

  while (gcd(stride, poolSize) !== 1) stride += 1;

  return stride;
}

/**
 * Part of the cache key for the daily pick. Bump the number whenever DailyArt's
 * shape or mapping changes so a mapped record cached before the change cannot
 * outlive it. The hash covers the Met text and our written text, so an edit to
 * either shows without a bump.
 */
export const ART_DATA_VERSION = `11-${hashDateKey(JSON.stringify([artMetText, artWrittenText]))}`;

type ArtLabelEntry = {
  label: string | null;
  source: "met" | "met+wikipedia";
  wikipedia?: string;
};

const ART_LABELS = artLabels.labels as Record<string, ArtLabelEntry>;

/**
 * The pre-generated, grounded label for an object, or null when its bundle was
 * too thin to interpret without guessing. Labels are authored offline and
 * committed, so the runtime never calls an AI service.
 */
export function labelFor(objectID: number): string | null {
  const label = ART_LABELS[String(objectID)]?.label?.trim();

  return label ? label : null;
}

/**
 * Descriptions taken or adapted from the Met website, pasted in by hand and keyed by
 * object id. Only a person (or `pnpm art:import`, from text a person pasted)
 * writes this file, and nothing fetches the pages.
 */
export type MetTextTable = Record<string, { title?: string; text?: string }>;

const ART_MET_TEXT: MetTextTable = artMetText;

export const MET_TEXT_CREDIT =
  "Text adapted from The Metropolitan Museum of Art";

/** The hand-copied paragraph for an object; a blank one counts as missing. */
export function metTextFor(
  objectID: number,
  table: MetTextTable = ART_MET_TEXT,
): string | null {
  return text(table[String(objectID)]?.text);
}

const ART_WRITTEN_TEXT: MetTextTable = artWrittenText;

/**
 * Our own description, written offline from the Met collection API and
 * Wikipedia/Wikidata. It is not the Met's text, so it carries no credit.
 */
export function writtenTextFor(
  objectID: number,
  table: MetTextTable = ART_WRITTEN_TEXT,
): string | null {
  return text(table[String(objectID)]?.text);
}

/**
 * The one description lookup: the Met's paragraph, else our written text, else
 * the offline label, else the facts-only line built from the Met record. Only
 * the first is credited.
 */
export function synopsisFor(
  item: MetObject,
  objectID: number,
  table: MetTextTable = ART_MET_TEXT,
  written: MetTextTable = ART_WRITTEN_TEXT,
): Pick<DailyArt, "synopsis" | "synopsisCredit"> {
  const metText = metTextFor(objectID, table);

  if (metText) return { synopsis: metText, synopsisCredit: MET_TEXT_CREDIT };

  return {
    synopsis:
      writtenTextFor(objectID, written) ??
      labelFor(objectID) ??
      describeObject(item),
    synopsisCredit: null,
  };
}

export type DailyArt = {
  /** UTC day the pick belongs to, YYYY-MM-DD. */
  date: string;
  id: number;
  title: string;
  artist: string;
  dateDisplay: string;
  /** Numeric start year, when the API has one; drives the frame's era. */
  dateStart: number | null;
  placeOfOrigin: string | null;
  styleTitle: string | null;
  /** The Met's medium, or null when the record has none. Never fabricated. */
  medium: string | null;
  /** The description, picked by `synopsisFor`; the Met API has no prose. */
  synopsis: string;
  /** Attribution for a synopsis that is not ours, else null. */
  synopsisCredit: string | null;
  /** Proxy key `<dir>~<file>` for the Met image, see `metImageId`. */
  imageId: string | null;
  /**
   * The served image's pixel size, for the frame's aspect ratio. Falls back to
   * the physical size (cm scaled to integers) if the image cannot be read.
   */
  width: number;
  height: number;
  /** The Met API has no blur placeholder; always null. */
  lqip: string | null;
  /** Link to the object's page on metmuseum.org. */
  sourceUrl: string | null;
  alt: string;
  fallback: boolean;
};

type MetMeasurement = {
  elementName?: string | null;
  elementMeasurements?: {
    Height?: number | null;
    Width?: number | null;
  } | null;
};

export type MetObject = {
  objectID?: number | null;
  isPublicDomain?: boolean | null;
  primaryImage?: string | null;
  primaryImageSmall?: string | null;
  title?: string | null;
  artistDisplayName?: string | null;
  objectDate?: string | null;
  objectBeginDate?: number | null;
  medium?: string | null;
  creditLine?: string | null;
  department?: string | null;
  artistDisplayBio?: string | null;
  dimensions?: string | null;
  culture?: string | null;
  country?: string | null;
  period?: string | null;
  objectURL?: string | null;
  measurements?: MetMeasurement[] | null;
};

type MetSearchResponse = { total?: number | null; objectIDs?: number[] | null };

type FetchLike = typeof fetch;

/**
 * A painting wider than 4:1 or taller than 1:4 cannot be hung in the card's
 * frame without turning into a strip, so it is rejected in favour of the next
 * usable record.
 */
export function isAcceptableAspect(width: number, height: number): boolean {
  if (!Number.isFinite(width) || !Number.isFinite(height)) return false;
  if (width <= 0 || height <= 0) return false;

  const aspect = width / height;

  return aspect >= MIN_ASPECT && aspect <= MAX_ASPECT;
}

function text(value: string | null | undefined): string | null {
  const trimmed = value?.trim();

  return trimmed ? trimmed : null;
}

function finiteNumber(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

const MET_IMAGE_URL =
  /^https:\/\/images\.metmuseum\.org\/CRDImages\/([a-z]{2,6})\/(?:original|web-large)\/([A-Za-z0-9_.-]+\.jpe?g)$/i;

/**
 * Collapse a Met image URL into a single URL-safe route segment. The route
 * rebuilds the real URL from it, so only images.metmuseum.org/CRDImages paths
 * can ever be requested.
 */
export function metImageId(imageUrl: string | null | undefined): string | null {
  const match = MET_IMAGE_URL.exec(imageUrl?.trim() ?? "");

  return match ? `${match[1].toLowerCase()}~${match[2]}` : null;
}

/** The "Overall" measurement in cm, falling back to the first with both sides. */
function overallSize(
  measurements: MetObject["measurements"],
): { width: number; height: number } | null {
  const all = (measurements ?? []).filter((m) => {
    const w = finiteNumber(m.elementMeasurements?.Width);
    const h = finiteNumber(m.elementMeasurements?.Height);

    return w !== null && h !== null && w > 0 && h > 0;
  });
  const chosen =
    all.find((m) => m.elementName?.toLowerCase() === "overall") ?? all[0];

  if (!chosen) return null;

  return {
    width: chosen.elementMeasurements?.Width as number,
    height: chosen.elementMeasurements?.Height as number,
  };
}

function sentence(...parts: (string | null)[]): string | null {
  const joined = parts
    .filter((part): part is string => Boolean(part))
    .join(", ");

  if (!joined) return null;

  return /[.!?]$/.test(joined) ? joined : `${joined}.`;
}

/**
 * The card's description, built only from fields the Met returns (it has no
 * prose). Empty fields are skipped, never printed. The most descriptive parts
 * come first because the card clamps to two or three lines: medium and date,
 * origin (or department), the artist's bio, the first dimensions line, and
 * last the credit line.
 */
export function describeObject(item: MetObject): string {
  const origin = sentence(
    text(item.culture) ?? text(item.country),
    text(item.period),
  );
  const dimensions = text(item.dimensions?.split(/\r?\n/)[0]);

  return [
    sentence(text(item.medium), text(item.objectDate)),
    origin ?? sentence(text(item.department)),
    sentence(text(item.artistDisplayBio)),
    sentence(dimensions),
    sentence(text(item.creditLine)),
  ]
    .filter((part): part is string => Boolean(part))
    .join(" ");
}

export function toDailyArt(item: MetObject, dateKey: string): DailyArt | null {
  if (item.isPublicDomain !== true) return null;

  const imageId = metImageId(item.primaryImageSmall ?? item.primaryImage);
  const size = overallSize(item.measurements);
  const id = finiteNumber(item.objectID);

  if (!imageId || !size || id === null) return null;
  if (!text(item.primaryImage)) return null;
  if (!isAcceptableAspect(size.width, size.height)) return null;

  const title = text(item.title) ?? "Untitled";
  const artist = text(item.artistDisplayName) ?? "Unknown artist";
  const dateStart = finiteNumber(item.objectBeginDate);
  const objectDate = text(item.objectDate);
  const medium = text(item.medium);
  const { synopsis, synopsisCredit } = synopsisFor(item, id);

  if (!synopsis) return null;

  return {
    date: dateKey,
    id,
    title,
    artist,
    dateDisplay: objectDate ?? (dateStart ? String(dateStart) : "Undated"),
    dateStart,
    placeOfOrigin: text(item.culture) ?? text(item.country),
    styleTitle: text(item.period),
    medium,
    synopsis,
    synopsisCredit,
    imageId,
    // Centimetres to integer tenths: only the ratio matters to the frame.
    width: Math.round(size.width * 10),
    height: Math.round(size.height * 10),
    lqip: null,
    sourceUrl:
      text(item.objectURL) ??
      `https://www.metmuseum.org/art/collection/search/${id}`,
    alt: `${title} by ${artist}, ${objectDate ?? "undated"}`,
    fallback: false,
  };
}

/**
 * The card's stand-in: a bundled abstract landscape, not a network request.
 * It keeps the frame, label and controls in their real shapes while the API is
 * unreachable.
 */
export function fallbackArt(dateKey: string): DailyArt {
  return {
    date: dateKey,
    id: 0,
    title: "The gallery is quiet today",
    artist: "Daily Painting",
    dateDisplay: "A stand-in",
    dateStart: null,
    placeOfOrigin: null,
    styleTitle: null,
    medium: "Ink, light and a little patience",
    synopsis:
      "A bundled stand-in while the Metropolitan Museum of Art is unavailable.",
    synopsisCredit: null,
    imageId: null,
    width: 4,
    height: 3,
    lqip: null,
    sourceUrl: null,
    alt: "A muted abstract landscape standing in for today's painting.",
    fallback: true,
  };
}

async function getJson<T>(
  fetchImpl: FetchLike,
  url: string,
  attempt = 0,
): Promise<T> {
  const response = await fetchImpl(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    // 429/5xx are transient throttling; anything else is a rejection that a
    // retry cannot fix.
    if (attempt === 0 && (response.status === 429 || response.status >= 500)) {
      await new Promise((resolve) => setTimeout(resolve, 400));
      return getJson<T>(fetchImpl, url, attempt + 1);
    }

    const detail = (await response.text().catch(() => "")).slice(0, 300);

    throw new Error(
      `Met API ${response.status} for ${url}${detail ? `: ${detail}` : ""}`,
    );
  }

  return (await response.json()) as T;
}

/**
 * The Met's physical "Overall" size can include a mat or frame, so its ratio
 * can differ from the photographed painting; the frame crops with
 * `object-fit: cover`. Reading the served rendition's pixel size gives the
 * exact aspect. Any failure keeps the measurement-based size.
 */
async function withImageAspect(
  art: DailyArt,
  fetchImpl: FetchLike,
): Promise<DailyArt> {
  if (!art.imageId) return art;

  try {
    const [dir, file] = art.imageId.split("~");
    const response = await fetchImpl(
      `https://images.metmuseum.org/CRDImages/${dir}/web-large/${file}`,
      { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) },
    );

    if (!response.ok) return art;

    const { default: sharp } = await import("sharp");
    const meta = await sharp(
      Buffer.from(await response.arrayBuffer()),
    ).metadata();
    const { width, height } = meta;

    if (!width || !height || !isAcceptableAspect(width, height)) return art;

    return { ...art, width, height };
  } catch {
    return art;
  }
}

/**
 * The uncached loader: one search for the candidate pool, then up to
 * MAX_PICK_ATTEMPTS object fetches starting at the date's hashed index.
 * Exported for the unit tests, which inject a fetch; `getTodaysArt` is the
 * app-facing cached wrapper.
 */
export async function fetchDailyArt(
  dateKey: string,
  fetchImpl: FetchLike = fetch,
): Promise<DailyArt> {
  if (!isValidDateKey(dateKey)) {
    throw new RangeError(`Not a UTC date key: ${dateKey}`);
  }

  try {
    const pool = await getJson<MetSearchResponse>(
      fetchImpl,
      `${MET_SEARCH_URL}?${POOL_QUERY}`,
    );
    const ids = [
      ...new Set(
        (pool.objectIDs ?? []).filter((id): id is number =>
          Number.isInteger(id),
        ),
      ),
    ].sort((a, b) => a - b);

    if (ids.length === 0) return fallbackArt(dateKey);

    const start = hashDateKey(dateKey) % ids.length;
    const stride = coprimeStride(ids.length);
    const attempts = Math.min(MAX_PICK_ATTEMPTS, ids.length);

    for (let step = 0; step < attempts; step += 1) {
      const id = ids[(start + step * stride) % ids.length];

      try {
        const object = await getJson<MetObject>(
          fetchImpl,
          `${MET_API}/objects/${id}`,
        );
        const daily = toDailyArt(object, dateKey);

        if (daily) return await withImageAspect(daily, fetchImpl);
      } catch (error) {
        // One missing object (404) must not sink the day; try the next one.
        console.warn(
          `[daily-art] Met object ${id} skipped:`,
          error instanceof Error ? error.message : error,
        );
      }
    }

    return fallbackArt(dateKey);
  } catch (error) {
    // A fallback must not hide an outage silently; it also must not be cached
    // for a day, or the card stays empty long after the API recovers.
    console.warn(
      `[daily-art] Met API unavailable for ${dateKey}:`,
      error instanceof Error ? error.message : error,
    );

    return fallbackArt(dateKey);
  }
}

/**
 * A normal mapped record always carries museum text. If a future mapping drops
 * it, fail loudly in development; in production use the bundled offline
 * painting rather than inventing a factual line.
 */
function requireSynopsis(art: DailyArt, dateKey: string): DailyArt {
  if (art.synopsis.trim()) return art;

  const message = `[daily-art] Missing synopsis for ${art.title} (id ${art.id})`;

  if (process.env.NODE_ENV === "development") throw new Error(message);

  console.error(message);

  return fallbackArt(dateKey);
}

/**
 * The day-keyed cache behind getTodaysArt. `cacheLife("days")` keeps the same
 * painting for the whole UTC day and lets the static shell include it; a
 * fallback is retried on the minutes profile instead of being pinned for a day.
 */
async function getDailyArt(
  dateKey: string,
  version: string,
): Promise<DailyArt> {
  "use cache";

  // The version is part of the cache key, not a branch in the body.
  void version;

  const art = requireSynopsis(await fetchDailyArt(dateKey), dateKey);

  if (art.fallback) cacheLife("minutes");
  else cacheLife("days");

  return art;
}

/**
 * Today's painting, the only card state.
 *
 * `version` is part of both cache keys. Bump ART_DATA_VERSION when DailyArt's
 * shape or mapping changes: an entry cached under the old key cannot be served
 * with a field missing.
 *
 * `new Date()` cannot be read in a prerendered component (Next 16 blocks it),
 * so the clock read lives inside this cached scope. The outer entry uses the
 * one-minute profile only to notice UTC midnight; the inner day-keyed entry
 * still does the real caching, so the Met sees the same handful of requests a
 * day.
 */
export async function getTodaysArt(version: string): Promise<DailyArt> {
  "use cache";
  cacheLife("minutes");

  return getDailyArt(utcDateKey(), version);
}
