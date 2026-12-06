import { describe, expect, it } from "vitest";
import {
  FEATURED_SLUG,
  getWork,
  listWork,
  nextWork,
  prevWork,
  parseFrontmatter,
  workCardMedia,
} from "./work";

describe("workCardMedia", () => {
  it("uses the thumb clip the /work drawer plays, not the cover", () => {
    for (const slug of ["shapes-in-motion", "personal"]) {
      const work = getWork(slug)!;
      const card = workCardMedia(work);

      expect(card?.video).toBe(work.thumbVideo?.src);
      expect(card?.poster).toBe(work.thumbVideo?.poster);
      expect(card?.poster).not.toBe(work.coverImage?.fallback);
    }
  });

  it("plays the full encode at card size, the canvas clip at row size", () => {
    const work = getWork("shapes-in-motion")!;

    expect(workCardMedia(work, "card")?.video).toBe(work.thumbVideo?.full);
    expect(work.thumbVideo?.full).not.toBe(work.thumbVideo?.src);
    expect(workCardMedia(work)?.video).toBe(work.thumbVideo?.src);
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

  it("reads the hidden switch", () => {
    const HIDDEN = BODY.replace("---\n\n# Body", "hidden: true\n---\n\n# Body");

    expect(parseFrontmatter(HIDDEN).hidden).toBe("true");
  });

  it("returns nothing when there is no block", () => {
    expect(parseFrontmatter("# Body\n")).toEqual({});
  });
});

describe("listWork", () => {
  it("returns the visible case studies", () => {
    expect(listWork()).toHaveLength(20);
  });

  it("tags every study Motion/3D for the index filter", () => {
    for (const work of listWork()) {
      expect(work.role, work.slug).toBe("Motion/3D");
    }
  });

  it("gives every study a known cover", () => {
    for (const work of listWork()) {
      expect(work.cover).toMatch(
        /^(tiles|window|phone|media:[a-z0-9][a-z0-9-]*)$/,
      );
    }
  });

  it("keeps the reading order stable", () => {
    expect(listWork().map((work) => work.slug)).toEqual([
      "ai-agents-google",
      "klaris",
      "shapes-in-motion",
      "growth-factors-deciem",
      "cellixir",
      "tribeca-film-festival-deciem",
      "urban-decay",
      "infiniti",
      "niod-deciem",
      "eroxon",
      "good-form-rebrand",
      "attitude",
      "xylo-audio",
      "lullavibes",
      "cash-app-cash-flow",
      "metaview",
      "linksys",
      "london-public-library",
      "work-playground",
      "personal",
    ]);
  });

  it("leaves the study behind the hidden switch out of the list", () => {
    expect(listWork().map((work) => work.slug)).not.toContain("human-contact");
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

  it("gives every study a hover video from its canvas encode", () => {
    for (const work of listWork()) {
      expect(work.thumbImage, work.slug).toBeUndefined();
      expect(work.thumbVideo?.src, work.slug).toMatch(/\/canvas\.mp4$/);
      expect(work.thumbVideo?.poster, work.slug).toMatch(/\/poster\.jpg$/);
    }
  });

  it("plays the named video for each study", () => {
    expect(getWork("tribeca-film-festival-deciem")?.thumbVideo?.src).toContain(
      "ord-sv-ripple-01h-hd-prob4-3554f8ab40",
    );
    expect(getWork("personal")?.thumbVideo?.src).toContain(
      "flower-nosound-7512432863",
    );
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
    expect(getWork("personal")?.thumbVideoByPhase).toBeUndefined();
  });

  it("returns null for an unknown slug", () => {
    expect(getWork("nope")).toBeNull();
  });

  it("returns null for a hidden study, so its routes 404", () => {
    expect(getWork("human-contact")).toBeNull();
  });
});

describe("year", () => {
  it("keeps the year on dated studies", () => {
    expect(getWork("klaris")?.year).toBe("2025");
  });

  it("reads ongoing studies as Current", () => {
    expect(getWork("personal")?.year).toBe("Current");
    expect(getWork("work-playground")?.year).toBe("Current");
  });
});

describe("nextWork", () => {
  it("returns the following study in reading order", () => {
    expect(nextWork("ai-agents-google").slug).toBe("klaris");
  });

  it("steps from the last 2D study to the canvas study", () => {
    expect(nextWork("london-public-library").slug).toBe("work-playground");
  });

  it("skips the hidden study between the canvas study and personal", () => {
    expect(nextWork("work-playground").slug).toBe("personal");
  });

  it("wraps from the last study back to the first", () => {
    expect(nextWork("personal").slug).toBe("ai-agents-google");
  });

  it("treats a hidden slug as the end of the reading order", () => {
    expect(nextWork("human-contact").slug).toBe("ai-agents-google");
  });
});

describe("FEATURED_SLUG", () => {
  it("is the study with the homepage card", () => {
    expect(FEATURED_SLUG).toBe("ai-agents-google");
  });
});

describe("prevWork", () => {
  it("returns the preceding study in reading order", () => {
    expect(prevWork("klaris").slug).toBe("ai-agents-google");
  });

  it("skips the hidden study between the canvas study and personal", () => {
    expect(prevWork("personal").slug).toBe("work-playground");
  });

  it("wraps from the first study back to the last", () => {
    expect(prevWork("ai-agents-google").slug).toBe("personal");
  });

  it("treats a hidden slug as past the end", () => {
    expect(prevWork("human-contact").slug).toBe("personal");
  });

  it("is the inverse of nextWork", () => {
    for (const { slug } of listWork()) {
      expect(prevWork(nextWork(slug).slug).slug).toBe(slug);
    }
  });
});
