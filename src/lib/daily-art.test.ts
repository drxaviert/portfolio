import { afterEach, describe, expect, it, vi } from "vitest";
import artLabels from "@/data/art-labels.json";
import artMetText from "@/data/art-met-text.json";
import artWrittenText from "@/data/art-written-text.json";
import {
  ART_DATA_VERSION,
  MET_TEXT_CREDIT,
  synopsisFor,
  fetchDailyArt,
  getTodaysArt,
  describeObject,
  hashDateKey,
  isAcceptableAspect,
  isValidDateKey,
  type MetObject,
  metImageId,
  PICK_STRIDE,
  toDailyArt,
  utcDateKey,
} from "./daily-art";

vi.mock("next/cache", () => ({ cacheLife: vi.fn() }));

const DATE = "2026-11-25";
const SMALL = "https://images.metmuseum.org/CRDImages/ep/web-large/DP-1.jpg";
const FULL = "https://images.metmuseum.org/CRDImages/ep/original/DP-1.jpg";

function object(overrides: Partial<MetObject> = {}): MetObject {
  return {
    objectID: 1,
    isPublicDomain: true,
    primaryImage: FULL,
    primaryImageSmall: SMALL,
    title: "A painting",
    artistDisplayName: "An artist",
    objectDate: "ca. 1850",
    objectBeginDate: 1850,
    medium: "Oil on canvas",
    creditLine: "Gift of Someone, 1920",
    culture: "French",
    country: "",
    period: "",
    objectURL: "https://www.metmuseum.org/art/collection/search/1",
    measurements: [
      {
        elementName: "Overall",
        elementMeasurements: { Height: 60, Width: 80 },
      },
    ],
    ...overrides,
  };
}

function poolResponse(ids: number[]): Response {
  return Response.json({ total: ids.length, objectIDs: ids });
}

/** Routes by URL so call order cannot hide a wrong request. */
function routedFetch(
  pool: number[],
  objects: Record<number, MetObject | Response>,
): ReturnType<typeof vi.fn<typeof fetch>> {
  return vi.fn<typeof fetch>(async (input) => {
    const url = String(input);

    if (url.includes("/v1.1/search")) return poolResponse(pool);

    const id = Number(/\/objects\/(\d+)$/.exec(url)?.[1]);
    const found = objects[id];

    if (found instanceof Response) return found.clone();

    return found
      ? Response.json(found)
      : new Response("Not Found", { status: 404 });
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("UTC day keys", () => {
  it("formats the instant in UTC, not local time", () => {
    expect(utcDateKey(new Date("2026-11-25T23:30:00-05:00"))).toBe(
      "2026-11-26",
    );
    expect(utcDateKey(new Date("2026-11-25T00:30:00+02:00"))).toBe(
      "2026-11-24",
    );
  });

  it("rejects impossible and malformed days", () => {
    expect(isValidDateKey("2026-11-25")).toBe(true);
    expect(isValidDateKey("2026-02-30")).toBe(false);
    expect(isValidDateKey("2026-13-01")).toBe(false);
    expect(isValidDateKey("2026-1-01")).toBe(false);
    expect(isValidDateKey("today")).toBe(false);
  });
});

describe("aspect rejection", () => {
  it("accepts 4:1 and 1:4 exactly, rejects beyond", () => {
    expect(isAcceptableAspect(4000, 1000)).toBe(true);
    expect(isAcceptableAspect(1000, 4000)).toBe(true);
    expect(isAcceptableAspect(4001, 1000)).toBe(false);
    expect(isAcceptableAspect(1000, 4001)).toBe(false);
  });

  it("rejects missing, zero and non-finite dimensions", () => {
    expect(isAcceptableAspect(0, 1000)).toBe(false);
    expect(isAcceptableAspect(1000, 0)).toBe(false);
    expect(isAcceptableAspect(Number.NaN, 1000)).toBe(false);
    expect(isAcceptableAspect(Number.POSITIVE_INFINITY, 1000)).toBe(false);
  });
});

describe("date hash", () => {
  it("hashes the same string to the same unsigned number", () => {
    expect(hashDateKey(DATE)).toBe(hashDateKey(DATE));
    expect(hashDateKey(DATE)).not.toBe(hashDateKey("2026-11-26"));
    expect(hashDateKey(DATE)).toBeGreaterThanOrEqual(0);
  });
});

describe("metImageId", () => {
  it("keys only images.metmuseum.org CRDImages jpgs", () => {
    expect(metImageId(SMALL)).toBe("ep~DP-1.jpg");
    expect(metImageId(FULL)).toBe("ep~DP-1.jpg");
    expect(metImageId("https://evil.test/CRDImages/ep/web-large/a.jpg")).toBe(
      null,
    );
    expect(
      metImageId("https://images.metmuseum.org/CRDImages/ep/web-large/a.png"),
    ).toBe(null);
    expect(metImageId("")).toBe(null);
    expect(metImageId(null)).toBe(null);
  });
});

describe("toDailyArt", () => {
  const labelEntries = Object.entries(
    artLabels.labels as Record<string, { label: string | null }>,
  );
  // Ids with neither Met nor written text, so the older fallbacks are reachable.
  const unwritten = ([id]: [string, unknown]) =>
    !(id in artWrittenText) && !(id in artMetText);
  const labelled = labelEntries
    .filter(unwritten)
    .find(([, entry]) => entry.label);
  const nulled = labelEntries
    .filter(unwritten)
    .find(([, entry]) => entry.label === null);

  it("uses the pre-generated label when the object has one", () => {
    expect(labelled).toBeDefined();

    const [id, entry] = labelled!;
    const daily = toDailyArt(object({ objectID: Number(id) }), DATE);

    expect(daily?.synopsis).toBe(entry.label);
  });

  it("falls back to describeObject when the label is null", () => {
    expect(nulled).toBeDefined();

    const [id] = nulled!;
    const source = object({ objectID: Number(id) });

    expect(toDailyArt(source, DATE)?.synopsis).toBe(describeObject(source));
  });

  it("falls back to describeObject for an id outside the label pool", () => {
    const source = object({ objectID: 999_999_999 });

    expect(toDailyArt(source, DATE)?.synopsis).toBe(describeObject(source));
  });

  it("prefers the hand-copied Met paragraph and credits it", () => {
    const entry = artMetText["679844"];

    expect(toDailyArt(object({ objectID: 679844 }), DATE)).toMatchObject({
      synopsis: entry.text,
      synopsisCredit: MET_TEXT_CREDIT,
    });
  });

  it("puts the Met paragraph ahead of a label for the same object", () => {
    const id = Number(labelled![0]);

    expect(
      synopsisFor(object(), id, { [id]: { text: "  From the Met.\n" } }),
    ).toEqual({ synopsis: "From the Met.", synopsisCredit: MET_TEXT_CREDIT });
  });

  it.each([{ text: "" }, { text: " \n\t " }, {}])(
    "falls through to the label, then the catalog line, for %j",
    (entry) => {
      const [labelledId, labelledEntry] = labelled!;
      const source = object();

      expect(
        synopsisFor(source, Number(labelledId), { [labelledId]: entry }),
      ).toEqual({ synopsis: labelledEntry.label, synopsisCredit: null });
      expect(synopsisFor(source, 999_999_999, { 999999999: entry })).toEqual({
        synopsis: describeObject(source),
        synopsisCredit: null,
      });
    },
  );

  it("ranks Met text, then written text, then label, then catalog line", () => {
    const id = Number(labelled![0]);
    const source = object();
    const met = { [id]: { text: "From the Met." } };
    const written = { [id]: { text: "  Our own words.\n" } };

    expect(synopsisFor(source, id, met, written)).toEqual({
      synopsis: "From the Met.",
      synopsisCredit: MET_TEXT_CREDIT,
    });
    expect(synopsisFor(source, id, {}, written)).toEqual({
      synopsis: "Our own words.",
      synopsisCredit: null,
    });
    expect(synopsisFor(source, id, {}, { [id]: { text: " " } })).toEqual({
      synopsis: labelled![1].label,
      synopsisCredit: null,
    });
    expect(synopsisFor(source, 999_999_999, {}, {})).toEqual({
      synopsis: describeObject(source),
      synopsisCredit: null,
    });
  });

  it("serves the written text, uncredited, for an object without Met text", () => {
    // Picked from the data, so a later `pnpm art:import` cannot break this.
    const [id, entry] = Object.entries(artWrittenText).find(
      ([key]) => !(key in artMetText),
    )!;

    expect(toDailyArt(object({ objectID: Number(id) }), DATE)).toMatchObject({
      synopsis: entry.text,
      synopsisCredit: null,
    });
  });

  it("keeps every written entry a titled, distinct, single paragraph", () => {
    const entries = Object.entries(artWrittenText);

    // The first year's list had 197 paintings; later ones only add to it.
    expect(entries.length).toBeGreaterThanOrEqual(197);

    for (const [id, entry] of entries) {
      expect(id).toMatch(/^\d+$/);
      expect(entry.title.trim(), id).not.toBe("");
      expect(entry.text.trim(), id).toBe(entry.text);
      expect(entry.text, id).not.toContain("\n");
      expect(entry.text.split(/\s+/).length, id).toBeGreaterThanOrEqual(25);
      expect(entry.text.split(/\s+/).length, id).toBeLessThanOrEqual(100);
    }

    expect(new Set(entries.map(([, entry]) => entry.text)).size).toBe(
      entries.length,
    );
  });

  it("keeps the hand-edited file keyed by object id, with titles and text", () => {
    for (const [id, entry] of Object.entries(artMetText)) {
      expect(id).toMatch(/^\d+$/);
      expect(typeof entry.title, id).toBe("string");
      expect(typeof entry.text, id).toBe("string");
    }
  });

  it("maps the Met record and links to the object page", () => {
    expect(toDailyArt(object(), DATE)).toMatchObject({
      date: DATE,
      id: 1,
      title: "A painting",
      artist: "An artist",
      dateDisplay: "ca. 1850",
      dateStart: 1850,
      placeOfOrigin: "French",
      styleTitle: null,
      medium: "Oil on canvas",
      synopsis: "Oil on canvas, ca. 1850. French. Gift of Someone, 1920.",
      imageId: "ep~DP-1.jpg",
      width: 800,
      height: 600,
      lqip: null,
      sourceUrl: "https://www.metmuseum.org/art/collection/search/1",
      alt: "A painting by An artist, ca. 1850",
      fallback: false,
    });
  });

  it("builds the object link from the id when objectURL is missing", () => {
    expect(toDailyArt(object({ objectURL: "" }), DATE)?.sourceUrl).toBe(
      "https://www.metmuseum.org/art/collection/search/1",
    );
  });

  it("uses honest labels and never fabricates a medium", () => {
    const daily = toDailyArt(
      object({
        title: " ",
        artistDisplayName: "",
        objectDate: "",
        objectBeginDate: null,
        medium: "",
        culture: "",
        country: "Spain",
      }),
      DATE,
    );

    expect(daily).toMatchObject({
      title: "Untitled",
      artist: "Unknown artist",
      dateDisplay: "Undated",
      medium: null,
      placeOfOrigin: "Spain",
      synopsis: "Spain. Gift of Someone, 1920.",
    });
  });

  it("refuses non-public-domain, imageless and unframable records", () => {
    expect(toDailyArt(object({ isPublicDomain: false }), DATE)).toBeNull();
    expect(
      toDailyArt(object({ primaryImage: "", primaryImageSmall: "" }), DATE),
    ).toBeNull();
    expect(toDailyArt(object({ primaryImage: "" }), DATE)).toBeNull();
    expect(
      toDailyArt(object({ primaryImageSmall: "https://x.test/a.jpg" }), DATE),
    ).toBeNull();
    expect(toDailyArt(object({ measurements: [] }), DATE)).toBeNull();
    expect(
      toDailyArt(
        object({
          measurements: [
            {
              elementName: "Overall",
              elementMeasurements: { Height: 10, Width: 100 },
            },
          ],
        }),
        DATE,
      ),
    ).toBeNull();
    expect(
      toDailyArt(
        object({
          medium: "",
          creditLine: "",
          objectDate: "",
          culture: "",
        }),
        DATE,
      ),
    ).toBeNull();
  });

  it("prefers Overall over frame or glazing measurements", () => {
    const daily = toDailyArt(
      object({
        measurements: [
          {
            elementName: "Glazing",
            elementMeasurements: { Height: 200, Width: 200 },
          },
          {
            elementName: "Overall",
            elementMeasurements: { Height: 50, Width: 100 },
          },
        ],
      }),
      DATE,
    );

    expect(daily).toMatchObject({ width: 1000, height: 500 });
  });
});

describe("describeObject", () => {
  it("builds a full description from every field the Met returns", () => {
    expect(
      describeObject(
        object({
          medium: "Hanging scroll; ink on silk",
          objectDate: "late 15th-early 16th century",
          culture: "Korea",
          period: "Joseon dynasty (1392-1910)",
          department: "Asian Art",
          artistDisplayBio: "Korean, active 1500s",
          dimensions:
            "Image: 49 3/4 x 19 1/4 in. (126.4 x 48.9 cm)\r\nOverall with mounting: 91 3/4 x 24 1/2 in.",
          creditLine: "Purchase, Harris Brisbane Dick Fund, 1992",
        }),
      ),
    ).toBe(
      "Hanging scroll; ink on silk, late 15th-early 16th century. Korea, Joseon dynasty (1392-1910). Korean, active 1500s. Image: 49 3/4 x 19 1/4 in. (126.4 x 48.9 cm). Purchase, Harris Brisbane Dick Fund, 1992.",
    );
  });

  it("skips empty artist, culture and dimensions without stray punctuation", () => {
    const text = describeObject(
      object({
        medium: "Oil on wood",
        objectDate: "ca. 1520",
        culture: "",
        country: "",
        period: "",
        department: "European Paintings",
        artistDisplayBio: "",
        dimensions: "",
        creditLine: "Bequest of George Blumenthal, 1941",
      }),
    );

    expect(text).toBe(
      "Oil on wood, ca. 1520. European Paintings. Bequest of George Blumenthal, 1941.",
    );
    expect(text).not.toMatch(/undefined|null|,\s*\.|\.\./);
  });

  it("is never empty for a record with only a medium", () => {
    expect(
      describeObject({ medium: "Fresco", creditLine: null, objectDate: " " }),
    ).toBe("Fresco.");
    expect(describeObject({})).toBe("");
  });
});

describe("getTodaysArt", () => {
  it("returns a non-empty synopsis from the public server entry", async () => {
    vi.stubGlobal("fetch", routedFetch([1], { 1: object() }));

    try {
      const art = await getTodaysArt(ART_DATA_VERSION);

      expect(art.synopsis.trim().length).toBeGreaterThan(0);
      expect(art.date).toBe(utcDateKey());
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("fetchDailyArt", () => {
  it("searches the v1.1 highlight painting pool, then fetches one object", async () => {
    const fetchMock = routedFetch([30, 10, 20], {
      10: object({ objectID: 10 }),
      20: object({ objectID: 20 }),
      30: object({ objectID: 30 }),
    });
    const daily = await fetchDailyArt(DATE, fetchMock);
    const urls = fetchMock.mock.calls.map(([input]) => String(input));

    expect(urls[0]).toContain("/public/collection/v1.1/search?");
    expect(urls[0]).toContain("isHighlight=true");
    expect(urls[0]).toContain("medium=Paintings");
    expect(urls[0]).toContain("hasImages=true");
    expect(urls).toHaveLength(3);
    expect(urls[2]).toContain("images.metmuseum.org/CRDImages/");
    expect(urls[1]).toMatch(/\/public\/collection\/v1\/objects\/(10|20|30)$/);
    expect(daily.fallback).toBe(false);
    // Sorted pool, so the hash index selects the same id whatever the order.
    const sorted = [10, 20, 30];

    expect(daily.id).toBe(sorted[hashDateKey(DATE) % sorted.length]);
  });

  it("returns the same painting for the same date regardless of pool order", async () => {
    const objects = Object.fromEntries(
      [5, 6, 7, 8].map((id) => [id, object({ objectID: id })]),
    );
    const a = await fetchDailyArt(DATE, routedFetch([5, 6, 7, 8], objects));
    const b = await fetchDailyArt(DATE, routedFetch([8, 6, 5, 7], objects));

    expect(a).toEqual(b);
  });

  it("steps to the next candidate past unusable objects, wrapping around", async () => {
    const pool = [1, 2, 3];
    const start = hashDateKey(DATE) % pool.length;
    const usable = pool[(start + 2 * PICK_STRIDE) % pool.length];
    const objects: Record<number, MetObject | Response> = {};

    for (const id of pool) {
      objects[id] = object({ objectID: id, isPublicDomain: false });
    }

    objects[pool[(start + PICK_STRIDE) % pool.length]] = new Response("gone", {
      status: 404,
    });
    objects[usable] = object({ objectID: usable });
    vi.spyOn(console, "warn").mockImplementation(() => undefined);

    const fetchMock = routedFetch(pool, objects);
    const daily = await fetchDailyArt(DATE, fetchMock);

    expect(daily.id).toBe(usable);
    expect(daily.fallback).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it("escapes a long run of non-public-domain ids next to the start", async () => {
    // Regression: sorted ids cluster by department, and a date that hashed into
    // the modern (in copyright) run used to burn all 12 attempts there.
    const pool = Array.from({ length: 400 }, (_, i) => i + 1);
    const start = hashDateKey(DATE) % pool.length;
    const objects: Record<number, MetObject> = {};

    pool.forEach((id, index) => {
      const offset = (index - start + pool.length) % pool.length;

      objects[id] = object({ objectID: id, isPublicDomain: offset >= 100 });
    });

    const daily = await fetchDailyArt(DATE, routedFetch(pool, objects));

    expect(daily.fallback).toBe(false);
  });

  it("walks past the first orbit when the pool length is a multiple of the stride", async () => {
    // A 97-id pool makes PICK_STRIDE % length zero, so the old walk repeated one
    // index for all 12 attempts and fell back while 96 usable ids sat unvisited.
    const pool = Array.from({ length: 97 }, (_, i) => i + 1);
    const start = hashDateKey(DATE) % pool.length;
    const usable = pool[(start + 5) % pool.length];
    const objects = Object.fromEntries(
      pool.map((id) => [id, object({ objectID: id, isPublicDomain: false })]),
    );

    objects[usable] = object({ objectID: usable });

    const daily = await fetchDailyArt(DATE, routedFetch(pool, objects));

    expect(daily.fallback).toBe(false);
    expect(daily.id).toBe(usable);
  });

  it("gives up after a bounded number of candidates", async () => {
    const pool = Array.from({ length: 40 }, (_, i) => i + 1);
    const objects = Object.fromEntries(
      pool.map((id) => [id, object({ objectID: id, isPublicDomain: false })]),
    );
    const fetchMock = routedFetch(pool, objects);
    const daily = await fetchDailyArt(DATE, fetchMock);

    expect(daily.fallback).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1 + 12);
  });

  it("falls back to the bundled painting when the network fails", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);

    const daily = await fetchDailyArt(
      DATE,
      vi.fn<typeof fetch>().mockRejectedValue(new TypeError("offline")),
    );

    expect(daily).toMatchObject({
      date: DATE,
      fallback: true,
      imageId: null,
      sourceUrl: null,
    });
    expect(daily.synopsis).toContain("Metropolitan Museum");
  });

  it("retries a transient search failure once, then falls back", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("busy", { status: 503 }));
    const daily = await fetchDailyArt(DATE, fetchMock);

    expect(daily.fallback).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not retry a 410 or 403, which are rejections", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("retired", { status: 410 }));
    const daily = await fetchDailyArt(DATE, fetchMock);

    expect(daily.fallback).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("falls back on bad JSON and on an empty pool", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);

    const bad = await fetchDailyArt(
      DATE,
      vi.fn<typeof fetch>().mockResolvedValue(new Response("<html>")),
    );
    const empty = await fetchDailyArt(DATE, routedFetch([], {}));

    expect(bad.fallback).toBe(true);
    expect(empty.fallback).toBe(true);
  });

  it("rejects a malformed date before it reaches the network", async () => {
    const fetchMock = vi.fn<typeof fetch>();

    await expect(fetchDailyArt("not-a-date", fetchMock)).rejects.toThrow(
      RangeError,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
