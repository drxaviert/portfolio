import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  type MockInstance,
  vi,
} from "vitest";
import { FILTERS } from "@/components/work/work-filter";
import {
  FEATURED_SLUG,
  getWork,
  inReadingOrder,
  isHidden,
  listWork,
  nextWork,
  prevWork,
  parseFrontmatter,
  workCardMedia,
} from "./work";

describe("workCardMedia", () => {
  it("uses the thumb clip the /work drawer plays, not the cover", () => {
    const clip = { src: "c.mp4", poster: "clip.jpg", width: 16, height: 9 };
    const card = workCardMedia({
      thumbVideo: clip,
      coverImage: { fallback: "cover.webp" } as never,
    });

    expect(card).toEqual({ poster: "clip.jpg", video: "c.mp4" });
  });

  it("plays the full encode at card size, the canvas clip at row size", () => {
    const work = listWork().find(({ thumbVideo }) => thumbVideo)!;

    expect(workCardMedia(work, "card")?.video).toBe(work.thumbVideo?.full);
    expect(work.thumbVideo?.full).not.toBe(work.thumbVideo?.src);
    expect(workCardMedia(work)?.video).toBe(work.thumbVideo?.src);
  });

  it("carries the clip's focal point, and none when the manifest has none", () => {
    const focal = { x: 30, y: 50 };
    const clip = { poster: "p.jpg", src: "c.mp4", width: 16, height: 9 };

    expect(workCardMedia({ thumbVideo: { ...clip, focal } })?.focal).toBe(
      focal,
    );
    expect(workCardMedia({ thumbVideo: clip })).not.toHaveProperty("focal");
  });

  it("falls back to the cover still, and null for a drawn scene", () => {
    const still = { fallback: "still.webp" } as never;

    expect(workCardMedia({ coverImage: still })).toEqual({
      poster: "still.webp",
    });
    expect(workCardMedia({})).toBeNull();
  });
});

describe("parseFrontmatter", () => {
  const BODY = "---\ntitle: A study\nrole: Design\n---\n\n# Body\n";

  it("reads a flat block", () => {
    expect(parseFrontmatter(BODY)).toEqual({
      title: "A study",
      role: "Design",
      layout: "reader",
    });
  });

  it("reads the canvas layout and rejects an unknown one", () => {
    const CANVAS = BODY.replace(
      "---\n\n# Body",
      "layout: canvas\n---\n\n# Body",
    );

    expect(parseFrontmatter(CANVAS).layout).toBe("canvas");
    expect(() =>
      parseFrontmatter(
        BODY.replace("---\n\n# Body", "layout: sheet\n---\n\n# Body"),
      ),
    ).toThrow(/Unknown layout/);
  });

  it("reads a file saved with a UTF-8 BOM", () => {
    expect(parseFrontmatter(`\uFEFF${BODY}`).title).toBe("A study");
  });

  it("reads CRLF line endings", () => {
    const crlf = BODY.replace(/\n/g, "\r\n");

    expect(parseFrontmatter(crlf).title).toBe("A study");
  });

  it("returns nothing when there is no block", () => {
    expect(parseFrontmatter("# Body\n")).toEqual({});
  });
});

describe("isHidden", () => {
  it.each([
    ["the plain line", "---\ntitle: A\nhidden: true\n---\n"],
    ["capitals, quotes and a comment", '---\nHidden: "True" # wip\n---\n'],
    ["a BOM and CRLF", "\uFEFF---\r\nhidden: true\r\n---\r\n"],
    [
      "lines that are not fields",
      '---\ntitle: "A: [\n\t- {\nhidden: true\n---\n',
    ],
    ["said twice, once true", "---\nhidden: true\nhidden: false\n---\n"],
    ["a block nobody closed", "---\ntitle: A\nhidden: true\n\nBody\n"],
  ])("reads %s", (_, source) => {
    expect(isHidden(source)).toBe(true);
  });

  it.each([
    ["no line", "---\ntitle: A\n---\n"],
    ["false", "---\nhidden: false\n---\n"],
    ["a line in the body", "---\ntitle: A\n---\n\nhidden: true\n"],
    ["a line in the body, block not closed", "---\ntitle: A\n\nhidden: true\n"],
    ["no block", "hidden: true\n"],
    ["an empty file", ""],
  ])("is public with %s", (_, source) => {
    expect(isHidden(source)).toBe(false);
  });

  it.each(["yes", "", "ture"])("does not guess at hidden: %s", (value) => {
    expect(() => isHidden(`---\nhidden: ${value}\n---\n`)).toThrow(
      /expected true or false/,
    );
  });
});

describe("a study file that is not finished", () => {
  const FIELDS: Record<string, string> = {
    title: "Draft",
    subtitle: "Subtitle",
    role: "Motion",
    summary: "Summary",
    cover: "tiles",
  };
  const file = (fields: Record<string, string>) =>
    `---\n${Object.entries(fields)
      .map(([key, value]) => `${key}: ${value}`)
      .join("\n")}\n---\n\nBody\n`;
  const without = (key: string) =>
    Object.fromEntries(Object.entries(FIELDS).filter(([name]) => name !== key));

  /** [what is wrong, the frontmatter, what the message has to name] */
  const SLIPS: [string, Record<string, string>, string][] = [
    ...Object.keys(FIELDS).map(
      (key): [string, Record<string, string>, string] => [
        `no ${key}`,
        without(key),
        key,
      ],
    ),
    ["nothing at all", {}, "title, subtitle, role, summary"],
    ["an unknown cover", { ...FIELDS, cover: "nope" }, "cover"],
    ["a cover with no manifest", { ...FIELDS, cover: "media:gone-0" }, "cover"],
    ["a malformed thumb", { ...FIELDS, thumb: "gone" }, "thumb"],
    ["a thumb with no manifest", { ...FIELDS, thumb: "media:gone-0" }, "thumb"],
    [
      "one phase of four",
      { ...FIELDS, "thumb-day": "media:gone-0" },
      "thumb-day",
    ],
    ["an unknown layout", { ...FIELDS, layout: "sheet" }, "layout"],
  ];

  let site = "";
  let warn: MockInstance<typeof console.warn>;
  const write = (slug: string, source: string) =>
    writeFileSync(path.join(site, "content", "work", `${slug}.mdx`), source);
  const load = async () => {
    vi.resetModules();
    return import("./work");
  };
  const lines = () =>
    warn.mock.calls
      .map(([line]) => String(line))
      .filter((line) => line.includes("draft.mdx"));

  beforeEach(() => {
    site = mkdtempSync(path.join(tmpdir(), "work-"));
    mkdirSync(path.join(site, "content", "work"), { recursive: true });
    vi.spyOn(process, "cwd").mockReturnValue(site);
    warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    write("shown", file({ ...FIELDS, title: "Shown" }));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.resetModules();
    rmSync(site, { recursive: true, force: true });
  });

  it.each(SLIPS)(
    "hidden, with %s: left out, one log line",
    async (_, fields, names) => {
      write("draft", file({ ...fields, hidden: "true" }));
      const work = await load();

      expect(work.listWork().map(({ slug }) => slug)).toEqual(["shown"]);
      work.listWork();
      expect(work.getWork("draft")).toBeNull();
      expect(work.nextWork("shown").slug).toBe("shown");
      expect(work.prevWork("shown").slug).toBe("shown");
      expect(lines()).toHaveLength(1);
      expect(lines()[0]).toContain("content/work/draft.mdx");
      expect(lines()[0]).toContain(names);
      expect(lines()[0]).toContain("It is hidden");
    },
  );

  it("hidden and complete: left out, nothing to say", async () => {
    write("draft", file({ ...FIELDS, hidden: "true" }));
    const work = await load();

    expect(work.listWork().map(({ slug }) => slug)).toEqual(["shown"]);
    expect(lines()).toEqual([]);
  });

  it("hidden, in a block nobody closed: left out", async () => {
    write("draft", "---\ntitle: Draft\nhidden: true\n\nBody\n");
    const work = await load();

    expect(work.listWork().map(({ slug }) => slug)).toEqual(["shown"]);
    expect(lines()[0]).toContain("has no frontmatter");
  });

  it.each(SLIPS)(
    "public, with %s: stops, naming it",
    async (_, fields, names) => {
      write("draft", file(fields));
      const work = await load();

      expect(() => work.listWork()).toThrow("content/work/draft.mdx");
      expect(() => work.listWork()).toThrow(names);
      expect(() => work.getWork("draft")).toThrow(names);
    },
  );

  it.each([
    ["no block", "Body\n", "has no frontmatter"],
    ["an empty file", "", "has no frontmatter"],
    [
      "a block nobody closed",
      "---\ntitle: Draft\n\nBody\n",
      "has no frontmatter",
    ],
    ["hidden: yes", file({ ...FIELDS, hidden: "yes" }), 'hidden "yes"'],
  ])(
    "not known to be hidden, with %s: stops, so it is never published",
    async (_, source, message) => {
      write("draft", source);
      const work = await load();

      expect(() => work.listWork()).toThrow(message);
      expect(() => work.listWork()).toThrow("content/work/draft.mdx");
    },
  );
});

describe("listWork", () => {
  it("returns every study file in content/work that is not hidden", () => {
    const files = readdirSync("content/work")
      .filter((file) => file.endsWith(".mdx"))
      .map((file) => file.slice(0, -".mdx".length));

    expect(
      listWork()
        .map((work) => work.slug)
        .sort(),
    ).toEqual(files.filter((slug) => getWork(slug)).sort());
  });

  it("puts every study under a filter that exists", () => {
    for (const { slug, tags } of listWork()) {
      for (const tag of tags) {
        expect(
          FILTERS,
          `content/work/${slug}.mdx: "${tag}" is not a pill, so no filter shows it. Fix role: or tags:, or add the pill to FILTERS`,
        ).toContain(tag);
      }
    }
  });

  it("gives every study a known cover", () => {
    for (const work of listWork()) {
      expect(work.cover).toMatch(
        /^(tiles|window|phone|media:[a-z0-9][a-z0-9-]*)$/,
      );
    }
  });

  it("is in reading order", () => {
    expect(listWork()).toEqual(inReadingOrder(listWork()));
  });
});

describe("inReadingOrder", () => {
  const study = (slug: string, year?: string) => ({ slug, year });
  const slugs = (works: { slug: string }[]) => works.map(({ slug }) => slug);

  it("follows the order given, and passes over a name with no study", () => {
    expect(
      slugs(inReadingOrder([study("a"), study("b")], ["b", "gone", "a"])),
    ).toEqual(["b", "a"]);
  });

  it("puts studies the order does not name last: newest, then by name", () => {
    const works = [
      study("no-year"),
      study("old", "2019"),
      study("new-b", "2026"),
      study("new-a", "2026"),
      study("ongoing", "Current"),
      study("listed", "2001"),
    ];

    expect(slugs(inReadingOrder(works, ["listed"]))).toEqual([
      "listed",
      "ongoing",
      "new-a",
      "new-b",
      "old",
      "no-year",
    ]);
  });
});

describe("getWork", () => {
  it("reads the featured study and its media cover", () => {
    expect(getWork(FEATURED_SLUG)?.cover).toMatch(/^media:.+/);
    expect(getWork(FEATURED_SLUG)?.layout).toBe("reader");
  });

  it("reads Work Playground as the canvas study", () => {
    const work = getWork("work-playground");

    expect(work?.layout).toBe("canvas");
    expect(work?.cover).toBe("media:good-form-reel-3ab73b7312");
    expect(work?.coverImage?.width).toBeGreaterThan(0);
  });

  it("plays a study's hover video from its canvas encode", () => {
    for (const { slug, thumbVideo } of listWork()) {
      if (!thumbVideo) continue;
      expect(thumbVideo.src, slug).toMatch(/\/canvas\.mp4$/);
      expect(thumbVideo.poster, slug).toMatch(/\/poster\.jpg$/);
    }
  });

  it("plays the video a study's thumb: names", () => {
    for (const { slug, thumbVideo, thumbVideoByPhase } of listWork()) {
      if (!thumbVideo || thumbVideoByPhase) continue;
      const { thumb } = parseFrontmatter(
        readFileSync(`content/work/${slug}.mdx`, "utf8"),
      );

      expect(thumbVideo.src, slug).toContain(`/${thumb.slice(6)}/`);
    }
  });

  it("gives Work Playground one hover clip per phase", () => {
    const work = getWork("work-playground");

    for (const phase of ["dawn", "day", "dusk", "night"] as const) {
      const clip = work?.thumbVideoByPhase?.[phase];

      expect(clip?.src).toMatch(
        new RegExp(
          `work-playground-loop-${phase}-60-[0-9a-f]{10}/canvas\\.mp4$`,
        ),
      );
      expect(clip?.fallback?.src).toMatch(
        new RegExp(
          `work-playground-loop-${phase}-30-[0-9a-f]{10}/canvas\\.mp4$`,
        ),
      );
    }

    expect(work?.thumbVideo).toBe(work?.thumbVideoByPhase?.day);
  });

  it("returns null for an unknown slug", () => {
    expect(getWork("nope")).toBeNull();
  });
});

describe("nextWork", () => {
  it("returns the following study in reading order, and wraps at the end", () => {
    const slugs = listWork().map((work) => work.slug);

    expect(slugs.map((slug) => nextWork(slug).slug)).toEqual([
      ...slugs.slice(1),
      slugs[0],
    ]);
  });
});

describe("FEATURED_SLUG", () => {
  it("is a study on the site", () => {
    expect(
      listWork().map((work) => work.slug),
      "FEATURED_SLUG (src/lib/work-order.ts) leads the homepage and /work: name another study",
    ).toContain(FEATURED_SLUG);
  });
});

describe("prevWork", () => {
  it("is the inverse of nextWork", () => {
    for (const { slug } of listWork()) {
      expect(prevWork(nextWork(slug).slug).slug).toBe(slug);
    }
  });
});
