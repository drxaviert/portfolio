import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  armScrollReveal,
  placeBlock,
  SCROLL_REVEAL,
  SCRUB_SHORT,
} from "./scroll-reveal";

const read = (file: string) =>
  readFileSync(join(process.cwd(), "src", "components", file), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ")
    .replace(/\( /g, "(")
    .replace(/ \)/g, ")");

describe("placeBlock", () => {
  const view = { height: 1000, scroll: 0, max: 2000, end: 0.3 };

  it("never scrubs a block that is on the first screen", () => {
    // At the top of the page it could not be scrolled clear.
    expect(placeBlock({ ...view, top: 999 }).scrubs).toBe(false);
    expect(placeBlock({ ...view, top: 1000 }).scrubs).toBe(true);
  });

  it("knows what is below the foot of the box", () => {
    expect(placeBlock({ ...view, scroll: 500, top: 1499 }).below).toBe(false);
    expect(placeBlock({ ...view, scroll: 500, top: 1500 }).below).toBe(true);
  });

  it("takes off what a block at the page's end cannot climb", () => {
    // Clear at scroll 1500, well inside the page.
    expect(placeBlock({ ...view, top: 2200 }).short).toBe(0);
    // Would be clear at 2150, 150 past the end; one pixel over for rounding.
    expect(placeBlock({ ...view, top: 2850 }).short).toBe(151);
  });
});

describe("armScrollReveal", () => {
  const HEIGHT = 1000;
  let box: HTMLElement;
  let content = 3000;
  let frames: FrameRequestCallback[] = [];
  let report: (
    entries: { isIntersecting: boolean; target?: Element }[],
  ) => void;
  let disarm = () => {};
  const get = (id: string) => box.querySelector<HTMLElement>(`#${id}`)!;
  const state = (id: string) => get(id).getAttribute(SCROLL_REVEAL);
  const frame = () => frames.splice(0).forEach((run) => run(0));
  /** The page was laid out again (the resize step's own trigger). */
  const relayout = () => {
    window.dispatchEvent(new Event("resize"));
    frame();
  };

  function place(id: string, top: number) {
    Object.defineProperties(get(id), {
      offsetTop: { value: top, configurable: true },
      offsetParent: { value: box, configurable: true },
    });
  }

  beforeEach(() => {
    content = 3000;
    frames = [];
    vi.stubGlobal("CSS", { supports: () => true });
    vi.stubGlobal("requestAnimationFrame", (run: FrameRequestCallback) =>
      frames.push(run),
    );
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(callback: typeof report) {
          report = callback;
        }
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    box = document.createElement("div");
    box.style.setProperty("--wd-scrub-end", "30%");
    box.innerHTML = `<div class="wd-prose">
      <figure class="wd-fig" id="first"></figure>
      <p id="text"><a href="#x" id="link">x</a></p>
      <div class="wd-fig-row" id="row"><figure class="wd-fig" id="tile"></figure></div>
      <p id="last"></p></div>`;
    document.body.append(box);
    Object.defineProperties(box, {
      clientHeight: { value: HEIGHT },
      scrollHeight: { get: () => content },
    });
    place("first", 400);
    place("text", 1200);
    place("row", 1600);
    place("tile", 1600);
    place("last", 2900);
  });

  afterEach(() => {
    disarm();
    disarm = () => {};
    document.body.innerHTML = "";
    vi.unstubAllGlobals();
  });

  const arm = () => {
    disarm = armScrollReveal(box).stop;
    frame();
  };

  it("puts on the timeline only what is below the fold, a row by its figures", () => {
    arm();

    expect(["first", "text", "row", "tile", "last"].map(state)).toEqual([
      null,
      "scrub",
      "clear",
      "scrub",
      "scrub",
    ]);
    expect(get("last").style.getPropertyValue(SCRUB_SHORT)).toBe("201px");
  });

  it("does nothing where view timelines are missing", () => {
    vi.stubGlobal("CSS", { supports: () => false });
    arm();

    expect(box.querySelector(`[${SCROLL_REVEAL}]`)).toBeNull();
  });

  it("clears a block on screen when the page's length changes under it", () => {
    arm();
    box.scrollTop = 2000;
    content = 4000;
    relayout();

    expect(state("last")).toBe("clear");
    // One whose range did not change stays locked to the scroll.
    expect(state("text")).toBe("scrub");
  });

  it("puts a cleared block back once it has sunk below the foot", () => {
    arm();
    get("link").dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    expect(state("text")).toBe("clear");

    report([{ isIntersecting: false }]);
    frame();
    expect(state("text")).toBe("scrub");
  });

  it("does not take a block back while it holds the focus", () => {
    arm();
    get("link").focus();
    report([{ isIntersecting: false }]);
    frame();

    expect(state("text")).toBe("clear");
  });

  it("clears the page for find, until the reader scrolls by hand", () => {
    arm();
    window.dispatchEvent(
      new KeyboardEvent("keydown", { key: "f", ctrlKey: true }),
    );
    relayout();
    expect(box.querySelector(`[${SCROLL_REVEAL}="scrub"]`)).toBeNull();

    box.dispatchEvent(new Event("wheel"));
    frame();
    expect(state("text")).toBe("scrub");
  });

  it("keeps a block that a glide still paints above the foot", () => {
    arm();
    report([{ isIntersecting: true, target: get("first") }]);
    // A filter moved it below the foot; it is on its way there.
    place("first", 1800);
    relayout();
    expect(state("first")).toBeNull();

    report([{ isIntersecting: false, target: get("first") }]);
    frame();
    expect(state("first")).toBe("scrub");
  });

  it("reveals only in the layout it is for, and tells who joins", () => {
    let on = true;
    const joined: string[] = [];
    const reveal = armScrollReveal(box, {
      on: () => on,
      onJoin: ({ id }) => joined.push(id),
    });
    disarm = reveal.stop;
    frame();
    expect(joined).toEqual(["text", "tile", "last"]);

    on = false;
    reveal.relaid();
    expect(box.querySelector(`[${SCROLL_REVEAL}]`)).toBeNull();
    expect(get("last").style.getPropertyValue(SCRUB_SHORT)).toBe("");

    on = true;
    reveal.relaid();
    expect(state("text")).toBe("scrub");
  });

  describe("clearing on screen", () => {
    const animate = vi.fn(() => ({ cancel: vi.fn() }));

    function armed(settle: string) {
      animate.mockClear();
      box.style.setProperty("--wd-scrub-settle", settle);
      for (const id of ["text", "last"]) {
        Object.assign(get(id), { animate });
        get(id).style.opacity = "0.4";
      }
      const reveal = armScrollReveal(box);
      disarm = reveal.stop;
      frame();
      return reveal;
    }

    it("settles from the pose it was seen in", () => {
      armed("300ms").clear([get("text")]);

      expect(state("text")).toBe("clear");
      expect(animate).toHaveBeenCalledExactlyOnceWith(
        [
          expect.objectContaining({ opacity: "0.4" }),
          { opacity: 1, transform: "none", filter: "none" },
        ],
        // The name a leaving copy is frozen by (view-snapshot.ts).
        expect.objectContaining({
          duration: 300,
          id: expect.stringMatching(/^wd-enter-/),
        }),
      );
    });

    it("is at once where the page sets no length for it", () => {
      armed("0ms").clear([get("text")]);

      expect(state("text")).toBe("clear");
      expect(animate).not.toHaveBeenCalled();
    });

    it("clears what is on screen when other blocks are on the page", () => {
      const reveal = armed("300ms");
      box.scrollTop = 500;
      reveal.relaid();

      expect(state("text")).toBe("clear");
      expect(animate).toHaveBeenCalledTimes(1);
      expect(state("last")).toBe("scrub");
    });

    it("never makes the keyboard wait", () => {
      armed("300ms");
      get("link").dispatchEvent(new FocusEvent("focusin", { bubbles: true }));

      expect(state("text")).toBe("clear");
      expect(animate).not.toHaveBeenCalled();
    });
  });

  it("undoes everything", () => {
    arm();
    disarm();

    expect(box.querySelector(`[${SCROLL_REVEAL}]`)).toBeNull();
    expect(get("last").style.getPropertyValue(SCRUB_SHORT)).toBe("");
  });
});

describe("scroll-reveal.css", () => {
  const css = read("motion/scroll-reveal.css");
  const rule = css.match(
    /\[data-scroll-reveal="scrub"\] \{([^}]*animation-timeline[^}]*)\}/,
  )![1];

  it("measures its range on the scroll box, not on the block", () => {
    expect(rule).toContain(
      "view(block calc(100% - var(--wd-scrub-end)) var(--wd-scrub-start))",
    );
    expect(rule).toContain(
      "animation-range: entry-crossing 0% exit-crossing calc(-1 * var(--wd-scrub-short, 0px))",
    );
  });

  it("takes its look from tokens, declared with the entrance's", () => {
    const tokens = read("work/entrance.css");

    for (const name of ["start", "end", "scale", "rise", "blur"]) {
      expect(css, name).toContain(`var(--wd-scrub-${name})`);
      expect(tokens, name).toContain(`--wd-scrub-${name}:`);
    }
  });

  it("has names a leaving copy is frozen by (view-snapshot.ts)", () => {
    const names = css.match(/@keyframes [\w-]+/g)!;

    expect(names).toHaveLength(2);
    for (const name of names) expect(name).toMatch(/^@keyframes wd-enter-/);
  });

  it("puts no blur on a block with a video or a canvas in it", () => {
    expect(css).toMatch(
      /"scrub"\]:has\(video, canvas:not\(\.wd-tile-clip\)\) \{ animation-name: wd-enter-scrub; \}/,
    );
  });

  it("is on every page that enters with the panel", () => {
    for (const file of [
      "work/reader.tsx",
      "play/play-reader.tsx",
      "about/about-reader.tsx",
    ]) {
      expect(read(file), file).toContain("<ScrollRevealBox");
    }
  });

  it("runs on a screen, with motion welcome, where view timelines exist", () => {
    expect(css).toMatch(
      /@supports \(animation-timeline: view\(\)\) and \(animation-range: entry\) \{ @media screen and \(prefers-reduced-motion: no-preference\) \{/,
    );
  });
});
