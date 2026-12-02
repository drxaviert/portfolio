#!/usr/bin/env node
/**
 * Collect the grounding bundle for the daily-painting labels.
 *
 * Mirrors the pool `src/lib/daily-art.ts` builds (v1.1 highlights classified as
 * paintings, IDs sorted ascending), fetches every object, and keeps the
 * public-domain records with a primary image. For each one it writes the Met
 * fields the labels may use plus an optional matching Wikipedia summary.
 *
 * Raw Met records and the source bundle go to a scratch directory, never the
 * repo: `ART_LABELS_SCRATCH` or `<tmp>/portfolio-art-labels`. The labels
 * themselves are authored by hand in `src/data/art-labels.json`; run
 * `node scripts/art-labels-merge.mjs <scratch>` after this to add new pool
 * members as nulls without touching authored text.
 *
 * Usage: node scripts/art-labels-gather.mjs [scratchDir]
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const MET_API = "https://collectionapi.metmuseum.org/public/collection/v1";
const MET_SEARCH_URL =
  "https://collectionapi.metmuseum.org/public/collection/v1.1/search";
const POOL_QUERY = "q=*&hasImages=true&isHighlight=true&medium=Paintings&limit=1000";
const USER_AGENT = "portfolio-art-labels/1.0 (offline label research)";
const REQUEST_TIMEOUT_MS = 15_000;
const MAX_ATTEMPTS = 5;
/** Politeness cap for the Met; Wikipedia asks for roughly one request a second. */
const MIN_INTERVAL_MS = { "en.wikipedia.org": 1_100, default: 1_000 / 15 };

const scratchDir = path.resolve(
  process.argv[2] || process.env.ART_LABELS_SCRATCH || path.join(tmpdir(), "portfolio-art-labels"),
);
const retryFailed = process.argv.includes("--retry-failed");
const skipWikipedia = process.argv.includes("--no-wikipedia");
/** Wikipedia blocked us for the whole run after repeated 429s. */
let wikipediaStopped = false;
let wikipediaErrors = 0;

let lastRequestAt = 0;

async function paced(url, init = {}) {
  const host = new URL(url).hostname;
  const interval = MIN_INTERVAL_MS[host] ?? MIN_INTERVAL_MS.default;
  const wait = lastRequestAt + interval - Date.now();

  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));

  lastRequestAt = Date.now();

  return fetch(url, {
    ...init,
    headers: { Accept: "application/json", "User-Agent": USER_AGENT, ...init.headers },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
}

async function getJson(url, label) {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    if (attempt > 0) {
      const backoff = 500 * 2 ** (attempt - 1) + Math.random() * 250;

      await new Promise((resolve) => setTimeout(resolve, backoff));
    }

    let response;

    try {
      response = await paced(url);
    } catch (error) {
      if (attempt === MAX_ATTEMPTS - 1) throw error;
      continue;
    }

    if (response.ok) return response.json();

    const detail = (await response.text().catch(() => "")).slice(0, 200);

    if (response.status === 429) {
      const retryAfter = Number(response.headers.get("retry-after"));
      const delay = Number.isFinite(retryAfter) ? Math.min(retryAfter * 1000, 30_000) : 3_000;

      await new Promise((resolve) => setTimeout(resolve, delay));
    }

    const retryable =
      response.status === 403 || response.status === 429 || response.status >= 500;

    if (!retryable || attempt === MAX_ATTEMPTS - 1) {
      throw new Error(`${label} HTTP ${response.status} for ${url}: ${detail}`);
    }
  }

  throw new Error(`${label} exhausted retries for ${url}`);
}

function text(value) {
  const trimmed = typeof value === "string" ? value.trim() : "";

  return trimmed || null;
}

function tagTerms(tags) {
  if (!Array.isArray(tags)) return [];
  return tags
    .map((tag) => (typeof tag?.term === "string" ? tag.term.trim() : ""))
    .filter(Boolean);
}

const SMALL_WORDS = new Set([
  "the",
  "a",
  "an",
  "of",
  "and",
  "or",
  "in",
  "on",
  "at",
  "to",
  "for",
  "with",
  "by",
  "from",
  "after",
  "before",
  "de",
  "la",
  "le",
  "les",
  "el",
  "il",
  "der",
  "die",
  "das",
  "von",
  "van",
]);

function titleTokens(title) {
  return title
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((word) => word.length >= 4 && !SMALL_WORDS.has(word));
}

function artistTokens(artist) {
  return artist
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^\p{L}\s.-]/gu, " ")
    .split(/[\s.]+/)
    .map((word) => word.trim().toLowerCase())
    .filter((word) => word.length >= 3 && !SMALL_WORDS.has(word));
}

const GENERIC_PAGES = new Set([
  "madonna",
  "portrait painting",
  "painting",
  "western painting",
  "tibetan art",
  "emakimono",
  "pompeian styles",
  "mandala of the two realms",
  "amitabha",
  "tang dynasty painting",
  "venus and cupid",
]);
const OTHER_MUSEUM =
  /(Getty|Prado|Louvre|National Gallery|Musée d'Orsay|Hermitage|Uffizi|Gemäldegalerie|Vienna)/i;
const MET_TEXT = /(Metropolitan|the Met\b)/i;

function normalized(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stripParens(value) {
  return String(value ?? "").replace(/\s*\([^)]*\)\s*/g, " ").trim();
}

function hasWord(haystack, word) {
  return new RegExp(`(^|[^\\p{L}\\p{N}])${word}([^\\p{L}\\p{N}]|$)`, "u").test(
    haystack,
  );
}

/**
 * Accept a Wikipedia page only when it is about the artist or the work, and the
 * extract repeats the artist (or the work title for an unknown artist). This
 * rejects generic pages, disambiguations, and other versions of the same title
 * held by another museum.
 */
function wikipediaMatches(extract, pageTitle, title, artist) {
  const body = text(extract);

  if (!body || body.length < 80) return false;

  const pageStem = normalized(stripParens(pageTitle));

  if (
    /spacecraft|disambiguation|magazine|frigate|album|song|\bfilm\b|\blist of\b/i.test(
      pageTitle ?? "",
    )
  ) {
    return false;
  }
  if (GENERIC_PAGES.has(pageStem)) return false;
  if (OTHER_MUSEUM.test(body) && !MET_TEXT.test(body)) return false;

  const haystack = normalized(body);
  const artistName = text(artist);
  const artistWords = artistName
    ? artistTokens(artistName).map(normalized).filter(Boolean)
    : [];
  const pageWords = pageStem.split(" ").filter(Boolean);
  const pageArtist =
    artistWords.length > 0 &&
    pageWords.length <= 4 &&
    pageWords.some((word) => artistWords.includes(word));
  const workWords = titleTokens(title).map(normalized).filter(Boolean);
  const pageTokens = new Set(titleTokens(pageTitle).map(normalized));
  const overlap = workWords.filter((word) => pageTokens.has(word)).length;
  const workTitle = normalized(title).replace(/^the /, "");
  const workContained =
    workTitle.length > 2 && normalized(pageTitle).includes(workTitle);
  const pageInWork =
    pageStem.length >= 6 && normalized(title).includes(pageStem);
  const pageWork =
    workContained || pageInWork || (overlap >= 2 && workWords.length >= 3);

  if (!pageArtist && !pageWork) return false;
  if (artistName) return artistWords.some((word) => hasWord(haystack, word));

  return workWords.filter((word) => hasWord(haystack, word)).length >= 1;
}

async function wikipediaSummary(title, artist) {
  if (skipWikipedia || wikipediaStopped) return { status: "error" };

  const words = [title, artist].filter(Boolean).join(" ");
  const url = new URL("https://en.wikipedia.org/w/api.php");

  url.search = new URLSearchParams({
    action: "query",
    generator: "search",
    gsrsearch: `${words} painting`,
    gsrlimit: "5",
    prop: "extracts|info",
    exintro: "1",
    explaintext: "1",
    inprop: "url",
    format: "json",
    formatversion: "2",
  }).toString();

  let payload;

  try {
    payload = await getJson(url.toString(), "wikipedia");
    wikipediaErrors = 0;
  } catch (error) {
    wikipediaErrors += 1;

    if (wikipediaErrors >= 5) {
      wikipediaStopped = true;
      console.warn("wikipedia blocked this run after repeated 429s; using Met fields only");
    }

    console.warn(`wikipedia skipped for ${title}: ${error.message}`);
    return { status: "error" };
  }

  const pages = payload?.query?.pages;

  if (!Array.isArray(pages)) return { status: "none" };

  for (const page of pages) {
    const extract = text(page.extract);

    if (!extract || !wikipediaMatches(extract, page.title ?? "", title, artist)) {
      continue;
    }

    return {
      status: "match",
      wikipedia: {
        title: page.title,
        url: page.fullurl ?? `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title)}`,
        // Keep the grounding sentence available while labels are authored; the
        // bundle stays in the scratch directory.
        extract,
      },
    };
  }

  return { status: "none" };
}

function sourceRecord(item) {
  return {
    id: item.objectID,
    title: text(item.title) ?? "Untitled",
    artist: text(item.artistDisplayName),
    artistBio: text(item.artistDisplayBio),
    date: text(item.objectDate),
    culture: text(item.culture),
    period: text(item.period),
    medium: text(item.medium),
    dimensions: text(item.dimensions),
    department: text(item.department),
    classification: text(item.classification),
    creditLine: text(item.creditLine),
    objectURL: text(item.objectURL),
    tags: tagTerms(item.tags),
    primaryImage: text(item.primaryImage),
  };
}

async function main() {
  await mkdir(path.join(scratchDir, "met-objects"), { recursive: true });
  await mkdir(path.join(scratchDir, "wikipedia"), { recursive: true });

  const failedPath = path.join(scratchDir, "failed.json");
  let failedIds = [];

  try {
    failedIds = JSON.parse(await readFile(failedPath, "utf8"));
  } catch {
    failedIds = [];
  }

  if (retryFailed) failedIds = [];

  const failedSet = new Set(failedIds);

  console.log(`scratch: ${scratchDir}`);
  console.log("fetching pool…");

  const pool = await getJson(`${MET_SEARCH_URL}?${POOL_QUERY}`, "pool search");
  const ids = [
    ...new Set((pool.objectIDs ?? []).filter((id) => Number.isInteger(id))),
  ].sort((a, b) => a - b);

  console.log(`pool ids: ${ids.length}`);
  await writeFile(path.join(scratchDir, "pool.json"), JSON.stringify({ ids }, null, 2));

  const cachePath = (id) => path.join(scratchDir, "met-objects", `${id}.json`);
  const records = [];
  let failed = 0;

  for (const [index, id] of ids.entries()) {
    if (failedSet.has(id)) {
      failed += 1;
      continue;
    }

    let record;

    try {
      record = JSON.parse(await readFile(cachePath(id), "utf8"));
    } catch {
      try {
        record = await getJson(`${MET_API}/objects/${id}`, `object ${id}`);

        await writeFile(cachePath(id), JSON.stringify(record, null, 2));
      } catch (error) {
        failed += 1;
        failedSet.add(id);
        console.warn(`skip ${id}: ${error.message}`);
        continue;
      }
    }

    records.push(record);

    if ((index + 1) % 25 === 0) console.log(`fetched ${index + 1}/${ids.length}`);
  }

  await writeFile(failedPath, JSON.stringify([...failedSet].sort((a, b) => a - b), null, 2));

  const eligible = records.filter(
    (item) => item?.isPublicDomain === true && text(item.primaryImage),
  );

  console.log(`public domain with a primary image: ${eligible.length}/${records.length}`);

  const sources = [];

  for (const [index, item] of eligible.entries()) {
    const base = sourceRecord(item);
    const wikiPath = path.join(scratchDir, "wikipedia", `${base.id}.json`);
    let cached = null;

    try {
      cached = JSON.parse(await readFile(wikiPath, "utf8"));
    } catch {
      cached = null;
    }

    let wiki = null;

    if (cached?.status === "match") {
      wiki = cached.wikipedia;
    } else if (cached?.status !== "none") {
      const result = await wikipediaSummary(base.title, base.artist ?? "");

      // Cache only definitive answers: a 429 must stay retryable next run.
      if (result.status !== "error") {
        await writeFile(wikiPath, JSON.stringify(result));
      }

      if (result.status === "match") wiki = result.wikipedia;
    }

    sources.push({ ...base, wikipedia: wiki });

    if ((index + 1) % 25 === 0) {
      console.log(`sourced ${index + 1}/${eligible.length}`);
    }
  }

  await writeFile(
    path.join(scratchDir, "sources.json"),
    JSON.stringify({ generated: new Date().toISOString(), sources }, null, 2),
  );

  const withWiki = sources.filter((source) => source.wikipedia).length;

  console.log(`sources: ${sources.length} (${withWiki} with a Wikipedia match)`);
  console.log(`failed objects: ${failed}`);
  console.log(`bundle: ${path.join(scratchDir, "sources.json")}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
